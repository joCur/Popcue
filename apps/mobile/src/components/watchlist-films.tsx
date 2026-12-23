import type { WatchlistFilm } from "@popcue/contracts";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";
import { useDefaultLeadTime } from "../lead-time.ts";
import { findReminderDay, useToday } from "../today.ts";
import { FilmList } from "./film-list.tsx";

// Shows the saved films in the order of the server: those to wait for, then those that are out.
export function WatchlistFilms({ films }: { films: WatchlistFilm[] }) {
  const { t } = useTranslation();
  // Undefined until somebody opens or closes a band.
  const [chosenFilm, setChosenFilm] = useState<number | null>();
  const today = useToday();
  const { data: defaultLeadTime } = useDefaultLeadTime();
  const next = films.find(({ releaseDate, isOut }) => releaseDate !== null && !isOut);
  const list = {
    openFilm: chosenFilm === undefined ? (next?.id ?? null) : chosenFilm,
    isOrderedByRelease: true,
    onOpenFilm: setChosenFilm,
  };
  const upcoming = films
    .filter(({ isOut }) => !isOut)
    .map((film) => {
      const leadTime = film.leadTimeDays ?? defaultLeadTime;
      return {
        ...film,
        reminderDate:
          leadTime === undefined ? null : findReminderDay(film.releaseDate, leadTime, today),
      };
    });
  const out = films.filter(({ isOut }) => isOut);

  return (
    <>
      {upcoming.length > 0 && <FilmList films={upcoming} {...list} />}
      {out.length > 0 && (
        <View testID="films-out" className={upcoming.length > 0 ? "mt-8" : ""}>
          <Text role="heading" className="mb-3 font-heading text-3xl text-foreground">
            {t("watchlist.out")}
          </Text>
          <FilmList films={out} {...list} />
        </View>
      )}
    </>
  );
}
