import type { LeadTime } from "@popcue/contracts";
import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";
import type { FilmColors } from "../film-colors.ts";
import { formatDay } from "../format-day.ts";
import { useDefaultLeadTime } from "../lead-time.ts";
import { findReminderDay, useToday } from "../today.ts";
import { useChangeWatchlist, useSavedFilm } from "../watchlist.ts";
import { Choice } from "./choice.tsx";
import { LeadTimeChoices } from "./lead-time-choices.tsx";

// Tells when the reminder of a saved film comes and lets the user choose another time for it. Shows
// nothing for a film that is not saved or has already started.
export function FilmReminder({ id, colors }: { id: number; colors: FilmColors }) {
  const { t, i18n } = useTranslation();
  const today = useToday();
  const film = useSavedFilm(id);
  const { data: defaultLeadTime } = useDefaultLeadTime();
  const { mutate: changeWatchlist } = useChangeWatchlist();

  if (!film || film.isOut || defaultLeadTime === undefined) {
    return null;
  }
  const { releaseDate, leadTimeDays: ownLeadTime } = film;
  const leadTimeDays = ownLeadTime ?? defaultLeadTime;
  const leadTime = t("leadTime.beforeRelease", { count: leadTimeDays / 7 });
  const day = findReminderDay(releaseDate, leadTimeDays, today);
  const isDefault = ownLeadTime === null;
  const color = { color: colors.text };
  const choose = (chosen: LeadTime | null) =>
    changeWatchlist({ action: "setLeadTime", id, leadTimeDays: chosen });

  return (
    <View
      testID="film-reminder"
      className="gap-4 rounded-card p-4"
      style={{ backgroundColor: colors.tint }}
    >
      <View className="flex-row items-center gap-3">
        <SymbolView
          name={{ ios: "bell", android: "notifications", web: "notifications" }}
          tintColor={colors.text}
          size={24}
        />
        <View className="shrink grow">
          <Text role="heading" className="font-semibold text-body" style={color}>
            {t("leadTime.reminder")}
          </Text>
          <Text testID="film-reminder-time" className="text-note" style={color}>
            {day
              ? t("leadTime.withDay", {
                  leadTime,
                  day: formatDay(day, i18n.language, "dayAndMonth"),
                })
              : leadTime}
          </Text>
          {releaseDate && !day && (
            <Text testID="film-reminder-passed" className="text-note" style={color}>
              {t("leadTime.passed")}
            </Text>
          )}
        </View>
      </View>
      <View role="radiogroup" aria-label={t("leadTime.reminder")} className="gap-2">
        <LeadTimeChoices
          testID="film-lead-time"
          chosen={ownLeadTime}
          colors={colors}
          onChoose={choose}
        />
        <Choice
          testID="film-lead-time-default"
          text={`${t("leadTime.default")}, ${t("leadTime.weeks", { count: defaultLeadTime / 7 })}`}
          isChosen={isDefault}
          colors={colors}
          onPress={() => choose(null)}
        />
      </View>
    </View>
  );
}
