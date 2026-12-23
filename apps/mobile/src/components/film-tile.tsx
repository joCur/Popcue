import type { Poster } from "@popcue/contracts";
import { type Href, Link } from "expo-router";
import { Pressable, Text, useColorScheme, View } from "react-native";
import { neutralColors } from "../film-colors.ts";
import { useFilmDate } from "../film-date.ts";
import type { ScreenPoint } from "../watchlist.ts";
import { FilmPoster } from "./film-poster.tsx";
import { SaveButton } from "./save-button.tsx";

const buttonDistance = 8;

// A film in a row that goes on sideways, with a poster that is large enough to browse by.
export function FilmTile({
  title,
  poster,
  releaseDate,
  year,
  daysLeft,
  posterWidth,
  save,
  testID,
  href,
  onPressIn,
}: {
  title: string;
  poster: Poster | null;
  // A calendar day as YYYY-MM-DD. Null while none is known in the country of the user.
  releaseDate: string | null;
  // Shown where the release date is not known.
  year: number | null;
  // 0 for a film that starts today, and left out where there is nothing to wait for.
  daysLeft?: number;
  posterWidth: number;
  save: { isSaved: boolean; onToggle: (from?: ScreenPoint) => void };
  testID: string;
  href: Href;
  // Called before the page of the film opens.
  onPressIn: () => void;
}) {
  const colors = neutralColors(useColorScheme() === "dark" ? "dark" : "light");
  const { dateText, daysText } = useFilmDate({ releaseDate, year, daysLeft }, "dayAndMonth");

  return (
    <View style={{ width: posterWidth }}>
      <Link href={href} asChild>
        <Link.AppleZoom>
          <Pressable
            testID={testID}
            onPressIn={onPressIn}
            aria-label={[title, dateText, daysText].filter(Boolean).join(", ")}
            className="gap-2 active:opacity-70"
          >
            <FilmPoster
              testID={`${testID}-poster`}
              poster={poster}
              colors={colors}
              width={posterWidth}
            />
            <View>
              {/* A longer title would leave a gap below all others in the row. */}
              <Text
                numberOfLines={2}
                className="font-bold text-note"
                style={{ color: colors.text }}
              >
                {title}
              </Text>
              <Text testID={`${testID}-date`} className="text-note" style={{ color: colors.quiet }}>
                {dateText}
              </Text>
            </View>
          </Pressable>
        </Link.AppleZoom>
      </Link>
      <View
        className="absolute"
        // The title on a poster is mostly at the bottom.
        style={{ right: buttonDistance, top: buttonDistance }}
      >
        <SaveButton
          testID={`${testID}-save`}
          title={title}
          isSaved={save.isSaved}
          isCompact
          // A tint would let the poster shine through.
          colors={{ ...colors, tint: colors.surface }}
          onPress={save.onToggle}
        />
      </View>
    </View>
  );
}
