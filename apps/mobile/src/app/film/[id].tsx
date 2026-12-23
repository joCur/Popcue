import { Stack, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Platform, ScrollView, Text, useColorScheme, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "../../components/button.tsx";
import { ConnectionNotice } from "../../components/connection-notice.tsx";
import { CountryNotice } from "../../components/country-notice.tsx";
import { FilmHero } from "../../components/film-hero.tsx";
import { FilmReminder } from "../../components/film-reminder.tsx";
import { useFilm, useFilmRequest } from "../../film.ts";
import { filmColors } from "../../film-colors.ts";
import { palettes } from "../../theme.ts";

export default function FilmScreen() {
  const { t } = useTranslation();
  const { left, right, bottom } = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { country } = useFilmRequest();
  const { data: film, isError, isPlaceholderData, refetch } = useFilm(id);
  const appearance = useColorScheme() === "dark" ? "dark" : "light";
  const colors = film && filmColors(film.poster, appearance);
  const surface = colors?.surface ?? palettes[appearance].background;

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
      <Stack.Screen
        options={{
          headerTintColor: colors?.text ?? palettes[appearance].foreground,
          // On iOS the page scrolls behind the button of the system.
          headerTransparent: Platform.OS === "ios",
          headerStyle: { backgroundColor: Platform.OS === "ios" ? "transparent" : surface },
        }}
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerClassName="w-full max-w-2xl gap-6 self-center px-5 pt-2"
        contentContainerStyle={{ paddingBottom: bottom + 32 }}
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
            {film.description && (
              <Text
                testID="film-description"
                className="text-body leading-[1.625rem]"
                style={{ color: colors.body }}
              >
                {film.description}
              </Text>
            )}
          </>
        )}
        {!film &&
          (isError ? (
            <View role="alert" testID="film-failed" className="w-full max-w-md gap-4">
              <Text className="font-bold text-foreground text-name">{t("film.loadFailed")}</Text>
              <Button testID="retry-film" label={t("film.retry")} onPress={() => refetch()} />
            </View>
          ) : (
            <ActivityIndicator className="pt-6" />
          ))}
      </ScrollView>
    </View>
  );
}
