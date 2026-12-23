import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Platform, Text, TextInput, type TextInputInstance, View } from "react-native";
import { authClient, throwOnError } from "../auth.ts";
import { Button } from "./button.tsx";

const inputClassName =
  "min-h-[52px] rounded-full bg-surface px-5 py-3 text-[1.0625rem] text-foreground";

// Offered only by a server for development or CI.
export function DevelopmentSignIn({
  disabled,
  signIn,
}: {
  disabled: boolean;
  signIn: (attempt: () => Promise<void>) => void;
}) {
  const { t } = useTranslation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const passwordInput = useRef<TextInputInstance>(null);
  const submit = () =>
    signIn(async () => throwOnError(await authClient.signIn.email({ email, password })));

  return (
    <View testID="development-sign-in" className="mt-3 w-full gap-3 border-border border-t pt-6">
      <Text role="heading" className="text-center font-semibold text-body text-foreground">
        {t("signIn.development.title")}
      </Text>
      <TextInput
        testID="development-email"
        aria-label={t("signIn.development.email")}
        placeholder={t("signIn.development.email")}
        className={`${inputClassName} placeholder:text-muted`}
        value={email}
        onChangeText={setEmail}
        inputMode="email"
        autoCapitalize="none"
        autoComplete="username"
        returnKeyType="next"
        submitBehavior="submit"
        // The keyboard covers the password field on small screens, where it cannot be tapped.
        onSubmitEditing={() => passwordInput.current?.focus()}
      />
      <TextInput
        ref={passwordInput}
        testID="development-password"
        aria-label={t("signIn.development.password")}
        placeholder={t("signIn.development.password")}
        className={`${inputClassName} placeholder:text-muted`}
        value={password}
        onChangeText={setPassword}
        // iOS offers to save what was typed into a hidden field, whatever the field is declared as, and
        // interrupts the automated tests with it.
        secureTextEntry={Platform.OS !== "ios"}
        autoComplete={Platform.OS === "ios" ? "off" : "current-password"}
        autoCapitalize="none"
        autoCorrect={false}
        onSubmitEditing={submit}
      />
      <Button
        testID="development-submit"
        look="tonal"
        label={t("signIn.development.submit")}
        disabled={disabled}
        onPress={submit}
      />
    </View>
  );
}
