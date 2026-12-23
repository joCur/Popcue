import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, TextInput, useColorScheme, View } from "react-native";
import { palettes } from "../theme.ts";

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
  const { t } = useTranslation();
  const { muted } = palettes[useColorScheme() === "dark" ? "dark" : "light"];

  return (
    <View className="w-full justify-center">
      <TextInput
        role="searchbox"
        testID={testID}
        aria-label={label}
        placeholder={label}
        // A line height would push the text of a field down on iOS.
        className="min-h-[52px] w-full rounded-full bg-surface py-3 pr-12 pl-12 text-[1.0625rem] text-foreground placeholder:text-muted"
        value={value}
        onChangeText={onChangeText}
        autoCorrect={false}
        enterKeyHint="search"
      />
      <View className="pointer-events-none absolute left-4">
        <SymbolView
          name={{ ios: "magnifyingglass", android: "search", web: "search" }}
          tintColor={muted}
          size={20}
        />
      </View>
      {value !== "" && (
        <Pressable
          role="button"
          testID={`${testID}-clear`}
          aria-label={t("searchField.clear")}
          onPress={() => onChangeText("")}
          className="absolute right-1 h-11 w-11 items-center justify-center rounded-full active:opacity-60"
        >
          <SymbolView
            name={{ ios: "xmark.circle.fill", android: "cancel", web: "cancel" }}
            tintColor={muted}
            size={20}
          />
        </Pressable>
      )}
    </View>
  );
}
