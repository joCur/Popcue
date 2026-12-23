import { appLanguages } from "@popcue/contracts";
import { getLocales, useLocales } from "expo-localization";
import i18next from "i18next";
import { useEffect } from "react";
import { initReactI18next } from "react-i18next";
import { Platform } from "react-native";
import de from "./locales/de.json";
import en from "./locales/en.json";

function setDocumentLanguage(language: string): void {
  if (Platform.OS === "web") {
    document.documentElement.lang = language;
  }
}

export function initI18n(): void {
  i18next.on("languageChanged", setDocumentLanguage);
  i18next.use(initReactI18next).init({
    resources: {
      en: { translation: en },
      de: { translation: de },
    },
    lng: getLocales()[0].languageCode ?? "en",
    supportedLngs: appLanguages,
    fallbackLng: "en",
    // The strings are bundled, so they are ready before the first screen renders.
    initAsync: false,
    interpolation: { escapeValue: false },
  });
}

// Android keeps the app running when the language of the device changes.
export function useDeviceLanguage(): void {
  const [{ languageCode }] = useLocales();
  useEffect(() => {
    i18next.changeLanguage(languageCode ?? "en");
  }, [languageCode]);
}
