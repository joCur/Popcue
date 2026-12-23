import type { BrowsableFilm } from "@popcue/contracts";
import { describe, expect, it } from "vitest";
import { toWeeks } from "../src/timeline.ts";

const sunday = 1;
const monday = 2;
const saturday = 7;

function startOn(releaseDate: string, id = 1): BrowsableFilm {
  return { id, title: `Film ${id}`, releaseDate, year: 2027, poster: null, isPopular: true };
}

describe("the weeks of the timeline", () => {
  it.each([
    {
      name: "from Monday to Sunday",
      firstWeekday: monday,
      expected: [
        ["2026-12-28", ["2026-12-31", "2027-01-03"]],
        ["2027-01-04", ["2027-01-04", "2027-01-09"]],
        ["2027-01-18", ["2027-01-21"]],
      ],
    },
    {
      name: "from Sunday to Saturday",
      firstWeekday: sunday,
      expected: [
        ["2026-12-27", ["2026-12-31"]],
        ["2027-01-03", ["2027-01-03", "2027-01-04", "2027-01-09"]],
        ["2027-01-17", ["2027-01-21"]],
      ],
    },
    {
      name: "from Saturday to Friday",
      firstWeekday: saturday,
      expected: [
        ["2026-12-26", ["2026-12-31"]],
        ["2027-01-02", ["2027-01-03", "2027-01-04"]],
        ["2027-01-09", ["2027-01-09"]],
        ["2027-01-16", ["2027-01-21"]],
      ],
    },
  ])("go $name where that is usual", ({ firstWeekday, expected }) => {
    const days = ["2026-12-31", "2027-01-03", "2027-01-04", "2027-01-09", "2027-01-21"];

    const weeks = toWeeks(
      days.map((day, index) => startOn(day, index)),
      new Set(),
      firstWeekday,
    );

    expect(weeks.map((week) => [week.start, week.days.map(({ day }) => day)])).toEqual(expected);
  });
});
