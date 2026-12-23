import { useIsFocused } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, useWindowDimensions, View, type ViewInstance } from "react-native";
import { usePopcorn } from "../popcorn.ts";
import type { Landing } from "../popcorn-throw.ts";
import { bucketWidth, filledHeight, PopcornBucket, PopcornPieces } from "./popcorn-stage.tsx";
import { UsherView } from "./usher-view.tsx";

const handful = 5;
// More of them would slow down an old phone.
const maxPieces = 50;
// How long everybody can look at the full heap before the usher comes.
const fullMs = 1_800;
// Between two pieces that appear without flying.
const calmMs = 1_300;
// The usher sweeps so far beyond the edges of the screen, or so far to both sides on a wide one. In
// heights of the bucket.
const outside = 0.3;
const maxSwept = 4.5;
// Space below the bucket, in its heights, for pieces that lie in front of it.
const foreground = 0.2;

// What the bucket does by itself.
type Rhythm = {
  pieces: number;
  // Before the first piece and before each of the others.
  startMs: number;
  waitMs: (thrown: number) => number;
  // How many of the pieces, from 0 to 1.
  toTheRight: number;
  landing: Pick<Landing, "target" | "spread" | "force">;
  // Whether the usher comes after the last piece.
  isSweptAway?: boolean;
};

const nextToBucket = { target: 1.15, spread: 0.25 };

const rhythms = {
  still: { pieces: 0, startMs: 0, waitMs: () => 0, toTheRight: 0.5, landing: nextToBucket },
  // Shows that there is something to play with.
  once: { pieces: 1, startMs: 900, waitMs: () => 0, toTheRight: 0.5, landing: nextToBucket },
  // For a screen where people read.
  seldom: {
    pieces: 6,
    startMs: 900,
    waitMs: () => between(5_000, 9_000),
    toTheRight: 0.5,
    landing: nextToBucket,
  },
  // Never ends and gets faster and faster, like popcorn in a pan. Two pieces in quick succession now
  // and then make it look less like a machine.
  steady: {
    pieces: Number.POSITIVE_INFINITY,
    startMs: 300,
    waitMs: (thrown: number) =>
      Math.random() < 0.25
        ? between(120, 200)
        : Math.max(between(450, 1_250) * 0.93 ** thrown, 120),
    toTheRight: 0.92,
    landing: nextToBucket,
  },
  // For a short moment in a low space.
  hurried: {
    pieces: Number.POSITIVE_INFINITY,
    startMs: 0,
    waitMs: () => between(110, 280),
    toTheRight: 0.5,
    landing: { target: 1.3, spread: 0.5, force: [8, 11.5] },
  },
  // Happens once, high and wide.
  outburst: {
    pieces: 40,
    startMs: 500,
    waitMs: () => between(10, 55),
    toTheRight: 0.5,
    landing: { target: 1.3, spread: 0.45, force: [18, 50] },
    isSweptAway: true,
  },
} satisfies Record<string, Rhythm>;

function between(from: number, to: number): number {
  return from + Math.random() * (to - from);
}

// How high a scene with a bucket of this height is.
export function sceneHeight(bucketHeight: number): number {
  return bucketHeight * (filledHeight + foreground);
}

// The popcorn bucket with free space on both sides. Every tap throws a handful. It is only there for
// fun, so screen readers and the keyboard skip it.
export function PopcornScene({
  bucketHeight,
  rhythm = "once",
  onSwept,
}: {
  bucketHeight: number;
  rhythm?: keyof typeof rhythms;
  onSwept?: () => void;
}) {
  const { pieces, usher, current, squeezed, leaning, isMotionReduced, later, throwPiece, sweep } =
    usePopcorn();
  const isFocused = useIsFocused();
  const { width: screenWidth } = useWindowDimensions();
  const place = useRef<ViewInstance>(null);
  const [width, setWidth] = useState(0);
  const thrownByItself = useRef(0);
  const isFull = useRef(false);
  const isEmptying = useRef(false);
  const height = bucketHeight * filledHeight;

  const throwNext = useCallback(
    ({ toTheRight, landing }: Rhythm, onEnd?: () => void) => {
      if (isEmptying.current) {
        return;
      }
      const reach = width / 2 / bucketHeight;
      const throwTo = (side: number, onThrown: (hasThrown: boolean) => void) =>
        throwPiece(
          { ...landing, target: side * landing.target, left: -reach, right: reach, depth: 0.7 },
          onThrown,
        );
      const end = (hasThrown: boolean) => {
        isFull.current = !hasThrown || current.current.length >= maxPieces;
        onEnd?.();
      };
      const side = Math.random() < toTheRight ? 1 : -1;
      // Chance can fill one side long before the other.
      throwTo(side, (hasThrown) => (hasThrown ? end(true) : throwTo(-side, end)));
    },
    [width, bucketHeight, throwPiece, current],
  );

  const empty = useCallback(() => {
    isFull.current = false;
    isEmptying.current = true;
    place.current?.measureInWindow((x, _y, placeWidth) => {
      const middle = x + placeWidth / 2;
      const way = {
        left: -Math.min(middle / bucketHeight + outside, maxSwept),
        right: Math.min((screenWidth - middle) / bucketHeight + outside, maxSwept),
      };
      sweep(way, onSwept);
    });
  }, [sweep, screenWidth, bucketHeight, onSwept]);

  const checkEmptying = useCallback(() => {
    isEmptying.current &&= current.current.length > 0;
    return isEmptying.current;
  }, [current]);

  const throwHandful = () => {
    if (checkEmptying()) {
      return;
    }
    if (isFull.current) {
      empty();
      return;
    }
    const lyingBefore = current.current.length;
    let left = handful;
    const goOn = () => {
      left--;
      if (current.current.length === lyingBefore) {
        // A tap must not go without an answer.
        empty();
      } else if (left > 0 && !isFull.current) {
        later(between(50, 120), () => throwNext(rhythms.once, goOn));
      }
    };
    throwNext(rhythms.once, goOn);
  };

  const isReady = isFocused && width > 0;
  useEffect(() => {
    const own: Rhythm = rhythms[rhythm];
    const { pieces: count, startMs, waitMs, isSweptAway } = own;
    const isEndless = rhythm === "steady";
    // A piece that appears out of nowhere makes sense only where the heap shows that time passes.
    if (!isReady || (isMotionReduced && !isEndless)) {
      return;
    }
    let timer: ReturnType<typeof setTimeout>;
    const goOn = () => {
      if (thrownByItself.current >= count) {
        if (isSweptAway && !checkEmptying()) {
          empty();
        }
        return;
      }
      let wait = isMotionReduced ? calmMs : waitMs(thrownByItself.current);
      if (checkEmptying()) {
        wait = startMs;
      } else if (!isFull.current) {
        throwNext(own);
        thrownByItself.current++;
        if (isSweptAway && thrownByItself.current === count) {
          wait = fullMs;
        }
      } else if (isEndless && isMotionReduced) {
        return;
      } else if (isEndless) {
        later(fullMs, empty);
        wait = fullMs + startMs;
      }
      timer = setTimeout(goOn, wait);
    };
    timer = setTimeout(goOn, startMs);
    return () => clearTimeout(timer);
  }, [isReady, isMotionReduced, rhythm, throwNext, checkEmptying, empty, later]);

  return (
    <View
      ref={place}
      testID="popcorn-scene"
      aria-hidden
      pointerEvents="box-none"
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      className="self-stretch"
      style={{ height: sceneHeight(bucketHeight) }}
    >
      <View
        pointerEvents="box-none"
        style={{ position: "absolute", left: "50%", bottom: bucketHeight * foreground }}
      >
        <PopcornPieces pieces={pieces} layer="behind" bucketHeight={bucketHeight} />
        <Pressable
          testID="throw-popcorn"
          tabIndex={-1}
          accessible={false}
          onPress={throwHandful}
          style={{
            position: "absolute",
            left: (-bucketHeight * bucketWidth) / 2,
            bottom: 0,
            height,
            justifyContent: "flex-end",
          }}
        >
          <PopcornBucket height={bucketHeight} squeezed={squeezed} leaning={leaning} />
        </Pressable>
        <PopcornPieces pieces={pieces} layer="in front" bucketHeight={bucketHeight} />
        {usher && <UsherView usher={usher} bucketHeight={bucketHeight} />}
      </View>
    </View>
  );
}
