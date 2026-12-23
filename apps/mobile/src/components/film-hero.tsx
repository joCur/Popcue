import type { FilmResponse } from "@popcue/contracts";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Platform, Text, useWindowDimensions, View } from "react-native";
import type { FilmColors } from "../film-colors.ts";
import { formatDay } from "../format-day.ts";
import { daysUntil, useToday } from "../today.ts";
import { useSavedFilms } from "../watchlist.ts";
import { FilmButton } from "./film-button.tsx";
import { FilmDays } from "./film-days.tsx";
import { FilmPoster } from "./film-poster.tsx";
import { SaveButton } from "./save-button.tsx";
import { TrailerPlayer } from "./trailer-player.tsx";

const maxPosterWidth = 240;
// Below this, the largest number no longer fits next to the poster.
const narrowWindow = 360;

// The top of a film's page: poster, days and release date like on its large card, then its title and
// what somebody can do with it.
export function FilmHero({
  film: { id, title, poster, releaseDate, runtime, genres, trailer },
  colors,
  isComplete,
  hasCountry,
}: {
  film: FilmResponse;
  colors: FilmColors;
  // False while only what a list knew about the film is there.
  isComplete: boolean;
  // Without one, the release date says nothing.
  hasCountry: boolean;
}) {
  const { t, i18n } = useTranslation();
  const { width, fontScale } = useWindowDimensions();
  const [isPlaying, setIsPlaying] = useState(false);
  const { isSaved, toggleSaved } = useSavedFilms();
  const today = useToday();
  const daysLeft = releaseDate ? daysUntil(releaseDate, today) : -1;
  const { text, quiet } = colors;
  const facts = [
    genres.map(({ id: genre, name }) => t(`genres.${genre}`, { defaultValue: name })).join(", "),
    runtime && t("film.runtime", { count: runtime }),
  ].filter(Boolean);

  return (
    <View className="gap-5">
      <View className="flex-row flex-wrap gap-4">
        <FilmPoster
          testID="film-poster"
          poster={poster}
          colors={colors}
          width={Math.min(Math.round(width * 0.42), maxPosterWidth)}
        />
        <View
          className="shrink grow justify-between gap-4"
          style={{ flexBasis: Platform.OS === "web" ? "7rem" : 112 * fontScale }}
        >
          {daysLeft >= 0 && (
            <FilmDays
              testID="film-days"
              daysLeft={daysLeft}
              size={width < narrowWindow ? "large" : "page"}
              color={text}
            />
          )}
          {hasCountry && (
            <View className="mt-auto">
              <Text className="text-note" style={{ color: quiet }}>
                {t("film.release")}
              </Text>
              <Text
                testID="film-release-date"
                className="font-bold text-name"
                style={{ color: text }}
              >
                {releaseDate ? formatDay(releaseDate, i18n.language, "full") : t("film.dateOpen")}
              </Text>
            </View>
          )}
        </View>
      </View>
      <View className="gap-1.5">
        <Text
          role="heading"
          testID="film-title"
          className="font-heading text-film"
          style={{ color: text }}
        >
          {title}
        </Text>
        {facts.length > 0 && (
          <Text testID="film-facts" className="text-note" style={{ color: quiet }}>
            {facts.join(" · ")}
          </Text>
        )}
      </View>
      <View className="flex-row flex-wrap gap-2.5">
        <SaveButton
          testID="save-film"
          title={title}
          isSaved={isSaved(id)}
          colors={colors}
          onPress={(from) => toggleSaved({ id, title }, from)}
        />
        {trailer && (
          <FilmButton
            testID="play-trailer"
            label={t("film.playTrailer")}
            aria-label={t("film.trailer", { title })}
            symbol={{ ios: "play.fill", android: "play_arrow", web: "play_arrow" }}
            colors={colors}
            onPress={() => setIsPlaying(true)}
          />
        )}
        {/* Keeps the place of the trailer, so that the button next to it does not change its size. */}
        {!isComplete && <View className="grow basis-36" />}
      </View>
      {trailer && isPlaying && (
        <TrailerPlayer
          youtubeId={trailer.youtubeId}
          title={title}
          onClose={() => setIsPlaying(false)}
        />
      )}
    </View>
  );
}
