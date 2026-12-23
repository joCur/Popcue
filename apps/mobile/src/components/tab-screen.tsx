import { Link } from "expo-router";
import { SymbolView } from "expo-symbols";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Platform, Pressable, Text, useColorScheme, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { palettes, tabBarHeight } from "../theme.ts";
import { CountryNotice } from "./country-notice.tsx";
import { Screen } from "./screen.tsx";

export function TabScreen({
  title,
  intro,
  testID,
  children,
}: {
  title: string;
  intro?: string;
  testID: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const palette = palettes[useColorScheme() === "dark" ? "dark" : "light"];
  // NativeWind's own classes for this, such as pt-safe, have no effect on the phone, because they
  // never see the provider that Expo Router renders.
  const { top } = useSafeAreaInsets();

  return (
    <Screen
      testID={testID}
      // The bar of iOS floats above the screen, the others are below it.
      coveredHeight={Platform.OS === "ios" ? tabBarHeight : 0}
      heading={
        <View
          className="mb-1 flex-row items-center justify-between gap-3"
          style={{ paddingTop: top }}
        >
          <Text role="heading" className="shrink font-heading text-title text-foreground">
            {title}
          </Text>
          <Link href="/settings" asChild>
            <Pressable
              testID="open-settings"
              aria-label={t("settings.title")}
              className="h-11 w-11 items-center justify-center rounded-full bg-tint active:opacity-60"
            >
              <SymbolView
                name={{ ios: "gearshape", android: "settings", web: "settings" }}
                tintColor={palette.foreground}
                size={22}
              />
            </Pressable>
          </Link>
        </View>
      }
    >
      {intro && <Text className="text-body text-muted">{intro}</Text>}
      <CountryNotice />
      {children}
    </Screen>
  );
}
