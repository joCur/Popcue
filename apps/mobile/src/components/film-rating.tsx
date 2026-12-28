import type { Rating } from "@popcue/contracts";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";
import { numberSizes } from "./film-days.tsx";

// What the user thinks of a film, as a number in the place of the days until it starts.
export function FilmRating({
  rating,
  color,
  testID,
}: {
  rating: Rating;
  color: string;
  testID: string;
}) {
  const { t } = useTranslation();

  return (
    <View className="items-end gap-0.5">
      <Text testID={testID} className={`font-number ${numberSizes[34]}`} style={{ color }}>
        {rating}
      </Text>
      <Text className="font-heading text-note" style={{ color }}>
        {t("seen.ratingUnit")}
      </Text>
    </View>
  );
}
