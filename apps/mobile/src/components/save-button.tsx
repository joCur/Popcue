import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, Text } from "react-native";
import type { BandColors } from "../band-colors.ts";

export const compactSaveButtonSize = 44;

// Saves a film or removes it, in the colours of the film. Filled means saved.
export function SaveButton({
  title,
  isSaved,
  isCompact = false,
  colors: { surface, text },
  testID,
  onPress,
}: {
  title: string;
  isSaved: boolean;
  // Shows only the symbol.
  isCompact?: boolean;
  colors: BandColors;
  testID: string;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const label = t(isSaved ? "film.saved" : "film.save");
  const color = isSaved ? surface : text;

  return (
    <Pressable
      role="checkbox"
      testID={testID}
      aria-checked={isSaved}
      aria-label={`${label}, ${title}`}
      onPress={onPress}
      className={`items-center justify-center active:opacity-60 ${isCompact ? "" : "min-h-[52px] flex-row gap-2 border-2 py-2.5 pr-4 pl-3"}`}
      style={[
        { borderColor: text, backgroundColor: isSaved ? text : "transparent" },
        isCompact && { width: compactSaveButtonSize, height: compactSaveButtonSize },
      ]}
    >
      <SymbolView
        name={
          isSaved
            ? { ios: "bookmark.fill", android: "bookmark_added", web: "bookmark_added" }
            : { ios: "bookmark", android: "bookmark_add", web: "bookmark_add" }
        }
        tintColor={color}
        size={24}
      />
      {!isCompact && (
        <Text className="shrink font-bold text-base" style={{ color }}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}
