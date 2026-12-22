import "../global.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import { useTranslation } from "react-i18next";
import { StatusBar, useColorScheme } from "react-native";
import { initI18n, useDeviceLanguage } from "../i18n.ts";
import { palettes } from "../theme.ts";

// Puts the tabs behind a screen that is opened directly, so that there is a way back.
export const unstable_settings = { anchor: "(tabs)" };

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
        <Stack
          screenOptions={{
            headerBackButtonDisplayMode: "minimal",
            headerShadowVisible: false,
            headerStyle: { backgroundColor: palette.background },
            headerTintColor: palette.foreground,
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="settings" options={{ title: t("settings.title") }} />
          <Stack.Screen name="sign-in" options={{ title: t("signIn.action") }} />
        </Stack>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
