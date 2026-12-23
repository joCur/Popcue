import type { WatchlistFilm } from "@popcue/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { useFocusEffect, useRouter, useSegments } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";
import { authClient } from "../../auth.ts";
import { Button } from "../../components/button.tsx";
import { CenteredGroup } from "../../components/centered-group.tsx";
import { FilmRow } from "../../components/film-row.tsx";
import { Loading } from "../../components/loading.tsx";
import { Message } from "../../components/message.tsx";
import { NotificationNotice } from "../../components/notification-notice.tsx";
import { PopcornScene } from "../../components/popcorn-scene.tsx";
import { ReleaseDay } from "../../components/release-day.tsx";
import { SectionLink } from "../../components/section-link.tsx";
import { TabScreen } from "../../components/tab-screen.tsx";
import { WatchlistFilms } from "../../components/watchlist-films.tsx";
import { useFilmList } from "../../film-lists.ts";
import { useWatchlist, watchlistKey } from "../../watchlist.ts";

// Returns the films as they were when the page of a film opened, until somebody is back at the tabs.
// On iOS the page grows out of the card of the film, and the system holds on to the native view of
// the card until the page is closed. React Native would give the view of a card that is removed
// earlier to whatever appears next, which is then invisible or has no background.
function useFilmsBehindPage(films: WatchlistFilm[] | undefined) {
  const screen = useSegments()[0];
  const [kept, setKept] = useState<{ films: WatchlistFilm[] | undefined }>();
  if (screen === "film" && !kept) {
    setKept({ films });
  } else if (screen === "(tabs)" && kept) {
    setKept(undefined);
  }
  return kept ? kept.films : films;
}

function SavedFilms() {
  const { t } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data, isError, refetch } = useWatchlist();
  const films = useFilmsBehindPage(data);

  // The screen stays mounted behind the other ones, and another device can have changed the list.
  useFocusEffect(
    useCallback(() => {
      queryClient.invalidateQueries({ queryKey: watchlistKey });
    }, [queryClient]),
  );

  if (!films) {
    return isError ? (
      <Message
        testID="watchlist-failed"
        title={t("watchlist.loadFailed")}
        action={{
          testID: "retry-watchlist",
          label: t("watchlist.retry"),
          onPress: () => refetch(),
        }}
      />
    ) : (
      <Loading />
    );
  }
  if (films.length === 0) {
    return (
      <CenteredGroup testID="watchlist-empty">
        <PopcornScene bucketHeight={88} />
        <Text className="mt-3 text-center font-heading text-foreground text-section">
          {t("watchlist.emptyTitle")}
        </Text>
        <Text className="text-center text-body text-muted">{t("watchlist.empty")}</Text>
        <View className="mt-3">
          <Button
            testID="find-films"
            label={t("watchlist.findFilms")}
            onPress={() => router.navigate("/discover")}
          />
        </View>
      </CenteredGroup>
    );
  }
  return (
    <>
      <NotificationNotice />
      <WatchlistFilms films={films} />
    </>
  );
}

// What Popcue is for, with films to start with.
function Welcome() {
  const { t } = useTranslation();
  const router = useRouter();
  const { pages } = useFilmList("anticipated");
  const films = pages?.[0] ?? [];

  return (
    <View testID="watchlist-signed-out" className="gap-5">
      {films.length > 0 && (
        <View testID="welcome-films">
          <SectionLink testID="open-coming-films" name="anticipated" />
          <FilmRow films={films} posterWidth={164} />
        </View>
      )}
      <Button
        testID="watchlist-sign-in"
        look="tonal"
        label={t("signIn.action")}
        onPress={() => router.push("/sign-in")}
      />
    </View>
  );
}

export default function WatchlistScreen() {
  const { t } = useTranslation();
  const { data: session, isPending } = authClient.useSession();
  const isSignedOut = !session && !isPending;

  return (
    <>
      <TabScreen
        title={t(isSignedOut ? "appName" : "watchlist.title")}
        {...(isSignedOut && {
          intro: (
            <>
              <View className="gap-1">
                <Text
                  role="heading"
                  aria-level={2}
                  testID="welcome-title"
                  className="font-heading text-foreground text-section"
                >
                  {t("welcome.title")}
                </Text>
                <Text className="text-body text-muted">{t("welcome.intro")}</Text>
              </View>
              <PopcornScene bucketHeight={56} rhythm="seldom" />
            </>
          ),
        })}
        testID="watchlist-screen"
      >
        {session && (
          <View testID="watchlist" className="grow gap-4">
            <SavedFilms />
          </View>
        )}
        {isSignedOut && <Welcome />}
      </TabScreen>
      {session && <ReleaseDay />}
    </>
  );
}
