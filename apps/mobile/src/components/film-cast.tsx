import type { Actor } from "@popcue/contracts";
import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Image, Platform, ScrollView, Text, View } from "react-native";
import type { FilmColors } from "../film-colors.ts";

const photoWidth = 104;

function ActorTile({
  actor: { id, name, role, photoUrl },
  colors: { text, quiet, tint },
}: {
  actor: Actor;
  colors: FilmColors;
}) {
  const { t } = useTranslation();

  return (
    <View testID={`actor-${id}`} accessible className="gap-2" style={{ width: photoWidth }}>
      <View
        className="items-center justify-center overflow-hidden rounded-poster"
        // Photos of people are two units wide and three high at TMDB.
        style={{ height: photoWidth * 1.5, backgroundColor: tint }}
      >
        {photoUrl ? (
          <Image
            testID={`actor-${id}-photo`}
            aria-hidden
            source={{ uri: photoUrl }}
            resizeMode="cover"
            style={{ width: "100%", height: "100%" }}
          />
        ) : (
          <SymbolView
            name={{ ios: "person.fill", android: "person", web: "person" }}
            tintColor={text}
            size={40}
          />
        )}
      </View>
      <View>
        <Text className="font-semibold text-note" style={{ color: text }}>
          {name}
        </Text>
        {role && (
          <Text testID={`actor-${id}-role`} className="text-note" style={{ color: quiet }}>
            {role.isVoice ? t("film.voiceRole", { role: role.name }) : role.name}
          </Text>
        )}
      </View>
    </View>
  );
}

// Shows who plays in a film, next to each other up to the edges of the screen and beyond.
export function FilmCast({ cast, colors }: { cast: Actor[]; colors: FilmColors }) {
  const { t } = useTranslation();

  if (cast.length === 0) {
    return null;
  }
  return (
    <View testID="film-cast" className="gap-3">
      <Text role="heading" className="font-heading text-section" style={{ color: colors.text }}>
        {t("film.cast")}
      </Text>
      <ScrollView
        horizontal
        // With a mouse, the bar is the only way to go on.
        showsHorizontalScrollIndicator={Platform.OS === "web"}
        className="-mx-5"
        contentContainerClassName="gap-3 px-5"
      >
        {cast.map((actor) => (
          <ActorTile key={actor.id} actor={actor} colors={colors} />
        ))}
      </ScrollView>
    </View>
  );
}
