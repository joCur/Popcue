import type { Film, FilmSource } from "./film-source.ts";

const maxAgeMs = 60 * 60 * 1000;
const maxFilms = 500;

interface Request {
  film: Promise<Film | undefined>;
  startedAt: number;
}

// Keeps the request instead of its result, so that people who open the same film at the same moment
// share one. The films are the same for everyone, and so is the cache.
export function withFilmCache(source: FilmSource, now: () => Date): FilmSource {
  const requests = new Map<number, Request>();

  return {
    fetchFilm(id) {
      const startedAt = now().getTime();
      const known = requests.get(id);
      if (known && startedAt - known.startedAt < maxAgeMs) {
        return known.film;
      }

      const request = { film: source.fetchFilm(id), startedAt };
      requests.delete(id);
      requests.set(id, request);
      // A map keeps the order of insertion, so its first key is the film requested longest ago.
      const [oldest] = requests.keys();
      if (requests.size > maxFilms && oldest !== undefined) {
        requests.delete(oldest);
      }
      // The caller handles the error. Here it only means that the next request asks again.
      request.film.catch(() => {
        if (requests.get(id) === request) {
          requests.delete(id);
        }
      });
      return request.film;
    },
  };
}
