import { type Database, film, watchlistEntry } from "@popcue/db";

const dayMs = 24 * 60 * 60 * 1000;

// The days until the release of each film by country.
export type DaysByFilm = Record<number, Record<string, number>>;

// Returns a calendar day where the user is.
function dayFromToday(days: number, timeZone: string): string {
  const instant = new Date(Date.now() + days * dayMs);
  return new Intl.DateTimeFormat("sv-SE", { timeZone }).format(instant);
}

// Saves films that nobody else has.
export async function saveFilmsFor(
  db: Database,
  userId: string,
  films: DaysByFilm,
  timeZone: string,
) {
  for (const [id, daysByCountry] of Object.entries(films)) {
    const filmId = Number(id);
    const stored = {
      titles: { en: `Film ${id}` },
      releases: Object.fromEntries(
        Object.entries(daysByCountry).map(([country, days]) => [
          country,
          [{ type: "theatrical" as const, date: dayFromToday(days, timeZone) }],
        ]),
      ),
      updatedAt: new Date(),
    };
    // An earlier run in the same database leaves the film with the days of back then.
    await db
      .insert(film)
      .values({ id: filmId, ...stored })
      .onConflictDoUpdate({ target: film.id, set: stored });
    await db.insert(watchlistEntry).values({ userId, filmId, savedAt: new Date() });
  }
}
