import { calendarDay } from "@popcue/core";
import type { Database } from "@popcue/db";
import type { FilmSource } from "@popcue/movies";
import type { PushSender } from "@popcue/push";
import { deleteOutdatedData, updateFilms } from "./film-updates.ts";
import { readDeliveryReports, sendReminders } from "./reminder-delivery.ts";
import { recordDueReminders } from "./reminders.ts";

// Some time zones are 30 or 45 minutes off the full hour, and nobody should wait for their 10:00.
const intervalMs = 60_000;

// Returns a function that does whatever is due at the moment it is called. It updates the films on
// the first call of a day, which makes up for a day the server missed.
export function createDailyRun({
  db,
  films,
  push,
  now,
}: {
  db: Database;
  films: FilmSource;
  push: PushSender;
  now: () => Date;
}): () => Promise<void> {
  let updatedOn: string | null = null;

  return async () => {
    const today = calendarDay(now(), "UTC");
    if (updatedOn !== today) {
      await updateFilms(db, films, now);
      await deleteOutdatedData(db, now());
      updatedOn = today;
    }
    // After the films, so that nobody is reminded of a date that has just changed.
    await recordDueReminders(db, now);
    await sendReminders(db, push, now);
    await readDeliveryReports(db, push, now());
  };
}

export async function repeatDailyRun(
  run: () => Promise<void>,
  wait: (milliseconds: number) => Promise<void>,
): Promise<never> {
  while (true) {
    try {
      await run();
    } catch (error) {
      console.error("The daily run failed and is tried again in a minute", error);
    }
    await wait(intervalMs);
  }
}
