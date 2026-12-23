import { TextInput } from "react-native";

export function SearchField({
  label,
  testID,
  value,
  onChangeText,
}: {
  label: string;
  testID: string;
  value: string;
  onChangeText: (text: string) => void;
}) {
  return (
    <TextInput
      role="searchbox"
      testID={testID}
      aria-label={label}
      placeholder={label}
      className="min-h-[52px] w-full max-w-md border border-border bg-surface px-4 py-3 font-medium text-base text-foreground placeholder:text-muted"
      value={value}
      onChangeText={onChangeText}
      autoCorrect={false}
      enterKeyHint="search"
    />
  );
}
