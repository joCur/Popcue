import type { AppType } from "@popcue/api";
import { hc } from "hono/client";
import { Platform } from "react-native";

// The API serves the web version, so there it has the same address.
const apiUrl = Platform.OS === "web" ? "/" : process.env.EXPO_PUBLIC_API_URL;
if (!apiUrl) {
  throw new Error("EXPO_PUBLIC_API_URL was not set when the app was built");
}

export const { api } = hc<AppType>(apiUrl);
