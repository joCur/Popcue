import { memo } from "react";
import { Image, type ImageSourcePropType, View } from "react-native";
import Animated, { type SharedValue, useAnimatedStyle } from "react-native-reanimated";
import type { ShownPiece } from "../popcorn.ts";
import { poseAt } from "../popcorn-throw.ts";

const bucketFront: ImageSourcePropType = require("../../assets/popcorn/bucket.png");
const bucketHeap: ImageSourcePropType = require("../../assets/popcorn/heap.png");
// In the order of the balls in popcorn-throw.ts.
const piecePictures: ImageSourcePropType[] = [
  require("../../assets/popcorn/piece-1.png"),
  require("../../assets/popcorn/piece-2.png"),
  require("../../assets/popcorn/piece-3.png"),
  require("../../assets/popcorn/piece-4.png"),
  require("../../assets/popcorn/piece-5.png"),
  require("../../assets/popcorn/piece-6.png"),
];

// Sizes of the pictures in heights of the bucket.
export const bucketWidth = 405 / 312;
const heapHeight = 195 / 312;
const heapBottom = 351 / 416;
const pieceSize = 264 / 416;
// The floor is seen slightly from above, so what is nearer is lower on the screen.
const lookDown = 0.2;

// The bucket of the app icon. The popcorn in it jumps higher than the bucket itself.
export function PopcornBucket({
  height,
  squeezed,
  leaning,
}: {
  height: number;
  squeezed: SharedValue<number>;
  leaning: SharedValue<number>;
}) {
  const width = height * bucketWidth;
  const bucketStyle = useAnimatedStyle(() => ({
    transform: [
      { rotate: `${leaning.value * 0.022}rad` },
      { scaleX: 1 + 0.03 * squeezed.value },
      { scaleY: 1 - 0.05 * squeezed.value },
    ],
  }));
  const heapStyle = useAnimatedStyle(() => ({
    transform: [{ scaleY: 1 - 0.07 * squeezed.value }],
  }));

  return (
    <Animated.View style={[{ width, height, transformOrigin: "bottom" }, bucketStyle]}>
      <Animated.View
        style={[
          {
            position: "absolute",
            bottom: height * heapBottom,
            width,
            height: height * heapHeight,
            transformOrigin: "bottom",
          },
          heapStyle,
        ]}
      >
        <Image source={bucketHeap} fadeDuration={0} style={{ width: "100%", height: "100%" }} />
      </Animated.View>
      <Image source={bucketFront} fadeDuration={0} style={{ width, height }} />
    </Animated.View>
  );
}

const PieceView = memo(function PieceView({
  shown: { id, piece, path, played, leavesAt, entersAt, pops },
  layer,
  bucketHeight,
}: {
  shown: ShownPiece;
  // "always behind" is for a piece that lies behind the bucket.
  layer: "behind" | "in front" | "always behind";
  bucketHeight: number;
}) {
  const box = pieceSize * bucketHeight;
  const { picture, size, isMirrored } = piece;
  const style = useAnimatedStyle(() => {
    const seconds = played.value;
    const { x, y, z, angle } = poseAt(path, seconds);
    const isBehind = seconds < leavesAt || seconds > entersAt;
    // A kernel that pops is tiny at first and then, for a moment, larger than it will be.
    const popped =
      seconds < 0.09 ? 0.2 + 11 * seconds : 1 + 0.19 * Math.exp(-14 * (seconds - 0.09));
    const scale = size * (pops ? popped : 1);
    return {
      opacity: layer === "always behind" || isBehind === (layer === "behind") ? 1 : 0,
      transform: [
        { translateX: x * bucketHeight },
        { translateY: (z * lookDown - y) * bucketHeight },
        { rotate: `${-angle}rad` },
        { scaleX: isMirrored ? -scale : scale },
        { scaleY: scale },
      ],
    };
  });
  const source = piecePictures[picture];

  return (
    <Animated.View
      testID={layer === "behind" ? undefined : `popcorn-${id}`}
      style={[
        { position: "absolute", left: -box / 2, top: -box / 2, width: box, height: box },
        style,
      ]}
    >
      {source && <Image source={source} fadeDuration={0} style={{ width: box, height: box }} />}
    </Animated.View>
  );
});

// How near a lying piece is. What is nearer covers the rest, and the bucket is at 0.
function nearness({ lying }: ShownPiece): number {
  return lying ? lying.z + lying.y * lookDown : Number.POSITIVE_INFINITY;
}

// The pieces behind or in front of the bucket. Its place is the middle of the bucket's base.
export function PopcornPieces({
  pieces,
  layer,
  bucketHeight,
}: {
  pieces: ShownPiece[];
  layer: "behind" | "in front";
  bucketHeight: number;
}) {
  const sorted = [...pieces].sort((a, b) => nearness(a) - nearness(b));

  return (
    <View aria-hidden pointerEvents="none" style={{ position: "absolute" }}>
      {sorted.map((shown) => {
        const isAlwaysBehind = nearness(shown) < 0;
        if (layer === "in front" ? isAlwaysBehind : !isAlwaysBehind && !shown.isMoving) {
          return null;
        }
        return (
          <PieceView
            key={shown.id}
            shown={shown}
            layer={isAlwaysBehind ? "always behind" : layer}
            bucketHeight={bucketHeight}
          />
        );
      })}
    </View>
  );
}
