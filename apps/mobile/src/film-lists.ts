import {
  type FilmListResponse,
  filmListResponseSchema,
  type Genre,
  genresResponseSchema,
} from "@popcue/contracts";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { api, readJson, requestTimeoutMs } from "./api.ts";
import { type FilmRequest, useFilmRequest } from "./film.ts";

// In the order in which Discover shows them.
export const filmListNames = ["anticipated", "recent", "trending"] as const;

export type FilmListName = (typeof filmListNames)[number];

// The upcoming films are those of the timeline.
type AnyListName = FilmListName | "upcoming";

interface PageRequest extends FilmRequest {
  // TMDB's number, for the films of one genre only.
  genre?: string;
  // Null for the first page.
  cursor: string | null;
}

// Whoever browses is waiting and can try again right away.
const loadOnce = {
  retry: (_: number, error: Error) => {
    console.error("Loading films to browse failed", error);
    return false;
  },
  networkMode: "always",
} as const;

const withTimeout = () => ({ init: { signal: AbortSignal.timeout(requestTimeoutMs) } });

// Only the trending films are the same everywhere.
function isAvailable(name: AnyListName, country: FilmRequest["country"]): boolean {
  return Boolean(country) || (country === null && name === "trending");
}

function requestPage(name: AnyListName, { country, cursor, ...request }: PageRequest) {
  const query = cursor === null ? request : { ...request, cursor };
  if (country) {
    return api.films[name].$get({ query: { ...query, country } }, withTimeout());
  }
  if (name !== "trending") {
    throw new Error(`The list ${name} depends on the country`);
  }
  return api.films.trending.$get({ query }, withTimeout());
}

// The films of a list as far as it is loaded.
export function useFilmList(name: AnyListName, filter: { genre?: string } = {}) {
  const request = { ...useFilmRequest(), ...filter };

  const { data, isLoading, isError, isFetchNextPageError, isFetchingNextPage, ...query } =
    useInfiniteQuery({
      queryKey: ["film-list", name, request],
      queryFn: async ({ pageParam: cursor }): Promise<FilmListResponse> => {
        const response = await requestPage(name, { ...request, cursor });
        return filmListResponseSchema.parse(await readJson(response));
      },
      initialPageParam: null as string | null,
      getNextPageParam: ({ next }) => next,
      select: ({ pages }) => {
        // The order can change between two answers, which then have a film in common.
        const known = new Set<number>();
        return pages.map(({ films }) => films.filter(({ id }) => !known.has(id) && known.add(id)));
      },
      enabled: isAvailable(name, request.country),
      ...loadOnce,
    });

  return {
    // One entry per answer of the server.
    pages: data,
    isLoading,
    // Films that are on the screen stay there when only refreshing them failed.
    isFailed: data ? isFetchNextPageError : isError,
    hasMore: query.hasNextPage,
    // Does nothing after a failure, because the end of the list would ask for more over and over.
    loadMore: () => {
      if (query.hasNextPage && !isFetchingNextPage && !isFetchNextPageError) {
        query.fetchNextPage();
      }
    },
    retry: () => (data ? query.fetchNextPage() : query.refetch()),
  };
}

// The genres with enough upcoming films to browse.
export function useGenres() {
  const { country, ...request } = useFilmRequest();

  return useQuery({
    queryKey: ["film-genres", country, request],
    queryFn: async (): Promise<Genre[]> => {
      const response = await api.films.genres.$get(
        { query: { ...request, country: country ?? "" } },
        withTimeout(),
      );
      return genresResponseSchema.parse(await readJson(response)).genres;
    },
    enabled: Boolean(country),
    ...loadOnce,
  });
}
