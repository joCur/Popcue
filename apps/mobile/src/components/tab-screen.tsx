import { Link } from "expo-router";
import { SymbolView } from "expo-symbols";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, Text, useColorScheme, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { palettes } from "../theme.ts";
import { CountryNotice } from "./country-notice.tsx";
import { Screen } from "./screen.tsx";

export function TabScreen({
  title,
  testID,
  children,
}: {
  title: string;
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
      heading={
        <View className="flex-row items-center justify-between" style={{ paddingTop: top }}>
          <Text
            role="heading"
            className="shrink font-heading text-5xl text-foreground tracking-[-1px]"
          >
            {title}
          </Text>
          <Link href="/settings" asChild>
            <Pressable
              testID="open-settings"
              aria-label={t("settings.title")}
              className="-mr-3 h-12 w-12 items-center justify-center active:opacity-60"
            >
              <SymbolView
                name={{ ios: "gearshape", android: "settings", web: "settings" }}
                tintColor={palette.foreground}
                size={24}
              />
            </Pressable>
          </Link>
        </View>
      }
    >
      <CountryNotice />
      {children}
    </Screen>
  );
}
