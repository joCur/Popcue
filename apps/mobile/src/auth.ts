import { expoClient } from "@better-auth/expo/client";
import { createAuthClient } from "better-auth/react";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { apiUrl, requestTimeoutMs } from "./api.ts";

export const authStoragePrefix = "popcue";

export const authClient = createAuthClient({
  // On the web the client takes the address of the page by itself and accepts no relative one.
  ...(Platform.OS !== "web" && apiUrl && { baseURL: apiUrl }),
  fetchOptions: { timeout: requestTimeoutMs },
  plugins: [
    expoClient({ scheme: "popcue", storagePrefix: authStoragePrefix, storage: SecureStore }),
  ],
});

// The options of a request to a personal route. Only browsers send the session by themselves.
export async function personalRequest() {
  const signal = AbortSignal.timeout(requestTimeoutMs);
  return Platform.OS === "web"
    ? { init: { signal } }
    : {
        headers: { cookie: await authClient.getCookie() },
        // Keeps the phone from adding cookies of its own to the one above.
        init: { signal, credentials: "omit" as const },
      };
}

// The client answers with an error instead of throwing it.
export function throwOnError({
  error,
}: {
  error: { status: number; message?: string | undefined } | null;
}): void {
  if (error) {
    throw new Error(`The server answered with status ${error.status}: ${error.message}`);
  }
}
