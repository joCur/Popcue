import { randomUUID } from "node:crypto";
import type { AppLanguage } from "@popcue/contracts";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import de from "../src/locales/de.json" with { type: "json" };
import en from "../src/locales/en.json" with { type: "json" };
import { createTestApp } from "./app.ts";
import { createTestDatabase } from "./database.ts";
import { createExpoStandIn } from "./expo-stand-in.ts";
import { createSession, createUser } from "./session.ts";

let database: Awaited<ReturnType<typeof createTestDatabase>>;

beforeAll(async () => {
  database = await createTestDatabase();
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
  await database.drop();
});

const createToken = () => `ExponentPushToken[${randomUUID()}]`;

function start(expo: { fetch: typeof fetch } = createExpoStandIn()) {
  const app = createTestApp({ db: database.db, expo });

  // Signs a user in on one of their phones.
  async function signIn(userId: string) {
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
    const cookie = await createSession(database.db, { userId, expiresAt });
    const send = async (method: string, path: string, body: object) =>
      app.request(path, {
        method,
        headers: { "content-type": "application/json", cookie },
        body: JSON.stringify(body),
      });
    return {
      register: async (pushToken: string, language: AppLanguage = "en") => {
        const { status } = await send("PUT", "/api/devices/current", { pushToken, language });
        expect(status).toBe(204);
      },
      send,
      signOut: () => send("POST", "/api/auth/sign-out", {}),
      sendTest: () => send("POST", "/api/devices/test-notification", {}),
    };
  }
  return { signIn };
}

describe("a test notification", () => {
  it("reaches every device of the user in the language of the app there", async () => {
    const expo = createExpoStandIn();
    const { signIn } = start(expo);
    const ada = await createUser(database.db);
    const [phone, tablet] = [await signIn(ada), await signIn(ada)];
    const grace = await signIn(await createUser(database.db));
    const [phoneToken, tabletToken] = [createToken(), createToken()];
    await phone.register(phoneToken, "en");
    await tablet.register(tabletToken, "de");
    await grace.register(createToken());

    expect((await phone.sendTest()).status).toBe(202);

    await vi.waitFor(() => expect(expo.received).not.toEqual([]));
    expect(expo.received).toHaveLength(2);
    expect(expo.received).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ to: phoneToken, ...en.testNotification }),
        expect.objectContaining({ to: tabletToken, ...de.testNotification }),
      ]),
    );
  });

  it("does not reach a device the user signed out on", async () => {
    const expo = createExpoStandIn();
    const { signIn } = start(expo);
    const ada = await createUser(database.db);
    const [phone, tablet] = [await signIn(ada), await signIn(ada)];
    const tabletToken = createToken();
    await phone.register(createToken());
    await tablet.register(tabletToken);

    await phone.signOut();
    await tablet.sendTest();

    await vi.waitFor(() => expect(expo.received).not.toEqual([]));
    expect(expo.received.map(({ to }) => to)).toEqual([tabletToken]);
  });

  it("does not reach a device another person has signed in on since", async () => {
    const expo = createExpoStandIn();
    const { signIn } = start(expo);
    const ada = await signIn(await createUser(database.db));
    const grace = await signIn(await createUser(database.db));
    const sharedToken = createToken();
    await ada.register(sharedToken);

    await grace.register(sharedToken);

    expect((await ada.sendTest()).status).toBe(409);
    expect((await grace.sendTest()).status).toBe(202);
    await vi.waitFor(() => expect(expo.received).not.toEqual([]));
    expect(expo.received.map(({ to }) => to)).toEqual([sharedToken]);
  });

  it("comes once to a device whose push token has changed", async () => {
    const expo = createExpoStandIn();
    const { signIn } = start(expo);
    const ada = await signIn(await createUser(database.db));
    const latestToken = createToken();
    await ada.register(createToken());
    await ada.register(latestToken);

    await ada.sendTest();

    await vi.waitFor(() => expect(expo.received).not.toEqual([]));
    expect(expo.received.map(({ to }) => to)).toEqual([latestToken]);
  });

  it.each([
    {
      problem: "refuses it",
      createExpo: (token: string) => createExpoStandIn({ refusedTokens: [token] }),
    },
    {
      problem: "is not available",
      createExpo: () => ({ fetch: async () => new Response(null, { status: 503 }) }),
    },
  ])(
    "leaves a note without the push token in the log when Expo $problem",
    async ({ createExpo }) => {
      const log = vi.spyOn(console, "error").mockImplementation(() => {});
      const token = createToken();
      const ada = await start(createExpo(token)).signIn(await createUser(database.db));
      await ada.register(token);

      expect((await ada.sendTest()).status).toBe(202);

      await vi.waitFor(() => expect(log).toHaveBeenCalled());
      expect(log.mock.calls.flat().map(String).join("\n")).not.toContain(token);
    },
  );
});

describe("registering a device", () => {
  it.each([
    { problem: "no push token", body: { language: "en" } },
    { problem: "a push token of another service", body: { pushToken: "abc", language: "en" } },
    {
      problem: "a language the app does not speak",
      body: { pushToken: "ExponentPushToken[abc]", language: "fr" },
    },
  ])("is refused with $problem", async ({ body }) => {
    const ada = await start().signIn(await createUser(database.db));

    expect((await ada.send("PUT", "/api/devices/current", body)).status).toBe(400);
    expect((await ada.sendTest()).status).toBe(409);
  });
});
