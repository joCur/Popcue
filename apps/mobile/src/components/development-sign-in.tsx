import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Text, TextInput, type TextInputInstance, View } from "react-native";
import { authClient, throwOnError } from "../auth.ts";
import { Button } from "./button.tsx";

const inputClassName =
  "min-h-[52px] border border-border bg-surface px-4 py-3 font-medium text-base text-foreground";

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
    <View testID="development-sign-in" className="mt-6 gap-3 border-border border-t pt-6">
      <Text role="heading" className="font-bold text-base text-foreground">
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
        secureTextEntry
        autoComplete="current-password"
        onSubmitEditing={submit}
      />
      <Button
        testID="development-submit"
        look="outlined"
        label={t("signIn.development.submit")}
        disabled={disabled}
        onPress={submit}
      />
    </View>
  );
}
