import type { ReactNode } from "react";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ConnectionNotice } from "./connection-notice.tsx";

export function Screen({
  title,
  testID,
  children,
}: {
  title: string;
  testID: string;
  children: ReactNode;
}) {
  // NativeWind's own classes for this, such as pt-safe, have no effect on the phone, because they
  // never see the provider that Expo Router renders.
  const { top, left, right } = useSafeAreaInsets();

  return (
    <View
      testID={testID}
      className="flex-1 bg-background"
      style={{ paddingTop: top, paddingLeft: left, paddingRight: right }}
    >
      <ScrollView contentContainerClassName="gap-4 px-5 py-6">
        <Text role="heading" className="font-bold text-3xl text-foreground">
          {title}
        </Text>
        <ConnectionNotice />
        {children}
      </ScrollView>
    </View>
  );
}
