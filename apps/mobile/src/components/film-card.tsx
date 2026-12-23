import type { Poster } from "@popcue/contracts";
import { type Href, Link } from "expo-router";
import { useTranslation } from "react-i18next";
import { Platform, Pressable, Text, useColorScheme, useWindowDimensions, View } from "react-native";
import { filmColors, neutralColors } from "../film-colors.ts";
import { formatDay } from "../format-day.ts";
import { FilmDays } from "./film-days.tsx";
import { FilmPoster } from "./film-poster.tsx";
import { compactSaveButtonSize, SaveButton } from "./save-button.tsx";

const saveButtonRight = 12;

// A film in a list, which leads to its page. Only the large card has the colour of its poster.
export function FilmCard({
  title,
  poster,
  releaseDate,
  year,
  daysLeft,
  isLarge = false,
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
  year?: number | null;
  // 0 for a film that starts today, and left out where there is nothing to wait for.
  daysLeft?: number;
  isLarge?: boolean;
  // Puts a button in the place of the days, which then stand next to the date.
  save?: { isSaved: boolean; onToggle: () => void };
  testID: string;
  href: Href;
  // Called before the page of the film opens.
  onPressIn?: () => void;
}) {
  const { t, i18n } = useTranslation();
  // Where the text has less space than this, the rest moves below it. Browsers scale rem with the
  // text size, phones do not.
  const { fontScale } = useWindowDimensions();
  const textBasis = Platform.OS === "web" ? "8rem" : 128 * fontScale;
  const appearance = useColorScheme() === "dark" ? "dark" : "light";
  // In a list of many films, colours would look as if they meant something.
  const colors = isLarge ? filmColors(poster, appearance) : neutralColors(appearance);
  const { surface, text, quiet } = colors;

  const daysText =
    daysLeft === 0
      ? t("film.startsToday")
      : daysLeft !== undefined && t("film.daysLeft", { count: daysLeft });
  const upcomingFormat = save ? "dayAndMonth" : "short";
  const dateText = releaseDate
    ? formatDay(releaseDate, i18n.language, daysText ? upcomingFormat : "withYear")
    : (year?.toString() ?? t("film.dateOpen"));

  const days = daysLeft !== undefined && !save && (
    <FilmDays
      testID={`${testID}-days`}
      daysLeft={daysLeft}
      size={isLarge ? "large" : "small"}
      color={text}
    />
  );
  const name = (
    <>
      <Text
        className={isLarge ? "font-heading text-subtitle" : "font-bold text-name"}
        style={{ color: text }}
      >
        {title}
      </Text>
      <Text testID={`${testID}-date`} className="mt-0.5 text-note" style={{ color: quiet }}>
        {save && daysText ? `${dateText} · ${daysText}` : dateText}
      </Text>
    </>
  );

  return (
    <View>
      <Link href={href} asChild>
        <Link.AppleZoom>
          <Pressable
            testID={testID}
            onPressIn={onPressIn}
            aria-label={[title, dateText, daysText].filter(Boolean).join(", ")}
            className={
              isLarge
                ? "flex-row flex-wrap gap-4 rounded-card-large p-4 active:opacity-70"
                : "flex-row items-center gap-3.5 rounded-card p-2 active:opacity-70"
            }
            style={{ backgroundColor: surface }}
          >
            <FilmPoster
              testID={`${testID}-poster`}
              poster={poster}
              colors={colors}
              width={isLarge ? 144 : 52}
            />
            {isLarge ? (
              <View className="shrink grow justify-between gap-4" style={{ flexBasis: textBasis }}>
                {days}
                <View className="mt-auto">{name}</View>
              </View>
            ) : (
              <View
                className="shrink grow basis-0 flex-row flex-wrap items-center gap-x-3 gap-y-2 py-1"
                style={{ paddingRight: save ? compactSaveButtonSize + saveButtonRight : 12 }}
              >
                <View className="shrink grow" style={{ flexBasis: textBasis }}>
                  {name}
                </View>
                {days}
              </View>
            )}
          </Pressable>
        </Link.AppleZoom>
      </Link>
      {save && (
        <View className="absolute top-0 bottom-0 justify-center" style={{ right: saveButtonRight }}>
          <SaveButton
            testID={`${testID}-save`}
            title={title}
            isSaved={save.isSaved}
            isCompact
            colors={colors}
            onPress={save.onToggle}
          />
        </View>
      )}
    </View>
  );
}
