import { useTranslation } from "react-i18next";
import { Text } from "react-native";
import { Screen } from "../components/screen.tsx";

export default function DiscoverScreen() {
  const { t } = useTranslation();

  return (
    <Screen title={t("discover.title")} testID="discover-screen">
      <Text className="text-base text-muted">{t("discover.intro")}</Text>
    </Screen>
  );
}
