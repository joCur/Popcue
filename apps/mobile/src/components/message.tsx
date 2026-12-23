import { SymbolView, type SymbolViewProps } from "expo-symbols";
import type { ReactNode } from "react";
import { Text, useColorScheme, View } from "react-native";
import { palettes } from "../theme.ts";
import { Button } from "./button.tsx";
import { CenteredGroup } from "./centered-group.tsx";

const failure: SymbolViewProps["name"] = {
  ios: "exclamationmark.triangle",
  android: "warning",
  web: "warning",
};

// Says why a screen shows nothing else, and offers what somebody can do about it.
export function Message({
  symbol,
  picture,
  title,
  hint,
  action,
  testID,
}: {
  // Without a symbol or a picture, something went wrong.
  symbol?: SymbolViewProps["name"];
  picture?: ReactNode;
  title: string;
  hint?: string;
  action?: { testID: string; label: string; onPress: () => void };
  testID: string;
}) {
  const palette = palettes[useColorScheme() === "dark" ? "dark" : "light"];

  return (
    <CenteredGroup
      testID={testID}
      {...(symbol || picture ? { "aria-live": "polite" } : { role: "alert" })}
    >
      {picture ?? (
        <View className="mb-1 h-16 w-16 items-center justify-center rounded-full bg-tint">
          <SymbolView name={symbol ?? failure} tintColor={palette.foreground} size={28} />
        </View>
      )}
      <Text className="text-center font-bold text-foreground text-subtitle">{title}</Text>
      {hint && <Text className="text-center text-body text-muted">{hint}</Text>}
      {action && (
        <View className="mt-3">
          <Button {...action} />
        </View>
      )}
    </CenteredGroup>
  );
}
