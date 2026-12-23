import type { BrowsableFilm } from "@popcue/contracts";

const dayMs = 24 * 60 * 60 * 1000;

export interface TimelineDay {
  // A calendar day as YYYY-MM-DD, like the start of a week.
  day: string;
  // The saved ones first.
  large: BrowsableFilm[];
  folded: BrowsableFilm[];
}

export interface TimelineWeek {
  start: string;
  days: TimelineDay[];
}

// Returns the first day of the week that a calendar day is in, or of a later week. Weekdays count from 1
// for Sunday, as the device counts them.
export function startOfWeek(day: string, firstWeekday: number, weeksLater = 0): string {
  const time = Date.parse(day);
  const daysSinceStart = (new Date(time).getUTCDay() + 8 - firstWeekday) % 7;
  return new Date(time + (7 * weeksLater - daysSinceStart) * dayMs).toISOString().slice(0, 10);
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

// Puts films that are in the order of their release dates into weeks and days.
export function toWeeks(
  films: BrowsableFilm[],
  savedIds: ReadonlySet<number>,
  firstWeekday: number,
): TimelineWeek[] {
  const filmsByDay = new Map<string, BrowsableFilm[]>();
  for (const film of films) {
    if (film.releaseDate !== null) {
      filmsByDay.set(film.releaseDate, [...(filmsByDay.get(film.releaseDate) ?? []), film]);
    }
  }

  const daysByWeek = new Map<string, TimelineDay[]>();
  for (const [day, onDay] of filmsByDay) {
    const start = startOfWeek(day, firstWeekday);
    daysByWeek.set(start, [...(daysByWeek.get(start) ?? []), { day, ...divide(onDay, savedIds) }]);
  }
  return Array.from(daysByWeek, ([start, days]) => ({ start, days }));
}
