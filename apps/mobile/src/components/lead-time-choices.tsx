import { type LeadTime, leadTimes } from "@popcue/contracts";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";
import type { FilmColors } from "../film-colors.ts";

export function LeadTimeChoice({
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

// Offers every lead time by its number of weeks. Belongs into a radio group.
export function LeadTimeChoices({
  testID,
  chosen,
  colors,
  onChoose,
}: {
  // Each choice gets it as well, followed by its days.
  testID: string;
  // Null while none of them is.
  chosen: number | null;
  colors: FilmColors;
  onChoose: (leadTimeDays: LeadTime) => void;
}) {
  const { t } = useTranslation();

  return (
    <View className="flex-row flex-wrap gap-2">
      {leadTimes.map((days) => (
        <LeadTimeChoice
          key={days}
          testID={`${testID}-${days}`}
          text={String(days / 7)}
          label={t("leadTime.weeks", { count: days / 7 })}
          isChosen={days === chosen}
          colors={colors}
          onPress={() => onChoose(days)}
        />
      ))}
    </View>
  );
}
