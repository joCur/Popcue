import type { AppType } from "@popcue/api";
import { hc } from "hono/client";
import { Platform } from "react-native";

export const requestTimeoutMs = 10_000;

// The API serves the web version, so there it has the same address.
export const apiUrl = Platform.OS === "web" ? "/" : process.env.EXPO_PUBLIC_API_URL;
if (!apiUrl) {
  throw new Error("EXPO_PUBLIC_API_URL was not set when the app was built");
}

export const { api } = hc<AppType>(apiUrl);

// Throws when the server refused the request.
export function checkAnswer({ ok, status }: Pick<Response, "ok" | "status">): void {
  if (!ok) {
    throw new Error(`The server answered with status ${status}`);
  }
}

// Returns the body of an answer, and throws when the server refused the request.
export async function readJson(
  response: Pick<Response, "ok" | "status" | "json">,
): Promise<unknown> {
  checkAnswer(response);
  return response.json();
}
