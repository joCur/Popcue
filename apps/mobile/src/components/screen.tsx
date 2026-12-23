import { type ReactNode, type Ref, useEffect, useRef } from "react";
import {
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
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

// Often enough to go on before somebody sees the end.
const scrollEventMs = 100;

// Calls back again and again while less than another screen of content is left below.
function useNearEnd(onNearEnd: (() => void) | undefined) {
  const position = useRef({ offset: 0, height: 0, contentHeight: 0 });
  // Browsers report the height of the screen a moment later and to the handler of an earlier render,
  // which knows nothing of what has been loaded since.
  const latest = useRef(onNearEnd);

  function check() {
    const { offset, height, contentHeight } = position.current;
    if (height > 0 && contentHeight - offset - height < height) {
      latest.current?.();
    }
  }

  function update(change: Partial<typeof position.current>) {
    Object.assign(position.current, change);
    check();
  }

  // As long as the content does not fill the screen, it can grow without another event.
  useEffect(() => {
    latest.current = onNearEnd;
    check();
  });

  return {
    onLayout: ({ nativeEvent }: LayoutChangeEvent) => update({ height: nativeEvent.layout.height }),
    onContentSizeChange: (_: number, contentHeight: number) => update({ contentHeight }),
    onScroll: ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) =>
      update({ offset: nativeEvent.contentOffset.y }),
    scrollEventThrottle: scrollEventMs,
  };
}

export function Screen({
  testID,
  bar,
  scrollRef,
  coveredHeight = 0,
  isRefreshable = false,
  onNearEnd,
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
  // Called again and again while the end of the content is near.
  onNearEnd?: () => void;
  children: ReactNode;
}) {
  const { left, right, bottom } = useSafeAreaInsets();
  const { isRefreshing, refresh } = useRefresh();
  const nearEnd = useNearEnd(onNearEnd);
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
        {...(onNearEnd && nearEnd)}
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
