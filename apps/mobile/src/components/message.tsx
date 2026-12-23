import { SymbolView, type SymbolViewProps } from "expo-symbols";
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
  symbol = failure,
  title,
  hint,
  action,
  testID,
}: {
  // Without one, something went wrong.
  symbol?: SymbolViewProps["name"];
  title: string;
  hint?: string;
  action?: { testID: string; label: string; onPress: () => void };
  testID: string;
}) {
  const palette = palettes[useColorScheme() === "dark" ? "dark" : "light"];

  return (
    <CenteredGroup
      testID={testID}
      {...(symbol === failure ? { role: "alert" } : { "aria-live": "polite" })}
    >
      <View className="mb-1 h-16 w-16 items-center justify-center rounded-full bg-tint">
        <SymbolView name={symbol} tintColor={palette.foreground} size={28} />
      </View>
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
