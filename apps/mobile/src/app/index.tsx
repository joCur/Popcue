import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";

export default function HomeScreen() {
  const { t } = useTranslation();

  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
      <Text role="heading">{t("home.title")}</Text>
    </View>
  );
}
