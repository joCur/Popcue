import type { Poster } from "@popcue/contracts";
import { type Href, Link } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import {
  Image,
  type ImageStyle,
  type LayoutChangeEvent,
  Platform,
  Pressable,
  Text,
  useColorScheme,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { filmColors } from "../band-colors.ts";
import { formatDay } from "../format-day.ts";
import { compactSaveButtonSize, SaveButton } from "./save-button.tsx";

// Posters are two units wide and three high.
const openPoster: ImageStyle = { width: 152, height: 228, marginLeft: "auto" };
// Shows the upper part of the poster without a strip at the very top, where faces are rare. In a
// high band the poster fills the height.
const closedPoster = {
  position: "absolute",
  top: -12,
  right: 0,
  bottom: 0,
  width: 92,
  minHeight: 138,
} as const satisfies ImageStyle;

const heightAnimation = {
  duration: 320,
  easing: Easing.bezier(0.2, 0.8, 0.2, 1),
  reduceMotion: ReduceMotion.System,
};

function closedNumberSize(daysLeft: number): string {
  if (daysLeft === 0) {
    return "text-3xl leading-9";
  }
  return daysLeft > 99 ? "text-[2.875rem] leading-[3rem]" : "text-6xl leading-[3.375rem]";
}

export function FilmBand({
  title,
  poster,
  releaseDate,
  year,
  daysLeft,
  reminderDate,
  minHeight = 88,
  isOpen,
  isSaved,
  testID,
  href,
  onPress,
  onToggleSaved,
}: {
  title: string;
  poster: Poster | null;
  // Calendar days as YYYY-MM-DD. Null while no date is known in the country of the user.
  releaseDate: string | null;
  // Shown where the release date is not known.
  year?: number | null;
  reminderDate?: string;
  // 0 for a film that starts today, and left out where there is nothing to wait for.
  daysLeft?: number;
  minHeight?: number;
  isOpen: boolean;
  isSaved: boolean;
  testID: string;
  // The page of the film, which the open band leads to.
  href: Href;
  onPress: () => void;
  onToggleSaved: () => void;
}) {
  const { t, i18n } = useTranslation();
  // Where the text has less space than this, number, text and poster move below each other. Browsers
  // scale rem with the text size, phones do not.
  const { fontScale } = useWindowDimensions();
  const textBasis = Platform.OS === "web" ? "8rem" : 128 * fontScale;
  const appearance = useColorScheme() === "dark" ? "dark" : "light";
  const colors = filmColors(poster, appearance);
  const { surface, text } = colors;

  // Undefined until the band is measured, so that it appears at its full height.
  const height = useSharedValue<number | undefined>(undefined);
  const heightStyle = useAnimatedStyle(() => ({ height: height.get() }));
  const followContent = ({ nativeEvent }: LayoutChangeEvent) => {
    const measured = nativeEvent.layout.height;
    height.set(height.get() === undefined ? measured : withTiming(measured, heightAnimation));
  };

  const startsToday = daysLeft === 0;
  const daysText = startsToday
    ? t("film.startsToday")
    : daysLeft !== undefined && t("film.daysLeft", { count: daysLeft });
  const closedFormat = daysLeft === undefined ? "withYear" : "short";
  const dateText = releaseDate
    ? formatDay(releaseDate, i18n.language, isOpen ? "full" : closedFormat)
    : (year?.toString() ?? t("film.dateOpen"));
  const reminderText =
    isOpen && reminderDate
      ? t("film.reminder", { date: formatDay(reminderDate, i18n.language, "reminder") })
      : null;
  const color = { color: text };
  const saveButton = {
    title,
    isSaved,
    colors,
    testID: `${testID}-save`,
    onPress: onToggleSaved,
  };
  const saveButtonRight = poster ? closedPoster.width : 8;

  return (
    <Animated.View style={[{ backgroundColor: surface, overflow: "hidden" }, heightStyle]}>
      <View onLayout={followContent}>
        <Pressable
          role="button"
          testID={testID}
          aria-expanded={isOpen}
          aria-label={[title, dateText, daysText, reminderText].filter(Boolean).join(", ")}
          onPress={onPress}
          className="flex-row flex-wrap content-center items-center pl-5"
          // The neighbouring bands would cover an outline around the band.
          style={{ minHeight, outlineOffset: -4 }}
        >
          {isOpen ? (
            <View
              className="shrink grow self-end pt-1 pr-3 pb-3.5"
              style={{ flexBasis: textBasis }}
            >
              {daysLeft !== undefined && (
                <>
                  <Text
                    testID={`${testID}-days`}
                    className={`font-number ${startsToday ? "text-7xl leading-[4.4rem]" : "text-[5.75rem] leading-[5.2rem]"}`}
                    style={color}
                  >
                    {startsToday ? t("film.today") : daysLeft}
                  </Text>
                  <Text className="mb-2.5 font-heading text-[1.625rem] leading-6" style={color}>
                    {startsToday ? t("film.todayUnit") : t("film.daysUnit", { count: daysLeft })}
                  </Text>
                </>
              )}
              <Text className="font-bold text-xl leading-6" style={color}>
                {title}
              </Text>
              <Text
                testID={`${testID}-date`}
                className="mt-1 font-medium text-[0.9375rem] leading-5"
                style={color}
              >
                {dateText}
              </Text>
              {reminderText && (
                <Text
                  testID={`${testID}-reminder`}
                  className="font-medium text-[0.9375rem] leading-5"
                  style={color}
                >
                  {reminderText}
                </Text>
              )}
            </View>
          ) : (
            <View
              className="shrink grow flex-row flex-wrap items-center py-2.5"
              style={{ paddingRight: saveButtonRight + compactSaveButtonSize + 4 }}
            >
              {daysLeft !== undefined && (
                <Text
                  testID={`${testID}-days`}
                  className={`min-w-[4.5rem] pr-3 font-number ${closedNumberSize(daysLeft)}`}
                  style={color}
                >
                  {startsToday ? t("film.today") : daysLeft}
                </Text>
              )}
              <View className="shrink grow gap-0.5" style={{ flexBasis: textBasis }}>
                <Text className="font-bold text-[1.0625rem] leading-[1.2rem]" style={color}>
                  {title}
                </Text>
                <Text
                  testID={`${testID}-date`}
                  className="font-medium text-sm leading-[1.1rem]"
                  style={color}
                >
                  {dateText}
                </Text>
              </View>
            </View>
          )}
          {poster && (
            <Image
              testID={`${testID}-poster`}
              aria-hidden
              source={{ uri: poster.url }}
              resizeMode="cover"
              style={isOpen ? openPoster : closedPoster}
            />
          )}
        </Pressable>
        {isOpen ? (
          <View className="flex-row flex-wrap items-center justify-between gap-x-5 pr-4 pb-3 pl-5">
            <SaveButton {...saveButton} />
            <Link href={href} asChild>
              <Pressable
                testID={`${testID}-link`}
                className="min-h-[52px] shrink flex-row items-center gap-2 py-3 active:opacity-60"
              >
                <Text className="shrink font-bold text-base" style={color}>
                  {t("film.more")}
                </Text>
                <SymbolView
                  name={{ ios: "chevron.right", android: "chevron_right", web: "chevron_right" }}
                  tintColor={text}
                  size={20}
                />
              </Pressable>
            </Link>
          </View>
        ) : (
          <View
            className="absolute top-0 bottom-0 justify-center"
            style={{ right: saveButtonRight }}
          >
            <SaveButton {...saveButton} isCompact />
          </View>
        )}
      </View>
    </Animated.View>
  );
}
