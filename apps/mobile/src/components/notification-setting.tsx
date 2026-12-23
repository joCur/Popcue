import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";
import { useNotificationPermission, useSendTestNotification } from "../notifications.ts";
import { Button } from "./button.tsx";
import { NotificationNotice } from "./notification-notice.tsx";

// Tells whether notifications arrive on this phone and lets the user try it. Shows nothing in a
// browser, which gets none.
export function NotificationSetting() {
  const { t } = useTranslation();
  const { data: permission } = useNotificationPermission();
  const { mutate: sendTest, isPending, isSuccess, isError } = useSendTestNotification();

  if (!permission) {
    return null;
  }
  return (
    <View testID="notification-setting" className="mb-6 w-full max-w-md gap-4">
      <Text role="heading" className="font-heading text-section text-foreground">
        {t("notifications.heading")}
      </Text>
      {permission === "granted" ? (
        <>
          <Text className="text-body text-muted">{t("notifications.testHint")}</Text>
          <Button
            testID="send-test-notification"
            look="tonal"
            label={t("notifications.sendTest")}
            disabled={isPending}
            onPress={() => sendTest()}
          />
          {(isSuccess || isError) && (
            <Text
              role="alert"
              testID={isSuccess ? "test-notification-sent" : "test-notification-failed"}
              className="font-semibold text-body text-foreground"
            >
              {t(isSuccess ? "notifications.testSent" : "notifications.testFailed")}
            </Text>
          )}
        </>
      ) : (
        <NotificationNotice />
      )}
    </View>
  );
}
