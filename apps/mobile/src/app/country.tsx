import type { Country } from "@popcue/contracts";
import { useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  Text,
  TextInput,
  useColorScheme,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ConnectionNotice } from "../components/connection-notice.tsx";
import { useChooseCountry, useCountries, useCountry } from "../country.ts";
import { palettes } from "../theme.ts";

// Finds "Österreich" with "osterreich" as well.
function toSearchable(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function CountryRow({
  country: { code, name },
  isChosen,
  disabled,
  onPress,
}: {
  country: Country;
  isChosen: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const palette = palettes[useColorScheme() === "dark" ? "dark" : "light"];

  return (
    <Pressable
      role="radio"
      testID={`country-${code}`}
      aria-checked={isChosen}
      disabled={disabled}
      onPress={onPress}
      className="min-h-[52px] w-full max-w-md flex-row items-center justify-between gap-3 px-5 py-3 active:opacity-60"
      style={{ outlineOffset: -4 }}
    >
      <Text className={`shrink text-foreground text-lg ${isChosen ? "font-bold" : "font-medium"}`}>
        {name}
      </Text>
      {isChosen && (
        <SymbolView
          name={{ ios: "checkmark", android: "check", web: "check" }}
          tintColor={palette.foreground}
          size={24}
        />
      )}
    </Pressable>
  );
}

export default function CountryScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { left, right, bottom } = useSafeAreaInsets();
  const [search, setSearch] = useState("");
  const { data: applied } = useCountry();
  const { data: countries, errorUpdateCount } = useCountries();
  const { mutate: chooseCountry, isPending, isError } = useChooseCountry();

  const searched = toSearchable(search.trim());
  const isChosen = ({ code }: Country) => code === applied?.code;
  const listed = countries
    ?.filter(({ name }) => toSearchable(name).includes(searched))
    // The chosen country would be hard to find among more than two hundred.
    .toSorted((a, b) => Number(isChosen(b)) - Number(isChosen(a)));

  return (
    <View
      testID="country-screen"
      className="flex-1 bg-background"
      style={{ paddingLeft: left, paddingRight: right }}
    >
      <View className="gap-4 px-5 pt-4 pb-3">
        <ConnectionNotice />
        <TextInput
          role="searchbox"
          testID="search-country"
          aria-label={t("country.search")}
          placeholder={t("country.search")}
          className="min-h-[52px] w-full max-w-md border border-border bg-surface px-4 py-3 font-medium text-base text-foreground placeholder:text-muted"
          value={search}
          onChangeText={setSearch}
          autoCorrect={false}
        />
        {isError && (
          <Text role="alert" testID="save-failed" className="font-bold text-base text-foreground">
            {t("country.saveFailed")}
          </Text>
        )}
        {!countries && errorUpdateCount > 0 && (
          <Text role="alert" testID="load-failed" className="font-bold text-base text-foreground">
            {t("country.loadFailed")}
          </Text>
        )}
      </View>
      {listed ? (
        <FlatList
          role="radiogroup"
          aria-label={t("country.title")}
          data={listed}
          keyExtractor={({ code }) => code}
          renderItem={({ item }) => (
            <CountryRow
              country={item}
              isChosen={isChosen(item)}
              disabled={isPending}
              onPress={() => chooseCountry(item.code, { onSuccess: () => router.back() })}
            />
          )}
          ListEmptyComponent={
            <Text testID="no-country" className="px-5 py-3 font-medium text-base text-muted">
              {t("country.notFound")}
            </Text>
          }
          initialNumToRender={20}
          contentContainerStyle={{ paddingBottom: bottom + 24 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        />
      ) : (
        <ActivityIndicator />
      )}
    </View>
  );
}
