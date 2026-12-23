import { useCalendars, Weekday } from "expo-localization";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Text, View } from "react-native";
import { useFilmRequest } from "../film.ts";
import type { useFilmList } from "../film-lists.ts";
import { useFilmsBehindPage } from "../films-behind-page.ts";
import { formatDay } from "../format-day.ts";
import { useSavedOnArrival } from "../saved-on-arrival.ts";
import { startOfWeek, type TimelineDay, toWeeks } from "../timeline.ts";
import { useToday } from "../today.ts";
import { FilmRow } from "./film-row.tsx";
import { FoldedFilms } from "./folded-films.tsx";
import { Loading } from "./loading.tsx";
import { Message } from "./message.tsx";

function Day({ day, large, folded }: TimelineDay) {
  const { i18n } = useTranslation();

  return (
    <View testID={`day-${day}`} className="flex-row gap-3">
      <View
        role="heading"
        aria-level={3}
        aria-label={formatDay(day, i18n.language, "full")}
        accessible
        className="w-10 items-center pt-2"
      >
        <Text className="text-muted text-note" maxFontSizeMultiplier={1.2}>
          {formatDay(day, i18n.language, "weekday")}
        </Text>
        <Text
          className="font-number text-[1.5rem] text-foreground leading-[1.8rem]"
          maxFontSizeMultiplier={1.2}
        >
          {formatDay(day, i18n.language, "dayOfMonth")}
        </Text>
      </View>
      <View className="shrink grow basis-0 gap-1">
        {large.length > 0 && <FilmRow films={large} posterWidth={136} isInTimeline />}
        {folded.length > 0 && (
          <FoldedFilms testID={`folded-${day}`} films={folded} hasMore={large.length > 0} />
        )}
      </View>
    </View>
  );
}

// The films that start next, by week and day.
export function Timeline({ pages, isFailed, hasMore, retry }: ReturnType<typeof useFilmList>) {
  const { t, i18n } = useTranslation();
  const { country } = useFilmRequest();
  const today = new Date(useToday()).toISOString().slice(0, 10);
  // Browsers do not tell it.
  const firstWeekday = useCalendars()[0].firstWeekday ?? Weekday.MONDAY;
  const films = useFilmsBehindPage(pages?.flat(), "(tabs)");
  const savedIds = useSavedOnArrival("soon");

  if (country === null) {
    return null;
  }

  function nameWeek(start: string): string {
    if (start === startOfWeek(today, firstWeekday)) {
      return t("soon.thisWeek");
    }
    if (start === startOfWeek(today, firstWeekday, 1)) {
      return t("soon.nextWeek");
    }
    const isThisYear = start.slice(0, 4) === today.slice(0, 4);
    return t("soon.weekOf", {
      day: formatDay(start, i18n.language, isThisYear ? "dayAndMonth" : "withYear"),
    });
  }

  return (
    <View testID="timeline" className="grow gap-7">
      {toWeeks(films ?? [], savedIds, firstWeekday).map(({ start, days }) => (
        <View key={start} testID={`week-${start}`} className="gap-4">
          <Text role="heading" aria-level={2} className="font-heading text-foreground text-section">
            {nameWeek(start)}
          </Text>
          {days.map((day) => (
            <Day key={day.day} {...day} />
          ))}
        </View>
      ))}
      {isFailed ? (
        <Message
          testID="timeline-failed"
          title={t("soon.loadFailed")}
          action={{ testID: "retry-timeline", label: t("soon.retry"), onPress: retry }}
        />
      ) : !films ? (
        <Loading />
      ) : hasMore ? (
        <ActivityIndicator />
      ) : (
        films.length === 0 && (
          <Message
            testID="timeline-empty"
            symbol={{ ios: "film", android: "movie", web: "movie" }}
            title={t("soon.empty")}
          />
        )
      )}
    </View>
  );
}
