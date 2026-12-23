import { type AppLanguage, initialLeadTime, type Poster, type Release } from "@popcue/contracts";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

// Better Auth reads and writes the next four tables. Their keys are its field names, so it needs no
// mapping.

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("session_user_id_idx").on(table.userId)],
);

// One row per way a user signs in, so a user with Apple and Google has two.
export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    providerId: text("provider_id").notNull(),
    accountId: text("account_id").notNull(),
    accessToken: text("access_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshToken: text("refresh_token"),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    idToken: text("id_token"),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("account_user_id_idx").on(table.userId),
    uniqueIndex("account_provider_id_account_id_idx").on(table.providerId, table.accountId),
  ],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

// The phones that get notifications. Each belongs to the session of the app on it, and with that to
// its user, so signing out always removes it.
export const device = pgTable("device", {
  sessionId: text("session_id")
    .primaryKey()
    .references(() => session.id, { onDelete: "cascade" }),
  pushToken: text("push_token").notNull().unique(),
  language: text("language").$type<AppLanguage>().notNull(),
});

// A user has no row until one of their devices has saved a setting.
export const settings = pgTable("settings", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  // ISO 3166-1, such as "DE". Null until a device has saved one.
  country: text("country"),
  countryChangedAt: timestamp("country_changed_at", { withTimezone: true }),
  // Applies to every film without a lead time of its own.
  leadTimeDays: integer("lead_time_days").notNull().default(initialLeadTime),
});

// Films that somebody saved, so that watchlists do not depend on TMDB. Shared by all users.
export const film = pgTable("film", {
  // TMDB's number.
  id: integer("id").primaryKey(),
  // By ISO 639-1 language.
  titles: jsonb("titles").$type<{ en: string; [language: string]: string }>().notNull(),
  // By ISO 3166-1 country, for every country with a release of any type.
  releases: jsonb("releases").$type<Record<string, Release[]>>().notNull(),
  poster: jsonb("poster").$type<Poster>(),
  // By ISO 3166-1 country, when a film whose dates there had all passed got a later one, as an ISO
  // 8601 instant. Watchlists that held the film before keep it among those that are out.
  returnKnownSince: jsonb("return_known_since")
    .$type<Record<string, string>>()
    .notNull()
    .default({}),
  // When the film was last read from TMDB, whose terms allow keeping its data for six months.
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
});

export const watchlistEntry = pgTable(
  "watchlist_entry",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    filmId: integer("film_id")
      .notNull()
      .references(() => film.id),
    savedAt: timestamp("saved_at", { withTimezone: true }).notNull(),
    // Null while the film follows the lead time in the settings.
    leadTimeDays: integer("lead_time_days"),
    // Set while the entry is removed but can still be restored with everything that belongs to it.
    removedAt: timestamp("removed_at", { withTimezone: true }),
  },
  (table) => [primaryKey({ columns: [table.userId, table.filmId] })],
);
