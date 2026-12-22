import { describe, expect, it } from "vitest";
import { bandColors } from "../src/band-colors.ts";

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

// Evenly spread over all colours, with black, white and the greys between them.
const steps = Array.from({ length: 18 }, (_, step) => (step * 15).toString(16).padStart(2, "0"));
const posterColors = steps.flatMap((red) =>
  steps.flatMap((green) => steps.map((blue) => `#${red}${green}${blue}`)),
);

describe("colours of a band", () => {
  it.each(["light", "dark"] as const)(
    "keep the text readable for every poster in the %s appearance",
    (appearance) => {
      const unreadable = posterColors.filter((posterColor) => {
        const { surface, text } = bandColors(posterColor)[appearance];
        return contrast(surface, text) < 4.5;
      });

      expect(unreadable).toEqual([]);
    },
  );

  it.each([
    { poster: "red", color: "#c81e1e", strongest: 0 },
    { poster: "green", color: "#2f8f3a", strongest: 1 },
    { poster: "blue", color: "#1f4fbf", strongest: 2 },
  ])(
    "are a very dark shade with text in the colour of a $poster poster in the dark appearance",
    ({ color, strongest }) => {
      const { surface, text } = bandColors(color).dark;

      expect(luminance(surface)).toBeLessThan(0.03);
      for (const shade of [surface, text]) {
        expect(channels(shade).indexOf(Math.max(...channels(shade)))).toBe(strongest);
      }
    },
  );
});
