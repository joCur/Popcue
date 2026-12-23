import { useSegments } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Keyboard, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { tabBarHeight } from "../theme.ts";
import { useChangeWatchlist, useWatchlistChanges } from "../watchlist.ts";

const shownMs = 10_000;

function Notice({
  testID,
  text,
  action,
  onPress,
}: {
  testID: string;
  text: string;
  action: string;
  onPress: () => void;
}) {
  const { left, right, bottom } = useSafeAreaInsets();
  const isAboveTabs = useSegments()[0] === "(tabs)";
  const [isOver, setIsOver] = useState(false);
  useEffect(() => {
    // It would cover the notice.
    Keyboard.dismiss();
    const timer = setTimeout(() => setIsOver(true), shownMs);
    return () => clearTimeout(timer);
  }, []);

  if (isOver) {
    return null;
  }
  return (
    <View
      role="alert"
      testID={testID}
      className="absolute right-0 left-0 flex-row items-center justify-between gap-2 bg-foreground"
      style={{
        bottom: isAboveTabs ? tabBarHeight + bottom : 0,
        paddingBottom: isAboveTabs ? 0 : bottom,
        paddingLeft: left,
        paddingRight: right,
      }}
    >
      <Text className="shrink py-4 pl-5 font-medium text-background text-base">{text}</Text>
      <Pressable
        role="button"
        testID={`${testID}-action`}
        onPress={onPress}
        className="min-h-[56px] justify-center px-5 active:opacity-60"
        style={{ outlineOffset: -4 }}
      >
        <Text className="font-bold text-background text-base underline">{action}</Text>
      </Pressable>
    </View>
  );
}

// Offers to undo a removal, and tells when a change of the watchlist failed, on whatever screen the
// user is by then.
export function WatchlistNotice() {
  const { t } = useTranslation();
  const { mutate: changeWatchlist } = useChangeWatchlist();
  const latest = useWatchlistChanges().at(-1);
  const change = latest?.variables;

  if (latest?.status === "error" && change) {
    return (
      <Notice
        key={latest.submittedAt}
        testID="watchlist-change-failed"
        text={t(`watchlist.${change.action}Failed`)}
        action={t("watchlist.retry")}
        onPress={() => changeWatchlist(change)}
      />
    );
  }
  if (latest?.status === "success" && change?.action === "remove") {
    return (
      <Notice
        key={latest.submittedAt}
        testID="film-removed"
        text={t("watchlist.removed", { title: change.title })}
        action={t("watchlist.undo")}
        onPress={() => changeWatchlist({ action: "restore", id: change.id })}
      />
    );
  }
  return null;
}
