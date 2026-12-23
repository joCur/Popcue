import { addDays, calendarDay, startOfDay } from "./calendar-day.ts";
import { findReleaseDate } from "./release-date.ts";
import { countsAsSavedSince, findStart, type StoredReleases } from "./saved-film.ts";

// "date_changed" also stands for a date that becomes known for the first time.
export type ReminderKind = "lead_time" | "release_day" | "date_changed";

// The same combination of these three comes at most once for a saved film.
export interface Reminder {
  kind: ReminderKind;
  country: string;
  // Calendar day as YYYY-MM-DD.
  releaseDate: string;
}

export interface RecordedReminder extends Reminder {
  recordedAt: Date;
}

export interface SavedFilm extends StoredReleases {
  // By ISO 3166-1 country, when the date that counts there became known or changed, as an ISO 8601
  // instant. A country is missing while its date is still the one the film was first stored with.
  dateKnownSince: Record<string, string>;
  savedAt: Date;
  // Null while the film follows the lead time of its user.
  leadTimeDays: number | null;
  recorded: readonly RecordedReminder[];
}

export interface FilmOwner {
  country: string;
  countryChangedAt: Date | null;
  timeZone: string;
  leadTimeDays: number;
}

// Returns the reminder that is due for a saved film, or null. Two are never due at once, because each
// of them tells the user the date.
export function findDueReminder(film: SavedFilm, owner: FilmOwner, now: Date): Reminder | null {
  const { country, timeZone } = owner;
  const today = calendarDay(now, timeZone);
  const since = countsAsSavedSince(film.savedAt, owner.countryChangedAt);
  const releaseDate = findReleaseDate(film.releases[country] ?? [], today);
  if (releaseDate === null || findStart(film, { country, timeZone, since }, now) !== null) {
    return null;
  }

  const findRecorded = (kind: ReminderKind) =>
    film.recorded.find(
      (reminder) =>
        reminder.kind === kind &&
        reminder.country === country &&
        reminder.releaseDate === releaseDate,
    );

  if (releaseDate === today) {
    return findRecorded("release_day") ? null : { kind: "release_day", country, releaseDate };
  }

  const dateKnownSince = film.dateKnownSince[country];
  const announcement = findRecorded("date_changed");
  if (!announcement && dateKnownSince !== undefined && since < new Date(dateKnownSince)) {
    return { kind: "date_changed", country, releaseDate };
  }

  // Whoever has only just learned the date, by saving the film or from a reminder, needs no other
  // reminder of it right away.
  const learnedAt =
    announcement && announcement.recordedAt > since ? announcement.recordedAt : since;
  const leadTimeStart = addDays(releaseDate, -(film.leadTimeDays ?? owner.leadTimeDays));
  return calendarDay(learnedAt, timeZone) < leadTimeStart &&
    leadTimeStart <= today &&
    !findRecorded("lead_time")
    ? { kind: "lead_time", country, releaseDate }
    : null;
}

// Returns the instant from which a reminder says something wrong, although its date has not changed.
export function findReminderEnd({ kind, releaseDate }: Reminder, timeZone: string): Date {
  return startOfDay(kind === "release_day" ? addDays(releaseDate, 1) : releaseDate, timeZone);
}

// Tells whether a reminder that was due earlier can still be sent.
export function isStillDue(
  reminder: Reminder,
  releases: StoredReleases["releases"],
  { country, timeZone }: Pick<FilmOwner, "country" | "timeZone">,
  now: Date,
): boolean {
  return (
    reminder.country === country &&
    findReleaseDate(releases[country] ?? [], calendarDay(now, timeZone)) === reminder.releaseDate &&
    now < findReminderEnd(reminder, timeZone)
  );
}
