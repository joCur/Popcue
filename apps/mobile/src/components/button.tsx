import { Pressable, Text } from "react-native";

const looks = {
  filled: { surface: "bg-foreground", label: "text-background" },
  outlined: { surface: "border border-foreground", label: "text-foreground" },
};

export function Button({
  label,
  look = "filled",
  testID,
  disabled = false,
  onPress,
}: {
  label: string;
  look?: keyof typeof looks;
  testID: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      role="button"
      testID={testID}
      disabled={disabled}
      onPress={onPress}
      className={`min-h-[52px] items-center justify-center px-5 py-3 active:opacity-70 disabled:opacity-50 ${looks[look].surface}`}
    >
      <Text className={`text-center font-semibold text-base ${looks[look].label}`}>{label}</Text>
    </Pressable>
  );
}
