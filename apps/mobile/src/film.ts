import { type FilmResponse, filmResponseSchema } from "@popcue/contracts";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { api, readJson, requestTimeoutMs } from "./api.ts";
import { useCountry } from "./country.ts";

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

async function loadFilm(id: string, { country, ...request }: FilmRequest): Promise<FilmResponse> {
  const response = await api.films[":id"].$get(
    { param: { id }, query: country ? { ...request, country } : request },
    { init: { signal: AbortSignal.timeout(requestTimeoutMs) } },
  );
  return filmResponseSchema.parse(await readJson(response));
}

export function useFilm(id: string) {
  const request = useFilmRequest();

  return useQuery({
    queryKey: ["film", id, request],
    queryFn: () => loadFilm(id, request),
    enabled: request.country !== undefined,
    // Whoever opens a film is waiting and can try again right away.
    retry: (_, error) => {
      console.error("Loading a film failed", error);
      return false;
    },
    networkMode: "always",
  });
}
