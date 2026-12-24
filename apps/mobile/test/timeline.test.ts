import { expect, it } from "vitest";
import { inLargestUnit } from "../src/timeline.ts";

it.each([
  { days: 1, expected: { unit: "days", count: 1 } },
  { days: 13, expected: { unit: "days", count: 13 } },
  { days: 14, expected: { unit: "weeks", count: 2 } },
  { days: 17, expected: { unit: "weeks", count: 2 } },
  { days: 18, expected: { unit: "weeks", count: 3 } },
  { days: 83, expected: { unit: "weeks", count: 12 } },
  { days: 84, expected: { unit: "months", count: 3 } },
  { days: 365, expected: { unit: "months", count: 12 } },
  { days: 715, expected: { unit: "months", count: 23 } },
  { days: 731, expected: { unit: "years", count: 2 } },
  { days: 1819, expected: { unit: "years", count: 5 } },
])("a release $days days away is $expected.count $expected.unit away", ({ days, expected }) => {
  expect(inLargestUnit(days)).toEqual(expected);
});
