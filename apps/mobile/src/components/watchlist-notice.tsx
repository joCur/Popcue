import { useSegments } from "expo-router";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Keyboard,
  Pressable,
  Text,
  useWindowDimensions,
  View,
  type ViewInstance,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { usePopcorn } from "../popcorn.ts";
import { anyPiece, type Pose, throwOut } from "../popcorn-throw.ts";
import { tabBarHeight } from "../theme.ts";
import { useChangeWatchlist, useWatchlistChanges, type WatchlistChange } from "../watchlist.ts";
import { bucketWidth, PopcornBucket, PopcornPieces } from "./popcorn-stage.tsx";

const shownMs = 10_000;
// There is nothing to do about a saved film, so this one is only there for the popcorn.
const savedShownMs = 3_000;
const riseMs = 280;
const fadeMs = 200;

const bucketHeight = 50;
// From the left edge of the notice to the middle of the bucket.
const bucketLeft = 56;
const minHeight = 56;
const maxAttempts = 40;

// Holds a notice at the lower end of the screen until its time is over. A later change starts the
// time again.
function NoticePlace({
  changedAt,
  shownFor,
  children,
}: {
  changedAt: number;
  shownFor: number;
  children: ReactNode;
}) {
  const { left, right, bottom } = useSafeAreaInsets();
  const isAboveTabs = useSegments()[0] === "(tabs)";
  const [overAt, setOverAt] = useState<number>();
  const opacity = useSharedValue(1);
  const fade = useAnimatedStyle(() => ({ opacity: opacity.value }));

  useEffect(() => {
    // It would cover the notice.
    Keyboard.dismiss();
    opacity.value = 1;
    const fading = setTimeout(() => {
      opacity.value = withTiming(0, { duration: fadeMs });
    }, shownFor);
    const ending = setTimeout(() => setOverAt(changedAt), shownFor + fadeMs);
    return () => {
      clearTimeout(fading);
      clearTimeout(ending);
    };
  }, [changedAt, shownFor, opacity]);

  if (overAt === changedAt) {
    return null;
  }
  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        {
          position: "absolute",
          bottom: bottom + (isAboveTabs ? tabBarHeight : 0) + 8,
          left: left + 20,
          right: right + 20,
        },
        fade,
      ]}
    >
      {children}
    </Animated.View>
  );
}

function Notice({
  testID,
  text,
  action,
}: {
  testID: string;
  text: string;
  action?: { label: string; onPress: () => void };
}) {
  return (
    <View
      role={action ? "alert" : "status"}
      testID={testID}
      className="grow flex-row items-center justify-between gap-2 rounded-card bg-foreground"
    >
      <Text className="shrink py-4 pl-5 text-background text-body">{text}</Text>
      {action && (
        <Pressable
          role="button"
          testID={`${testID}-action`}
          onPress={action.onPress}
          className="min-h-[56px] justify-center px-5 active:opacity-60"
          style={{ outlineOffset: -4 }}
        >
          <Text className="font-semibold text-background text-body underline">{action.label}</Text>
        </Pressable>
      )}
    </View>
  );
}

function between(from: number, to: number): number {
  return from + Math.random() * (to - from);
}

// Where a piece comes from that somebody next to the screen throws into the bucket: over its right
// edge, or over the upper one where the right one is too far away. Everything is in heights of the
// bucket and measured from its base.
function outsideTheScreen(right: number, top: number): { start: Pose; rise: number } {
  const angle = between(0, 2 * Math.PI);
  return right < 8
    ? { start: { x: right + 0.4, y: top * between(0.35, 0.6), z: 0.2, angle }, rise: 2 }
    : { start: { x: between(3, 6), y: top + 0.4, z: 0.2, angle }, rise: 0.5 };
}

// The popcorn bucket stands on the notice. A piece flies into it for a saved film, and it throws one
// out for a removed film.
function WithPopcorn({
  change,
  changedAt,
  children,
}: {
  change: WatchlistChange;
  changedAt: number;
  children: ReactNode;
}) {
  const { pieces, current, squeezed, leaning, release, throwIn, takeBack } = usePopcorn();
  const { width: screenWidth } = useWindowDimensions();
  const place = useRef<ViewInstance>(null);
  const isUp = useRef(false);
  // A shorter text after a longer one would let the bucket fall.
  const [height, setHeight] = useState(minHeight);
  const lowered = useSharedValue(1);
  const rise = useAnimatedStyle(() => ({ transform: [{ translateY: lowered.value * 150 }] }));

  useEffect(() => {
    lowered.value = withTiming(0, { duration: riseMs, easing: Easing.out(Easing.cubic) });
  }, [lowered]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: Every change moves the popcorn once.
  useEffect(() => {
    const wait = isUp.current ? 0 : riseMs;
    isUp.current = true;

    if (change.action === "remove") {
      const timer = setTimeout(() => {
        place.current?.measureInWindow((_x, _y, width) => {
          const landing = {
            target: 1.5,
            spread: 0.3,
            left: -bucketLeft / bucketHeight,
            right: (width - bucketLeft) / bucketHeight,
            depth: 0.6,
          };
          const lying = current.current.flatMap((shown) => shown.lying ?? []);
          for (let attempt = 0; attempt < maxAttempts; attempt++) {
            const flight = throwOut(lying, landing);
            if (flight) {
              release(flight);
              return;
            }
          }
        });
      }, wait);
      return () => clearTimeout(timer);
    }

    const removed = current.current.filter(({ lying }) => lying).at(-1);
    if (change.action === "restore" && removed) {
      takeBack(removed.id);
      return;
    }
    place.current?.measureInWindow((x, y) => {
      const { start, rise } = outsideTheScreen(
        (screenWidth - x - bucketLeft) / bucketHeight,
        y / bucketHeight,
      );
      throwIn(anyPiece(), start, rise);
    });
  }, [changedAt]);

  return (
    <View ref={place} pointerEvents="box-none">
      <Animated.View
        onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}
        style={[{ minHeight: height }, rise]}
      >
        {children}
        <View style={{ position: "absolute", left: bucketLeft, top: 0 }}>
          <PopcornPieces pieces={pieces} layer="behind" bucketHeight={bucketHeight} />
          <View
            testID="popcorn-bucket"
            aria-hidden
            pointerEvents="none"
            style={{
              position: "absolute",
              left: (-bucketHeight * bucketWidth) / 2,
              top: -bucketHeight,
            }}
          >
            <PopcornBucket height={bucketHeight} squeezed={squeezed} leaning={leaning} />
          </View>
        </View>
      </Animated.View>
      <View pointerEvents="none" style={{ position: "absolute", left: bucketLeft, top: 0 }}>
        <PopcornPieces pieces={pieces} layer="in front" bucketHeight={bucketHeight} />
      </View>
    </View>
  );
}

// Offers to undo a removal, celebrates a saved film, and tells when a change of the watchlist failed,
// on whatever screen the user is by then.
export function WatchlistNotice() {
  const { t } = useTranslation();
  const { mutate: changeWatchlist } = useChangeWatchlist();
  const latest = useWatchlistChanges()
    // Until a film is removed, the notice about the change before that stays.
    .filter(({ status, variables }) => status !== "pending" || variables?.action !== "remove")
    .at(-1);
  const change = latest?.variables;

  if (!latest || !change) {
    return null;
  }
  const changedAt = latest.submittedAt;
  if (latest.status === "error") {
    return (
      <NoticePlace key="failed" changedAt={changedAt} shownFor={shownMs}>
        <Notice
          testID="watchlist-change-failed"
          text={t(`watchlist.${change.action}Failed`)}
          action={{ label: t("watchlist.retry"), onPress: () => changeWatchlist(change) }}
        />
      </NoticePlace>
    );
  }
  if (change.action === "setLeadTime") {
    return null;
  }
  const isRemoved = change.action === "remove";
  return (
    <NoticePlace key="changed" changedAt={changedAt} shownFor={isRemoved ? shownMs : savedShownMs}>
      <WithPopcorn change={change} changedAt={changedAt}>
        {isRemoved ? (
          <Notice
            testID="film-removed"
            text={t("watchlist.removed", { title: change.title })}
            action={{
              label: t("watchlist.undo"),
              onPress: () => changeWatchlist({ action: "restore", id: change.id }),
            }}
          />
        ) : (
          <Notice testID="film-saved" text={t("watchlist.saved")} />
        )}
      </WithPopcorn>
    </NoticePlace>
  );
}
