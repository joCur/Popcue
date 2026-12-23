import { describe, expect, it } from "vitest";
import { sweepAway, sweepSeconds, usherAt } from "../src/popcorn-sweep.ts";
import {
  durationOf,
  type Flight,
  type LyingPiece,
  lie,
  poseAt,
  throwOut,
} from "../src/popcorn-throw.ts";
import { createRandom } from "./random.ts";

const way = { left: -2.5, right: 2.5 };

function pileUp(random: () => number): Flight[] {
  const flights: Flight[] = [];
  const lying: LyingPiece[] = [];
  for (let attempt = 0; attempt < 2_000 && flights.length < 50; attempt++) {
    const target = random() < 0.5 ? -1.15 : 1.15;
    const flight = throwOut(
      lying,
      { target, spread: 0.25, left: -2.2, right: 2.2, depth: 0.7 },
      random,
    );
    if (flight) {
      flights.push(flight);
      lying.push(lie(flight));
    }
  }
  return flights;
}

describe("sweeping", () => {
  it.each([1, 2, 3])("pushes a whole heap around the bucket and away (%i)", (seed) => {
    const heap = pileUp(createRandom(seed));
    expect(heap.length).toBeGreaterThan(40);

    const swept = sweepAway(heap, way);
    expect(swept).toHaveLength(heap.length);
    for (const { shown, path, startsAt } of swept) {
      const start = poseAt(shown.path, durationOf(shown.path));
      expect(poseAt(path, 0)).toEqual(start);
      expect(poseAt(path, durationOf(path)).x).toBeGreaterThan(way.right);
      expect(startsAt + durationOf(path)).toBeLessThan(sweepSeconds);

      let last = start;
      for (let time = 0; time < durationOf(path); time += 1 / 60) {
        const pose = poseAt(path, time);
        const { x, y, z } = pose;
        expect(x).toBeGreaterThan(usherAt(way, startsAt + time));
        expect(y).toBeGreaterThan(0);
        expect(y).toBeLessThan(1.2);
        expect(Math.hypot(x, z)).toBeGreaterThan(0.5);
        // Nothing jumps.
        expect(Math.hypot(x - last.x, y - last.y, z - last.z)).toBeLessThan(0.3);
        last = pose;
      }
    }
  });

  it("moves no piece before the broom or another piece touches it", () => {
    const heap = pileUp(createRandom(4));
    const starts = sweepAway(heap, way).map(({ path, startsAt }) => ({
      x: poseAt(path, 0).x,
      startsAt,
    }));

    const onTheLeft = starts.filter(({ x }) => x < 0).map(({ startsAt }) => startsAt);
    const onTheRight = starts.filter(({ x }) => x > 0).map(({ startsAt }) => startsAt);
    expect(Math.min(...onTheRight)).toBeGreaterThan(Math.min(...onTheLeft) + 0.5);
  });
});
