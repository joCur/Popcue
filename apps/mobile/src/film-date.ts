import { useTranslation } from "react-i18next";
import { formatDay } from "./format-day.ts";

// Writes out when a film starts and how many days are left until then.
export function useFilmDate(
  {
    releaseDate,
    year,
    daysLeft,
  }: { releaseDate: string | null; year?: number | null; daysLeft?: number | undefined },
  upcomingFormat: "short" | "dayAndMonth",
): { dateText: string; daysText: string | undefined } {
  const { t, i18n } = useTranslation();
  const daysText =
    daysLeft === 0
      ? t("film.startsToday")
      : daysLeft === undefined
        ? undefined
        : t("film.daysLeft", { count: daysLeft });

  return {
    daysText,
    dateText: releaseDate
      ? formatDay(releaseDate, i18n.language, daysText ? upcomingFormat : "withYear")
      : (year?.toString() ?? t("film.dateOpen")),
  };
}
