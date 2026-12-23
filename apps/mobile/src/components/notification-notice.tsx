import { useTranslation } from "react-i18next";
import { Linking, Text, View } from "react-native";
import { useAskForNotifications, useNotificationPermission } from "../notifications.ts";
import { Button } from "./button.tsx";

// Tells that reminders will not arrive while the system keeps the notifications of the app back.
export function NotificationNotice() {
  const { t } = useTranslation();
  const { data: permission } = useNotificationPermission();
  const { mutate: askForNotifications } = useAskForNotifications();

  if (!permission || permission === "granted") {
    return null;
  }
  return (
    <View testID="notifications-off" className="-mx-5 bg-surface px-5 py-4">
      <View className="w-full max-w-md gap-1">
        <Text className="font-bold text-foreground text-xl">{t("notifications.off")}</Text>
        <Text className="font-medium text-base text-muted">{t("notifications.offHint")}</Text>
        <View className="mt-3 flex-row">
          <Button
            testID="turn-on-notifications"
            label={t("notifications.turnOn")}
            onPress={() =>
              permission === "askable" ? askForNotifications() : Linking.openSettings()
            }
          />
        </View>
      </View>
    </View>
  );
}
