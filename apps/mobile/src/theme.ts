export type Palette = Record<
  "background" | "surface" | "border" | "foreground" | "muted" | "accent",
  string
>;

// Neutral surfaces, so that the posters carry the colour.
export const palettes: Record<"light" | "dark", Palette> = {
  light: {
    background: "#fafafa",
    surface: "#ffffff",
    border: "#e4e4e7",
    foreground: "#18181b",
    muted: "#52525b",
    accent: "#c2410c",
  },
  dark: {
    background: "#0f0f10",
    surface: "#1b1b1d",
    border: "#2e2e32",
    foreground: "#fafafa",
    muted: "#a1a1aa",
    accent: "#fb923c",
  },
};
