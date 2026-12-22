import { Stack } from "expo-router";
import { initI18n } from "../i18n.ts";

initI18n();

export default function RootLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
