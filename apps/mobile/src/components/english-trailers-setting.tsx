import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Platform, Switch, Text, useColorScheme, View } from "react-native";
import { useChooseEnglishTrailers, useEnglishTrailers } from "../english-trailers.ts";
import { palettes } from "../theme.ts";

// Shows nothing while the app is in English, because its trailers are as well.
export function EnglishTrailersSetting() {
  const { t, i18n } = useTranslation();
  const palette = palettes[useColorScheme() === "dark" ? "dark" : "light"];
  const { data: saved } = useEnglishTrailers();
  const { mutate: choose, isError } = useChooseEnglishTrailers();
  // The switch of the system jumps back unless its value changes in the same moment.
  const [tapped, setTapped] = useState<boolean>();

  if (saved === undefined || i18n.resolvedLanguage === "en") {
    return null;
  }
  return (
    <View className="mb-6 w-full max-w-md gap-4">
      <Text role="heading" className="font-heading text-section text-foreground">
        {t("trailers.heading")}
      </Text>
      <Text className="text-body text-muted">{t("trailers.hint")}</Text>
      <View className="min-h-[52px] flex-row items-center justify-between gap-3 rounded-full bg-surface px-5 py-3">
        <Text className="shrink font-semibold text-body text-foreground">
          {t("trailers.english")}
        </Text>
        <Switch
          testID="english-trailers"
          aria-label={t("trailers.english")}
          value={tapped ?? saved}
          onValueChange={(isOn) => {
            setTapped(isOn);
            choose(isOn, { onError: () => setTapped(undefined) });
          }}
          trackColor={{ true: palette.accent, false: palette.border }}
          thumbColor={palette["on-accent"]}
          {...(Platform.OS === "web" && { activeThumbColor: palette["on-accent"] })}
        />
      </View>
      {isError && (
        <Text
          role="alert"
          testID="save-english-trailers-failed"
          className="font-semibold text-body text-foreground"
        >
          {t("trailers.saveFailed")}
        </Text>
      )}
    </View>
  );
}
