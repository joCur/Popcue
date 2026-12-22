// Returns the day it is at an instant in a time zone, as YYYY-MM-DD.
export function calendarDay(instant: Date, timeZone: string): string {
  // Swedish writes dates in exactly this format.
  return new Intl.DateTimeFormat("sv-SE", { timeZone }).format(instant);
}
