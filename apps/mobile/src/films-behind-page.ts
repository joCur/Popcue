import type { ListedFilm } from "@popcue/contracts";
import { useSegments } from "expo-router";
import { useState } from "react";

// Returns the films of a list as they were when the page of a film opened, until somebody is back at
// the list. On iOS the page grows out of the card of the film, and the system holds on to the native
// view of the card until the page is closed. React Native would give the view of a card that is
// removed earlier to whatever appears next, which is then invisible or has no background.
export function useFilmsBehindPage<Film extends ListedFilm>(
  films: Film[] | undefined,
  // The first segment of the address of the list.
  listScreen: "(tabs)" | "seen",
  // Keeps the films on the list itself as well.
  isHeld = false,
): Film[] | undefined {
  const screen = useSegments()[0];
  const [kept, setKept] = useState<{ films: Film[] | undefined }>();
  if ((screen === "film" || isHeld) && !kept) {
    setKept({ films });
  } else if (screen === listScreen && !isHeld && kept) {
    setKept(undefined);
  }
  return kept ? kept.films : films;
}
