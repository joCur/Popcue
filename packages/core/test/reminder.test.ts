import { describe, expect, it } from "vitest";
import {
  addDays,
  findDueReminder,
  findReminderEnd,
  type RecordedReminder,
  type ReminderKind,
  type SavedFilm,
} from "../src/index.ts";

const savedOn = "2026-12-01";
const lastDay = "2027-04-30";

// The release dates of a film in one country, as they are from an hour of a day on.
interface DateUpdate {
  on: string;
  hour?: number;
  country?: string;
  dates: string[];
  // Whether all earlier dates had passed, so that the film returns to cinemas.
  isReturn?: boolean;
}

interface Story {
  name: string;
  // By country, on the day the film was saved.
  dates: Record<string, string[]>;
  leadTimeDays?: number;
  updates?: DateUpdate[];
  // The user lives in DE before.
  move?: { on: string; to: string };
  // First and last day without a calculation.
  outage?: [string, string];
  expected: [day: string, kind: ReminderKind, releaseDate: string][];
}

function at(day: string, hour: number): Date {
  return new Date(`${day}T${String(hour).padStart(2, "0")}:00:00Z`);
}

function theatrical(dates: string[]) {
  return dates.map((date) => ({ type: "theatrical" as const, date }));
}

// Calculates once a day in the morning and records what is due.
function collectReminders({ dates, leadTimeDays, updates = [], move, outage }: Story) {
  const recorded: RecordedReminder[] = [];
  for (let day = addDays(savedOn, 1); day <= lastDay; day = addDays(day, 1)) {
    if (outage && day >= outage[0] && day <= outage[1]) {
      continue;
    }
    const now = at(day, 9);
    const film: SavedFilm = {
      releases: Object.fromEntries(
        Object.entries(dates).map(([country, days]) => [country, theatrical(days)]),
      ),
      returnKnownSince: {},
      dateKnownSince: {},
      savedAt: at(savedOn, 12),
      leadTimeDays: leadTimeDays ?? null,
      recorded,
    };
    for (const { on, hour = 3, country = "DE", dates: days, isReturn } of updates) {
      const time = at(on, hour);
      if (time <= now) {
        film.releases[country] = theatrical(days);
        film.dateKnownSince[country] = time.toISOString();
        if (isReturn) {
          film.returnKnownSince[country] = time.toISOString();
        }
      }
    }
    const hasMoved = move !== undefined && move.on <= day;
    const reminder = findDueReminder(
      film,
      {
        country: hasMoved ? move.to : "DE",
        countryChangedAt: hasMoved ? at(move.on, 8) : null,
        timeZone: "Europe/Berlin",
        leadTimeDays: 28,
      },
      now,
    );
    if (reminder) {
      recorded.push({ ...reminder, recordedAt: now });
    }
  }
  return recorded.map(({ recordedAt, kind, releaseDate }) => [
    recordedAt.toISOString().slice(0, "YYYY-MM-DD".length),
    kind,
    releaseDate,
  ]);
}

describe("reminders of a saved film", () => {
  it.each<Story>([
    {
      name: "come once when the lead time is reached and once on the day of the release",
      dates: { DE: ["2027-02-04"] },
      expected: [
        ["2027-01-07", "lead_time", "2027-02-04"],
        ["2027-02-04", "release_day", "2027-02-04"],
      ],
    },
    {
      name: "follow the lead time of the film where it has one",
      dates: { DE: ["2027-02-04"] },
      leadTimeDays: 7,
      expected: [
        ["2027-01-28", "lead_time", "2027-02-04"],
        ["2027-02-04", "release_day", "2027-02-04"],
      ],
    },
    {
      name: "come only on the day of the release when it was saved within its lead time",
      dates: { DE: ["2026-12-17"] },
      expected: [["2026-12-17", "release_day", "2026-12-17"]],
    },
    {
      name: "come only on the day of the release when it was saved on the day its lead time begins",
      dates: { DE: ["2026-12-29"] },
      expected: [["2026-12-29", "release_day", "2026-12-29"]],
    },
    {
      name: "announce a date that becomes known",
      dates: {},
      updates: [{ on: "2026-12-20", dates: ["2027-02-04"] }],
      expected: [
        ["2026-12-20", "date_changed", "2027-02-04"],
        ["2027-01-07", "lead_time", "2027-02-04"],
        ["2027-02-04", "release_day", "2027-02-04"],
      ],
    },
    {
      name: "announce every new date once",
      dates: { DE: ["2027-02-04"] },
      updates: [
        { on: "2026-12-10", dates: ["2027-03-04"] },
        { on: "2026-12-20", dates: ["2027-03-11"] },
      ],
      expected: [
        ["2026-12-10", "date_changed", "2027-03-04"],
        ["2026-12-20", "date_changed", "2027-03-11"],
        ["2027-02-11", "lead_time", "2027-03-11"],
        ["2027-03-11", "release_day", "2027-03-11"],
      ],
    },
    {
      name: "announce a date that changes on the day the film was saved",
      dates: { DE: ["2027-02-04"] },
      updates: [{ on: savedOn, hour: 18, dates: ["2027-03-04"] }],
      expected: [
        ["2026-12-02", "date_changed", "2027-03-04"],
        ["2027-02-04", "lead_time", "2027-03-04"],
        ["2027-03-04", "release_day", "2027-03-04"],
      ],
    },
    {
      name: "repeat the one for the lead time when the release moves to a later day",
      dates: { DE: ["2027-02-04"] },
      updates: [{ on: "2027-01-20", dates: ["2027-03-11"] }],
      expected: [
        ["2027-01-07", "lead_time", "2027-02-04"],
        ["2027-01-20", "date_changed", "2027-03-11"],
        ["2027-02-11", "lead_time", "2027-03-11"],
        ["2027-03-11", "release_day", "2027-03-11"],
      ],
    },
    {
      name: "leave out the one for the lead time when the release moves into it",
      dates: { DE: ["2027-03-11"] },
      updates: [{ on: "2027-01-20", dates: ["2027-02-04"] }],
      expected: [
        ["2027-01-20", "date_changed", "2027-02-04"],
        ["2027-02-04", "release_day", "2027-02-04"],
      ],
    },
    {
      name: "only announce a new date when its lead time begins before that",
      dates: { DE: ["2027-03-11"] },
      updates: [{ on: "2027-01-06", hour: 12, dates: ["2027-02-04"] }],
      expected: [
        ["2027-01-07", "date_changed", "2027-02-04"],
        ["2027-02-04", "release_day", "2027-02-04"],
      ],
    },
    {
      name: "make up for a missed lead time before the release",
      dates: { DE: ["2027-02-04"] },
      outage: ["2027-01-06", "2027-02-02"],
      expected: [
        ["2027-02-03", "lead_time", "2027-02-04"],
        ["2027-02-04", "release_day", "2027-02-04"],
      ],
    },
    {
      name: "do not make up for a missed lead time from the day of the release on",
      dates: { DE: ["2027-02-04"] },
      outage: ["2027-01-06", "2027-02-03"],
      expected: [["2027-02-04", "release_day", "2027-02-04"]],
    },
    {
      name: "do not come once the date has disappeared",
      dates: { DE: ["2027-02-04"] },
      updates: [{ on: "2026-12-20", dates: [] }],
      expected: [],
    },
    {
      name: "treat a film within its lead time in another country as just saved after a move there",
      dates: { DE: ["2027-02-04"], AT: ["2027-02-11"] },
      move: { on: "2027-01-20", to: "AT" },
      expected: [
        ["2027-01-07", "lead_time", "2027-02-04"],
        ["2027-02-11", "release_day", "2027-02-11"],
      ],
    },
    {
      name: "do not announce a date that changed in another country before a move there",
      dates: { DE: ["2027-02-04"], AT: ["2027-02-11"] },
      updates: [{ on: "2026-12-20", country: "AT", dates: ["2027-03-11"] }],
      move: { on: "2027-01-20", to: "AT" },
      expected: [
        ["2027-01-07", "lead_time", "2027-02-04"],
        ["2027-02-11", "lead_time", "2027-03-11"],
        ["2027-03-11", "release_day", "2027-03-11"],
      ],
    },
    {
      name: "ignore a date that changes in another country",
      dates: { DE: ["2027-02-04"], AT: ["2027-02-04"] },
      updates: [{ on: "2026-12-20", country: "AT", dates: ["2027-03-11"] }],
      expected: [
        ["2027-01-07", "lead_time", "2027-02-04"],
        ["2027-02-04", "release_day", "2027-02-04"],
      ],
    },
    {
      name: "end when it has started, also when it returns to cinemas",
      dates: { DE: ["2027-02-04"] },
      updates: [{ on: "2027-02-20", dates: ["2027-02-04", "2027-04-15"], isReturn: true }],
      expected: [
        ["2027-01-07", "lead_time", "2027-02-04"],
        ["2027-02-04", "release_day", "2027-02-04"],
      ],
    },
    {
      name: "do not come when it was saved after its start and its return becomes known later",
      dates: { DE: ["2026-10-15"] },
      updates: [{ on: "2026-12-20", dates: ["2026-10-15", "2027-03-11"], isReturn: true }],
      expected: [],
    },
    {
      name: "come for its return when that was known as it was saved",
      dates: { DE: ["2026-10-15", "2027-03-11"] },
      expected: [
        ["2027-02-11", "lead_time", "2027-03-11"],
        ["2027-03-11", "release_day", "2027-03-11"],
      ],
    },
    {
      name: "only say that it starts today when its date changes to today",
      dates: { DE: ["2027-03-11"] },
      updates: [{ on: "2027-01-20", dates: ["2027-01-20"] }],
      expected: [["2027-01-20", "release_day", "2027-01-20"]],
    },
    {
      name: "only say that it starts today when its date becomes known today",
      dates: {},
      updates: [{ on: "2027-01-20", dates: ["2027-01-20"] }],
      expected: [["2027-01-20", "release_day", "2027-01-20"]],
    },
    {
      name: "do not come when its date changes to a day that has passed",
      dates: { DE: ["2027-03-11"] },
      updates: [{ on: "2027-01-20", dates: ["2027-01-14"] }],
      expected: [],
    },
    {
      name: "do not come when a date becomes known that has passed",
      dates: {},
      updates: [{ on: "2027-01-20", dates: ["2027-01-14"] }],
      expected: [],
    },
  ])("$name", (story) => {
    expect(collectReminders(story)).toEqual(story.expected);
  });

  it.each([
    { timeZone: "Europe/Berlin", kind: "lead_time" },
    { timeZone: "Asia/Tokyo", kind: "release_day" },
  ])("follow the day in $timeZone", ({ timeZone, kind }) => {
    const film: SavedFilm = {
      releases: { DE: theatrical(["2027-02-04"]) },
      returnKnownSince: {},
      dateKnownSince: {},
      savedAt: at(savedOn, 12),
      leadTimeDays: null,
      recorded: [],
    };
    const owner = { country: "DE", countryChangedAt: null, timeZone, leadTimeDays: 28 };

    expect(findDueReminder(film, owner, at("2027-02-03", 18))).toEqual({
      kind,
      country: "DE",
      releaseDate: "2027-02-04",
    });
  });
});

describe("a reminder", () => {
  it.each<{ kind: ReminderKind; timeZone: string; releaseDate: string; end: string }>([
    {
      kind: "lead_time",
      timeZone: "Europe/Berlin",
      releaseDate: "2027-02-04",
      end: "2027-02-03T23:00:00.000Z",
    },
    {
      kind: "date_changed",
      timeZone: "America/New_York",
      releaseDate: "2027-02-04",
      end: "2027-02-04T05:00:00.000Z",
    },
    {
      kind: "release_day",
      timeZone: "Europe/Berlin",
      releaseDate: "2027-02-04",
      end: "2027-02-04T23:00:00.000Z",
    },
    {
      kind: "release_day",
      timeZone: "Europe/Berlin",
      releaseDate: "2027-03-28",
      end: "2027-03-28T22:00:00.000Z",
    },
    {
      kind: "release_day",
      timeZone: "Pacific/Auckland",
      releaseDate: "2027-04-04",
      end: "2027-04-04T12:00:00.000Z",
    },
  ])(
    "of the kind $kind for $releaseDate is true until $end in $timeZone",
    ({ timeZone, end, ...reminder }) => {
      const instant = findReminderEnd({ ...reminder, country: "DE" }, timeZone);

      expect(instant.toISOString()).toBe(end);
    },
  );
});
