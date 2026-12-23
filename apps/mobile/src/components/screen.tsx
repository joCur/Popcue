import type { ReactNode, Ref } from "react";
import { Platform, ScrollView, type ScrollViewInstance, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ConnectionNotice } from "./connection-notice.tsx";

export function Screen({
  testID,
  bar,
  scrollRef,
  coveredHeight = 0,
  children,
}: {
  testID: string;
  // Stays above the content while it is scrolled.
  bar?: ReactNode;
  scrollRef?: Ref<ScrollViewInstance>;
  // Of a bar that lies on the lower end of the screen.
  coveredHeight?: number;
  children: ReactNode;
}) {
  const { left, right, bottom } = useSafeAreaInsets();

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
      >
        <ConnectionNotice />
        {children}
      </ScrollView>
    </View>
  );
}
