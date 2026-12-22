import type { ReactNode } from "react";
import { ScrollView, Text, View } from "react-native";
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
  return (
    <View testID={testID} className="flex-1 bg-background pt-safe">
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
