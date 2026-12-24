import type { Poster } from "@popcue/contracts";
import { palettes } from "./theme.ts";

export interface FilmColors {
  surface: string;
  // Where the page of a film runs out at the bottom.
  depth: string;
  // For titles, numbers and symbols.
  text: string;
  // For running text, which would tire the eyes in a strong colour.
  body: string;
  // For what stands below a title. Readable on the surface, but not on the tint.
  quiet: string;
  // Lies on the surface, below buttons and groups.
  tint: string;
  // The blue of the app in a shade that stands out from the surface, and the text on it.
  accent: string;
  onAccent: string;
  // Whether the clock of the system has to be white in front of the surface.
  isDark: boolean;
}

// A colour in OKLCH, where the same lightness looks equally bright in every hue.
interface Oklch {
  lightness: number;
  chroma: number;
  hue: number;
}

function toLinear(channel: number): number {
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

function fromLinear(channel: number): number {
  return channel <= 0.0031308 ? channel * 12.92 : 1.055 * channel ** (1 / 2.4) - 0.055;
}

function toOklch(hex: string): Oklch {
  const channelAt = (start: number) =>
    toLinear(Number.parseInt(hex.slice(start, start + 2), 16) / 255);
  const [r, g, b] = [channelAt(1), channelAt(3), channelAt(5)];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const greenRed = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const blueYellow = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return {
    lightness: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    chroma: Math.hypot(greenRed, blueYellow),
    hue: Math.atan2(blueYellow, greenRed),
  };
}

function toLinearRgb({ lightness, chroma, hue }: Oklch): number[] {
  const greenRed = chroma * Math.cos(hue);
  const blueYellow = chroma * Math.sin(hue);
  const l = (lightness + 0.3963377774 * greenRed + 0.2158037573 * blueYellow) ** 3;
  const m = (lightness - 0.1055613458 * greenRed - 0.0638541728 * blueYellow) ** 3;
  const s = (lightness - 0.0894841775 * greenRed - 1.291485548 * blueYellow) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

function toHex(color: Oklch): string {
  let channels = toLinearRgb(color);
  // Not every screen colour exists at every lightness. Giving up saturation keeps the lightness, and
  // with it the contrast.
  for (let chroma = color.chroma; chroma > 0; chroma -= 0.002) {
    channels = toLinearRgb({ ...color, chroma });
    if (channels.every((channel) => channel >= 0 && channel <= 1)) {
      break;
    }
  }
  return `#${channels
    .map((channel) => Math.round(fromLinear(Math.min(1, Math.max(0, channel))) * 255))
    .map((channel) => channel.toString(16).padStart(2, "0"))
    .join("")}`;
}

// In radians, like every hue here.
const yellow = 1.75;

// The usual blue is too close to the medium lightness of many films in the light appearance.
const accents = {
  usual: { accent: palettes.light.accent, onAccent: palettes.light["on-accent"] },
  deep: { accent: "#163c8f", onAccent: "#ffffff" },
  bright: { accent: "#8fb6ff", onAccent: "#0c0d0e" },
};

// The opacity follows the colour as two more digits.
function withOverlays(
  { text, ...colors }: Omit<FilmColors, "quiet" | "tint" | "accent" | "onAccent">,
  accent: keyof typeof accents,
): FilmColors {
  return { ...colors, text, quiet: `${text}d9`, tint: `${text}14`, ...accents[accent] };
}

// The poster decides the hue and, within limits, the saturation. The lightness follows fixed rules,
// so that the text is readable on the colour of any poster.
export function posterColors(posterColor: string): Record<"light" | "dark", FilmColors> {
  const { lightness, chroma, hue } = toOklch(posterColor);
  const shade = (shadeLightness: number, maxChroma: number) =>
    toHex({ lightness: shadeLightness, chroma: Math.min(chroma, maxChroma), hue });
  // Yellow looks like olive at a lightness that suits the other hues.
  const lightest = 0.92;
  const darkestLight = 0.7 + 0.12 * Math.max(0, Math.cos(hue - yellow)) ** 2;

  // Neither dark nor light text is readable on a medium lightness, so there is none.
  const isDeep = lightness < 0.52;
  const [lightSurface, lightText] = isDeep
    ? [shade(Math.min(lightness, 0.4), 0.13), shade(0.95, 0.03)]
    : [shade(Math.min(Math.max(lightness, darkestLight), lightest), 0.19), shade(0.22, 0.05)];

  return {
    light: withOverlays(
      {
        surface: lightSurface,
        depth: lightSurface,
        text: lightText,
        body: lightText,
        isDark: isDeep,
      },
      isDeep ? "bright" : "deep",
    ),
    dark: withOverlays(
      {
        surface: shade(0.27, 0.07),
        depth: shade(0.17, 0.04),
        text: shade(0.86, 0.14),
        body: palettes.dark.foreground,
        isDark: true,
      },
      "usual",
    ),
  };
}

export function neutralColors(appearance: "light" | "dark"): FilmColors {
  const { surface, background, foreground } = palettes[appearance];
  return withOverlays(
    {
      surface,
      depth: background,
      text: foreground,
      body: foreground,
      isDark: appearance === "dark",
    },
    "usual",
  );
}

// Neutral for a film without a poster or without a known colour.
export function filmColors(poster: Poster | null, appearance: "light" | "dark"): FilmColors {
  return poster?.color ? posterColors(poster.color)[appearance] : neutralColors(appearance);
}
