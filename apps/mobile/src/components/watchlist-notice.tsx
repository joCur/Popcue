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
import { anyPiece, type Pose } from "../popcorn-throw.ts";
import { tabBarHeight } from "../theme.ts";
import {
  isInPlace,
  useChangeWatchlist,
  useWatchlistChanges,
  type WatchlistChange,
} from "../watchlist.ts";
import { bucketWidth, PopcornBucket, PopcornPieces } from "./popcorn-stage.tsx";

const shownMs = 10_000;
// Where there is nothing to undo, it is only there for the popcorn.
const popcornShownMs = 3_000;
const riseMs = 280;
const fadeMs = 200;

const bucketHeight = 50;
// From the left edge of the notice to the middle of the bucket.
const bucketLeft = 56;
const minHeight = 56;
// From the lower end of the screen or the bar of the tabs.
const noticeDistance = 8;

// More would lie on top of each other.
const handful = 5;

function offersUndo(
  change: WatchlistChange,
): change is Extract<WatchlistChange, { action: "remove" | "markSeen" }> {
  return change.action === "remove" || (change.action === "markSeen" && !isInPlace(change));
}

// Holds a notice at the lower end of the screen until its time is over. A later change starts the
// time again.
function NoticePlace({
  changedAt,
  shownFor,
  distance,
  children,
}: {
  changedAt: number;
  shownFor: number;
  distance: number;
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
          bottom: bottom + (isAboveTabs ? tabBarHeight : 0) + distance,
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
// out for a removed film and a handful for a seen one. Without a notice, it stands on the bar of the
// tabs.
function WithPopcorn({
  change,
  changedAt,
  children,
}: {
  change: WatchlistChange;
  changedAt: number;
  children?: ReactNode;
}) {
  const { pieces, current, squeezed, leaning, throwPiece, throwIn, takeBack } = usePopcorn();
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

    if (change.action === "remove" || change.action === "markSeen") {
      let left = change.action === "remove" ? 1 : handful;
      let timer: ReturnType<typeof setTimeout>;
      const throwNext = () => {
        place.current?.measureInWindow((_x, _y, width) => {
          throwPiece({
            target: 1.5,
            spread: change.action === "remove" ? 0.3 : 0.8,
            left: -bucketLeft / bucketHeight,
            right: (width - bucketLeft) / bucketHeight,
            depth: 0.6,
          });
        });
        left--;
        if (left > 0) {
          timer = setTimeout(throwNext, between(60, 140));
        }
      };
      timer = setTimeout(throwNext, wait);
      return () => clearTimeout(timer);
    }

    const thrown = current.current.filter(({ lying }) => lying);
    if (change.action !== "save" && thrown.length > 0) {
      for (const { id } of thrown.slice(change.action === "restore" ? -1 : -handful)) {
        takeBack(id);
      }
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
        style={[{ minHeight: children ? height : 0 }, rise]}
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

// Offers to undo that a film was removed or marked as seen, celebrates a saved film, and tells when a change of the watchlist failed,
// on whatever screen the user is by then.
export function WatchlistNotice() {
  const { t } = useTranslation();
  const { mutate: changeWatchlist } = useChangeWatchlist();
  const latest = useWatchlistChanges()
    // Until there is something to undo, the notice about the change before that stays.
    .filter(({ status, variables }) => status !== "pending" || !variables || !offersUndo(variables))
    .at(-1);
  const change = latest?.variables;

  if (!latest || !change) {
    return null;
  }
  const changedAt = latest.submittedAt;
  if (latest.status === "error") {
    return (
      <NoticePlace key="failed" changedAt={changedAt} shownFor={shownMs} distance={noticeDistance}>
        <Notice
          testID="watchlist-change-failed"
          text={t(`watchlist.${change.action}Failed`)}
          action={{ label: t("watchlist.retry"), onPress: () => changeWatchlist(change) }}
        />
      </NoticePlace>
    );
  }
  if (change.action === "setLeadTime" || change.action === "updateSeen") {
    return null;
  }
  if (isInPlace(change)) {
    // The card on the watchlist says the rest, and a notice would cover the cards next to it.
    return (
      <NoticePlace key="changed" changedAt={changedAt} shownFor={popcornShownMs} distance={0}>
        <WithPopcorn change={change} changedAt={changedAt} />
      </NoticePlace>
    );
  }
  const canUndo = offersUndo(change);
  const isRemoved = change.action === "remove";
  return (
    <NoticePlace
      key="changed"
      changedAt={changedAt}
      shownFor={canUndo ? shownMs : popcornShownMs}
      distance={noticeDistance}
    >
      <WithPopcorn change={change} changedAt={changedAt}>
        {canUndo ? (
          <Notice
            testID={isRemoved ? "film-removed" : "film-seen"}
            text={t(isRemoved ? "watchlist.removed" : "watchlist.seen", { title: change.title })}
            action={{
              label: t("watchlist.undo"),
              onPress: () =>
                changeWatchlist(
                  isRemoved
                    ? { action: "restore", id: change.id }
                    : { action: "unmarkSeen", id: change.id, isInPlace: false },
                ),
            }}
          />
        ) : (
          <Notice testID="film-saved" text={t("watchlist.saved")} />
        )}
      </WithPopcorn>
    </NoticePlace>
  );
}
