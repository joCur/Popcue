import type { SeenFilm } from "@popcue/contracts";
import { Redirect } from "expo-router";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";
import { authClient } from "../auth.ts";
import { FilmList } from "../components/film-list.tsx";
import { Loading } from "../components/loading.tsx";
import { Message } from "../components/message.tsx";
import { Screen } from "../components/screen.tsx";
import { useFilmsBehindPage } from "../films-behind-page.ts";
import { useSeenFilms } from "../watchlist.ts";

// Splits the films, which are in the order of their years, by year.
function groupByYear(films: SeenFilm[]): { year: number; films: SeenFilm[] }[] {
  const groups: { year: number; films: SeenFilm[] }[] = [];
  for (const film of films) {
    const latest = groups.at(-1);
    if (latest?.year === film.seenYear) {
      latest.films.push(film);
    } else {
      groups.push({ year: film.seenYear, films: [film] });
    }
  }
  return groups;
}

function SeenFilms() {
  const { t } = useTranslation();
  const { data, isError, refetch } = useSeenFilms();
  const films = useFilmsBehindPage(data, "seen");

  if (!films) {
    return isError ? (
      <Message
        testID="seen-failed"
        title={t("seen.loadFailed")}
        action={{ testID: "retry-seen", label: t("seen.retry"), onPress: () => refetch() }}
      />
    ) : (
      <Loading />
    );
  }
  if (films.length === 0) {
    return (
      <Message
        testID="seen-empty"
        symbol={{ ios: "checkmark", android: "check", web: "check" }}
        title={t("seen.emptyTitle")}
        hint={t("seen.empty")}
      />
    );
  }
  return (
    <View className="gap-7">
      {groupByYear(films).map((group) => (
        <View key={group.year} testID={`seen-in-${group.year}`} className="gap-3">
          <View className="flex-row flex-wrap items-baseline justify-between gap-x-3">
            <Text role="heading" className="font-heading text-foreground text-section">
              {group.year}
            </Text>
            <Text testID={`seen-in-${group.year}-count`} className="text-muted text-note">
              {t("seen.count", { count: group.films.length })}
            </Text>
          </View>
          <FilmList films={group.films} button="none" />
        </View>
      ))}
    </View>
  );
}

// The films that the user has seen, by year and with what they think of them.
export default function SeenScreen() {
  const { data: session, isPending } = authClient.useSession();

  if (!session && !isPending) {
    return <Redirect href="/" />;
  }
  return <Screen testID="seen-screen">{session && <SeenFilms />}</Screen>;
}
