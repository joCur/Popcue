import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { Pressable, type PressableProps, Text } from "react-native";
import type { FilmColors } from "../film-colors.ts";

// A button on the page of a film. Buttons next to each other are equally wide.
export function FilmButton({
  label,
  symbol,
  isFilled = false,
  colors: { text, tint, accent, onAccent },
  ...pressable
}: {
  label: string;
  symbol: SymbolViewProps["name"];
  // For the button that matters most.
  isFilled?: boolean;
  colors: FilmColors;
} & Pick<PressableProps, "role" | "testID" | "aria-checked" | "aria-label" | "onPress">) {
  const color = isFilled ? onAccent : text;

  return (
    <Pressable
      role="button"
      {...pressable}
      className="min-h-[52px] grow basis-36 flex-row items-center justify-center gap-2 rounded-full px-4 py-3 active:opacity-70"
      style={{ backgroundColor: isFilled ? accent : tint }}
    >
      <SymbolView name={symbol} tintColor={color} size={22} />
      <Text className="shrink font-semibold text-body" style={{ color }}>
        {label}
      </Text>
    </Pressable>
  );
}
