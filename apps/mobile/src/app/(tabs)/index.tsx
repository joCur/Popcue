import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";
import { authClient } from "../../auth.ts";
import { Button } from "../../components/button.tsx";
import { TabScreen } from "../../components/tab-screen.tsx";
import { appVersion } from "../../version.ts";

export default function WatchlistScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();

  return (
    <TabScreen title={t("watchlist.title")} testID="watchlist-screen">
      {session && (
        <Text testID="watchlist" className="font-medium text-lg text-muted">
          {t("watchlist.intro")}
        </Text>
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
