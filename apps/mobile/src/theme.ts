export type Palette = Record<
  | "background"
  | "surface"
  | "border"
  | "foreground"
  | "muted"
  | "google-surface"
  | "google-border"
  | "google-foreground",
  string
>;

// Neutral, so that only the films bring colour. Google prescribes the colours of its button.
export const palettes: Record<"light" | "dark", Palette> = {
  light: {
    background: "#ffffff",
    surface: "#eff0f1",
    border: "#c9cdd0",
    foreground: "#111213",
    muted: "#5b6065",
    "google-surface": "#ffffff",
    "google-border": "#747775",
    "google-foreground": "#1f1f1f",
  },
  dark: {
    background: "#0c0d0e",
    surface: "#1c1e20",
    border: "#3b4044",
    foreground: "#f3f4f5",
    muted: "#a2a8ad",
    "google-surface": "#131314",
    "google-border": "#8e918f",
    "google-foreground": "#e3e3e3",
  },
};

// One family per weight, because Android does not find the weights of a bundled typeface by number.
// The names are those of the files in assets/fonts.
export const fontFamilies = {
  medium: "BricolageGrotesque-Medium",
  bold: "BricolageGrotesque-Bold",
  heading: "BricolageGrotesque96pt-ExtraBold",
  number: "BricolageGrotesque96ptCondensed-ExtraBold",
};

// Without the space that the device keeps free below it.
export const tabBarHeight = 60;
