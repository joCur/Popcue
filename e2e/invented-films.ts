import { inventFilm, tmdbFilms } from "@popcue/movies/fixtures";

const dayMs = 24 * 60 * 60 * 1000;

export const horror = 27;
const drama = 18;

export const upcomingFilms = 40;
// So many that the server answers for one day at a time, and too few to fill the screen with one day.
const filmsPerDay = 4;

// The first ones start first, and the last one is the most popular.
export const firstUpcomingFilm = 9200001;
export const lastUpcomingFilm = firstUpcomingFilm + upcomingFilms - 1;
export const recentFilm = 9200101;
const olderFilm = 9200102;

function startIn(days: number) {
  const day = new Date(Date.now() + days * dayMs).toISOString().slice(0, "YYYY-MM-DD".length);
  return [[day, 3] satisfies [string, 3]];
}

function inventStart(id: number, days: number, film: { genre?: number; popularity?: number } = {}) {
  // The other films have no release in Brazil, so a list for it holds the same films at any time.
  return inventFilm({ id, ...film, releases: { BR: startIn(days), US: startIn(days) } });
}

// The most popular film first. The films from the fixtures have fixed dates, and Discover needs some
// that are always to come.
export const filmsOnServer = [
  ...Array.from({ length: upcomingFilms }, (_, index) =>
    inventStart(firstUpcomingFilm + index, 2 + Math.floor(index / filmsPerDay), {
      genre: index % 5 === 0 ? horror : drama,
      // The third day is the first one with popular films, and two of its four films are.
      popularity: index / 2,
    }),
  ).reverse(),
  inventStart(recentFilm, -3),
  inventStart(olderFilm, -10),
  ...Object.values(tmdbFilms),
];
