import { useIsFocused } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Platform } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { deviceStorage } from "../device-storage.ts";
import { tabBarHeight } from "../theme.ts";
import { daysUntil, useToday } from "../today.ts";
import { useWatchlist } from "../watchlist.ts";
import { PopcornScene } from "./popcorn-scene.tsx";

const bucketHeight = 88;
// Time to see the film first.
const waitMs = 700;
const riseMs = 450;
const hiddenBelow = 200;

// The day and the ids of the films that were celebrated on it, with spaces between them.
const storageKey = "popcue.celebrated";

// Remembers the films as celebrated and tells whether one of them was not before.
function celebrate(today: number, films: string[]): boolean {
  const [day, ...celebrated] = deviceStorage.getItem(storageKey)?.split(" ") ?? [];
  const before = day === String(today) ? celebrated : [];
  if (films.every((film) => before.includes(film))) {
    return false;
  }
  deviceStorage.setItem(storageKey, [today, ...new Set([...before, ...films])].join(" "));
  return true;
}

function Outburst({ bottom, onEnd }: { bottom: number; onEnd: () => void }) {
  const lowered = useSharedValue(1);
  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: lowered.value * hiddenBelow }],
  }));

  useEffect(() => {
    lowered.value = withTiming(0, { duration: riseMs, easing: Easing.out(Easing.back(1.4)) });
  }, [lowered]);

  const leave = useCallback(() => {
    lowered.value = withTiming(1, { duration: riseMs, easing: Easing.in(Easing.cubic) });
    setTimeout(onEnd, riseMs);
  }, [lowered, onEnd]);

  return (
    <Animated.View
      testID="release-day"
      aria-hidden
      pointerEvents="none"
      style={[{ position: "absolute", left: 0, right: 0, bottom }, style]}
    >
      <PopcornScene bucketHeight={bucketHeight} rhythm="outburst" onSwept={leave} />
    </Animated.View>
  );
}

function startsOn(today: number) {
  return ({ releaseDate }: { releaseDate: string | null }) =>
    releaseDate !== null && daysUntil(releaseDate, today) === 0;
}

// Celebrates once that films from the watchlist start today.
export function ReleaseDay() {
  const { bottom } = useSafeAreaInsets();
  const { data: films } = useWatchlist();
  const today = useToday();
  const isFocused = useIsFocused();
  const isMotionReduced = useReducedMotion();
  const [isCelebrating, setIsCelebrating] = useState(false);
  const starting = films
    ?.filter(startsOn(today))
    .map(({ id }) => id)
    .join(" ");

  useEffect(() => {
    if (!starting || !isFocused || isMotionReduced) {
      return;
    }
    const timer = setTimeout(() => {
      if (celebrate(today, starting.split(" "))) {
        setIsCelebrating(true);
      }
    }, waitMs);
    return () => clearTimeout(timer);
  }, [starting, today, isFocused, isMotionReduced]);

  const end = useCallback(() => setIsCelebrating(false), []);
  return (
    isCelebrating && (
      // The bar of iOS floats above the screen, the others are below it.
      <Outburst bottom={Platform.OS === "ios" ? bottom + tabBarHeight : 0} onEnd={end} />
    )
  );
}

// Celebrates on the page of a film from the watchlist that starts today, every time it opens.
export function FilmReleaseDay({ id }: { id: string }) {
  const { bottom } = useSafeAreaInsets();
  const { data: films } = useWatchlist();
  const today = useToday();
  const isFocused = useIsFocused();
  const isMotionReduced = useReducedMotion();
  const [phase, setPhase] = useState<"before" | "celebrating" | "over">("before");
  const isStarting = films?.filter(startsOn(today)).some((film) => String(film.id) === id);

  useEffect(() => {
    if (isStarting === false) {
      // Saving the film later, or again, has popcorn of its own.
      setPhase("over");
    }
    if (!isStarting || phase !== "before" || !isFocused || isMotionReduced) {
      return;
    }
    const timer = setTimeout(() => {
      // The watchlist has nothing left to celebrate then.
      celebrate(today, [id]);
      setPhase("celebrating");
    }, waitMs);
    return () => clearTimeout(timer);
  }, [isStarting, phase, today, id, isFocused, isMotionReduced]);

  const end = useCallback(() => setPhase("over"), []);
  return phase === "celebrating" && <Outburst bottom={bottom} onEnd={end} />;
}
