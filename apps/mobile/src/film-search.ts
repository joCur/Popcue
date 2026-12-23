import { type FoundFilm, filmSearchResponseSchema } from "@popcue/contracts";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api, readJson, requestTimeoutMs } from "./api.ts";
import { type FilmRequest, useFilmRequest } from "./film.ts";

const typingPauseMs = 300;

// Returns the text as it was at the last pause in typing.
export function useTypedText(text: string): string {
  const [typedText, setTypedText] = useState(text);
  useEffect(() => {
    const timer = setTimeout(() => setTypedText(text), typingPauseMs);
    return () => clearTimeout(timer);
  }, [text]);
  return typedText;
}

interface Search extends FilmRequest {
  query: string;
}

async function searchFilms({ country, ...search }: Search): Promise<FoundFilm[]> {
  const response = await api.films.$get(
    { query: country ? { ...search, country } : search },
    { init: { signal: AbortSignal.timeout(requestTimeoutMs) } },
  );
  return filmSearchResponseSchema.parse(await readJson(response)).films;
}

export function useFilmSearch(query: string) {
  const search: Search = { query, ...useFilmRequest() };

  return useQuery({
    queryKey: ["film-search", search],
    queryFn: () => searchFilms(search),
    enabled: search.country !== undefined,
    // Without it, the list would disappear and come back with every pause in typing.
    placeholderData: keepPreviousData,
    // Whoever searches is waiting and can try again right away.
    retry: (_, error) => {
      console.error("Searching for films failed", error);
      return false;
    },
    networkMode: "always",
  });
}
