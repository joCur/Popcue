import sharp from "sharp";

// Enough to tell the parts of a poster apart, and small enough to read quickly.
const width = 48;
const height = 72;

const degreesPerStep = 5;
const hueSteps = Array.from({ length: 360 / degreesPerStep }, (_, step) => step * degreesPerStep);
// How far a hue may be from the main one and still count as the same colour.
const hueSpread = 25;

// Below this chroma in OKLCH, a hue is hardly visible.
const visibleChroma = 0.03;
// With less than this share of coloured points, a poster is black, white or grey.
const colouredShare = 0.035;

interface Point {
  rgb: [number, number, number];
  chroma: number;
  hue: number;
  // The middle of a poster shows what the film is about and the edges often only sky or darkness.
  centrality: number;
}

async function readPoints(picture: ArrayBuffer): Promise<Point[]> {
  const small = sharp(picture)
    .resize(width, height, { fit: "fill" })
    .flatten({ background: "white" });
  const [rgb, oklch] = await Promise.all([
    small.clone().toColourspace("srgb").raw().toBuffer(),
    small.clone().toColourspace("oklch").raw({ depth: "float" }).toBuffer(),
  ]);

  return Array.from({ length: width * height }, (_, index) => {
    const x = (((index % width) + 0.5) / width) * 2 - 1;
    const y = ((Math.floor(index / width) + 0.5) / height) * 2 - 1;
    const red = index * 3;
    const lightness = red * Float32Array.BYTES_PER_ELEMENT;
    return {
      rgb: [rgb.readUInt8(red), rgb.readUInt8(red + 1), rgb.readUInt8(red + 2)],
      chroma: oklch.readFloatLE(lightness + Float32Array.BYTES_PER_ELEMENT),
      hue: oklch.readFloatLE(lightness + 2 * Float32Array.BYTES_PER_ELEMENT),
      centrality: Math.exp(-(1.2 * x ** 2 + 0.9 * y ** 2)),
    };
  });
}

function hueDistance(one: number, other: number): number {
  const distance = Math.abs(one - other) % 360;
  return Math.min(distance, 360 - distance);
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function mix(points: Point[], weightOf: (point: Point) => number): string {
  const total = sum(points.map(weightOf));
  const channel = (index: 0 | 1 | 2) =>
    Math.round(sum(points.map((point) => point.rgb[index] * weightOf(point))) / total);
  return `#${[channel(0), channel(1), channel(2)]
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("")}`;
}

function findMainHue(coloured: Point[]): number {
  const strengths = hueSteps.map(() => 0);
  for (const { hue, chroma, centrality } of coloured) {
    const step = Math.floor(hue / degreesPerStep) % hueSteps.length;
    strengths[step] = (strengths[step] ?? 0) + centrality * chroma ** 1.5;
  }
  // Neighbouring hues support each other, because hardly anything on a poster has a single one.
  const supported = hueSteps.map((hue) =>
    sum(
      strengths.map((strength, step) => {
        const distance = hueDistance(hue, step * degreesPerStep);
        return strength * Math.max(0, 1 - distance / hueSpread);
      }),
    ),
  );
  return supported.indexOf(Math.max(...supported)) * degreesPerStep;
}

// Returns the colour people remember a poster by, as #rrggbb. The colour with the largest area is
// often only the background, so vivid colours and those in the middle count more.
export async function findMainColor(picture: ArrayBuffer): Promise<string> {
  const points = await readPoints(picture);
  const coloured = points.filter(({ chroma }) => chroma > visibleChroma);
  const centrality = (some: Point[]) => sum(some.map((point) => point.centrality));
  if (centrality(coloured) < colouredShare * centrality(points)) {
    return mix(points, (point) => point.centrality);
  }

  const mainHue = findMainHue(coloured);
  // Shadows and highlights of the same hue would only make the colour dull.
  return mix(
    coloured.filter(({ hue }) => hueDistance(hue, mainHue) <= hueSpread),
    (point) => point.centrality * point.chroma ** 4,
  );
}
