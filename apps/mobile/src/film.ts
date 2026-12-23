import { type FilmResponse, filmResponseSchema, type ListedFilm } from "@popcue/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { api, readJson, requestTimeoutMs } from "./api.ts";
import { useCountry } from "./country.ts";
import { useEnglishTrailers } from "./english-trailers.ts";

export interface FilmRequest {
  language: string;
  // Null where neither the user nor the device names one, and undefined until it is loaded.
  country: string | null | undefined;
  timeZone: string;
}

// What the texts and dates of films depend on.
export function useFilmRequest(): FilmRequest {
  const { i18n } = useTranslation();
  const { data: applied } = useCountry();
  return {
    language: i18n.language,
    country: applied?.code,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  };
}

async function loadFilm(
  id: string,
  { country, ...request }: FilmRequest,
  inEnglish: boolean | undefined,
): Promise<FilmResponse> {
  const response = await api.films[":id"].$get(
    {
      param: { id },
      query: {
        ...request,
        ...(country && { country }),
        ...(inEnglish && { trailerLanguage: "en" }),
      },
    },
    { init: { signal: AbortSignal.timeout(requestTimeoutMs) } },
  );
  return filmResponseSchema.parse(await readJson(response));
}

// Where a list leaves what it knows about a film, so that its page opens in its colours.
export function listedFilmKey(id: string) {
  return ["listed-film", id];
}

export function useFilm(id: string) {
  const request = useFilmRequest();
  const { data: hasEnglishTrailers } = useEnglishTrailers();
  const queryClient = useQueryClient();

  return useQuery({
    queryKey: ["film", id, request, hasEnglishTrailers],
    queryFn: () => loadFilm(id, request, hasEnglishTrailers),
    placeholderData: () => {
      const film = queryClient.getQueryData<ListedFilm>(listedFilmKey(id));
      return (
        film && { ...film, runtime: null, genres: [], description: null, trailer: null, cast: [] }
      );
    },
    enabled: request.country !== undefined && hasEnglishTrailers !== undefined,
    // Whoever opens a film is waiting and can try again right away.
    retry: (_, error) => {
      console.error("Loading a film failed", error);
      return false;
    },
    networkMode: "always",
  });
}
