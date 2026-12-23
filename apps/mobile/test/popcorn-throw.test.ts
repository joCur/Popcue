import { describe, expect, it } from "vitest";
import {
  anyPiece,
  durationOf,
  type Landing,
  type LyingPiece,
  lie,
  poseAt,
  throwInto,
  throwOut,
} from "../src/popcorn-throw.ts";

const landing: Landing = { target: 1.5, spread: 0.15, left: -1.6, right: 2.9, depth: 0.95 };

// Always the same sequence, so that a failure can be repeated.
function createRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) % 2 ** 32;
    return state / 2 ** 32;
  };
}

function throwMany(count: number, random: () => number): LyingPiece[] {
  const lying: LyingPiece[] = [];
  for (let attempt = 0; attempt < count * 40 && lying.length < count; attempt++) {
    const flight = throwOut(lying, landing, random);
    if (flight) {
      lying.push(lie(flight));
    }
  }
  return lying;
}

describe("popcorn", () => {
  it.each([1, 2, 3])("piles up next to the bucket and stays there (%i)", (seed) => {
    const lying = throwMany(50, createRandom(seed));

    expect(lying).toHaveLength(50);
    for (const { x, z, balls } of lying) {
      expect(Math.hypot(x, z)).toBeGreaterThan(0.5);
      expect(x).toBeGreaterThan(landing.left);
      expect(x).toBeLessThan(landing.right);
      // Neither in the floor nor floating above it with nothing below.
      expect(Math.min(...balls.map(({ y, radius }) => y - radius))).toBeGreaterThan(-0.02);
    }
    const isOnTheFloor = ({ balls }: LyingPiece) =>
      balls.some(({ y, radius }) => y - radius < 0.02);
    expect(lying.filter(isOnTheFloor).length).toBeGreaterThan(10);
    expect(lying.filter((piece) => !isOnTheFloor(piece)).length).toBeGreaterThan(10);
  });

  it.each([
    { from: "the right edge of a screen", x: 6, y: 6 },
    { from: "close above", x: 0.2, y: 2 },
    { from: "the floor next to it", x: 1.8, y: 0.2 },
    { from: "above the screen", x: 0, y: 17 },
  ])("falls into the bucket from $from", ({ x, y }) => {
    const random = createRandom(4);
    const { path, topAt } = throwInto(anyPiece(random), { x, y, z: 0.2, angle: 0 }, 2, random);
    const end = poseAt(path, durationOf(path));

    expect(Math.abs(end.x)).toBeLessThan(0.4);
    expect(Math.abs(end.z)).toBeLessThan(0.1);
    expect(end.y).toBeLessThan(1.1);
    // From so high above that it falls into the bucket and does not slip in from the side.
    expect(poseAt(path, topAt).y).toBeGreaterThan(Math.max(y, 1.1) + 1.5);
  });
});
