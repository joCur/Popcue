import { describe, expect, it } from "vitest";
import { neutralColors, posterColors } from "../src/film-colors.ts";

function channels(hex: string): number[] {
  return [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16));
}

// Relative luminance and contrast as WCAG 2 defines them.
function luminance(hex: string): number {
  const [red = 0, green = 0, blue = 0] = channels(hex)
    .map((channel) => channel / 255)
    .map((channel) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4));
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(one: string, other: string): number {
  const [darker = 0, lighter = 0] = [luminance(one), luminance(other)].toSorted((a, b) => a - b);
  return (lighter + 0.05) / (darker + 0.05);
}

// What a colour with an opacity looks like on another one.
function overlay(color: string, below: string): string {
  const opacity = Number.parseInt(color.slice(7), 16) / 255;
  const under = channels(below);
  return `#${channels(color)
    .map((channel, index) => Math.round(channel * opacity + (under[index] ?? 0) * (1 - opacity)))
    .map((channel) => channel.toString(16).padStart(2, "0"))
    .join("")}`;
}

// Evenly spread over all colours, with black, white and the greys between them.
const steps = Array.from({ length: 18 }, (_, step) => (step * 15).toString(16).padStart(2, "0"));
const allColors = steps.flatMap((red) =>
  steps.flatMap((green) => steps.map((blue) => `#${red}${green}${blue}`)),
);

describe("colours of a film", () => {
  it.each(["light", "dark"] as const)(
    "keep the text readable for every poster in the %s appearance",
    (appearance) => {
      const unreadable = [undefined, ...allColors].filter((posterColor) => {
        const { surface, depth, text, body, quiet, tint, accent, onAccent } = posterColor
          ? posterColors(posterColor)[appearance]
          : neutralColors(appearance);
        // The page of a film runs from one to the other.
        const onPage = [surface, depth].flatMap((background) => {
          const group = overlay(tint, background);
          return [
            contrast(background, text),
            contrast(background, body),
            contrast(background, overlay(quiet, background)),
            contrast(group, text),
            // A button in a group.
            contrast(overlay(tint, group), text),
          ];
        });
        return [...onPage, contrast(accent, onAccent)].some((ratio) => ratio < 4.5);
      });

      expect(unreadable).toEqual([]);
    },
  );

  it.each(["light", "dark"] as const)(
    "tell which clock of the system is readable on every film in the %s appearance",
    (appearance) => {
      const unreadable = [undefined, ...allColors].filter((posterColor) => {
        const { surface, isDark } = posterColor
          ? posterColors(posterColor)[appearance]
          : neutralColors(appearance);
        return contrast(surface, isDark ? "#ffffff" : "#000000") < 4.5;
      });

      expect(unreadable).toEqual([]);
    },
  );

  // 3 is what WCAG 2 asks for between a button and what is around it.
  it.each(["light", "dark"] as const)(
    "let the blue button stand out from every film in the %s appearance",
    (appearance) => {
      const hidden = [undefined, ...allColors].filter((posterColor) => {
        const { surface, depth, accent } = posterColor
          ? posterColors(posterColor)[appearance]
          : neutralColors(appearance);
        return [surface, depth].some((background) => contrast(background, accent) < 3);
      });

      expect(hidden).toEqual([]);
    },
  );

  it.each([
    { poster: "red", color: "#c81e1e", strongest: 0 },
    { poster: "green", color: "#2f8f3a", strongest: 1 },
    { poster: "blue", color: "#1f4fbf", strongest: 2 },
  ])(
    "are a very dark shade with text in the colour of a $poster poster in the dark appearance",
    ({ color, strongest }) => {
      const { surface, text } = posterColors(color).dark;

      expect(luminance(surface)).toBeLessThan(0.03);
      for (const shade of [surface, text]) {
        expect(channels(shade).indexOf(Math.max(...channels(shade)))).toBe(strongest);
      }
    },
  );
});
