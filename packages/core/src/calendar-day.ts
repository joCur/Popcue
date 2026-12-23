// Returns the day it is at an instant in a time zone, as YYYY-MM-DD.
export function calendarDay(instant: Date, timeZone: string): string {
  // Swedish writes dates in exactly this format.
  return new Intl.DateTimeFormat("sv-SE", { timeZone }).format(instant);
}

// Returns the hour it is at an instant in a time zone, from 0 to 23.
export function hourOfDay(instant: Date, timeZone: string): number {
  const format = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hourCycle: "h23" });
  return Number(format.format(instant));
}

// Returns the calendar day a number of days later, or earlier for a negative one.
export function addDays(day: string, days: number): string {
  const date = new Date(day);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, "YYYY-MM-DD".length);
}
