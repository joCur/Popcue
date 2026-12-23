import type { Release } from "@popcue/contracts";

// Returns the days that count as a start in cinemas in one country, the earliest first.
function countingDates(releases: readonly Release[]): string[] {
  const theatrical = releases.filter(({ type }) => type === "theatrical");
  // Films often return to a few cinemas after their regular release, so a limited date counts only
  // where there is no regular one, even if that one has passed.
  const counting =
    theatrical.length > 0 ? theatrical : releases.filter(({ type }) => type === "limited");
  return counting.map(({ date }) => date).toSorted();
}

// Returns the day a film starts in cinemas, given its releases in one country, or null when none of
// them is in cinemas. `today` is the calendar day of the person who asks.
export function findReleaseDate(releases: readonly Release[], today: string): string | null {
  const dates = countingDates(releases);
  return dates.find((date) => date >= today) ?? dates.at(-1) ?? null;
}

// Returns the last day until today on which a film started in cinemas, given its releases in one country.
// Where it has not started yet, this is the next day on which it does, or null when none is known.
export function findLatestStart(releases: readonly Release[], today: string): string | null {
  const dates = countingDates(releases);
  return dates.findLast((date) => date <= today) ?? dates[0] ?? null;
}

// Returns the day a film on a watchlist started in cinemas, given its releases in one country, or
// null while its user is still waiting for it. A film that has started stays so when it returns to
// cinemas later. But whoever saved it when its return was already known is waiting for exactly that.
export function findPastStart(
  releases: readonly Release[],
  {
    today,
    savedOn,
    hadStarted,
  }: {
    // Calendar days of the user.
    today: string;
    savedOn: string;
    // Whether all its dates had passed at some time since it was saved.
    hadStarted: boolean;
  },
): string | null {
  const dates = countingDates(releases);
  const lastStart = dates.findLast((date) => date < today);
  if (lastStart === undefined) {
    return null;
  }
  const returns = dates.some((date) => date >= today);
  return !returns || hadStarted || lastStart >= savedOn ? lastStart : null;
}
