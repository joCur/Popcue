import { type LeadTime, leadTimes } from "@popcue/contracts";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";

export function LeadTimeChoice({
  testID,
  label,
  isChosen,
  className,
  onPress,
  children,
}: {
  testID: string;
  label: string;
  isChosen: boolean;
  className: string;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <Pressable
      role="radio"
      testID={testID}
      aria-checked={isChosen}
      aria-label={label}
      onPress={onPress}
      className={`min-h-[60px] items-center active:opacity-60 ${isChosen ? "bg-foreground" : "bg-surface"} ${className}`}
    >
      {children}
    </Pressable>
  );
}

// Offers every lead time by its number of weeks. Belongs into a radio group.
export function LeadTimeChoices({
  testID,
  chosen,
  onChoose,
}: {
  // Each choice gets it as well, followed by its days.
  testID: string;
  // Null while none of them is.
  chosen: number | null;
  onChoose: (leadTimeDays: LeadTime) => void;
}) {
  const { t } = useTranslation();

  return (
    <View className="flex-row gap-2">
      {leadTimes.map((days) => {
        const isChosen = days === chosen;
        return (
          <LeadTimeChoice
            key={days}
            testID={`${testID}-${days}`}
            label={t("leadTime.weeks", { count: days / 7 })}
            isChosen={isChosen}
            className="flex-1 justify-center"
            onPress={() => onChoose(days)}
          >
            <Text
              className={`font-number text-4xl ${isChosen ? "text-background" : "text-foreground"}`}
            >
              {days / 7}
            </Text>
          </LeadTimeChoice>
        );
      })}
    </View>
  );
}
