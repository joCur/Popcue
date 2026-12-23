import { useQueryClient } from "@tanstack/react-query";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Text, View } from "react-native";
import { authClient } from "../../auth.ts";
import { Button } from "../../components/button.tsx";
import { NotificationNotice } from "../../components/notification-notice.tsx";
import { TabScreen } from "../../components/tab-screen.tsx";
import { WatchlistFilms } from "../../components/watchlist-films.tsx";
import { appVersion } from "../../version.ts";
import { useWatchlist, watchlistKey } from "../../watchlist.ts";

function SavedFilms() {
  const { t } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: films, isError, refetch } = useWatchlist();

  // The screen stays mounted behind the other ones, and another device can have changed the list.
  useFocusEffect(
    useCallback(() => {
      queryClient.invalidateQueries({ queryKey: watchlistKey });
    }, [queryClient]),
  );

  if (!films) {
    return isError ? (
      <View role="alert" testID="watchlist-failed" className="w-full max-w-md gap-4">
        <Text className="font-bold text-foreground text-xl">{t("watchlist.loadFailed")}</Text>
        <Button testID="retry-watchlist" label={t("watchlist.retry")} onPress={() => refetch()} />
      </View>
    ) : (
      <ActivityIndicator />
    );
  }
  if (films.length === 0) {
    return (
      <View testID="watchlist-empty" className="w-full max-w-md gap-4">
        <Text className="font-medium text-lg text-muted">{t("watchlist.empty")}</Text>
        <Button
          testID="find-films"
          label={t("watchlist.findFilms")}
          onPress={() => router.navigate("/discover")}
        />
      </View>
    );
  }
  return (
    <>
      <NotificationNotice />
      <WatchlistFilms films={films} />
    </>
  );
}

export default function WatchlistScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();

  return (
    <TabScreen title={t("watchlist.title")} testID="watchlist-screen">
      {session && (
        <View testID="watchlist">
          <SavedFilms />
        </View>
      )}
      {!session && !isPending && (
        <View testID="watchlist-signed-out" className="w-full max-w-md gap-4">
          <Text className="font-medium text-lg text-muted">{t("watchlist.signedOut")}</Text>
          <Button
            testID="watchlist-sign-in"
            label={t("signIn.action")}
            onPress={() => router.push("/sign-in")}
          />
        </View>
      )}
      <Text testID="app-version" className="font-medium text-muted text-sm">
        {t("about.version", { version: appVersion })}
      </Text>
    </TabScreen>
  );
}
