import type { ReactNode, Ref } from "react";
import { Platform, ScrollView, type ScrollViewInstance, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ConnectionNotice } from "./connection-notice.tsx";

export function Screen({
  testID,
  heading,
  scrollRef,
  children,
}: {
  testID: string;
  heading?: ReactNode;
  scrollRef?: Ref<ScrollViewInstance>;
  children: ReactNode;
}) {
  const { left, right, bottom } = useSafeAreaInsets();

  return (
    <View
      testID={testID}
      className="flex-1 bg-background"
      style={{ paddingLeft: left, paddingRight: right }}
    >
      <ScrollView
        {...(scrollRef && { ref: scrollRef })}
        contentContainerClassName="gap-4 px-5 pt-6"
        contentContainerStyle={{ paddingBottom: bottom + 24 }}
        keyboardShouldPersistTaps="handled"
        // In a browser, a field would also lose the focus when the page scrolls to it.
        keyboardDismissMode={Platform.OS === "web" ? "none" : "on-drag"}
        automaticallyAdjustKeyboardInsets
      >
        {heading}
        <ConnectionNotice />
        {children}
      </ScrollView>
    </View>
  );
}
