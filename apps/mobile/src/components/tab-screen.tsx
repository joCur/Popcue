import { Link } from "expo-router";
import { SymbolView } from "expo-symbols";
import type { ReactNode, Ref } from "react";
import { useTranslation } from "react-i18next";
import {
  Platform,
  Pressable,
  type ScrollViewInstance,
  Text,
  useColorScheme,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { palettes, tabBarHeight } from "../theme.ts";
import { CountryNotice } from "./country-notice.tsx";
import { Screen } from "./screen.tsx";

// Browsers keep nothing free at the top.
const minTopSpace = 12;

export function TabScreen({
  title,
  tool,
  intro,
  testID,
  scrollRef,
  onNearEnd,
  children,
}: {
  title: string;
  // Stays below the title while the content is scrolled.
  tool?: ReactNode;
  intro?: ReactNode;
  testID: string;
  scrollRef?: Ref<ScrollViewInstance>;
  // Called again and again while the end of the content is near.
  onNearEnd?: () => void;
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
      {...(scrollRef && { scrollRef })}
      {...(onNearEnd && { onNearEnd })}
      isRefreshable
      // The bar of iOS floats above the screen, the others are below it.
      coveredHeight={Platform.OS === "ios" ? tabBarHeight : 0}
      bar={
        // The system looks for the scrolled content in the first view of a tab. The index puts the bar
        // behind it in that order, and on top of it on the screen.
        <View className="z-10 bg-background">
          <View
            className="w-full max-w-2xl flex-row items-center justify-between gap-3 self-center px-5 pb-2"
            // Not on the view around it: phones take 100% there without the padding, browsers with it.
            style={{ paddingTop: Math.max(top, minTopSpace) + 8 }}
          >
            <Text
              role="heading"
              testID={`${testID}-title`}
              className="shrink font-heading text-foreground text-title"
              numberOfLines={1}
              // The bar takes its space from the content for good.
              maxFontSizeMultiplier={1.4}
            >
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
          {tool && <View className="w-full max-w-2xl self-center px-5 py-1">{tool}</View>}
          <View
            className="absolute right-0 left-0 h-3"
            style={{
              top: "100%",
              pointerEvents: "none",
              // Not the word "transparent", which is a transparent black and would show as grey.
              backgroundImage: `linear-gradient(${palette.background}, ${palette.background}00)`,
            }}
          />
        </View>
      }
    >
      {intro}
      <CountryNotice />
      {children}
    </Screen>
  );
}
