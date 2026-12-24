import { useTranslation } from "react-i18next";
import { ActivityIndicator, Text, View } from "react-native";
import { useFilmRequest } from "../film.ts";
import type { useFilmList } from "../film-lists.ts";
import { useFilmsBehindPage } from "../films-behind-page.ts";
import { formatDay } from "../format-day.ts";
import { useSavedOnArrival } from "../saved-on-arrival.ts";
import { inLargestUnit, type TimelineDay, toDays } from "../timeline.ts";
import { daysUntil, useToday } from "../today.ts";
import { FilmRow } from "./film-row.tsx";
import { FoldedFilms } from "./folded-films.tsx";
import { Loading } from "./loading.tsx";
import { Message } from "./message.tsx";

// A year ahead, a day without its year could be the next one or the one after it.
const daysWithoutYear = 365;

// Says when a day is and how far away.
function DayTitle({ day, isSmall = false }: { day: string; isSmall?: boolean }) {
  const { t, i18n } = useTranslation();
  const daysLeft = daysUntil(day, useToday());
  const { unit, count } = inLargestUnit(daysLeft);

  return (
    <View className="flex-row flex-wrap items-baseline gap-x-2">
      <Text
        role="heading"
        className={`text-foreground ${isSmall ? "font-bold text-name" : "font-heading text-section"}`}
      >
        {formatDay(day, i18n.language, daysLeft < daysWithoutYear ? "short" : "full")}
      </Text>
      <Text testID={`distance-${day}`} className="text-muted text-note">
        {daysLeft === 1 ? t("soon.tomorrow") : t(`soon.${unit}`, { count })}
      </Text>
    </View>
  );
}

function Day({ day, large, folded }: TimelineDay) {
  if (large.length === 0) {
    return (
      <View testID={`day-${day}`}>
        <FoldedFilms
          testID={`folded-${day}`}
          films={folded}
          heading={<DayTitle day={day} isSmall />}
        />
      </View>
    );
  }
  return (
    <View testID={`day-${day}`} className="gap-3">
      <DayTitle day={day} />
      <FilmRow films={large} posterWidth={136} isInTimeline />
      {folded.length > 0 && <FoldedFilms testID={`folded-${day}`} films={folded} />}
    </View>
  );
}

// The films that start next, by day.
export function Timeline({ pages, isFailed, hasMore, retry }: ReturnType<typeof useFilmList>) {
  const { t } = useTranslation();
  const { country } = useFilmRequest();
  const films = useFilmsBehindPage(pages?.flat(), "(tabs)");
  const savedIds = useSavedOnArrival("soon");

  if (country === null) {
    return null;
  }

  return (
    <View testID="timeline" className="grow gap-6">
      {toDays(films ?? [], savedIds).map((day) => (
        <Day key={day.day} {...day} />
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
