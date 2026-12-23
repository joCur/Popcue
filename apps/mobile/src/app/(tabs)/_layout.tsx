import { Tabs } from "expo-router/js-tabs";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import type { ComponentProps } from "react";
import { useTranslation } from "react-i18next";
import { Text, useColorScheme } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { palettes, tabBarHeight } from "../../theme.ts";

type TabOptions = Extract<ComponentProps<typeof Tabs.Screen>["options"], object>;

function tabOptions(title: string, testID: string, symbol: SymbolViewProps["name"]): TabOptions {
  return {
    title,
    tabBarButtonTestID: testID,
    tabBarIcon: ({ color }) => <SymbolView name={symbol} tintColor={color} size={24} />,
    tabBarLabel: ({ focused, color, children }) => (
      <Text
        className={`text-note ${focused ? "font-semibold" : ""}`}
        style={{ color }}
        numberOfLines={1}
        // The bar has a fixed height, and all labels have to fit next to each other.
        maxFontSizeMultiplier={1.2}
      >
        {children}
      </Text>
    ),
  };
}

export default function TabsLayout() {
  const { t } = useTranslation();
  const palette = palettes[useColorScheme() === "dark" ? "dark" : "light"];
  const { bottom } = useSafeAreaInsets();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarInactiveTintColor: palette.muted,
        tabBarLabelPosition: "below-icon",
        tabBarStyle: { height: tabBarHeight + bottom, borderTopWidth: 0, elevation: 0 },
      }}
    >
      <Tabs.Screen
        name="index"
        options={tabOptions(t("watchlist.title"), "tab-watchlist", {
          ios: "bookmark",
          android: "bookmark",
          web: "bookmark",
        })}
      />
      <Tabs.Screen
        name="soon"
        options={tabOptions(t("soon.title"), "tab-soon", {
          ios: "calendar",
          android: "calendar_month",
          web: "calendar_month",
        })}
      />
      <Tabs.Screen
        name="discover"
        options={tabOptions(t("discover.title"), "tab-discover", {
          ios: "magnifyingglass",
          android: "search",
          web: "search",
        })}
      />
    </Tabs>
  );
}
