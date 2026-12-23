import { useSegments } from "expo-router";
import { useState } from "react";
import { useWatchlist } from "./watchlist.ts";

const none: ReadonlySet<number> = new Set();

// Returns the ids of the films that were saved when somebody came to a tab from another one. A screen
// that arranges films by them does not move anything while somebody saves or removes one there, or on
// the page of a film in front of it.
export function useSavedOnArrival(tab: "soon"): ReadonlySet<number> {
  const { data: films } = useWatchlist();
  const segments: string[] = useSegments();
  const isElsewhere = segments[0] === "(tabs)" && segments[1] !== tab;
  const [kept, setKept] = useState<ReadonlySet<number>>();

  if (kept && (isElsewhere || !films)) {
    setKept(undefined);
  } else if (!kept && !isElsewhere && films) {
    setKept(new Set(films.map(({ id }) => id)));
  }
  return kept ?? none;
}
