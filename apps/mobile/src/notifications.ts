import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { NotificationPermissionsStatus } from "expo-notifications";
import { Platform } from "react-native";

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
