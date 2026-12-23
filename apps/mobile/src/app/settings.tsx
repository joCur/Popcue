import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  Pressable,
  type ScrollViewInstance,
  Text,
  useColorScheme,
  View,
} from "react-native";
import { authClient, throwOnError } from "../auth.ts";
import { Button } from "../components/button.tsx";
import { DeleteAccount } from "../components/delete-account.tsx";
import { EnglishTrailersSetting } from "../components/english-trailers-setting.tsx";
import { LeadTimeChoices } from "../components/lead-time-choices.tsx";
import { NotificationSetting } from "../components/notification-setting.tsx";
import { PrivacyLink } from "../components/privacy-link.tsx";
import { Screen } from "../components/screen.tsx";
import { useCountries, useCountry } from "../country.ts";
import { neutralColors } from "../film-colors.ts";
import { useChooseDefaultLeadTime, useDefaultLeadTime } from "../lead-time.ts";
import { palettes } from "../theme.ts";
import { appVersion } from "../version.ts";

function CountrySetting() {
  const { t } = useTranslation();
  const palette = palettes[useColorScheme() === "dark" ? "dark" : "light"];
  const { data: applied } = useCountry();
  const { data: countries } = useCountries();
  const country = countries?.find(({ code }) => code === applied?.code);
  const label = applied && countries && (country?.name ?? t("country.choose"));

  return (
    <Link href="/country" asChild>
      <Pressable
        testID="open-countries"
        aria-label={[t("country.title"), label].filter(Boolean).join(", ")}
        className="min-h-[52px] flex-row items-center justify-between gap-3 rounded-full bg-surface px-5 py-3 active:opacity-60"
      >
        {label ? (
          <Text className="shrink font-semibold text-body text-foreground">{label}</Text>
        ) : (
          <ActivityIndicator />
        )}
        <SymbolView
          name={{ ios: "chevron.right", android: "chevron_right", web: "chevron_right" }}
          tintColor={palette.muted}
          size={20}
        />
      </Pressable>
    </Link>
  );
}

function ReminderSetting() {
  const { t } = useTranslation();
  const { data: saved } = useDefaultLeadTime();
  const { mutate: chooseLeadTime, variables, isPending, isError } = useChooseDefaultLeadTime();
  const leadTimeDays = isPending ? variables : saved;
  const neutral = neutralColors(useColorScheme() === "dark" ? "dark" : "light");

  return (
    <View className="mb-6 w-full max-w-md gap-4">
      <Text role="heading" className="font-heading text-section text-foreground">
        {t("leadTime.reminders")}
      </Text>
      <Text className="text-body text-muted">{t("leadTime.hint")}</Text>
      {leadTimeDays === undefined ? (
        <ActivityIndicator />
      ) : (
        <View role="radiogroup" aria-label={t("leadTime.reminders")} className="gap-3">
          <Text testID="default-lead-time" className="font-semibold text-body text-foreground">
            {t("leadTime.beforeRelease", { count: leadTimeDays / 7 })}
          </Text>
          <LeadTimeChoices
            testID="default-lead-time"
            chosen={leadTimeDays}
            colors={neutral}
            onChoose={(chosen) => chooseLeadTime(chosen)}
          />
        </View>
      )}
      {isError && (
        <Text
          role="alert"
          testID="save-lead-time-failed"
          className="font-semibold text-body text-foreground"
        >
          {t("leadTime.saveFailed")}
        </Text>
      )}
    </View>
  );
}

function SignedInAccount({ name, email }: { name: string; email: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const {
    mutate: signOut,
    isPending,
    isError,
  } = useMutation({
    mutationFn: async () => throwOnError(await authClient.signOut()),
    onError: (error) => console.error("Signing out failed", error),
    // Whoever signs in next must not see what was loaded for this account.
    onSuccess: () => queryClient.clear(),
    networkMode: "always",
  });

  return (
    <>
      <View testID="signed-in-account">
        {/* Apple tells the name only once, so an account can be without one. */}
        {name !== "" && <Text className="font-bold text-foreground text-name">{name}</Text>}
        <Text className="text-body text-muted">{email}</Text>
      </View>
      <Button
        testID="sign-out"
        look="tonal"
        label={t("settings.signOut")}
        disabled={isPending}
        onPress={() => signOut()}
      />
      {isError && (
        <Text
          role="alert"
          testID="sign-out-failed"
          className="font-semibold text-body text-foreground"
        >
          {t("settings.signOutFailed")}
        </Text>
      )}
    </>
  );
}

export default function SettingsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const [isAccountDeleted, setIsAccountDeleted] = useState(false);
  const scrollView = useRef<ScrollViewInstance>(null);

  return (
    <Screen testID="settings-screen" scrollRef={scrollView}>
      <View className="mb-6 w-full max-w-md gap-4">
        <Text role="heading" className="font-heading text-section text-foreground">
          {t("country.title")}
        </Text>
        <Text className="text-body text-muted">{t("country.hint")}</Text>
        <CountrySetting />
      </View>
      <EnglishTrailersSetting />
      {session && <ReminderSetting />}
      {session && <NotificationSetting />}
      <View className="w-full max-w-md gap-4">
        <Text role="heading" className="font-heading text-section text-foreground">
          {t("settings.account")}
        </Text>
        {session ? (
          <>
            <SignedInAccount name={session.user.name} email={session.user.email} />
            <DeleteAccount
              // It is at the end of the screen.
              onResize={() => scrollView.current?.scrollToEnd()}
              onDeleted={() => setIsAccountDeleted(true)}
            />
          </>
        ) : (
          !isPending && (
            <>
              <Text
                testID={isAccountDeleted ? "account-deleted" : undefined}
                className="text-body text-muted"
              >
                {t(isAccountDeleted ? "deleteAccount.deleted" : "settings.signedOut")}
              </Text>
              <Button
                testID="open-sign-in"
                label={t("signIn.action")}
                onPress={() => router.push("/sign-in")}
              />
            </>
          )
        )}
      </View>
      <View className="mt-2 items-start">
        <PrivacyLink />
        <Text testID="app-version" className="text-muted text-note">
          {t("about.version", { version: appVersion })}
        </Text>
      </View>
    </Screen>
  );
}
