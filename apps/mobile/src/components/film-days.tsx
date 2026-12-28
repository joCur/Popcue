import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";

// The typeface leaves 0.24 of the size empty above its digits and 0.27 below them. The line has to
// keep this space, or iOS cuts the digits off, so the margins take it away again.
export const numberSizes = {
  24: "text-[1.5rem] leading-[1.8rem] mt-[-0.36rem] mb-[-0.405rem]",
  34: "text-[2.125rem] leading-[2.55rem] mt-[-0.51rem] mb-[-0.574rem]",
  48: "text-[3rem] leading-[3.6rem] mt-[-0.72rem] mb-[-0.81rem]",
  64: "text-[4rem] leading-[4.8rem] mt-[-0.96rem] mb-[-1.08rem]",
  88: "text-[5.5rem] leading-[6.6rem] mt-[-1.32rem] mb-[-1.485rem]",
  112: "text-[7rem] leading-[8.4rem] mt-[-1.68rem] mb-[-1.89rem]",
};

const looks = {
  small: { number: 34, longNumber: 34, word: 24, unit: "text-note", group: "items-end gap-0.5" },
  large: { number: 88, longNumber: 64, word: 48, unit: "text-subtitle", group: "gap-1.5" },
  page: { number: 112, longNumber: 88, word: 64, unit: "text-section", group: "gap-2" },
} as const;

// The days until a film starts as a large number, or the word for today.
export function FilmDays({
  daysLeft,
  size,
  color,
  testID,
}: {
  // 0 for a film that starts today.
  daysLeft: number;
  size: keyof typeof looks;
  color: string;
  testID: string;
}) {
  const { t } = useTranslation();
  const { number, longNumber, word, unit, group } = looks[size];
  const startsToday = daysLeft === 0;
  const numberSize = daysLeft > 999 ? longNumber : number;

  return (
    <View className={group}>
      <Text
        testID={testID}
        className={`font-number ${numberSizes[startsToday ? word : numberSize]}`}
        style={{ color }}
        // The others are large enough for everybody and would no longer fit next to the poster.
        {...(size !== "small" && { maxFontSizeMultiplier: 1 })}
      >
        {startsToday ? t("film.today") : daysLeft}
      </Text>
      <Text className={`font-heading ${unit}`} style={{ color }}>
        {startsToday ? t("film.todayUnit") : t("film.daysUnit", { count: daysLeft })}
      </Text>
    </View>
  );
}
