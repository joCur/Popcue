import { deviceUpdateSchema, reminderDataSchema } from "@popcue/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { NotificationPermissionsStatus, NotificationResponse } from "expo-notifications";
import { useRouter } from "expo-router";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Platform } from "react-native";
import { api, checkAnswer } from "./api.ts";
import { authClient, personalRequest } from "./auth.ts";

// "askable" means that they are off and the system still shows its question. Once it no longer does,
// only the settings of the phone help.
type NotificationPermission = "granted" | "askable" | "denied";

function toPermission({
  granted,
  canAskAgain,
}: NotificationPermissionsStatus): NotificationPermission {
  if (granted) {
    return "granted";
  }
  return canAskAgain ? "askable" : "denied";
}

// Loaded only when a phone needs it, because in a browser it does nothing but log a warning.
const loadNotifications = () => import("expo-notifications");

const permissionKey = ["notification-permission"];

// Whether the system shows notifications of the app. Undefined in a browser, which gets none. It is
// read again when the app comes back to the front, because people change it in the settings of the
// phone.
export function useNotificationPermission() {
  return useQuery({
    queryKey: permissionKey,
    queryFn: async () => toPermission(await (await loadNotifications()).getPermissionsAsync()),
    enabled: Platform.OS !== "web",
    retry: (_, error) => {
      console.error("Reading the permission for notifications failed", error);
      return false;
    },
    networkMode: "always",
  });
}

// Shows the question of the system.
export function useAskForNotifications() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () =>
      toPermission(await (await loadNotifications()).requestPermissionsAsync()),
    onError: (error) => console.error("Asking for notifications failed", error),
    onSuccess: (permission) =>
      queryClient.setQueryData<NotificationPermission>(permissionKey, permission),
    networkMode: "always",
  });
}

// Makes the server send the notifications of the user to this device. Returns its push token.
async function registerDevice(language: string): Promise<string> {
  const { data: pushToken } = await (await loadNotifications()).getExpoPushTokenAsync();
  const json = deviceUpdateSchema.parse({ pushToken, language });
  checkAnswer(await api.devices.current.$put({ json }, await personalRequest()));
  return pushToken;
}

// Registers this device whenever the app starts, because its push token can have changed. Signing out
// removes it on the server.
export function useDeviceRegistration(): void {
  const { i18n } = useTranslation();
  const { data: session } = authClient.useSession();
  const { data: permission } = useNotificationPermission();
  const sessionId = session?.session.id;

  useQuery({
    queryKey: ["device-registration", sessionId, i18n.language],
    queryFn: () => registerDevice(i18n.language),
    enabled: sessionId !== undefined && permission === "granted",
    // Once is enough. An attempt that failed is repeated when the app comes back to the front.
    staleTime: Number.POSITIVE_INFINITY,
    retry: (_, error) => {
      console.error("Registering the device for notifications failed", error);
      return false;
    },
    networkMode: "always",
  });
}

// Opens the page of the film when somebody taps a reminder, also when that starts the app.
export function useReminderTaps(): void {
  const router = useRouter();

  useEffect(() => {
    if (Platform.OS === "web") {
      return;
    }
    const listening = loadNotifications()
      .then((notifications) => {
        const openFilm = (response: NotificationResponse | null) => {
          const { data } = reminderDataSchema.safeParse(
            response?.notification.request.content.data,
          );
          if (data) {
            // The phone keeps the last tap, which would open the film again with the next start.
            notifications.clearLastNotificationResponse();
            router.navigate({ pathname: "/film/[id]", params: { id: data.filmId } });
          }
        };
        const subscription = notifications.addNotificationResponseReceivedListener(openFilm);
        // The tap that started the app came before anything could listen.
        openFilm(notifications.getLastNotificationResponse());
        return subscription;
      })
      .catch((error) => console.error("Listening for taps on reminders failed", error));
    return () => {
      listening.then((subscription) => subscription?.remove());
    };
  }, [router]);
}

export function useSendTestNotification() {
  const { i18n } = useTranslation();

  return useMutation({
    mutationFn: async () => {
      // Whatever kept the device from being registered before has to show here.
      await registerDevice(i18n.language);
      checkAnswer(await api.devices["test-notification"].$post(undefined, await personalRequest()));
    },
    onError: (error) => console.error("Sending a test notification failed", error),
    networkMode: "always",
  });
}
