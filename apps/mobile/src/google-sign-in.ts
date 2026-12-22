import { getSetCookie, storageAdapter } from "@better-auth/expo/client";
import * as SecureStore from "expo-secure-store";
import { openAuthSessionAsync } from "expo-web-browser";
import { apiUrl } from "./api.ts";
import { authClient, authStoragePrefix, throwOnError } from "./auth.ts";

const returnUrl = "popcue://sign-in";
const cookieKey = `${authStoragePrefix}_cookie`;
const storage = storageAdapter(SecureStore);

// Leaves the user signed out when they close the browser or decline at Google.
//
// Better Auth's Expo plugin can open the browser itself, but it does not tell a sign-in that failed
// from one that was cancelled.
export async function signInWithGoogle(): Promise<void> {
  const response = await authClient.signIn.social({
    provider: "google",
    callbackURL: returnUrl,
    errorCallbackURL: returnUrl,
    disableRedirect: true,
  });
  throwOnError(response);
  if (!response.data?.url) {
    throw new Error("The server did not name Google's address");
  }

  // Google's answer is accepted only from the browser that asked, so the browser starts at the
  // server and gets its cookie there.
  const startUrl = new URL("/api/auth/expo-authorization-proxy", apiUrl);
  startUrl.searchParams.set("authorizationURL", response.data.url);
  const result = await openAuthSessionAsync(startUrl.href, returnUrl);
  if (result.type !== "success") {
    return;
  }

  const answer = new URL(result.url).searchParams;
  const error = answer.get("error");
  if (error === "access_denied") {
    return;
  }
  const cookie = answer.get("cookie");
  if (error || !cookie) {
    throw new Error(`Signing in with Google failed: ${error ?? "no session"}`);
  }
  await storage.setItemAsync(
    cookieKey,
    getSetCookie(cookie, (await storage.getItemAsync(cookieKey)) ?? undefined),
  );
  authClient.$store.notify("$sessionSignal");
}
