import { calendarDay, type FilmOwner, findDueReminder, hourOfDay } from "@popcue/core";
import {
  and,
  type Database,
  eq,
  film,
  isNull,
  notification,
  settings,
  watchlistEntry,
} from "@popcue/db";

// Where the user is.
const reminderHour = 10;

// Returns the user as the calculation needs them, or null while there is nothing to calculate:
// before the hour of the reminders, after they are recorded for this day, and as long as the country or
// the time zone is not known.
function toOwnerToRemind(
  {
    country,
    countryChangedAt,
    timeZone,
    leadTimeDays,
    remindersRecordedOn,
  }: typeof settings.$inferSelect,
  time: Date,
): FilmOwner | null {
  if (country === null || timeZone === null || hourOfDay(time, timeZone) < reminderHour) {
    return null;
  }
  const isRecorded =
    remindersRecordedOn !== null && remindersRecordedOn >= calendarDay(time, timeZone);
  return isRecorded ? null : { country, countryChangedAt, timeZone, leadTimeDays };
}

async function recordRemindersOf(userId: string, db: Database, now: () => Date): Promise<void> {
  await db.transaction(async (transaction) => {
    // The lock makes another run wait, which then finds that this day is done.
    const [locked] = await transaction
      .select()
      .from(settings)
      .where(eq(settings.userId, userId))
      .for("update");
    const time = now();
    const owner = locked ? toOwnerToRemind(locked, time) : null;
    if (!owner) {
      return;
    }

    const saved = await transaction
      .select({
        film,
        savedAt: watchlistEntry.savedAt,
        leadTimeDays: watchlistEntry.leadTimeDays,
      })
      .from(watchlistEntry)
      .innerJoin(film, eq(film.id, watchlistEntry.filmId))
      .where(and(eq(watchlistEntry.userId, userId), isNull(watchlistEntry.removedAt)));
    const recorded = Map.groupBy(
      await transaction.select().from(notification).where(eq(notification.userId, userId)),
      ({ filmId }) => filmId,
    );
    const due = saved.flatMap(({ film: { id, dateChanges, ...dates }, ...entry }) => {
      const reminder = findDueReminder(
        {
          ...dates,
          ...entry,
          dateKnownSince: Object.fromEntries(
            Object.entries(dateChanges).map(([country, { knownSince }]) => [country, knownSince]),
          ),
          recorded: recorded.get(id) ?? [],
        },
        owner,
        time,
      );
      return reminder ? [{ userId, filmId: id, ...reminder, recordedAt: time }] : [];
    });
    if (due.length > 0) {
      await transaction.insert(notification).values(due);
    }
    await transaction
      .update(settings)
      .set({ remindersRecordedOn: calendarDay(time, owner.timeZone) })
      .where(eq(settings.userId, userId));
  });
}

// Records the reminders that are due for everyone for whom it is 10:00 or later. Each user has one
// calculation a day, so whatever becomes due afterwards waits for the next one.
export async function recordDueReminders(db: Database, now: () => Date): Promise<void> {
  const time = now();
  const owners = await db.select().from(settings);
  for (const { userId } of owners.filter((owner) => toOwnerToRemind(owner, time) !== null)) {
    try {
      await recordRemindersOf(userId, db, now);
    } catch (error) {
      console.error("Recording the reminders of a user failed", error);
    }
  }
}
