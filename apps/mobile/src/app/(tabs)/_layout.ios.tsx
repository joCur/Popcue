import { NativeTabs } from "expo-router/native-tabs";
import { useTranslation } from "react-i18next";
import { useColorScheme } from "react-native";
import { palettes } from "../../theme.ts";

// The bar of the system, which floats above the screens. They keep free the space below it by
// themselves, like the space at the top.
export default function TabsLayout() {
  const { t } = useTranslation();
  const palette = palettes[useColorScheme() === "dark" ? "dark" : "light"];

  return (
    <NativeTabs tintColor={palette.foreground}>
      <NativeTabs.Trigger name="index" testID="tab-watchlist" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Label>{t("watchlist.title")}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: "bookmark", selected: "bookmark.fill" }} />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="soon" testID="tab-soon" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Label>{t("soon.title")}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="calendar" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="discover" testID="tab-discover" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Label>{t("discover.title")}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="magnifyingglass" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
