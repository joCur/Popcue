import type { AppLanguage } from "@popcue/contracts";
import { calendarDay, daysBetween, type Reminder } from "@popcue/core";
import de from "./locales/de.json" with { type: "json" };
import en from "./locales/en.json" with { type: "json" };

const texts: Record<AppLanguage, typeof en.reminder> = { en: en.reminder, de: de.reminder };

// British English puts the day before the month, like most of the world.
const locales: Record<AppLanguage, string> = { en: "en-GB", de: "de-DE" };

// Writes for example "in 4 weeks", "in 26 days" or "tomorrow".
function writeTimeLeft(days: number, locale: string): string {
  return days % 7 === 0
    ? new Intl.RelativeTimeFormat(locale).format(days / 7, "week")
    : new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(days, "day");
}

// The year is only there where people would otherwise think of another one.
function writeDate(day: string, today: string, locale: string): string {
  const isThisYear = day.slice(0, 4) === today.slice(0, 4);
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "long",
    ...(!isThisYear && { year: "numeric" }),
    timeZone: "UTC",
  }).format(new Date(day));
}

// Returns the text of a reminder for the day it is sent, which can be later than the day it was due.
export function writeReminder(
  { kind, releaseDate }: Reminder,
  {
    language,
    timeZone,
    isFirstDate,
  }: {
    language: AppLanguage;
    timeZone: string;
    // Whether no date was known before this one.
    isFirstDate: boolean;
  },
  now: Date,
): string {
  const text = texts[language];
  const locale = locales[language];
  const today = calendarDay(now, timeZone);
  switch (kind) {
    case "lead_time":
      return text.leadTime.replace(
        "{{timeLeft}}",
        writeTimeLeft(daysBetween(today, releaseDate), locale),
      );
    case "release_day":
      return text.releaseDay;
    case "date_changed":
      return (isFirstDate ? text.dateKnown : text.dateChanged).replace(
        "{{date}}",
        writeDate(releaseDate, today, locale),
      );
  }
}
