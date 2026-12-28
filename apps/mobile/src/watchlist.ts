import {
  type LeadTime,
  type ListedFilm,
  type SeenFilm,
  type SeenFilmUpdate,
  type WatchlistFilm,
  type WatchlistResponse,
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
import { useEffect, useState } from "react";
import { api, checkAnswer, readJson } from "./api.ts";
import { authClient, personalRequest } from "./auth.ts";
import { type FilmRequest, useFilmRequest } from "./film.ts";

export type WatchlistChange =
  | { action: "save" | "restore"; id: number }
  | { action: "remove"; id: number; title: string }
  // In place means on the card on the watchlist, which stays there for a while to undo it.
  | { action: "markSeen"; id: number; title: string; isInPlace: boolean }
  | { action: "unmarkSeen"; id: number; isInPlace: boolean }
  // Null makes the film follow the default lead time.
  | { action: "setLeadTime"; id: number; leadTimeDays: LeadTime | null }
  | { action: "updateSeen"; id: number; update: SeenFilmUpdate };

// As long as the notice about a removed film offers to undo that.
const inPlaceMs = 10_000;

// The key of the watchlist and of everything that changes it.
export const watchlistKey = ["watchlist"];

async function loadWatchlist({ country, ...request }: FilmRequest): Promise<WatchlistResponse> {
  const response = await api.watchlist.$get(
    { query: country ? { ...request, country } : request },
    await personalRequest(),
  );
  return watchlistResponseSchema.parse(await readJson(response));
}

function useLists<Films>(select: (lists: WatchlistResponse) => Films) {
  const { data: session } = authClient.useSession();
  const request = useFilmRequest();
  const userId = session?.user.id;

  return useQuery({
    queryKey: [...watchlistKey, userId, request],
    queryFn: () => loadWatchlist(request),
    select,
    enabled: userId !== undefined && request.country !== undefined,
    // Whoever opens the watchlist is waiting and can try again right away.
    retry: (_, error) => {
      console.error("Loading the watchlist failed", error);
      return false;
    },
    networkMode: "always",
  });
}

const selectSaved = ({ films }: WatchlistResponse) => films;
const selectSeen = ({ seen }: WatchlistResponse) => seen;

// Has no films while nobody is signed in, like the next one.
export function useWatchlist() {
  return useLists(selectSaved);
}

// The films the user has seen, which are not on the watchlist any more.
export function useSeenFilms() {
  return useLists(selectSeen);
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
    case "markSeen":
      return film.seen.$put({ param }, options);
    case "unmarkSeen":
      return film.seen.$delete({ param }, options);
    case "setLeadTime":
      return film.$patch({ param, json: { leadTimeDays: change.leadTimeDays } }, options);
    case "updateSeen":
      return film.seen.$patch({ param, json: change.update }, options);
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

export function isInPlace(change: WatchlistChange): boolean {
  return "isInPlace" in change && change.isInPlace;
}

// Tells whether somebody is marking films as seen on the watchlist. It is over some time after the
// last one, or as soon as the watchlist changes in another way.
export function useIsMarkingInPlace(): boolean {
  const latest = useWatchlistChanges().at(-1);
  const [overAt, setOverAt] = useState<number>();
  const markedAt =
    latest?.variables && isInPlace(latest.variables) ? latest.submittedAt : undefined;

  useEffect(() => {
    if (markedAt === undefined) {
      return;
    }
    const timer = setTimeout(() => setOverAt(markedAt), inPlaceMs);
    return () => clearTimeout(timer);
  }, [markedAt]);

  return markedAt !== undefined && markedAt !== overAt;
}

// Tells which films are saved or seen and changes that. A film is never both. Whoever is signed out
// signs in before a film is saved.
export function useSavedFilms() {
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const { data: films } = useWatchlist();
  const { data: seen } = useSeenFilms();
  const changes = useWatchlistChanges();
  const { mutate: changeWatchlist } = useChangeWatchlist();

  const savedIds = new Set(films?.map(({ id }) => id));
  const seenIds = new Set(seen?.map(({ id }) => id));
  for (const { status, variables } of changes) {
    // What somebody thinks of a film does not move it.
    if (status !== "pending" || !variables || variables.action === "updateSeen") {
      continue;
    }
    const { action, id } = variables;
    savedIds.delete(id);
    seenIds.delete(id);
    if (action === "markSeen") {
      seenIds.add(id);
    } else if (action !== "remove") {
      savedIds.add(id);
    }
  }

  return {
    isSaved: (id: number) => savedIds.has(id),
    isSeen: (id: number) => seenIds.has(id),
    toggleSaved: ({ id, title }: Pick<ListedFilm, "id" | "title">) => {
      if (!session) {
        router.push({ pathname: "/sign-in", params: { save: id } });
      } else if (savedIds.has(id)) {
        changeWatchlist({ action: "remove", id, title });
      } else {
        changeWatchlist({ action: "save", id });
      }
    },
    toggleSeen: (
      { id, title }: Pick<ListedFilm, "id" | "title">,
      { isInPlace }: { isInPlace: boolean },
    ) => {
      if (seenIds.has(id)) {
        changeWatchlist({ action: "unmarkSeen", id, isInPlace });
      } else {
        changeWatchlist({ action: "markSeen", id, title, isInPlace });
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

// The same for a seen film.
export function useSeenFilm(id: number): SeenFilm | undefined {
  const { data: films } = useSeenFilms();
  const { isSeen } = useSavedFilms();
  const changes = useWatchlistChanges();
  let film = films?.find((seen) => seen.id === id);

  if (!film || !isSeen(id)) {
    return undefined;
  }
  for (const { status, variables } of changes) {
    if (status === "pending" && variables?.action === "updateSeen" && variables.id === id) {
      film = { ...film, ...variables.update };
    }
  }
  return film;
}
