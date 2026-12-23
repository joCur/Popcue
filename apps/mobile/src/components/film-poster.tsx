import type { Poster } from "@popcue/contracts";
import { SymbolView } from "expo-symbols";
import { Image, View } from "react-native";
import type { FilmColors } from "../film-colors.ts";

// Shows a poster as a whole, or a tile of the same size for a film without one.
export function FilmPoster({
  poster,
  colors: { text, tint },
  width,
  testID,
}: {
  poster: Poster | null;
  colors: FilmColors;
  width: number;
  testID: string;
}) {
  return (
    <View
      className="items-center justify-center overflow-hidden rounded-poster"
      // Posters are two units wide and three high.
      style={{ width, height: width * 1.5, backgroundColor: tint }}
    >
      {poster ? (
        <Image
          testID={testID}
          aria-hidden
          source={{ uri: poster.url }}
          resizeMode="cover"
          style={{ width: "100%", height: "100%" }}
        />
      ) : (
        <SymbolView
          name={{ ios: "film", android: "movie", web: "movie" }}
          tintColor={text}
          size={Math.min(width / 2, 48)}
        />
      )}
    </View>
  );
}
