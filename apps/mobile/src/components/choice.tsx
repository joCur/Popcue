import { Pressable, Text } from "react-native";
import type { FilmColors } from "../film-colors.ts";

// One of several values. Belongs into a radio group.
export function Choice({
  testID,
  text,
  label,
  isChosen,
  colors: { text: color, tint, accent, onAccent },
  onPress,
}: {
  testID: string;
  text: string;
  // What a screen reader says, where the text alone is too short for it.
  label?: string;
  isChosen: boolean;
  colors: FilmColors;
  onPress: () => void;
}) {
  return (
    <Pressable
      role="radio"
      testID={testID}
      aria-checked={isChosen}
      aria-label={label ?? text}
      onPress={onPress}
      className="min-h-[44px] grow items-center justify-center rounded-full px-3 py-2 active:opacity-70"
      style={{ backgroundColor: isChosen ? accent : tint }}
    >
      <Text
        className="text-center font-semibold text-body"
        style={{ color: isChosen ? onAccent : color }}
      >
        {text}
      </Text>
    </Pressable>
  );
}
