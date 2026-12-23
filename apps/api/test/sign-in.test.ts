import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { saveTestUser } from "../src/test-user.ts";
import { createTestApp } from "./app.ts";
import { createTestDatabase } from "./database.ts";
import { createSession, createUser, sessionCookie } from "./session.ts";

const dayMs = 24 * 60 * 60 * 1000;
const testUser = { email: "test@example.com", password: "correct horse battery" };

let database: Awaited<ReturnType<typeof createTestDatabase>>;

beforeAll(async () => {
  database = await createTestDatabase();
  await saveTestUser(database.db, { password: testUser.password, now: new Date() });
});

afterEach(() => {
  vi.useRealTimers();
});

afterAll(async () => {
  await database.drop();
});

type App = ReturnType<typeof createTestApp>;

function post(app: App, path: string, body: object, cookie = ""): Promise<Response> {
  return Promise.resolve(
    app.request(path, {
      method: "POST",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify(body),
    }),
  );
}

function receivedCookie(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
}

// This route does not exist yet, so a request that gets past the check finds nothing.
async function isLetIn(app: App, cookie: string): Promise<boolean> {
  const { status } = await app.request("/api/watchlist", { headers: { cookie } });
  expect([401, 404]).toContain(status);
  return status !== 401;
}

describe("a personal route", () => {
  it("lets a signed-in user in", async () => {
    const app = createTestApp({ db: database.db });
    const userId = await createUser(database.db);
    const expiresAt = new Date(Date.now() + dayMs);

    expect(await isLetIn(app, await createSession(database.db, { userId, expiresAt }))).toBe(true);
  });

  it.each([
    { problem: "no session", createCookie: async () => "" },
    {
      problem: "a session that does not exist",
      createCookie: () => sessionCookie(randomUUID(), "a-secret-only-for-tests-with-32-characters"),
    },
    {
      problem: "an expired session",
      createCookie: async () =>
        createSession(database.db, {
          userId: await createUser(database.db),
          expiresAt: new Date(Date.now() - 1000),
        }),
    },
    {
      problem: "a session signed with another secret",
      createCookie: async () => {
        const cookie = await createSession(database.db, {
          userId: await createUser(database.db),
          expiresAt: new Date(Date.now() + dayMs),
        });
        const token = decodeURIComponent(cookie.split("=")[1] ?? "").split(".")[0] ?? "";
        return sessionCookie(token, "another-secret-with-at-least-32-characters");
      },
    },
  ])("refuses a request with $problem", async ({ createCookie }) => {
    const app = createTestApp({ db: database.db });

    expect(await isLetIn(app, await createCookie())).toBe(false);
  });

  it("refuses the session of a user who signed out", async () => {
    const app = createTestApp({ db: database.db });
    const cookie = await createSession(database.db, {
      userId: await createUser(database.db),
      expiresAt: new Date(Date.now() + dayMs),
    });

    const response = await post(app, "/api/auth/sign-out", {}, cookie);

    expect(response.status).toBe(200);
    expect(await isLetIn(app, cookie)).toBe(false);
  });
});

describe("a session", () => {
  it("still works when the app was not opened for eleven months", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-01-10T12:00:00Z") });
    const app = createTestApp({ db: database.db, auth: { developmentSignIn: true } });
    const cookie = receivedCookie(await post(app, "/api/auth/sign-in/email", testUser));

    vi.setSystemTime(new Date("2026-12-10T12:00:00Z"));

    expect(await isLetIn(app, cookie)).toBe(true);
  });
});

describe("signing in with email and password", () => {
  const newUser = { email: "ada@example.com", password: "a password of her own", name: "Ada" };

  it("works for the test user while the development sign-in is on", async () => {
    const app = createTestApp({ db: database.db, auth: { developmentSignIn: true } });

    const response = await post(app, "/api/auth/sign-in/email", testUser);

    expect(response.status).toBe(200);
    expect(await isLetIn(app, receivedCookie(response))).toBe(true);
  });

  it.each([
    {
      attempt: "the test user while the development sign-in is off",
      auth: {},
      path: "/api/auth/sign-in/email",
      body: testUser,
    },
    {
      attempt: "a new user while the development sign-in is off",
      auth: {},
      path: "/api/auth/sign-up/email",
      body: newUser,
    },
    {
      attempt: "a new user while the development sign-in is on",
      auth: { developmentSignIn: true },
      path: "/api/auth/sign-up/email",
      body: newUser,
    },
    {
      attempt: "the test user with a wrong password",
      auth: { developmentSignIn: true },
      path: "/api/auth/sign-in/email",
      body: { ...testUser, password: "wrong password" },
    },
  ])("is refused for $attempt", async ({ auth, path, body }) => {
    const app = createTestApp({ db: database.db, auth });

    const response = await post(app, path, body);

    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(response.status).toBeLessThan(500);
    expect(await isLetIn(app, receivedCookie(response))).toBe(false);
  });
});

describe("GET /api/sign-in-methods", () => {
  const apple = {
    bundleId: "app.example",
    redeemAuthorizationCode: async () => ({ idToken: "", refreshToken: "" }),
    revokeAccess: async () => {},
  };
  const google = { clientId: "id", clientSecret: "secret" };

  it.each([
    { auth: {}, methods: { apple: false, google: false, development: false } },
    { auth: { apple }, methods: { apple: true, google: false, development: false } },
    { auth: { google }, methods: { apple: false, google: true, development: false } },
    {
      auth: { developmentSignIn: true },
      methods: { apple: false, google: false, development: true },
    },
  ])("names what the server is set up for: $methods", async ({ auth, methods }) => {
    const app = createTestApp({ db: database.db, auth });

    const response = await app.request("/api/sign-in-methods");

    expect(await response.json()).toEqual(methods);
  });
});
