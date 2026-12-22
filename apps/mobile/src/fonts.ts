import { useFonts } from "expo-font";
import { useEffect } from "react";
import { fontFamilies } from "./theme.ts";

// Returns whether texts can be shown. A typeface that fails to load must not keep the app from
// starting, so the texts then appear in the font of the system.
export function useAppFonts(): boolean {
  const [isLoaded, error] = useFonts({
    [fontFamilies.medium]: require("../assets/fonts/BricolageGrotesque-Medium.ttf"),
    [fontFamilies.bold]: require("../assets/fonts/BricolageGrotesque-Bold.ttf"),
    [fontFamilies.heading]: require("../assets/fonts/BricolageGrotesque96pt-ExtraBold.ttf"),
    [fontFamilies.number]: require("../assets/fonts/BricolageGrotesque96ptCondensed-ExtraBold.ttf"),
  });
  useEffect(() => {
    if (error) {
      console.error("The typeface of the app failed to load", error);
    }
  }, [error]);
  return isLoaded || error !== null;
}
