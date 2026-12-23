import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";
import { useChooseCountry, useCountries, useCountry } from "../country.ts";
import { Button } from "./button.tsx";

// Suggests the country of the device until somebody confirms it or chooses another one.
export function CountryNotice() {
  const { t } = useTranslation();
  const router = useRouter();
  const { data: applied } = useCountry();
  const { data: countries } = useCountries();
  const { mutate: chooseCountry } = useChooseCountry();

  if (!applied || !countries) {
    return null;
  }
  const country = countries.find(({ code }) => code === applied.code);
  if (country && !applied.isSuggestion) {
    return null;
  }
  return (
    <View testID="country-notice" className="-mx-5 bg-surface px-5 py-4">
      <View className="w-full max-w-md gap-1">
        <Text testID="suggested-country" className="font-bold text-foreground text-xl">
          {country ? t("country.suggestion", { country: country.name }) : t("country.missing")}
        </Text>
        <Text className="font-medium text-base text-muted">
          {country ? t("country.suggestionHint") : t("country.hint")}
        </Text>
        <View className="mt-3 flex-row flex-wrap gap-3">
          {country && (
            <Button
              testID="confirm-country"
              label={t("country.confirm")}
              onPress={() => chooseCountry(country.code)}
            />
          )}
          <Button
            testID="change-country"
            look={country ? "outlined" : "filled"}
            label={country ? t("country.change") : t("country.choose")}
            onPress={() => router.push("/country")}
          />
        </View>
      </View>
    </View>
  );
}
