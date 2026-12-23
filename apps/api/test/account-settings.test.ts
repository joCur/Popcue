import { settingsResponseSchema } from "@popcue/contracts";
import { eq, settings } from "@popcue/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestApp } from "./app.ts";
import { createTestDatabase } from "./database.ts";
import { createSession, createUser } from "./session.ts";

let database: Awaited<ReturnType<typeof createTestDatabase>>;

beforeAll(async () => {
  database = await createTestDatabase();
});

afterAll(async () => {
  await database.drop();
});

async function signIn(now?: () => Date) {
  const app = createTestApp({ db: database.db, ...(now && { now }) });
  const userId = await createUser(database.db);
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
  const cookie = await createSession(database.db, { userId, expiresAt });
  return {
    userId,
    readCountry: async () => {
      const response = await app.request("/api/settings", { headers: { cookie } });
      expect(response.status).toBe(200);
      return settingsResponseSchema.parse(await response.json()).country;
    },
    save: async (body: object) =>
      app.request("/api/settings", {
        method: "PATCH",
        headers: { "content-type": "application/json", cookie },
        body: JSON.stringify(body),
      }),
  };
}

describe("the country of a user", () => {
  it("is unknown until one is saved, and then the one saved last", async () => {
    const user = await signIn();
    expect(await user.readCountry()).toBeNull();

    expect((await user.save({ country: "AT" })).status).toBe(200);
    expect(await user.readCountry()).toBe("AT");

    await user.save({ country: "JP" });
    expect(await user.readCountry()).toBe("JP");
  });

  it("belongs to that user alone", async () => {
    const [ada, grace] = [await signIn(), await signIn()];

    await ada.save({ country: "AT" });
    expect(await grace.readCountry()).toBeNull();

    await grace.save({ country: "FR" });
    expect(await ada.readCountry()).toBe("AT");
  });

  it("is out of reach without a session", async () => {
    const app = createTestApp({ db: database.db });

    expect((await app.request("/api/settings")).status).toBe(401);
  });

  it.each([
    { problem: "is no country code", body: { country: "Austria" } },
    { problem: "is missing", body: {} },
  ])("stays as it was when the one to save $problem", async ({ body }) => {
    const user = await signIn();
    await user.save({ country: "AT" });

    expect((await user.save(body)).status).toBe(400);
    expect(await user.readCountry()).toBe("AT");
  });

  it("has changed only when another one was saved", async () => {
    let now = new Date("2027-01-10T12:00:00Z");
    const user = await signIn(() => now);
    const readChange = async () => {
      const [row] = await database.db
        .select({ countryChangedAt: settings.countryChangedAt })
        .from(settings)
        .where(eq(settings.userId, user.userId));
      return row?.countryChangedAt.toISOString();
    };
    await user.save({ country: "AT" });

    now = new Date("2027-01-11T12:00:00Z");
    await user.save({ country: "AT" });
    expect(await readChange()).toBe("2027-01-10T12:00:00.000Z");

    now = new Date("2027-01-12T12:00:00Z");
    await user.save({ country: "DE" });
    expect(await readChange()).toBe("2027-01-12T12:00:00.000Z");
  });
});
