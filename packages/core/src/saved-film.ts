import type { Release } from "@popcue/contracts";
import { calendarDay } from "./calendar-day.ts";
import { findPastStart } from "./release-date.ts";

// The release dates of a film as the server keeps them, all by ISO 3166-1 country.
export interface StoredReleases {
  releases: Record<string, Release[]>;
  // When a film whose dates in a country had all passed got a later one there, as an ISO 8601 instant.
  returnKnownSince: Record<string, string>;
}

// Returns the instant from which a film counts as saved. After a change of country, every film counts
// as if it had just been saved.
export function countsAsSavedSince(savedAt: Date, countryChangedAt: Date | null): Date {
  return countryChangedAt && countryChangedAt > savedAt ? countryChangedAt : savedAt;
}

// Returns the day a film started for a user, or null while they are waiting for it.
export function findStart(
  { releases, returnKnownSince }: StoredReleases,
  { country, timeZone, since }: { country: string; timeZone: string; since: Date },
  time: Date,
): string | null {
  const returnKnown = returnKnownSince[country];
  return findPastStart(releases[country] ?? [], {
    today: calendarDay(time, timeZone),
    savedOn: calendarDay(since, timeZone),
    hadStarted: returnKnown !== undefined && since < new Date(returnKnown),
  });
}
