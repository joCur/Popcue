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
      className="min-h-[52px] w-full flex-row items-center justify-center gap-3 rounded-full border border-google-border bg-google-surface px-4 py-3 active:opacity-70 disabled:opacity-50"
    >
      <Image source={googleLogo} style={{ width: 20, height: 20 }} aria-hidden />
      {/* In the weight of Apple's button, because the look of both is prescribed. */}
      <Text className="text-body text-google-foreground" style={{ fontWeight: "500" }}>
        {t("signIn.google")}
      </Text>
    </Pressable>
  );
}
