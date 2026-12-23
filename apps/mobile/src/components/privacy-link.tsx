import { Link } from "expo-router";
import { useTranslation } from "react-i18next";
import { Platform } from "react-native";
import { apiUrl } from "../api.ts";

// The server delivers the page, so on the web the link must not stay within the app.
export function PrivacyLink() {
  const { t, i18n } = useTranslation();
  const path = `/privacy?language=${i18n.resolvedLanguage}`;

  return (
    <Link
      testID="open-privacy"
      href={Platform.OS === "web" ? path : new URL(path, apiUrl).href}
      target="_blank"
      className="py-2 text-muted text-note underline active:opacity-60"
    >
      {t("about.privacy")}
    </Link>
  );
}
