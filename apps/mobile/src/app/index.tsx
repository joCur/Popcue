import { useTranslation } from "react-i18next";
import { Text } from "react-native";
import { Screen } from "../components/screen.tsx";
import { appVersion } from "../version.ts";

export default function WatchlistScreen() {
  const { t } = useTranslation();

  return (
    <Screen title={t("watchlist.title")} testID="watchlist-screen">
      <Text className="text-base text-muted">{t("watchlist.intro")}</Text>
      <Text testID="app-version" className="text-muted text-sm">
        {t("about.version", { version: appVersion })}
      </Text>
    </Screen>
  );
}
