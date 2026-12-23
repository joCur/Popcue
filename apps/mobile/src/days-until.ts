const dayMs = 24 * 60 * 60 * 1000;

// Returns the number of days from today on this device to a calendar day, negative for a past one.
export function daysUntil(day: string): number {
  const now = new Date();
  // Counted between two midnights in UTC, because a local day can have 23 or 25 hours.
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return (Date.parse(day) - today) / dayMs;
}
