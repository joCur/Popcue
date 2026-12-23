import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Modal, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAskForNotifications, useNotificationPermission } from "../notifications.ts";
import { useWatchlist, useWatchlistChanges } from "../watchlist.ts";
import { Button } from "./button.tsx";

// The popcorn for the saved film needs this long to land in its bucket.
const celebrationMs = 1_500;

// Explains after the first saved film what the notifications are for. The system asks for permission
// only once, and its question does not say why.
export function NotificationRequest() {
  const { t } = useTranslation();
  const { left, right, bottom } = useSafeAreaInsets();
  const latest = useWatchlistChanges().at(-1);
  const { data: films } = useWatchlist();
  const { data: permission } = useNotificationPermission();
  const { mutate: askForNotifications, isIdle } = useAskForNotifications();
  const [isCelebrated, setIsCelebrated] = useState(false);

  const isFirstFilmSaved =
    latest?.status === "success" && latest.variables?.action === "save" && films?.length === 1;
  useEffect(() => {
    if (!isFirstFilmSaved) {
      return;
    }
    const timer = setTimeout(() => setIsCelebrated(true), celebrationMs);
    return () => {
      clearTimeout(timer);
      setIsCelebrated(false);
    };
  }, [isFirstFilmSaved]);

  if (!isFirstFilmSaved || !isCelebrated || permission !== "askable" || !isIdle) {
    return null;
  }
  // Declining is left to the question of the system, so that there are not two of them.
  const proceed = () => askForNotifications();
  return (
    <Modal
      transparent
      animationType="fade"
      onRequestClose={proceed}
      supportedOrientations={["portrait", "landscape"]}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <View className="flex-1 justify-end" style={{ backgroundColor: "rgba(0, 0, 0, 0.6)" }}>
        <View
          testID="notification-request"
          className="rounded-t-card-large bg-background"
          style={{ paddingLeft: left, paddingRight: right, paddingBottom: bottom }}
        >
          <View className="w-full max-w-md gap-3 px-5 pt-7 pb-6">
            <Text role="heading" className="font-heading text-section text-foreground">
              {t("notifications.title")}
            </Text>
            <Text className="mb-3 text-foreground text-body">{t("notifications.why")}</Text>
            <Button
              testID="continue-to-permission"
              label={t("notifications.continue")}
              onPress={proceed}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}
