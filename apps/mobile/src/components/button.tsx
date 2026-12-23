import { Pressable, Text } from "react-native";

const looks = {
  filled: { surface: "bg-accent", label: "text-on-accent" },
  tonal: { surface: "bg-tint", label: "text-foreground" },
  plain: { surface: "", label: "text-muted underline" },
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
      className={`min-h-[52px] items-center justify-center rounded-full px-6 py-3 active:opacity-70 disabled:opacity-50 ${looks[look].surface}`}
    >
      <Text className={`text-center font-semibold text-body ${looks[look].label}`}>{label}</Text>
    </Pressable>
  );
}
