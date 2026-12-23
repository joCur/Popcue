import { randomUUID } from "node:crypto";
import {
  account,
  delivery,
  device,
  eq,
  notification,
  session,
  settings,
  user,
  watchlistEntry,
} from "@popcue/db";
import { tmdbFilms } from "@popcue/movies/fixtures";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { AppleSettings } from "../src/auth.ts";
import { createTestApp } from "./app.ts";
import { createTestDatabase } from "./database.ts";
import { createSession, createUser } from "./session.ts";

const dayMs = 24 * 60 * 60 * 1000;

let database: Awaited<ReturnType<typeof createTestDatabase>>;

beforeAll(async () => {
  database = await createTestDatabase();
});

afterEach(() => {
  vi.useRealTimers();
});

afterAll(async () => {
  await database.drop();
});

// Takes the place of Apple, which revokes the access behind the refresh tokens it knows.
function createApple(knownTokens: string[]) {
  const revokedTokens: string[] = [];
  const settings: AppleSettings = {
    bundleId: "app.example",
    redeemAuthorizationCode: async () => {
      throw new Error("Nobody signs in here");
    },
    revokeAccess: async (refreshToken) => {
      if (!knownTokens.includes(refreshToken)) {
        throw new Error("Apple is not available");
      }
      revokedTokens.push(refreshToken);
    },
  };
  return { settings, revokedTokens };
}

async function signIn({
  provider = "google",
  refreshToken = null,
  apple = null,
}: {
  provider?: "apple" | "google";
  refreshToken?: string | null;
  apple?: AppleSettings | null;
} = {}) {
  const { db } = database;
  const app = createTestApp({ db, auth: { apple } });
  const userId = await createUser(db);
  const now = new Date();
  await db.insert(account).values({
    id: randomUUID(),
    userId,
    providerId: provider,
    accountId: userId,
    refreshToken,
    createdAt: now,
    updatedAt: now,
  });
  const expiresAt = new Date(Date.now() + 365 * dayMs);
  const cookies = [
    await createSession(db, { userId, expiresAt }),
    await createSession(db, { userId, expiresAt }),
  ] as const;
  const send = async (cookie: string, method: string, path: string, body: object) =>
    app.request(path, {
      method,
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify(body),
    });
  await send(cookies[0], "PATCH", "/api/settings", { country: "AT" });
  await send(cookies[0], "PUT", `/api/watchlist/${tmdbFilms.english.id}`, {});
  await send(cookies[0], "PUT", "/api/devices/current", {
    pushToken: `ExponentPushToken[${userId}]`,
    language: "en",
  });
  const reminders = await db
    .insert(notification)
    .values({
      userId,
      filmId: tmdbFilms.english.id,
      kind: "release_day",
      country: "AT",
      releaseDate: "2027-02-04",
      recordedAt: now,
    })
    .returning();
  const devices = await db
    .select()
    .from(device)
    .where(eq(device.pushToken, `ExponentPushToken[${userId}]`));
  await db.insert(delivery).values(
    reminders.flatMap(({ id }) =>
      devices.map(({ sessionId, pushToken }) => ({
        notificationId: id,
        sessionId,
        pushToken,
        nextAttemptAt: now,
      })),
    ),
  );

  return {
    deleteAccount: () => send(cookies[0], "POST", "/api/auth/delete-user", {}),
    isSignedIn: () =>
      Promise.all(
        cookies.map(
          async (cookie) =>
            (await app.request("/api/settings", { headers: { cookie } })).status === 200,
        ),
      ),
    readData: async () => ({
      users: await db.select().from(user).where(eq(user.id, userId)),
      accounts: await db.select().from(account).where(eq(account.userId, userId)),
      sessions: await db.select().from(session).where(eq(session.userId, userId)),
      settings: await db.select().from(settings).where(eq(settings.userId, userId)),
      watchlist: await db.select().from(watchlistEntry).where(eq(watchlistEntry.userId, userId)),
      devices: await db
        .select()
        .from(device)
        .where(eq(device.pushToken, `ExponentPushToken[${userId}]`)),
      notifications: await db.select().from(notification).where(eq(notification.userId, userId)),
      deliveries: await db
        .select()
        .from(delivery)
        .where(eq(delivery.pushToken, `ExponentPushToken[${userId}]`)),
    }),
  };
}

describe("deleting an account", () => {
  it("removes everything about the user and signs them out on all devices", async () => {
    const ada = await signIn();

    expect((await ada.deleteAccount()).status).toBe(200);

    expect(await ada.readData()).toEqual({
      users: [],
      accounts: [],
      sessions: [],
      settings: [],
      watchlist: [],
      devices: [],
      notifications: [],
      deliveries: [],
    });
    expect(await ada.isSignedIn()).toEqual([false, false]);
  });

  it("leaves the data of other users as it was", async () => {
    const [ada, grace] = [await signIn(), await signIn()];
    const before = await grace.readData();

    await ada.deleteAccount();

    expect(before.settings).toHaveLength(1);
    expect(before.watchlist).toHaveLength(1);
    expect(before.devices).toHaveLength(1);
    expect(before.notifications).toHaveLength(1);
    expect(before.deliveries).toHaveLength(1);
    expect(await grace.readData()).toEqual(before);
    expect(await grace.isSignedIn()).toEqual([true, true]);
  });

  it("works months after signing in", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-01-10T12:00:00Z") });
    const ada = await signIn();
    vi.setSystemTime(new Date("2026-12-10T12:00:00Z"));

    expect((await ada.deleteAccount()).status).toBe(200);
    expect((await ada.readData()).users).toEqual([]);
  });

  it("revokes the access to the Apple account of that user", async () => {
    const apple = createApple(["token-of-ada", "token-of-grace"]);
    const ada = await signIn({
      provider: "apple",
      refreshToken: "token-of-ada",
      apple: apple.settings,
    });
    await signIn({ provider: "apple", refreshToken: "token-of-grace", apple: apple.settings });

    expect((await ada.deleteAccount()).status).toBe(200);

    expect(apple.revokedTokens).toEqual(["token-of-ada"]);
    expect((await ada.readData()).users).toEqual([]);
  });

  it.each([
    { problem: "Apple does not revoke the access", refreshToken: "token", apple: createApple([]) },
    { problem: "the server is not set up for Apple", refreshToken: "token", apple: null },
    { problem: "the refresh token is missing", refreshToken: null, apple: createApple(["token"]) },
  ])("fails and changes nothing when $problem", async ({ refreshToken, apple }) => {
    const ada = await signIn({
      provider: "apple",
      refreshToken,
      apple: apple?.settings ?? null,
    });
    const before = await ada.readData();

    expect((await ada.deleteAccount()).status).toBe(500);

    expect(await ada.readData()).toEqual(before);
    expect(await ada.isSignedIn()).toEqual([true, true]);
  });
});
