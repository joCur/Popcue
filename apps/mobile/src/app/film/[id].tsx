import { Stack, useIsFocused, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { Platform, ScrollView, StatusBar, Text, useColorScheme, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ConnectionNotice } from "../../components/connection-notice.tsx";
import { CountryNotice } from "../../components/country-notice.tsx";
import { FilmCast } from "../../components/film-cast.tsx";
import { FilmHero } from "../../components/film-hero.tsx";
import { FilmOpinion } from "../../components/film-opinion.tsx";
import { FilmReminder } from "../../components/film-reminder.tsx";
import { Loading } from "../../components/loading.tsx";
import { Message } from "../../components/message.tsx";
import { FilmReleaseDay } from "../../components/release-day.tsx";
import { useFilm, useFilmRequest } from "../../film.ts";
import { filmColors } from "../../film-colors.ts";
import { useFieldAboveKeyboard, useKeyboardHeight } from "../../keyboard.ts";
import { palettes } from "../../theme.ts";

export default function FilmScreen() {
  const { t } = useTranslation();
  const { top, left, right, bottom } = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const isFocused = useIsFocused();
  const { country } = useFilmRequest();
  const { data: film, isError, isPlaceholderData, refetch } = useFilm(id);
  const appearance = useColorScheme() === "dark" ? "dark" : "light";
  const colors = film && filmColors(film.poster, appearance);
  const surface = colors?.surface ?? palettes[appearance].background;
  const { pageRef, fieldRef, reveal } = useFieldAboveKeyboard();
  const keyboardHeight = useKeyboardHeight();

  return (
    <View
      testID="film-screen"
      className="flex-1"
      style={{
        paddingLeft: left,
        paddingRight: right,
        backgroundColor: surface,
        ...(colors && {
          backgroundImage: `linear-gradient(${surface} 55%, ${colors.depth})`,
        }),
      }}
    >
      {/* A dark poster makes the page dark in the light appearance too. The page stays mounted behind
          the next one, which has the colours of the app again. iOS ignores this and asks the screen. */}
      {Platform.OS === "android" && isFocused && colors && (
        <StatusBar barStyle={colors.isDark ? "light-content" : "dark-content"} />
      )}
      <Stack.Screen
        options={{
          headerTintColor: colors?.text ?? palettes[appearance].foreground,
          // On iOS the page scrolls behind the button of the system.
          headerTransparent: Platform.OS === "ios",
          headerStyle: { backgroundColor: Platform.OS === "ios" ? "transparent" : surface },
          // Android would not go back to the colour of the app when the page closes.
          ...(Platform.OS === "ios" &&
            colors && { statusBarStyle: colors.isDark ? "light" : "dark" }),
        }}
      />
      <ScrollView
        ref={pageRef}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerClassName="w-full max-w-2xl grow gap-6 self-center px-5 pt-2"
        contentContainerStyle={{
          // On Android the keyboard only covers the page, so its end could not be scrolled above it. iOS adds
          // this space itself.
          paddingBottom: bottom + 32 + (Platform.OS === "android" ? keyboardHeight : 0),
        }}
        keyboardShouldPersistTaps="handled"
        // In a browser, a field would also lose the focus when the page scrolls to it.
        keyboardDismissMode={Platform.OS === "web" ? "none" : "on-drag"}
        automaticallyAdjustKeyboardInsets
        onContentSizeChange={reveal}
      >
        <ConnectionNotice />
        {/* Without a country there is no release date to show. */}
        {country === null && <CountryNotice />}
        {film && colors && (
          <>
            <FilmHero
              film={film}
              colors={colors}
              isComplete={!isPlaceholderData}
              hasCountry={country !== null}
            />
            <FilmReminder id={film.id} colors={colors} />
            {/* A notification can show another film on the same page, which must not get the note. */}
            <FilmOpinion key={film.id} id={film.id} colors={colors} noteField={fieldRef} />
            {film.description && (
              <Text
                testID="film-description"
                className="text-body leading-[1.625rem]"
                style={{ color: colors.body }}
              >
                {film.description}
              </Text>
            )}
            <FilmCast cast={film.cast} colors={colors} />
          </>
        )}
        {!film &&
          (isError ? (
            <Message
              testID="film-failed"
              title={t("film.loadFailed")}
              action={{ testID: "retry-film", label: t("film.retry"), onPress: () => refetch() }}
            />
          ) : (
            <Loading />
          ))}
      </ScrollView>
      {Platform.OS === "ios" && (
        // The page scrolls below the clock of the system as well, whose colour goes with the surface and
        // not with what is on the poster there.
        <View
          pointerEvents="none"
          className="absolute top-0 right-0 left-0"
          style={{ height: top, backgroundColor: surface }}
        >
          <View
            className="absolute right-0 left-0 h-3"
            style={{
              top: "100%",
              backgroundImage: `linear-gradient(${surface}, ${surface}00)`,
            }}
          />
        </View>
      )}
      <FilmReleaseDay id={id} />
    </View>
  );
}
