import type { Database } from "@popcue/db";
import { createTmdbSource, type FilmSource, withFilmCache } from "@popcue/movies";
import { createTmdbStandIn, tmdbToken } from "@popcue/movies/fixtures";
import { createExpoPush } from "@popcue/push";
import { createApp } from "../src/app.ts";
import type { AuthSettings } from "../src/auth.ts";
import { createExpoStandIn } from "./expo-stand-in.ts";

export const authSettings: AuthSettings = {
  publicUrl: "http://localhost:3000",
  secret: "a-secret-only-for-tests-with-32-characters",
  apple: null,
  google: null,
  developmentSignIn: false,
};

export function createTestApp({
  db,
  now = () => new Date(),
  auth,
  films = createTmdbSource({ token: tmdbToken, fetch: createTmdbStandIn().fetch }),
  expo = createExpoStandIn(),
}: {
  db: Database;
  now?: () => Date;
  auth?: Partial<AuthSettings>;
  films?: FilmSource;
  expo?: Pick<ReturnType<typeof createExpoStandIn>, "fetch">;
}) {
  return createApp({
    db,
    now,
    wait: async () => {},
    auth: { ...authSettings, ...auth },
    films: withFilmCache(films, now),
    push: createExpoPush({ fetch: expo.fetch }),
  });
}
