import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { findMainColor } from "../src/poster-color.ts";

async function readMainColor(shapes: string) {
  const picture = await sharp(
    Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="92" height="138">${shapes}</svg>`),
  )
    .jpeg()
    .toBuffer();
  const color = await findMainColor(new Uint8Array(picture).buffer);
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((start) =>
    Number.parseInt(color.slice(start, start + 2), 16),
  );
  return { red, green, blue };
}

function background(color: string): string {
  return `<rect width="92" height="138" fill="${color}"/>`;
}

describe("main colour of a poster", () => {
  it("is the one of the figure in the middle, not of the larger sky around it", async () => {
    const { red, green, blue } = await readMainColor(
      `${background("#8cc4ee")}<ellipse cx="46" cy="72" rx="24" ry="38" fill="#7fb52a"/>`,
    );

    expect(green).toBeGreaterThan(red);
    expect(green).toBeGreaterThan(blue + 50);
  });

  it("is the one of a vivid title on a dark picture", async () => {
    const { red, green, blue } = await readMainColor(
      `${background("#1d1b1a")}<rect x="16" y="90" width="60" height="16" fill="#d01c22"/>`,
    );

    expect(red).toBeGreaterThan(Math.max(green, blue) + 100);
  });

  it.each([
    { name: "black", color: "#000000" },
    { name: "white", color: "#ffffff" },
    { name: "grey", color: "#7d7d7d" },
  ])("is $name for a $name poster with a tiny coloured mark", async ({ color }) => {
    const { red, green, blue } = await readMainColor(
      `${background(color)}<rect x="44" y="70" width="3" height="3" fill="#ff5a00"/>`,
    );

    const expected = Number.parseInt(color.slice(1, 3), 16);
    for (const channel of [red, green, blue]) {
      expect(Math.abs(channel - expected)).toBeLessThan(8);
    }
  });
});
