import { memo } from "react";
import { Image, type ImageSourcePropType, View } from "react-native";
import Animated, { type SharedValue, useAnimatedStyle } from "react-native-reanimated";
import { lookDown, nearness, type ShownPiece } from "../popcorn.ts";
import { fadeLength } from "../popcorn-sweep.ts";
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
export const filledHeight = heapBottom + heapHeight;
const pieceSize = 264 / 416;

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
  shown: { id, piece, path, played, leavesAt, entersAt, fadesAt },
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
    const isShown = layer === "always behind" || isBehind === (layer === "behind");
    return {
      opacity: isShown ? Math.min(Math.max(1 - (x - fadesAt) / fadeLength, 0), 1) : 0,
      transform: [
        { translateX: x * bucketHeight },
        { translateY: (z * lookDown - y) * bucketHeight },
        { rotate: `${-angle}rad` },
        { scaleX: isMirrored ? -size : size },
        { scaleY: size },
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

function byNearness(a: ShownPiece, b: ShownPiece): number {
  if (a.lying && b.lying) {
    return nearness(a.lying) - nearness(b.lying);
  }
  return Number(!a.lying) - Number(!b.lying);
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
  const sorted = [...pieces].sort(byNearness);

  return (
    <View aria-hidden pointerEvents="none" style={{ position: "absolute" }}>
      {sorted.map((shown) => {
        const { isBehindBucket, isMoving } = shown;
        if (layer === "in front" ? isBehindBucket : !isBehindBucket && !isMoving) {
          return null;
        }
        return (
          <PieceView
            key={shown.id}
            shown={shown}
            layer={isBehindBucket ? "always behind" : layer}
            bucketHeight={bucketHeight}
          />
        );
      })}
    </View>
  );
}
