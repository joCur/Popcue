import type { HealthResponse, SignInMethods } from "@popcue/contracts";
import { type Database, pingDatabase } from "@popcue/db";
import { type FilmSource, withFilmCache } from "@popcue/movies";
import type { PushSender } from "@popcue/push";
import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import manifest from "../package.json" with { type: "json" };
import { type AuthSettings, createAuth } from "./auth.ts";
import { createCountryRoutes } from "./countries.ts";
import { createDeviceRoutes } from "./devices.ts";
import { createFilmListRoutes } from "./film-lists.ts";
import { createFilmRoutes } from "./films.ts";
import type { SessionVariables } from "./session.ts";
import { createSettingsRoutes } from "./settings.ts";
import { createWatchlistRoutes } from "./watchlist.ts";

const { version } = manifest;

export function createApp({
  db,
  now,
  wait,
  auth: authSettings,
  films,
  push,
}: {
  db: Database;
  // The only source of the current time, so that tests decide what time it is.
  now: () => Date;
  // The only way to let time pass, so that tests do not have to wait.
  wait: (milliseconds: number) => Promise<void>;
  auth: AuthSettings;
  films: FilmSource;
  push: PushSender;
}) {
  const auth = createAuth(db, authSettings);
  const cachedFilms = withFilmCache(films, now);

  return (
    new Hono()
      .basePath("/api")
      .get("/health", async (c) => {
        const time = now().toISOString();
        try {
          await pingDatabase(db);
        } catch (error) {
          console.error("The database is not reachable", error);
          return c.json({ status: "unavailable", time, version } satisfies HealthResponse, 503);
        }
        return c.json({ status: "ok", time, version } satisfies HealthResponse, 200);
      })
      .get("/sign-in-methods", (c) =>
        c.json({
          apple: authSettings.apple !== null,
          google: authSettings.google !== null,
          development: authSettings.developmentSignIn,
        } satisfies SignInMethods),
      )
      .on(["GET", "POST"], "/auth/*", (c) => auth.handler(c.req.raw))
      // Before the films, whose pages have an address of the same form.
      .route("/films", createFilmListRoutes(cachedFilms, now))
      .route("/films", createFilmRoutes(cachedFilms, now))
      .route("/countries", createCountryRoutes(cachedFilms))
      // Every route from here on is personal. A public one has to be registered above.
      .use(
        createMiddleware<{ Variables: SessionVariables }>(async (c, next) => {
          const session = await auth.api.getSession({
            headers: c.req.raw.headers,
            // An extended session needs a cookie that lasts as long, and only Better Auth's own route
            // sends one.
            query: { disableRefresh: true },
          });
          if (!session) {
            return c.body(null, 401);
          }
          c.set("userId", session.user.id);
          c.set("sessionId", session.session.id);
          return next();
        }),
      )
      .route("/settings", createSettingsRoutes(db, now))
      .route("/watchlist", createWatchlistRoutes(db, cachedFilms, now))
      .route("/devices", createDeviceRoutes(db, push, wait))
  );
}

export type AppType = ReturnType<typeof createApp>;
