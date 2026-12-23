import "../../src/global.css";
import { type ComponentProps, useState } from "react";
import { ScrollView } from "react-native";
import { FilmCard } from "../../src/components/film-card.tsx";
import { useAppFonts } from "../../src/fonts.ts";
import { initI18n } from "../../src/i18n.ts";

interface Film extends Omit<ComponentProps<typeof FilmCard>, "save" | "href" | "onPressIn"> {
  hasSaveButton?: boolean;
}

initI18n();

const films: Film[] = JSON.parse(new URLSearchParams(window.location.search).get("films") ?? "[]");

export default function FilmCardsPage() {
  const [savedFilms, setSavedFilms] = useState<string[]>([]);

  if (!useAppFonts()) {
    return null;
  }
  return (
    <ScrollView className="bg-background" contentContainerClassName="gap-2 p-5">
      {films.map(({ hasSaveButton, ...film }) => (
        <FilmCard
          key={film.testID}
          {...film}
          {...(hasSaveButton && {
            save: {
              isSaved: savedFilms.includes(film.testID),
              onToggle: () => setSavedFilms([...savedFilms, film.testID]),
            },
          })}
          href="/"
        />
      ))}
    </ScrollView>
  );
}
