import type { Poster, Rating } from "@popcue/contracts";
import { type Href, Link } from "expo-router";
import { useTranslation } from "react-i18next";
import { Platform, Pressable, Text, useColorScheme, useWindowDimensions, View } from "react-native";
import { filmColors, neutralColors } from "../film-colors.ts";
import { useFilmDate } from "../film-date.ts";
import { FilmDays } from "./film-days.tsx";
import { FilmPoster } from "./film-poster.tsx";
import { FilmRating } from "./film-rating.tsx";
import { compactMarkButtonSize } from "./mark-button.tsx";
import { SaveButton } from "./save-button.tsx";
import { SeenButton } from "./seen-button.tsx";

const buttonRight = 12;

// A film in a list. Only the large card has the colour of its poster.
export function FilmCard({
  title,
  poster,
  releaseDate,
  year,
  daysLeft,
  isLarge = false,
  hasDate = true,
  rating,
  note,
  save,
  seen,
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
  hasDate?: boolean;
  // What the user thinks of a film they have seen, which never has the large card.
  rating?: Rating | null;
  note?: string | null;
  // Puts a button in the place of the days, which then stand next to the date.
  save?: { isSaved: boolean; onToggle: () => void };
  // Puts the button for seen films there instead.
  seen?: { isSeen: boolean; onToggle: () => void };
  testID: string;
  // Where the card leads. Without it, it only shows the film.
  href?: Href;
  // Called before the page of the film opens.
  onPressIn?: () => void;
}) {
  // Where the text has less space than this, the rest moves below it. Browsers scale rem with the
  // text size, phones do not.
  const { fontScale } = useWindowDimensions();
  const textBasis = Platform.OS === "web" ? "8rem" : 128 * fontScale;
  const appearance = useColorScheme() === "dark" ? "dark" : "light";
  // In a list of many films, colours would look as if they meant something.
  const colors = isLarge ? filmColors(poster, appearance) : neutralColors(appearance);
  const { surface, text, quiet } = colors;
  const { t } = useTranslation();
  const hasButton = Boolean(save ?? seen);

  const { dateText, daysText } = useFilmDate(
    { releaseDate, year: year ?? null, daysLeft },
    hasButton ? "dayAndMonth" : "short",
  );

  const days = daysLeft !== undefined && !hasButton && (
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
      {hasDate && (
        <Text testID={`${testID}-date`} className="mt-0.5 text-note" style={{ color: quiet }}>
          {hasButton && daysText ? `${dateText} · ${daysText}` : dateText}
        </Text>
      )}
    </>
  );

  const plan = {
    testID,
    className: isLarge
      ? "flex-row flex-wrap gap-4 rounded-card-large p-4"
      : "flex-row flex-wrap items-center gap-x-3.5 gap-y-1.5 rounded-card p-2",
    style: { backgroundColor: surface },
  };
  const content = (
    <>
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
          style={{ paddingRight: hasButton ? compactMarkButtonSize + buttonRight : 12 }}
        >
          <View className="shrink grow" style={{ flexBasis: textBasis }}>
            {name}
          </View>
          {days}
          {rating && <FilmRating testID={`${testID}-rating`} rating={rating} color={text} />}
        </View>
      )}
      {note && (
        <Text
          testID={`${testID}-note`}
          className="basis-full px-2 pb-1.5 text-body"
          style={{ color: text }}
        >
          {note}
        </Text>
      )}
    </>
  );

  if (!href) {
    return <View {...plan}>{content}</View>;
  }
  return (
    <View>
      <Link href={href} asChild>
        <Link.AppleZoom>
          <Pressable
            {...plan}
            onPressIn={onPressIn}
            aria-label={[
              title,
              dateText,
              daysText,
              rating && t("seen.ratingValue", { rating }),
              note,
            ]
              .filter(Boolean)
              .join(", ")}
            className={`${plan.className} active:opacity-70`}
          >
            {content}
          </Pressable>
        </Link.AppleZoom>
      </Link>
      {hasButton && (
        <View className="absolute top-0 bottom-0 justify-center" style={{ right: buttonRight }}>
          {save && (
            <SaveButton
              testID={`${testID}-save`}
              title={title}
              isSaved={save.isSaved}
              isCompact
              colors={colors}
              onPress={save.onToggle}
            />
          )}
          {seen && (
            <SeenButton
              testID={`${testID}-seen`}
              title={title}
              isSeen={seen.isSeen}
              isCompact
              colors={colors}
              onPress={seen.onToggle}
            />
          )}
        </View>
      )}
    </View>
  );
}
