import type { FilmResponse } from "@popcue/contracts";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Image, Pressable, Text, useColorScheme, useWindowDimensions, View } from "react-native";
import { filmColors } from "../band-colors.ts";
import { formatDay } from "../format-day.ts";
import { daysUntil, useToday } from "../today.ts";
import { useSavedFilms } from "../watchlist.ts";
import { SaveButton } from "./save-button.tsx";
import { TrailerPlayer } from "./trailer-player.tsx";

// From here on, the poster fits next to the title.
const wideWindow = 700;
const maxPosterWidth = 300;

// The top of a film's page, in the colour of its poster like its band in the lists.
export function FilmHero({
  film: { id, title, poster, releaseDate, trailer },
  hasCountry,
}: {
  film: FilmResponse;
  // Without one, the release date says nothing.
  hasCountry: boolean;
}) {
  const { t, i18n } = useTranslation();
  const { width } = useWindowDimensions();
  const [isPlaying, setIsPlaying] = useState(false);
  const { isSaved, toggleSaved } = useSavedFilms();
  const colors = filmColors(poster, useColorScheme() === "dark" ? "dark" : "light");
  const { surface, text } = colors;
  const color = { color: text };
  const isWide = width >= wideWindow;
  const posterWidth = Math.min(width * 0.56, maxPosterWidth);
  const today = useToday();
  const daysLeft = releaseDate ? daysUntil(releaseDate, today) : 0;

  const summary = (
    <View className="items-start px-5 pt-4 pb-6">
      <Text
        role="heading"
        testID="film-title"
        className="font-heading text-4xl leading-[2.5rem] tracking-[-0.5px]"
        style={color}
      >
        {title}
      </Text>
      {hasCountry && (
        <Text testID="film-release-date" className="mt-1.5 font-medium text-lg" style={color}>
          {releaseDate ? formatDay(releaseDate, i18n.language, "full") : t("film.dateOpen")}
        </Text>
      )}
      <View className="mt-5 flex-row flex-wrap gap-3">
        {trailer && (
          <Pressable
            role="button"
            testID="play-trailer"
            onPress={() => setIsPlaying(true)}
            className="min-h-[52px] flex-row items-center gap-2 py-3 pr-5 pl-4 active:opacity-70"
            style={{ backgroundColor: text }}
          >
            <SymbolView
              name={{ ios: "play.fill", android: "play_arrow", web: "play_arrow" }}
              tintColor={surface}
              size={24}
            />
            <Text className="shrink font-bold text-base" style={{ color: surface }}>
              {t("film.playTrailer")}
            </Text>
          </Pressable>
        )}
        <SaveButton
          testID="save-film"
          title={title}
          isSaved={isSaved(id)}
          colors={colors}
          onPress={() => toggleSaved({ id, title })}
        />
      </View>
    </View>
  );

  return (
    <View style={{ backgroundColor: surface }}>
      <View className="flex-row flex-wrap justify-end">
        <View className="shrink grow self-end">
          {daysLeft > 0 && (
            <View className="px-5 pt-4">
              <Text className="font-number text-[7rem] leading-[6.5rem]" style={color}>
                {daysLeft}
              </Text>
              <Text className="font-heading text-3xl leading-8" style={color}>
                {t("film.daysUnit", { count: daysLeft })}
              </Text>
            </View>
          )}
          {isWide && summary}
        </View>
        {poster && (
          <Image
            testID="film-poster"
            aria-hidden
            source={{ uri: poster.url }}
            resizeMode="cover"
            style={{ width: posterWidth, height: posterWidth * 1.5 }}
          />
        )}
      </View>
      {!isWide && summary}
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
