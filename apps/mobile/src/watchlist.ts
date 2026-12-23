import {
  type LeadTime,
  type ListedFilm,
  type WatchlistFilm,
  watchlistResponseSchema,
} from "@popcue/contracts";
import {
  type MutationState,
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { api, checkAnswer, readJson } from "./api.ts";
import { authClient, personalRequest } from "./auth.ts";
import { type FilmRequest, useFilmRequest } from "./film.ts";

export type ScreenPoint = { x: number; y: number };

export type WatchlistChange =
  // Where on the screen somebody tapped to save the film.
  | { action: "save"; id: number; from?: ScreenPoint | undefined }
  | { action: "restore"; id: number }
  | { action: "remove"; id: number; title: string }
  // Null makes the film follow the default lead time.
  | { action: "setLeadTime"; id: number; leadTimeDays: LeadTime | null };

// The key of the watchlist and of everything that changes it.
export const watchlistKey = ["watchlist"];

async function loadWatchlist({ country, ...request }: FilmRequest): Promise<WatchlistFilm[]> {
  const response = await api.watchlist.$get(
    { query: country ? { ...request, country } : request },
    await personalRequest(),
  );
  return watchlistResponseSchema.parse(await readJson(response)).films;
}

// Has no films while nobody is signed in.
export function useWatchlist() {
  const { data: session } = authClient.useSession();
  const request = useFilmRequest();
  const userId = session?.user.id;

  return useQuery({
    queryKey: [...watchlistKey, userId, request],
    queryFn: () => loadWatchlist(request),
    enabled: userId !== undefined && request.country !== undefined,
    // Whoever opens the watchlist is waiting and can try again right away.
    retry: (_, error) => {
      console.error("Loading the watchlist failed", error);
      return false;
    },
    networkMode: "always",
  });
}

async function sendChange(change: WatchlistChange) {
  const film = api.watchlist[":id"];
  const param = { id: String(change.id) };
  const options = await personalRequest();
  switch (change.action) {
    case "save":
      return film.$put({ param }, options);
    case "remove":
      return film.$delete({ param }, options);
    case "restore":
      return film.restore.$post({ param }, options);
    case "setLeadTime":
      return film.$patch({ param, json: { leadTimeDays: change.leadTimeDays } }, options);
  }
}

export function useChangeWatchlist() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: watchlistKey,
    mutationFn: async (change: WatchlistChange) => checkAnswer(await sendChange(change)),
    onError: (error, { action }) =>
      console.error(`Changing the watchlist failed (${action})`, error),
    // A change counts as pending until the list shows it. A failed one can have reached the server.
    onSettled: () => queryClient.invalidateQueries({ queryKey: watchlistKey }),
    // One after the other, so that the last tap wins.
    scope: { id: "watchlist" },
    networkMode: "always",
  });
}

// The changes of the last minutes, the latest one last.
export function useWatchlistChanges() {
  return useMutationState<MutationState<void, Error, WatchlistChange>>({
    filters: { mutationKey: watchlistKey },
  });
}

// Tells which films are saved, and saves or removes one. Whoever is signed out signs in first.
export function useSavedFilms() {
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const { data: films } = useWatchlist();
  const changes = useWatchlistChanges();
  const { mutate: changeWatchlist } = useChangeWatchlist();

  const savedIds = new Set(films?.map(({ id }) => id));
  for (const { status, variables } of changes) {
    if (status === "pending" && variables?.action === "remove") {
      savedIds.delete(variables.id);
    } else if (status === "pending" && variables) {
      savedIds.add(variables.id);
    }
  }

  return {
    isSaved: (id: number) => savedIds.has(id),
    toggleSaved: ({ id, title }: Pick<ListedFilm, "id" | "title">, from?: ScreenPoint) => {
      if (!session) {
        router.push({ pathname: "/sign-in", params: { save: id } });
      } else if (savedIds.has(id)) {
        changeWatchlist({ action: "remove", id, title });
      } else {
        changeWatchlist({ action: "save", id, from });
      }
    },
  };
}

// Returns the entry of a film on the watchlist as it is once all changes have arrived, or undefined
// for a film that is not on it.
export function useSavedFilm(id: number): WatchlistFilm | undefined {
  const { data: films } = useWatchlist();
  const { isSaved } = useSavedFilms();
  const changes = useWatchlistChanges();
  const film = films?.find((saved) => saved.id === id);

  if (!film || !isSaved(id)) {
    return undefined;
  }
  let { leadTimeDays } = film;
  for (const { status, variables } of changes) {
    if (status === "pending" && variables?.action === "setLeadTime" && variables.id === id) {
      leadTimeDays = variables.leadTimeDays;
    }
  }
  return { ...film, leadTimeDays };
}
