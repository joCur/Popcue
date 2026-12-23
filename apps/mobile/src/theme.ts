export type Palette = Record<
  | "background"
  | "surface"
  | "border"
  | "foreground"
  | "muted"
  | "tint"
  | "accent"
  | "on-accent"
  | "google-surface"
  | "google-border"
  | "google-foreground",
  string
>;

// Neutral, so that the films bring the colour. The accent is for what somebody can do or has chosen,
// and is the blue of the app icon. Google prescribes the colours of its button.
export const palettes: Record<"light" | "dark", Palette> = {
  light: {
    background: "#ffffff",
    surface: "#eff0f1",
    border: "#c9cdd0",
    foreground: "#111213",
    muted: "#5b6065",
    tint: "#11121314",
    accent: "#2f6fe0",
    "on-accent": "#ffffff",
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
    tint: "#f3f4f51f",
    accent: "#2f6fe0",
    "on-accent": "#ffffff",
    "google-surface": "#131314",
    "google-border": "#8e918f",
    "google-foreground": "#e3e3e3",
  },
};

// One family per weight, because Android does not find the weights of a bundled typeface by number.
// The names are those of the files in assets/fonts.
export const fontFamilies = {
  bold: "BricolageGrotesque-Bold",
  heading: "BricolageGrotesque96pt-ExtraBold",
  number: "BricolageGrotesque96ptCondensed-ExtraBold",
};

// Every text has one of these sizes. iOS cuts off what is higher than its line, and an umlaut at the
// start of a heading needs a line of at least 1.12 times the size.
export const textSizes: Record<string, [string, string]> = {
  title: ["2.5rem", "2.875rem"],
  film: ["2.25rem", "2.625rem"],
  section: ["1.5rem", "1.75rem"],
  subtitle: ["1.375rem", "1.625rem"],
  name: ["1.125rem", "1.375rem"],
  body: ["1.0625rem", "1.5rem"],
  note: ["0.9375rem", "1.25rem"],
};

export const cornerRadii = { poster: "12px", card: "20px", "card-large": "28px", full: "9999px" };

// Without the space that the device keeps free below it.
export const tabBarHeight = 60;
