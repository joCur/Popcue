import type { BrowsableFilm } from "@popcue/contracts";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, Text, useColorScheme, View } from "react-native";
import { palettes } from "../theme.ts";
import { FilmList } from "./film-list.tsx";

// Shows films of a day as a single line, and one below the other after a tap on it.
export function FoldedFilms({
  films,
  hasMore,
  testID,
}: {
  films: BrowsableFilm[];
  // Whether they come after other films of the same day.
  hasMore: boolean;
  testID: string;
}) {
  const { t } = useTranslation();
  const palette = palettes[useColorScheme() === "dark" ? "dark" : "light"];
  const [isOpen, setIsOpen] = useState(false);
  const titles = films.map(({ title }) => title).join(", ");
  const count = t(hasMore ? "soon.moreFilms" : "soon.films", { count: films.length });

  return (
    <View className="gap-2">
      <Pressable
        role="button"
        testID={testID}
        aria-expanded={isOpen}
        aria-label={isOpen ? count : `${count}, ${titles}`}
        onPress={() => setIsOpen(!isOpen)}
        className="min-h-[56px] flex-row items-center gap-3 active:opacity-60"
      >
        <View className="shrink grow basis-0">
          <Text className="font-bold text-foreground text-note">{count}</Text>
          {!isOpen && (
            <Text numberOfLines={1} className="text-muted text-note">
              {titles}
            </Text>
          )}
        </View>
        <SymbolView
          name={
            isOpen
              ? { ios: "chevron.up", android: "keyboard_arrow_up", web: "keyboard_arrow_up" }
              : { ios: "chevron.down", android: "keyboard_arrow_down", web: "keyboard_arrow_down" }
          }
          tintColor={palette.muted}
          size={24}
        />
      </Pressable>
      {isOpen && <FilmList films={films} hasDates={false} />}
    </View>
  );
}
