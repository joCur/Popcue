import { useCallback, useEffect, useRef, useState } from "react";
import {
  Easing,
  makeMutable,
  type SharedValue,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import {
  durationOf,
  fallDown,
  type Landing,
  type LyingPiece,
  lie,
  type Piece,
  type Pose,
  poseAt,
  throwInto,
  throwOut,
} from "./popcorn-throw.ts";

// The bucket ducks for this long before it throws.
const duckMs = 110;
// The pictures of a piece need a moment to appear.
const appearMs = 50;
// In heights of the bucket, so that a piece that hops back visibly falls into it from above.
const hopHeight = 2;
// Lets the bucket swing four times a second and settle within half a second.
const settling = { mass: 1, stiffness: 750, damping: 17 };

const maxAttempts = 25;

export type ShownPiece = {
  id: number;
  piece: Piece;
  // All flights so far, one after the other.
  path: number[];
  // How many seconds of the path have been played.
  played: SharedValue<number>;
  // On its way out of the bucket and back in, a piece is behind the popcorn in there: before the
  // first of these times and after the second one.
  leavesAt: number;
  entersAt: number;
  isMoving: boolean;
  // Null for a piece that ends in the bucket.
  lying: LyingPiece | null;
};

// The bucket and the pieces around it. Which pieces there are is state, but their movement is not:
// the thread of the user interface plays it, also while the app is busy.
export function usePopcorn() {
  const isMotionReduced = useReducedMotion();
  const [pieces, setPieces] = useState<ShownPiece[]>([]);
  // The same pieces for what happens between two renderings.
  const current = useRef<ShownPiece[]>([]);
  const lastId = useRef(0);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  // How far the bucket is squeezed, and to which side it leans while it is.
  const squeezed = useSharedValue(0);
  const leaning = useSharedValue(0);

  useEffect(
    () => () => {
      for (const timer of timers.current) {
        clearTimeout(timer);
      }
    },
    [],
  );

  const change = useCallback((to: (pieces: ShownPiece[]) => ShownPiece[]) => {
    current.current = to(current.current);
    setPieces(current.current);
  }, []);

  const later = useCallback((ms: number, action: () => void) => {
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      action();
    }, ms);
    timers.current.add(timer);
  }, []);

  // Plays what is left of the path and returns when it is over, in milliseconds.
  const play = useCallback(({ path, played }: ShownPiece, from: number, delay: number) => {
    const seconds = durationOf(path);
    const duration = (seconds - from) * 1000;
    const flight = withTiming(seconds, { duration, easing: Easing.linear });
    played.value = delay > 0 ? withDelay(delay, flight) : flight;
    return delay + duration;
  }, []);

  const squeeze = useCallback(
    (force: number, side: number, ms: number) => {
      const swing = (strength: number) =>
        withSequence(
          withTiming(strength, { duration: ms, easing: Easing.out(Easing.sin) }),
          withSpring(0, settling),
        );
      squeezed.value = swing(force);
      leaning.value = swing(force * side);
    },
    [squeezed, leaning],
  );

  const disappearInBucket = useCallback(
    (id: number, ms: number) =>
      later(ms, () => {
        change((all) => all.filter((shown) => shown.id !== id));
        squeeze(0.7, 0, 40);
      }),
    [later, change, squeeze],
  );

  // Throws a piece out of the bucket and tells whether there was room for it. Makes one attempt at a
  // time, because each takes a phone some milliseconds.
  const throwPiece = useCallback(
    (landing: Landing, onEnd?: (hasThrown: boolean) => void, attempts = maxAttempts) => {
      const flight = throwOut(
        current.current.flatMap((shown) => shown.lying ?? []),
        landing,
      );
      if (!flight) {
        if (attempts > 1) {
          later(0, () => throwPiece(landing, onEnd, attempts - 1));
        } else {
          onEnd?.(false);
        }
        return;
      }
      const lying = lie(flight);
      const id = ++lastId.current;
      const shown: ShownPiece = {
        id,
        piece: flight.piece,
        path: flight.path,
        played: makeMutable(0),
        leavesAt: flight.topAt,
        entersAt: Number.POSITIVE_INFINITY,
        isMoving: true,
        lying,
      };
      change((all) => [...all, shown]);
      squeeze(1, -Math.sign(lying.x), duckMs);
      later(play(shown, 0, duckMs), () =>
        change((all) =>
          all.map((one) => (one.id === id && one.lying ? { ...one, isMoving: false } : one)),
        ),
      );
      onEnd?.(true);
    },
    [change, squeeze, later, play],
  );

  // Throws a piece into the bucket from somewhere else.
  const throwIn = useCallback(
    (piece: Piece, from: Pose, rise: number) => {
      if (isMotionReduced) {
        return;
      }
      const { path, topAt } = throwInto(piece, from, rise);
      const id = ++lastId.current;
      const shown: ShownPiece = {
        id,
        piece,
        path,
        played: makeMutable(0),
        leavesAt: -1,
        entersAt: topAt,
        isMoving: true,
        lying: null,
      };
      change((all) => [...all, shown]);
      disappearInBucket(id, play(shown, 0, appearMs));
    },
    [isMotionReduced, change, disappearInBucket, play],
  );

  // Lets a piece hop back into the bucket, also one that is still flying.
  const takeBack = useCallback(
    (id: number) => {
      const shown = current.current.find((one) => one.id === id);
      if (!shown) {
        return;
      }
      if (isMotionReduced) {
        change((all) => all.filter((one) => one.id !== id));
        return;
      }
      const played = Math.min(shown.played.value, durationOf(shown.path));
      const back = throwInto(shown.piece, poseAt(shown.path, played), hopHeight);
      // The way back continues where the piece is, so that it does not jump.
      const passed = shown.path.slice(0, Math.ceil(played * 60) * 4);
      const start = durationOf(passed) + 1 / 60;
      const changed: ShownPiece = {
        ...shown,
        path: [...passed, ...back.path],
        entersAt: start + back.topAt,
        isMoving: true,
        lying: null,
      };
      change((all) => all.map((one) => (one.id === id ? changed : one)));
      disappearInBucket(id, play(changed, played, 0));
    },
    [isMotionReduced, change, disappearInBucket, play],
  );

  // Takes the floor away for a moment, so that everything next to the bucket falls that deep.
  const dropAll = useCallback(
    (depth: number) => {
      if (isMotionReduced) {
        change(() => []);
        return;
      }
      squeeze(1.5, 0, duckMs);
      let endMs = 0;
      const falling = current.current.map((shown) => {
        const { path, lying } = shown;
        const played = Math.min(shown.played.value, durationOf(path));
        const changed: ShownPiece = {
          ...shown,
          path: fallDown(path, played, depth),
          played: makeMutable(0),
          leavesAt: -1,
          isMoving: false,
        };
        // What lies on others starts to fall after them.
        const waitMs = duckMs + 120 * (lying?.y ?? 0) + 80 * Math.random();
        endMs = Math.max(endMs, play(changed, 0, waitMs));
        return changed;
      });
      change(() => falling);
      later(endMs, () => change(() => []));
    },
    [isMotionReduced, change, squeeze, play, later],
  );

  return {
    pieces,
    current,
    squeezed,
    leaning,
    isMotionReduced,
    later,
    throwPiece,
    throwIn,
    takeBack,
    dropAll,
  };
}
