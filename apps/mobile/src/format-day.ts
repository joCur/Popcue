const dateFormats = {
  // Without the year, for a day next to the number of days left, which leaves no doubt.
  short: { weekday: "short", day: "numeric", month: "long" },
  withYear: { day: "numeric", month: "long", year: "numeric" },
  full: { weekday: "short", day: "numeric", month: "long", year: "numeric" },
  dayAndMonth: { day: "numeric", month: "long" },
  weekday: { weekday: "short" },
  dayOfMonth: { day: "numeric" },
} as const;

// Writes out a calendar day given as YYYY-MM-DD.
export function formatDay(day: string, language: string, format: keyof typeof dateFormats): string {
  // A calendar day must not move with the time zone of the device.
  const options = { ...dateFormats[format], timeZone: "UTC" };
  return new Intl.DateTimeFormat(language, options).format(new Date(day));
}
