export type Palette = Record<
  | "background"
  | "surface"
  | "border"
  | "foreground"
  | "muted"
  | "accent"
  | "google-surface"
  | "google-border"
  | "google-foreground",
  string
>;

// Neutral surfaces, so that the posters carry the colour. Google prescribes those of its button.
export const palettes: Record<"light" | "dark", Palette> = {
  light: {
    background: "#fafafa",
    surface: "#ffffff",
    border: "#e4e4e7",
    foreground: "#18181b",
    muted: "#52525b",
    accent: "#c2410c",
    "google-surface": "#ffffff",
    "google-border": "#747775",
    "google-foreground": "#1f1f1f",
  },
  dark: {
    background: "#0f0f10",
    surface: "#1b1b1d",
    border: "#2e2e32",
    foreground: "#fafafa",
    muted: "#a1a1aa",
    accent: "#fb923c",
    "google-surface": "#131314",
    "google-border": "#8e918f",
    "google-foreground": "#e3e3e3",
  },
};
