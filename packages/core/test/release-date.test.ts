import type { Release } from "@popcue/contracts";
import { describe, expect, it } from "vitest";
import { findLatestStart, findPastStart, findReleaseDate } from "../src/index.ts";

const today = "2026-12-22";

describe("release date in one country", () => {
  it.each<{ name: string; releases: Release[]; expected: string | null }>([
    {
      name: "is the next regular date, whatever the order",
      releases: [
        { type: "theatrical", date: "2027-05-13" },
        { type: "theatrical", date: "2026-11-05" },
        { type: "theatrical", date: "2027-02-04" },
      ],
      expected: "2027-02-04",
    },
    {
      name: "is a regular date that is today",
      releases: [
        { type: "theatrical", date: "2027-02-04" },
        { type: "theatrical", date: today },
      ],
      expected: today,
    },
    {
      name: "is the regular date although a limited one comes first",
      releases: [
        { type: "limited", date: "2026-12-26" },
        { type: "theatrical", date: "2027-02-04" },
      ],
      expected: "2027-02-04",
    },
    {
      name: "is the regular date in the past although a limited one is still to come",
      releases: [
        { type: "theatrical", date: "2026-07-29" },
        { type: "limited", date: "2027-01-28" },
      ],
      expected: "2026-07-29",
    },
    {
      name: "is the next limited date without a regular one",
      releases: [
        { type: "limited", date: "2027-03-11" },
        { type: "limited", date: "2026-12-01" },
        { type: "limited", date: "2027-01-14" },
        { type: "digital", date: "2026-12-24" },
      ],
      expected: "2027-01-14",
    },
    {
      name: "is the latest regular date when all are in the past",
      releases: [
        { type: "theatrical", date: "2026-10-01" },
        { type: "theatrical", date: "1999-04-15" },
        { type: "limited", date: "2026-11-19" },
      ],
      expected: "2026-10-01",
    },
    {
      name: "is the latest limited date when all are in the past",
      releases: [
        { type: "limited", date: "2026-10-01" },
        { type: "limited", date: "2026-11-19" },
      ],
      expected: "2026-11-19",
    },
    {
      name: "is missing with only premiere, digital, disc and TV dates",
      releases: [
        { type: "premiere", date: "2027-01-07" },
        { type: "digital", date: "2027-01-14" },
        { type: "physical", date: "2027-01-21" },
        { type: "tv", date: "2027-01-28" },
      ],
      expected: null,
    },
  ])("$name", ({ releases, expected }) => {
    expect(findReleaseDate(releases, today)).toBe(expected);
  });
});

describe("start of a film on a watchlist", () => {
  const savedOn = "2026-11-10";

  it.each<{ name: string; releases: Release[]; hadStarted?: boolean; expected: string | null }>([
    {
      name: "is the day that passed after it was saved",
      releases: [{ type: "theatrical", date: "2026-12-17" }],
      expected: "2026-12-17",
    },
    {
      name: "is a day before it was saved when no other one follows",
      releases: [
        { type: "theatrical", date: "1999-04-15" },
        { type: "theatrical", date: "2026-10-01" },
      ],
      expected: "2026-10-01",
    },
    {
      name: "is still to come on its first day",
      releases: [{ type: "theatrical", date: today }],
      expected: null,
    },
    {
      name: "stays the day that passed when the return of the film was known from the beginning",
      releases: [
        { type: "theatrical", date: "2026-12-17" },
        { type: "theatrical", date: "2027-03-10" },
      ],
      expected: "2026-12-17",
    },
    {
      name: "stays the day it was saved on when the film returns",
      releases: [
        { type: "theatrical", date: savedOn },
        { type: "theatrical", date: "2027-03-10" },
      ],
      expected: savedOn,
    },
    {
      name: "is still to come when the film was saved for its return",
      releases: [
        { type: "theatrical", date: "2026-10-15" },
        { type: "theatrical", date: "2027-03-10" },
      ],
      expected: null,
    },
    {
      name: "stays a day before it was saved when its return became known afterwards",
      releases: [
        { type: "theatrical", date: "2026-10-15" },
        { type: "theatrical", date: "2027-03-10" },
      ],
      hadStarted: true,
      expected: "2026-10-15",
    },
    {
      name: "is still to come when the day that passed turned out to be wrong",
      releases: [{ type: "theatrical", date: "2027-03-10" }],
      hadStarted: true,
      expected: null,
    },
    {
      name: "is still to come when only a limited date before the regular one has passed",
      releases: [
        { type: "limited", date: "2026-12-17" },
        { type: "theatrical", date: "2027-01-14" },
      ],
      expected: null,
    },
    {
      name: "is missing for a film that was never in cinemas",
      releases: [{ type: "digital", date: "2026-12-17" }],
      expected: null,
    },
  ])("$name", ({ releases, hadStarted = false, expected }) => {
    expect(findPastStart(releases, { today, savedOn, hadStarted })).toBe(expected);
  });
});

describe("start of a seen film in one country", () => {
  it.each<{ name: string; dates: string[]; expected: string | null }>([
    {
      name: "is the last one that has passed, even if another one follows",
      dates: ["2027-03-10", "2026-12-17", "1999-04-15"],
      expected: "2026-12-17",
    },
    { name: "can be today", dates: ["1999-04-15", today], expected: today },
    {
      name: "is the next one where the film has not started yet",
      dates: ["2027-05-13", "2027-02-04"],
      expected: "2027-02-04",
    },
    { name: "is missing without a date", dates: [], expected: null },
  ])("$name", ({ dates, expected }) => {
    const releases = dates.map((date) => ({ type: "theatrical" as const, date }));

    expect(findLatestStart(releases, today)).toBe(expected);
  });
});
