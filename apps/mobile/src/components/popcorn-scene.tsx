import { useIsFocused } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, useWindowDimensions, View, type ViewInstance } from "react-native";
import { usePopcorn } from "../popcorn.ts";
import { bucketWidth, filledHeight, PopcornBucket, PopcornPieces } from "./popcorn-stage.tsx";

const handful = 5;
// More of them would slow down an old phone.
const maxPieces = 50;
// Space below the bucket, in its heights, for pieces that lie in front of it.
const foreground = 0.2;

// What the bucket does by itself: how many pieces it throws, and how long it waits before each of them
// except the first.
const firstThrowMs = 900;
const rhythms = {
  // Shows that there is something to play with.
  once: { pieces: 1, waitMs: () => 0 },
  // For a screen where people read.
  seldom: { pieces: 6, waitMs: () => between(5_000, 9_000) },
};

function between(from: number, to: number): number {
  return from + Math.random() * (to - from);
}

// The popcorn bucket with free space on both sides. Every tap throws a handful. It is only there for
// fun, so screen readers and the keyboard skip it.
export function PopcornScene({
  bucketHeight,
  rhythm = "once",
}: {
  bucketHeight: number;
  rhythm?: keyof typeof rhythms;
}) {
  const { pieces, current, squeezed, leaning, isMotionReduced, later, throwPiece, dropAll } =
    usePopcorn();
  const isFocused = useIsFocused();
  const { height: screenHeight } = useWindowDimensions();
  const place = useRef<ViewInstance>(null);
  const [width, setWidth] = useState(0);
  const thrownByItself = useRef(0);
  const isFull = useRef(false);
  const isEmptying = useRef(false);
  const height = bucketHeight * filledHeight;

  const throwNext = useCallback(
    (onEnd?: () => void) => {
      if (isEmptying.current) {
        return;
      }
      const reach = width / 2 / bucketHeight;
      const side = Math.random() < 0.5 ? 1 : -1;
      throwPiece(
        { target: side * 1.15, spread: 0.25, left: -reach, right: reach, depth: 0.7 },
        (hasThrown) => {
          isFull.current = !hasThrown || current.current.length >= maxPieces;
          onEnd?.();
        },
      );
    },
    [width, bucketHeight, throwPiece, current],
  );

  const empty = useCallback(() => {
    isFull.current = false;
    isEmptying.current = true;
    place.current?.measureInWindow((_x, y, _width, placeHeight) => {
      dropAll((screenHeight - y - placeHeight) / bucketHeight + 1);
    });
  }, [dropAll, screenHeight, bucketHeight]);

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
    let left = handful;
    const goOn = () => {
      left--;
      if (left > 0 && !isFull.current) {
        later(between(50, 120), () => throwNext(goOn));
      }
    };
    throwNext(goOn);
  };

  const isReady = isFocused && !isMotionReduced && width > 0;
  useEffect(() => {
    const { pieces: count, waitMs } = rhythms[rhythm];
    if (!isReady) {
      return;
    }
    let timer: ReturnType<typeof setTimeout>;
    const goOn = () => {
      if (thrownByItself.current >= count) {
        return;
      }
      if (!checkEmptying() && !isFull.current) {
        throwNext();
      }
      thrownByItself.current++;
      timer = setTimeout(goOn, waitMs());
    };
    timer = setTimeout(goOn, firstThrowMs);
    return () => clearTimeout(timer);
  }, [isReady, rhythm, throwNext, checkEmptying]);

  return (
    <View
      ref={place}
      testID="popcorn-scene"
      aria-hidden
      pointerEvents="box-none"
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      className="self-stretch"
      style={{ height: height + bucketHeight * foreground }}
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
      </View>
    </View>
  );
}
