import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { type GestureResponderEvent, Pressable } from "react-native";
import type { FilmColors } from "../film-colors.ts";
import type { ScreenPoint } from "../watchlist.ts";
import { FilmButton } from "./film-button.tsx";

export const compactSaveButtonSize = 44;

// Saves a film or removes it.
export function SaveButton({
  title,
  isSaved,
  isCompact = false,
  colors,
  testID,
  onPress,
}: {
  title: string;
  isSaved: boolean;
  // Shows only the symbol.
  isCompact?: boolean;
  colors: FilmColors;
  testID: string;
  onPress: (at?: ScreenPoint) => void;
}) {
  const { t } = useTranslation();
  const label = t(isSaved ? "film.saved" : "film.save");
  const symbol = isSaved
    ? ({ ios: "bookmark.fill", android: "bookmark_added", web: "bookmark_added" } as const)
    : ({ ios: "bookmark", android: "bookmark_add", web: "bookmark_add" } as const);
  const checkbox = {
    role: "checkbox",
    testID,
    "aria-checked": isSaved,
    "aria-label": `${label}, ${title}`,
    onPress: ({ nativeEvent: { pageX, pageY } }: GestureResponderEvent) =>
      // A keyboard taps nowhere.
      onPress(pageX || pageY ? { x: pageX, y: pageY } : undefined),
  } as const;

  if (!isCompact) {
    // Saving is what the page is for. Once that is done, the button steps back.
    return (
      <FilmButton {...checkbox} label={label} symbol={symbol} isFilled={!isSaved} colors={colors} />
    );
  }
  return (
    <Pressable
      {...checkbox}
      className="items-center justify-center rounded-full active:opacity-60"
      style={{
        width: compactSaveButtonSize,
        height: compactSaveButtonSize,
        backgroundColor: isSaved ? colors.accent : colors.tint,
      }}
    >
      <SymbolView name={symbol} tintColor={isSaved ? colors.onAccent : colors.text} size={22} />
    </Pressable>
  );
}
