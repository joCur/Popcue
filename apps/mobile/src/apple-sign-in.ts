import { AppleAuthenticationScope, signInAsync } from "expo-apple-authentication";
import { authClient, throwOnError } from "./auth.ts";

async function askApple() {
  try {
    return await signInAsync({
      requestedScopes: [AppleAuthenticationScope.FULL_NAME, AppleAuthenticationScope.EMAIL],
    });
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ERR_REQUEST_CANCELED") {
      return null;
    }
    throw error;
  }
}

// Leaves the user signed out when they close Apple's dialog.
export async function signInWithApple(): Promise<void> {
  const credential = await askApple();
  if (!credential) {
    return;
  }
  const { identityToken, authorizationCode, fullName } = credential;
  if (!identityToken || !authorizationCode) {
    throw new Error("Apple confirmed the sign-in without a token");
  }
  throwOnError(
    await authClient.signIn.social({
      provider: "apple",
      idToken: {
        token: identityToken,
        // Apple tells the name only the first time, and only to the app.
        user: {
          name: {
            firstName: fullName?.givenName ?? undefined,
            lastName: fullName?.familyName ?? undefined,
          },
        },
      },
      additionalData: { authorizationCode },
    }),
  );
}
