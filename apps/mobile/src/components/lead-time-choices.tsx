import { type LeadTime, leadTimes } from "@popcue/contracts";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import type { FilmColors } from "../film-colors.ts";
import { Choice } from "./choice.tsx";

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
        <Choice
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
