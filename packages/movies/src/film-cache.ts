import type { FilmSource } from "./film-source.ts";

const maxAgeMs = 60 * 60 * 1000;
const maxFilms = 500;
const maxCountryLists = 20;

// Keeps the request instead of its result, so that people who ask for the same at the same moment
// share one.
function cacheRequests<Key, Result>(
  request: (key: Key) => Promise<Result>,
  { maxEntries, now }: { maxEntries: number; now: () => Date },
): (key: Key) => Promise<Result> {
  const requests = new Map<Key, { result: Promise<Result>; startedAt: number }>();

  return (key) => {
    const startedAt = now().getTime();
    const known = requests.get(key);
    if (known && startedAt - known.startedAt < maxAgeMs) {
      return known.result;
    }

    const started = { result: request(key), startedAt };
    requests.delete(key);
    requests.set(key, started);
    // A map keeps the order of insertion, so its first key is the one requested longest ago.
    const [oldest] = requests.keys();
    if (requests.size > maxEntries && oldest !== undefined) {
      requests.delete(oldest);
    }
    // The caller handles the error. Here it only means that the next request asks again.
    started.result.catch(() => {
      if (requests.get(key) === started) {
        requests.delete(key);
      }
    });
    return started.result;
  };
}

// The films and countries are the same for everyone, and so is the cache.
export function withFilmCache(source: FilmSource, now: () => Date): FilmSource {
  return {
    fetchFilm: cacheRequests((id) => source.fetchFilm(id), { maxEntries: maxFilms, now }),
    fetchCountries: cacheRequests((language) => source.fetchCountries(language), {
      maxEntries: maxCountryLists,
      now,
    }),
  };
}
