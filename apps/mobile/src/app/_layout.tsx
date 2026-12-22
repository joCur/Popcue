import "../global.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DarkTheme, DefaultTheme, ThemeProvider } from "expo-router";
import { Tabs } from "expo-router/js-tabs";
import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { StatusBar, useColorScheme } from "react-native";
import { initI18n, useDeviceLanguage } from "../i18n.ts";
import { palettes } from "../theme.ts";

initI18n();

const queryClient = new QueryClient();

export default function RootLayout() {
  const { t } = useTranslation();
  const isDark = useColorScheme() === "dark";
  const base = isDark ? DarkTheme : DefaultTheme;
  const palette = isDark ? palettes.dark : palettes.light;
  useDeviceLanguage();

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider
        value={{
          ...base,
          colors: {
            ...base.colors,
            primary: palette.accent,
            background: palette.background,
            card: palette.surface,
            text: palette.foreground,
            border: palette.border,
          },
        }}
      >
        <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />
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
      </ThemeProvider>
    </QueryClientProvider>
  );
}
