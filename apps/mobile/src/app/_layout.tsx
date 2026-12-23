import "../global.css";
import { focusManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import { useTranslation } from "react-i18next";
import { AppState, StatusBar, useColorScheme } from "react-native";
import { NotificationRequest } from "../components/notification-request.tsx";
import { WatchlistNotice } from "../components/watchlist-notice.tsx";
import { useAppFonts } from "../fonts.ts";
import { initI18n, useDeviceLanguage } from "../i18n.ts";
import { fontFamilies, palettes } from "../theme.ts";

// Puts the tabs behind a screen that is opened directly, so that there is a way back.
export const unstable_settings = { anchor: "(tabs)" };

initI18n();

const queryClient = new QueryClient();

// A phone keeps the app in memory for days. What is on the screen is loaded again when the app comes
// back to the front, which React Query notices by itself only in a browser.
focusManager.setEventListener((setFocused) => {
  const subscription = AppState.addEventListener("change", (state) =>
    setFocused(state === "active"),
  );
  return () => subscription.remove();
});

const navigationFonts = {
  regular: { fontFamily: fontFamilies.medium, fontWeight: "normal" },
  medium: { fontFamily: fontFamilies.medium, fontWeight: "normal" },
  bold: { fontFamily: fontFamilies.bold, fontWeight: "normal" },
  heavy: { fontFamily: fontFamilies.bold, fontWeight: "normal" },
} as const;

export default function RootLayout() {
  const { t } = useTranslation();
  const isDark = useColorScheme() === "dark";
  const base = isDark ? DarkTheme : DefaultTheme;
  const palette = isDark ? palettes.dark : palettes.light;
  const areFontsReady = useAppFonts();
  useDeviceLanguage();

  if (!areFontsReady) {
    return null;
  }

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider
        value={{
          ...base,
          colors: {
            ...base.colors,
            primary: palette.foreground,
            background: palette.background,
            card: palette.background,
            text: palette.foreground,
            border: palette.border,
          },
          fonts: navigationFonts,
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
          {/* The title of the film is part of the screen, so the bar above it stays empty. */}
          <Stack.Screen name="film/[id]" options={{ title: "" }} />
          <Stack.Screen name="settings" options={{ title: t("settings.title") }} />
          <Stack.Screen name="country" options={{ title: t("country.title") }} />
          <Stack.Screen name="sign-in" options={{ title: t("signIn.action") }} />
        </Stack>
        <WatchlistNotice />
        <NotificationRequest />
      </ThemeProvider>
    </QueryClientProvider>
  );
}
