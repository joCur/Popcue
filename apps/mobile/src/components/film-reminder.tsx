import type { LeadTime } from "@popcue/contracts";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";
import { formatDay } from "../format-day.ts";
import { useDefaultLeadTime } from "../lead-time.ts";
import { findReminderDay, useToday } from "../today.ts";
import { useChangeWatchlist, useSavedFilm } from "../watchlist.ts";
import { LeadTimeChoice, LeadTimeChoices } from "./lead-time-choices.tsx";

// Tells when the reminder of a saved film comes and lets the user choose another time for it. Shows
// nothing for a film that is not saved or has already started.
export function FilmReminder({ id }: { id: number }) {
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
  const defaultColor = isDefault ? "text-background" : "text-foreground";
  const choose = (chosen: LeadTime | null) =>
    changeWatchlist({ action: "setLeadTime", id, leadTimeDays: chosen });

  return (
    <View testID="film-reminder" className="w-full max-w-md gap-4 px-5 pt-6">
      <View className="gap-1">
        <Text role="heading" className="font-heading text-2xl text-foreground">
          {t("leadTime.reminder")}
        </Text>
        <Text testID="film-reminder-time" className="font-medium text-base text-foreground">
          {day
            ? t("leadTime.withDay", { leadTime, day: formatDay(day, i18n.language, "reminder") })
            : leadTime}
        </Text>
        {releaseDate && !day && (
          <Text testID="film-reminder-passed" className="font-medium text-base text-muted">
            {t("leadTime.passed")}
          </Text>
        )}
      </View>
      <View role="radiogroup" aria-label={t("leadTime.reminder")} className="gap-2">
        <LeadTimeChoice
          testID="film-lead-time-default"
          label={`${t("leadTime.default")}, ${t("leadTime.weeks", { count: defaultLeadTime / 7 })}`}
          isChosen={isDefault}
          className="flex-row flex-wrap content-center justify-between gap-x-3 px-4 py-3"
          onPress={() => choose(null)}
        >
          <Text className={`font-bold text-base ${defaultColor}`}>{t("leadTime.default")}</Text>
          <Text className={`font-medium text-base ${defaultColor}`}>
            {t("leadTime.weeks", { count: defaultLeadTime / 7 })}
          </Text>
        </LeadTimeChoice>
        <LeadTimeChoices testID="film-lead-time" chosen={ownLeadTime} onChoose={choose} />
      </View>
    </View>
  );
}
