import { useTranslation } from "react-i18next";
import { Image, type ImageSourcePropType, Pressable, Text } from "react-native";

const googleLogo: ImageSourcePropType = require("../../assets/google-logo.png");

export function GoogleButton({ disabled, onPress }: { disabled: boolean; onPress: () => void }) {
  const { t } = useTranslation();

  return (
    <Pressable
      role="button"
      testID="sign-in-google"
      disabled={disabled}
      onPress={onPress}
      className="min-h-[52px] flex-row items-center justify-center gap-3 border border-google-border bg-google-surface px-4 py-3 active:opacity-70 disabled:opacity-50"
    >
      <Image source={googleLogo} style={{ width: 20, height: 20 }} aria-hidden />
      <Text className="font-medium text-base text-google-foreground">{t("signIn.google")}</Text>
    </Pressable>
  );
}
