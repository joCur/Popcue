import { type SignInMethods, signInMethodsSchema } from "@popcue/contracts";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Platform, Text, View } from "react-native";
import { api, requestTimeoutMs } from "../api.ts";
import { signInWithApple } from "../apple-sign-in.ts";
import { authClient } from "../auth.ts";
import { AppleButton } from "../components/apple-button.tsx";
import { CenteredGroup } from "../components/centered-group.tsx";
import { DevelopmentSignIn } from "../components/development-sign-in.tsx";
import { FilmCard } from "../components/film-card.tsx";
import { GoogleButton } from "../components/google-button.tsx";
import { Popcorn } from "../components/popcorn.tsx";
import { PrivacyLink } from "../components/privacy-link.tsx";
import { Screen } from "../components/screen.tsx";
import { useFilm } from "../film.ts";
import { signInWithGoogle } from "../google-sign-in.ts";
import { daysUntil, useToday } from "../today.ts";
import { useChangeWatchlist } from "../watchlist.ts";

const retryMs = 5_000;

async function loadSignInMethods(): Promise<SignInMethods> {
  const response = await api["sign-in-methods"].$get(undefined, {
    init: { signal: AbortSignal.timeout(requestTimeoutMs) },
  });
  const methods = signInMethodsSchema.parse(await response.json());
  return {
    apple: methods.apple && Platform.OS === "ios",
    google: methods.google && Platform.OS !== "web",
    development: methods.development,
  };
}

// Reminds whoever has to sign in first of the film they wanted to save.
function FilmToSave({ id }: { id: string }) {
  const { data: film } = useFilm(id);
  const today = useToday();

  if (!film) {
    return null;
  }
  const { title, poster, releaseDate } = film;
  const daysLeft = releaseDate ? daysUntil(releaseDate, today) : -1;
  return (
    <View className="w-full">
      <FilmCard
        testID="film-to-save"
        title={title}
        poster={poster}
        releaseDate={releaseDate}
        {...(daysLeft >= 0 && { daysLeft })}
        isLarge
      />
    </View>
  );
}

export default function SignInScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const { mutate: changeWatchlist } = useChangeWatchlist();
  // The film somebody wanted to save while signed out. Kept from the first render, because the way
  // back from Google opens this screen again without it. Leaving the screen forgets it.
  const { save } = useLocalSearchParams<{ save?: string }>();
  const [filmToSave] = useState(save);
  const { data: methods } = useQuery({
    queryKey: ["sign-in-methods"],
    queryFn: loadSignInMethods,
    // The notice about the connection tells what is wrong until this succeeds.
    retry: true,
    retryDelay: retryMs,
    networkMode: "always",
  });
  const {
    mutate: signIn,
    isPending,
    isError,
  } = useMutation({
    mutationFn: (attempt: () => Promise<void>) => attempt(),
    onError: (error) => console.error("Signing in failed", error),
    networkMode: "always",
  });

  const isSignedIn = Boolean(session);
  useEffect(() => {
    if (!isSignedIn) {
      return;
    }
    if (filmToSave) {
      changeWatchlist({ action: "save", id: Number(filmToSave) });
      router.back();
    } else {
      router.dismissTo("/");
    }
  }, [isSignedIn, filmToSave, changeWatchlist, router]);

  return (
    <Screen testID="sign-in-screen">
      <CenteredGroup testID="sign-in">
        {filmToSave ? <FilmToSave id={filmToSave} /> : <Popcorn height={120} />}
        <Text role="heading" className="mt-3 text-center font-heading text-foreground text-section">
          {t(filmToSave ? "signIn.saveHeading" : "signIn.heading")}
        </Text>
        <Text className="mb-3 text-center text-body text-muted">{t("signIn.intro")}</Text>
        {!methods && <ActivityIndicator />}
        {methods?.apple && <AppleButton onPress={() => isPending || signIn(signInWithApple)} />}
        {methods?.google && (
          <GoogleButton disabled={isPending} onPress={() => signIn(signInWithGoogle)} />
        )}
        {methods && !Object.values(methods).includes(true) && (
          <Text testID="sign-in-unavailable" className="text-center text-body text-foreground">
            {t("signIn.unavailable")}
          </Text>
        )}
        {isError && (
          <Text
            role="alert"
            testID="sign-in-failed"
            className="text-center font-semibold text-body text-foreground"
          >
            {t("signIn.failed")}
          </Text>
        )}
        {methods?.development && <DevelopmentSignIn disabled={isPending} signIn={signIn} />}
        <PrivacyLink />
      </CenteredGroup>
    </Screen>
  );
}
