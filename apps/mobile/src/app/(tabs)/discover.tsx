import { useTranslation } from "react-i18next";
import { Text } from "react-native";
import { TabScreen } from "../../components/tab-screen.tsx";

export default function DiscoverScreen() {
  const { t } = useTranslation();

  return (
    <TabScreen title={t("discover.title")} testID="discover-screen">
      <Text className="font-medium text-lg text-muted">{t("discover.intro")}</Text>
    </TabScreen>
  );
}
