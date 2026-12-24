import type { BrowsableFilm } from "@popcue/contracts";

export interface TimelineDay {
  // A calendar day as YYYY-MM-DD.
  day: string;
  // The saved ones first.
  large: BrowsableFilm[];
  folded: BrowsableFilm[];
}

// Divides the films of a day into those that are shown large, because they are popular or saved, and
// the others. Within both they keep their order.
function divide(films: BrowsableFilm[], savedIds: ReadonlySet<number>): Omit<TimelineDay, "day"> {
  const saved = films.filter(({ id }) => savedIds.has(id));
  const others = films.filter(({ id }) => !savedIds.has(id));
  return {
    large: [...saved, ...others.filter(({ isPopular }) => isPopular)],
    folded: others.filter(({ isPopular }) => !isPopular),
  };
}

// Puts films that are in the order of their release dates into days.
export function toDays(films: BrowsableFilm[], savedIds: ReadonlySet<number>): TimelineDay[] {
  const filmsByDay = new Map<string, BrowsableFilm[]>();
  for (const film of films) {
    if (film.releaseDate !== null) {
      filmsByDay.set(film.releaseDate, [...(filmsByDay.get(film.releaseDate) ?? []), film]);
    }
  }
  return Array.from(filmsByDay, ([day, onDay]) => ({ day, ...divide(onDay, savedIds) }));
}

// Returns a number of days in the unit in which people think of them: days for less than two weeks,
// weeks for less than twelve of them, then months and from two years on years.
export function inLargestUnit(days: number): {
  unit: "days" | "weeks" | "months" | "years";
  count: number;
} {
  if (days < 14) {
    return { unit: "days", count: days };
  }
  if (days < 84) {
    return { unit: "weeks", count: Math.round(days / 7) };
  }
  const months = Math.round(days / 30.44);
  return months < 24
    ? { unit: "months", count: months }
    : { unit: "years", count: Math.round(days / 365.25) };
}
