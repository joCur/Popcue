import type { Release } from "@popcue/contracts";
import { describe, expect, it } from "vitest";
import { findReleaseDate } from "../src/index.ts";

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
