import i18next from "i18next";
import { initReactI18next } from "react-i18next";
import de from "./locales/de.json";
import en from "./locales/en.json";

export function initI18n(): void {
  i18next.use(initReactI18next).init({
    resources: {
      en: { translation: en },
      de: { translation: de },
    },
    lng: "en",
    fallbackLng: "en",
    // The strings are bundled, so they are ready before the first screen renders.
    initAsync: false,
    interpolation: { escapeValue: false },
  });
}
