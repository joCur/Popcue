import { useQueryClient } from "@tanstack/react-query";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback } from "react";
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
import { useFilmsBehindPage } from "../../films-behind-page.ts";
import { useIsMarkingInPlace, useSeenFilms, useWatchlist, watchlistKey } from "../../watchlist.ts";

function SavedFilms() {
  const { t } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data, isError, refetch } = useWatchlist();
  // Nothing moves under the finger while somebody marks one film after the other.
  const films = useFilmsBehindPage(data, "(tabs)", useIsMarkingInPlace());
  const { data: seen } = useSeenFilms();
  const hasSeenFilms = Boolean(seen?.length);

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
        <View className="mt-3 gap-3">
          <Button
            testID="find-films"
            label={t("watchlist.findFilms")}
            onPress={() => router.navigate("/discover")}
          />
          {hasSeenFilms && (
            <Button
              testID="open-seen"
              look="tonal"
              label={t("seen.open")}
              onPress={() => router.push("/seen")}
            />
          )}
        </View>
      </CenteredGroup>
    );
  }
  return (
    <>
      <NotificationNotice />
      <WatchlistFilms films={films} />
      {hasSeenFilms && <SectionLink testID="open-seen" title={t("seen.title")} href="/seen" />}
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
          <SectionLink
            testID="open-coming-films"
            title={t("discover.anticipated")}
            href={{ pathname: "/films/[list]", params: { list: "anticipated" } }}
          />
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
