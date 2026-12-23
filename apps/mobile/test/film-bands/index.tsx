import "../../src/global.css";
import { type ComponentProps, useState } from "react";
import { ScrollView } from "react-native";
import { FilmBand } from "../../src/components/film-band.tsx";
import { useAppFonts } from "../../src/fonts.ts";
import { initI18n } from "../../src/i18n.ts";

type Film = Omit<ComponentProps<typeof FilmBand>, "isOpen" | "href" | "onPress">;

initI18n();

const films: Film[] = JSON.parse(new URLSearchParams(window.location.search).get("films") ?? "[]");

export default function FilmBandsPage() {
  const [openBand, setOpenBand] = useState<string | null>(null);

  if (!useAppFonts()) {
    return null;
  }
  return (
    <ScrollView className="bg-background">
      {films.map((film) => (
        <FilmBand
          key={film.testID}
          {...film}
          isOpen={film.testID === openBand}
          href="/"
          onPress={() => setOpenBand(film.testID === openBand ? null : film.testID)}
        />
      ))}
    </ScrollView>
  );
}
