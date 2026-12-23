import {
  AppleAuthenticationButton,
  AppleAuthenticationButtonStyle,
  AppleAuthenticationButtonType,
} from "expo-apple-authentication";
import { useColorScheme } from "react-native";

// Apple's own button, which brings its text in the language of the device. iOS only.
export function AppleButton({ onPress }: { onPress: () => void }) {
  const isDark = useColorScheme() === "dark";

  return (
    <AppleAuthenticationButton
      testID="sign-in-apple"
      buttonType={AppleAuthenticationButtonType.CONTINUE}
      buttonStyle={
        isDark ? AppleAuthenticationButtonStyle.WHITE : AppleAuthenticationButtonStyle.BLACK
      }
      cornerRadius={26}
      onPress={onPress}
      style={{ width: "100%", height: 52 }}
    />
  );
}
