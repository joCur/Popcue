import { type FoundFilm, filmSearchResponseSchema } from "@popcue/contracts";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { api, readJson, requestTimeoutMs } from "./api.ts";
import { useCountry } from "./country.ts";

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

interface Search {
  query: string;
  language: string;
  // Null where neither the user nor the device names one, and undefined until it is loaded.
  country: string | null | undefined;
  timeZone: string;
}

async function searchFilms({ country, ...search }: Search): Promise<FoundFilm[]> {
  const response = await api.films.$get(
    { query: country ? { ...search, country } : search },
    { init: { signal: AbortSignal.timeout(requestTimeoutMs) } },
  );
  return filmSearchResponseSchema.parse(await readJson(response)).films;
}

export function useFilmSearch(query: string) {
  const { i18n } = useTranslation();
  const { data: applied } = useCountry();
  const search: Search = {
    query,
    language: i18n.language,
    country: applied?.code,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  };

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
