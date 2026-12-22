import type { Release } from "@popcue/contracts";

// Returns the day a film starts in cinemas, given its releases in one country, or null when none of
// them is in cinemas. `today` is the calendar day of the person who asks.
export function findReleaseDate(releases: readonly Release[], today: string): string | null {
  const theatrical = releases.filter(({ type }) => type === "theatrical");
  // Films often return to a few cinemas after their regular release, so a limited date counts only
  // where there is no regular one, even if that one has passed.
  const counting =
    theatrical.length > 0 ? theatrical : releases.filter(({ type }) => type === "limited");
  const dates = counting.map(({ date }) => date).toSorted();
  return dates.find((date) => date >= today) ?? dates.at(-1) ?? null;
}
