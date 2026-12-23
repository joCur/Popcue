import { Image, type ImageSourcePropType } from "react-native";

const popcorn: ImageSourcePropType = require("../../assets/popcorn.png");

// The popcorn bucket of the app icon.
export function Popcorn({ height }: { height: number }) {
  return (
    <Image
      source={popcorn}
      aria-hidden
      resizeMode="contain"
      style={{ width: (height * 325) / 480, height }}
    />
  );
}
