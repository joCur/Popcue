import { Tabs } from "expo-router/js-tabs";
import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { useColorScheme } from "react-native";
import { palettes } from "../../theme.ts";

export default function TabsLayout() {
  const { t } = useTranslation();
  const palette = palettes[useColorScheme() === "dark" ? "dark" : "light"];

  return (
    <Tabs screenOptions={{ headerShown: false, tabBarInactiveTintColor: palette.muted }}>
      <Tabs.Screen
        name="index"
        options={{
          title: t("watchlist.title"),
          tabBarButtonTestID: "tab-watchlist",
          tabBarIcon: ({ color, size }) => (
            <SymbolView
              name={{ ios: "bookmark", android: "bookmark", web: "bookmark" }}
              tintColor={color}
              size={size}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="discover"
        options={{
          title: t("discover.title"),
          tabBarButtonTestID: "tab-discover",
          tabBarIcon: ({ color, size }) => (
            <SymbolView
              name={{ ios: "film", android: "movie", web: "movie" }}
              tintColor={color}
              size={size}
            />
          ),
        }}
      />
    </Tabs>
  );
}
