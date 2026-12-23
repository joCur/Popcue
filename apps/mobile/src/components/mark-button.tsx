import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { Pressable } from "react-native";
import type { FilmColors } from "../film-colors.ts";
import { FilmButton } from "./film-button.tsx";

export const compactMarkButtonSize = 44;

// Puts a film on a list of the user or takes it off again.
export function MarkButton({
  title,
  label,
  symbol,
  isMarked,
  isCompact = false,
  colors,
  testID,
  onPress,
}: {
  title: string;
  label: string;
  symbol: SymbolViewProps["name"];
  isMarked: boolean;
  // Shows only the symbol.
  isCompact?: boolean;
  colors: FilmColors;
  testID: string;
  onPress: () => void;
}) {
  const checkbox = {
    role: "checkbox",
    testID,
    "aria-checked": isMarked,
    "aria-label": `${label}, ${title}`,
    onPress,
  } as const;

  if (!isCompact) {
    // This is what the page is for. Once it is done, the button steps back.
    return (
      <FilmButton
        {...checkbox}
        label={label}
        symbol={symbol}
        isFilled={!isMarked}
        colors={colors}
      />
    );
  }
  return (
    <Pressable
      {...checkbox}
      className="items-center justify-center rounded-full active:opacity-60"
      style={{
        width: compactMarkButtonSize,
        height: compactMarkButtonSize,
        backgroundColor: isMarked ? colors.accent : colors.tint,
      }}
    >
      <SymbolView name={symbol} tintColor={isMarked ? colors.onAccent : colors.text} size={22} />
    </Pressable>
  );
}
