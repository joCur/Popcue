import type { BrowsableFilm } from "@popcue/contracts";
import { SymbolView } from "expo-symbols";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, Text, useColorScheme, View } from "react-native";
import { palettes } from "../theme.ts";
import { FilmList } from "./film-list.tsx";

// Shows how many films there are and their titles, and the films themselves after a tap on that.
export function FoldedFilms({
  films,
  heading,
  testID,
}: {
  films: BrowsableFilm[];
  // For all films of a day. Without it, these come after others.
  heading?: ReactNode;
  testID: string;
}) {
  const { t } = useTranslation();
  const palette = palettes[useColorScheme() === "dark" ? "dark" : "light"];
  const [isOpen, setIsOpen] = useState(false);
  const titles = films.map(({ title }) => title).join(", ");
  const count = t(heading ? "soon.films" : "soon.moreFilms", { count: films.length });
  const details = heading ? (isOpen ? count : `${count}: ${titles}`) : !isOpen && titles;

  return (
    <View className="gap-2">
      <Pressable
        role="button"
        testID={testID}
        aria-expanded={isOpen}
        onPress={() => setIsOpen(!isOpen)}
        className="min-h-[52px] flex-row items-center gap-3 active:opacity-60"
      >
        <View className="shrink grow basis-0">
          {heading ?? <Text className="font-bold text-foreground text-note">{count}</Text>}
          {details && (
            <Text numberOfLines={1} className="text-muted text-note">
              {details}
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
