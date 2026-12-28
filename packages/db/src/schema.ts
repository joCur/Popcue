import {
  type AppLanguage,
  initialLeadTime,
  type Poster,
  type Rating,
  type Release,
} from "@popcue/contracts";
import {
  boolean,
  date,
  foreignKey,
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
  // IANA name of the one on the device used last. Null until a device has reported one.
  timeZone: text("time_zone"),
  // The last day, where the user is, whose reminders are recorded.
  remindersRecordedOn: date("reminders_recorded_on"),
});

interface DateChange {
  // ISO 8601 instant.
  knownSince: string;
  // Whether no date was known before.
  isFirst: boolean;
}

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
  // By ISO 3166-1 country, the last time the date that counts there became known or changed. A country
  // is missing while its date is still the one the film was first stored with.
  dateChanges: jsonb("date_changes").$type<Record<string, DateChange>>().notNull().default({}),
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
    // Set for a film the user has seen, which is no longer on the watchlist.
    seenAt: timestamp("seen_at", { withTimezone: true }),
    // Null while the film counts for the year in which it was marked as seen.
    seenYear: integer("seen_year"),
    // Like the note, it stays when the film goes back to the watchlist.
    rating: integer("rating").$type<Rating>(),
    note: text("note"),
    // Set while the entry is removed but can still be restored with everything that belongs to it.
    removedAt: timestamp("removed_at", { withTimezone: true }),
  },
  (table) => [primaryKey({ columns: [table.userId, table.filmId] })],
);

// The reminders of a saved film. They go with its entry, so a film that is saved again starts anew.
export const notification = pgTable(
  "notification",
  {
    id: integer("id").generatedAlwaysAsIdentity().unique(),
    userId: text("user_id").notNull(),
    filmId: integer("film_id").notNull(),
    kind: text("kind", { enum: ["lead_time", "release_day", "date_changed"] }).notNull(),
    // ISO 3166-1.
    country: text("country").notNull(),
    releaseDate: date("release_date").notNull(),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.userId, table.filmId, table.kind, table.country, table.releaseDate],
    }),
    foreignKey({
      columns: [table.userId, table.filmId],
      foreignColumns: [watchlistEntry.userId, watchlistEntry.filmId],
    }).onDelete("cascade"),
  ],
);

// The way of a reminder to one phone. There is one for each phone that was registered when the reminder
// was recorded, so signing in again on a phone does not bring it a second time.
export const delivery = pgTable(
  "delivery",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    notificationId: integer("notification_id")
      .notNull()
      .references(() => notification.id, { onDelete: "cascade" }),
    sessionId: text("session_id")
      .notNull()
      .references(() => device.sessionId, { onDelete: "cascade" }),
    // "accepted" by Expo Push, "delivered" to Apple or Google according to its report, or "outdated"
    // before Expo Push accepted it.
    status: text("status", { enum: ["waiting", "accepted", "delivered", "outdated"] })
      .notNull()
      .default("waiting"),
    // Counts while it is waiting.
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).notNull(),
    // The next three are about the message that was accepted last. The phone can have another push
    // token by the time the report arrives.
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    ticketId: text("ticket_id"),
    pushToken: text("push_token"),
  },
  (table) => [
    uniqueIndex("delivery_notification_id_session_id_idx").on(
      table.notificationId,
      table.sessionId,
    ),
  ],
);
