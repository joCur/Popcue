import { calendarDay, findReleaseDate } from "@popcue/core";
import { eq, film, type Transaction } from "@popcue/db";
import type { Film } from "@popcue/movies";

type StoredFilm = typeof film.$inferSelect;

function toStoredFilm({ texts: { en, ...translations }, releases, poster }: Film) {
  return {
    titles: {
      ...Object.fromEntries(
        Object.entries(translations).map(([language, { title }]) => [language, title]),
      ),
      en: en.title,
    },
    releases,
    poster: poster && { url: poster.url, color: poster.color },
  };
}

// Returns what the dates alone do not tell, once `releases` replace the stored ones: by country since
// when the date that counts is known, and since when the return of the film to cinemas is.
function followDates(
  before: StoredFilm,
  releases: StoredFilm["releases"],
  time: Date,
): Pick<StoredFilm, "dateChanges" | "returnKnownSince"> {
  // The day can differ where a user is. That changes nothing, because a film is out for everyone who
  // had saved it by the day it started, whatever this says.
  const today = calendarDay(time, "UTC");
  const knownSince = time.toISOString();
  const dateChanges = { ...before.dateChanges };
  const returnKnownSince = { ...before.returnKnownSince };
  for (const [country, inCountry] of Object.entries(releases)) {
    const dateBefore = findReleaseDate(before.releases[country] ?? [], today);
    const dateAfter = findReleaseDate(inCountry, today);
    if (dateAfter === null || dateAfter === dateBefore) {
      continue;
    }
    dateChanges[country] = { knownSince, isFirst: dateBefore === null };
    if (dateBefore !== null && dateBefore < today && dateAfter >= today) {
      returnKnownSince[country] = knownSince;
    }
  }
  return { dateChanges, returnKnownSince };
}

// Stores a film as TMDB has it now, in place of what is stored about it.
export async function storeFilm(transaction: Transaction, found: Film, time: Date): Promise<void> {
  const stored = { ...toStoredFilm(found), updatedAt: time };
  const [before] = await transaction.select().from(film).where(eq(film.id, found.id)).for("update");
  await transaction
    .insert(film)
    .values({ id: found.id, ...stored })
    .onConflictDoUpdate({
      target: film.id,
      set: { ...stored, ...(before && followDates(before, stored.releases, time)) },
    });
}
