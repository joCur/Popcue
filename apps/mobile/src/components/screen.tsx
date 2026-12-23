import type { ReactNode, Ref } from "react";
import {
  Platform,
  RefreshControl,
  ScrollView,
  type ScrollViewInstance,
  useColorScheme,
  View,
} from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRefresh } from "../refresh.ts";
import { palettes } from "../theme.ts";
import { ConnectionNotice } from "./connection-notice.tsx";
import { RefreshPopcorn } from "./refresh-popcorn.tsx";

export function Screen({
  testID,
  bar,
  scrollRef,
  coveredHeight = 0,
  isRefreshable = false,
  children,
}: {
  testID: string;
  // Stays above the content while it is scrolled.
  bar?: ReactNode;
  scrollRef?: Ref<ScrollViewInstance>;
  // Of a bar that lies on the lower end of the screen.
  coveredHeight?: number;
  // Whether pulling the content down loads it again. Browsers have no such gesture for a page.
  isRefreshable?: boolean;
  children: ReactNode;
}) {
  const { left, right, bottom } = useSafeAreaInsets();
  const { isRefreshing, refresh } = useRefresh();
  const palette = palettes[useColorScheme() === "dark" ? "dark" : "light"];
  const isMotionReduced = useReducedMotion();
  // Only iOS moves the content down and opens a space above it.
  const hasPopcorn = isRefreshable && Platform.OS === "ios" && !isMotionReduced;

  return (
    <View
      testID={testID}
      className="flex-1 bg-background"
      style={{ paddingLeft: left, paddingRight: right }}
    >
      {bar}
      <ScrollView
        {...(scrollRef && { ref: scrollRef })}
        contentContainerClassName={`w-full max-w-2xl grow gap-4 self-center px-5 ${bar ? "pt-3" : "pt-6"}`}
        contentContainerStyle={{ paddingBottom: bottom + coveredHeight + 24 }}
        keyboardShouldPersistTaps="handled"
        // In a browser, a field would also lose the focus when the page scrolls to it.
        keyboardDismissMode={Platform.OS === "web" ? "none" : "on-drag"}
        automaticallyAdjustKeyboardInsets
        {...(isRefreshable &&
          Platform.OS !== "web" && {
            refreshControl: (
              <RefreshControl
                refreshing={isRefreshing}
                onRefresh={refresh}
                tintColor={hasPopcorn ? "transparent" : palette.muted}
                colors={[palette.accent]}
                progressBackgroundColor={palette.surface}
              />
            ),
          })}
      >
        {hasPopcorn && <RefreshPopcorn isRefreshing={isRefreshing} />}
        <ConnectionNotice />
        {children}
      </ScrollView>
    </View>
  );
}
