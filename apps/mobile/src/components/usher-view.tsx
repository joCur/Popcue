import type { ReactNode } from "react";
import { Image, type ImageSourcePropType } from "react-native";
import Animated, { type SharedValue, useAnimatedStyle } from "react-native-reanimated";
import { lookDown, type Usher } from "../popcorn.ts";
import { strokeAt, usherAt, usherOpacityAt } from "../popcorn-sweep.ts";

type Part = { source: ImageSourcePropType; x: number; y: number; width: number; height: number };

// The parts in the coordinates of the drawing, and where they turn.
const torso: Part = {
  source: require("../../assets/popcorn/usher.png"),
  x: 59,
  y: 165,
  width: 329,
  height: 351,
};
const leg = {
  source: require("../../assets/popcorn/usher-leg.png"),
  width: 78,
  height: 155,
  hip: { x: 33, y: 34 },
};
const farSleeve: Part = {
  source: require("../../assets/popcorn/usher-sleeve.png"),
  x: 297,
  y: 370,
  width: 51,
  height: 100,
};
const broom: Part = {
  source: require("../../assets/popcorn/usher-broom.png"),
  x: 116,
  y: 325,
  width: 333,
  height: 266,
};
const nearHip = { x: 125, y: 470 };
const farHip = { x: 241, y: 462 };
const shoulder = { x: 150, y: 365 };
const feet = { x: 195, y: 589 };
// Has room for all parts in every position.
const drawing = { x: 40, y: 160, width: 430, height: 440 };
const unitsPerHeight = 313;
const legLength = feet.y - nearHip.y;

// Nearer to the viewer than the bucket.
const depth = 0.55;
const stepLength = 0.36;
const stride = 0.44;
const strokeTurn = 0.07;
const strokeShift = 0.05;

function strideAt(way: Usher["way"], time: number): number {
  "worklet";
  return stride * Math.sin((Math.PI * usherAt(way, time)) / stepLength);
}

function Leg({
  hip,
  side,
  usher: { way, walked },
  scale,
}: {
  hip: { x: number; y: number };
  side: 1 | -1;
  usher: Usher;
  scale: number;
}) {
  const style = useAnimatedStyle(() => ({
    transform: [{ rotate: `${side * strideAt(way, walked.value)}rad` }],
  }));
  const { source, width, height } = leg;
  return (
    <Animated.View
      style={[
        {
          position: "absolute",
          left: (hip.x - leg.hip.x - drawing.x) * scale,
          top: (hip.y - leg.hip.y - drawing.y) * scale,
          transformOrigin: [leg.hip.x * scale, leg.hip.y * scale, 0],
        },
        style,
      ]}
    >
      <Image
        source={source}
        fadeDuration={0}
        style={{ width: width * scale, height: height * scale }}
      />
    </Animated.View>
  );
}

function PartView({ part, scale }: { part: Part; scale: number }) {
  return (
    <Image
      source={part.source}
      fadeDuration={0}
      style={{
        position: "absolute",
        left: (part.x - drawing.x) * scale,
        top: (part.y - drawing.y) * scale,
        width: part.width * scale,
        height: part.height * scale,
      }}
    />
  );
}

// Everything that moves with the broom.
function Arms({
  walked,
  scale,
  children,
}: {
  walked: SharedValue<number>;
  scale: number;
  children: ReactNode;
}) {
  const style = useAnimatedStyle(() => {
    const stroke = strokeAt(walked.value);
    return {
      transform: [
        { translateX: strokeShift * stroke * unitsPerHeight * scale },
        // Only upwards, because the floor is below.
        { rotate: `${-strokeTurn * (1 + stroke)}rad` },
      ],
    };
  });
  return (
    <Animated.View
      style={[
        {
          position: "absolute",
          transformOrigin: [(shoulder.x - drawing.x) * scale, (shoulder.y - drawing.y) * scale, 0],
        },
        style,
      ]}
    >
      {children}
    </Animated.View>
  );
}

// The usher who sweeps the popcorn away. The place is the middle of the bucket's base.
export function UsherView({ usher, bucketHeight }: { usher: Usher; bucketHeight: number }) {
  const { way, walked } = usher;
  const scale = bucketHeight / unitsPerHeight;
  const placeStyle = useAnimatedStyle(() => ({
    opacity: usherOpacityAt(way, walked.value),
    transform: [{ translateX: usherAt(way, walked.value) * bucketHeight }],
  }));
  // The feet stay on the floor while the legs are apart.
  const bodyStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: legLength * scale * (1 - Math.cos(strideAt(way, walked.value))) }],
  }));

  return (
    <Animated.View
      testID="usher"
      aria-hidden
      pointerEvents="none"
      style={[
        {
          position: "absolute",
          left: (drawing.x - feet.x) * scale,
          top: depth * lookDown * bucketHeight + (drawing.y - feet.y) * scale,
          width: drawing.width * scale,
          height: drawing.height * scale,
        },
        placeStyle,
      ]}
    >
      <Animated.View style={[{ position: "absolute" }, bodyStyle]}>
        <Leg hip={farHip} side={1} usher={usher} scale={scale} />
        <Leg hip={nearHip} side={-1} usher={usher} scale={scale} />
        <Arms walked={walked} scale={scale}>
          <PartView part={farSleeve} scale={scale} />
        </Arms>
        <PartView part={torso} scale={scale} />
        <Arms walked={walked} scale={scale}>
          <PartView part={broom} scale={scale} />
        </Arms>
      </Animated.View>
    </Animated.View>
  );
}
