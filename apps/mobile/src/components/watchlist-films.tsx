import type { WatchlistFilm } from "@popcue/contracts";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";
import { FilmList } from "./film-list.tsx";

// Shows the saved films in the order of the server: those to wait for, then those that are out.
export function WatchlistFilms({ films }: { films: WatchlistFilm[] }) {
  const { t } = useTranslation();
  const upcoming = films.filter(({ isOut }) => !isOut);
  const out = films.filter(({ isOut }) => isOut);
  const next = upcoming.find(({ releaseDate }) => releaseDate !== null);

  return (
    <>
      {upcoming.length > 0 && <FilmList films={upcoming} button="none" largeFilm={next?.id} />}
      {out.length > 0 && (
        <View testID="films-out" className={upcoming.length > 0 ? "mt-3" : ""}>
          <Text role="heading" className="mb-3 font-heading text-foreground text-section">
            {t("watchlist.out")}
          </Text>
          <FilmList films={out} button="seen" />
        </View>
      )}
    </>
  );
}
