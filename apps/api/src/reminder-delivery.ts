import type { AppLanguage, ReminderData } from "@popcue/contracts";
import { findReminderEnd, isStillDue } from "@popcue/core";
import {
  and,
  type Database,
  delivery,
  device,
  eq,
  film,
  gt,
  inArray,
  isNull,
  lte,
  notification,
  settings,
  watchlistEntry,
} from "@popcue/db";
import type { PushFailure, PushMessage, PushSender } from "@popcue/push";
import { writeReminder } from "./reminder-message.ts";
import { isReminderTime } from "./reminders.ts";

const minuteMs = 60_000;
// Longer than sending can take, because nobody else may send the same reminder meanwhile.
const retryMs = 10 * minuteMs;
// Expo recommends asking for the reports after a quarter of an hour and deletes them after a day.
const reportDelayMs = 15 * minuteMs;
const reportsKeptMs = 24 * 60 * minuteMs;

interface Recipient {
  userId: string;
  country: string;
  timeZone: string;
}

interface OutgoingReminder {
  deliveryId: number;
  sessionId: string;
  message: PushMessage;
}

const isWaiting = (time: Date) =>
  and(eq(delivery.status, "waiting"), lte(delivery.nextAttemptAt, time));

function toMessage(
  {
    reminder,
    titles,
    dateChanges,
    pushToken,
    language,
  }: {
    reminder: typeof notification.$inferSelect;
    titles: (typeof film.$inferSelect)["titles"];
    dateChanges: (typeof film.$inferSelect)["dateChanges"];
    pushToken: string;
    language: AppLanguage;
  },
  timeZone: string,
  time: Date,
): PushMessage {
  const isFirstDate = dateChanges[reminder.country]?.isFirst ?? false;
  return {
    to: pushToken,
    title: titles[language] ?? titles.en,
    body: writeReminder(reminder, { language, timeZone, isFirstDate }, time),
    data: { filmId: reminder.filmId } satisfies ReminderData,
    // If the server learns too late that a message was accepted, it sends it again.
    id: String(reminder.id),
    expiresAt: findReminderEnd(reminder, timeZone),
  };
}

// Returns the reminders to send to a user now and reserves them, so that another server leaves them
// alone. Whatever is not marked as accepted afterwards comes again with the next attempt.
async function reserveReminders(
  { userId, country, timeZone }: Recipient,
  db: Database,
  time: Date,
): Promise<OutgoingReminder[]> {
  return db.transaction(async (transaction) => {
    const waiting = await transaction
      .select({
        deliveryId: delivery.id,
        sessionId: delivery.sessionId,
        reminder: notification,
        titles: film.titles,
        releases: film.releases,
        dateChanges: film.dateChanges,
        pushToken: device.pushToken,
        language: device.language,
      })
      .from(delivery)
      .innerJoin(device, eq(device.sessionId, delivery.sessionId))
      .innerJoin(notification, eq(notification.id, delivery.notificationId))
      .innerJoin(film, eq(film.id, notification.filmId))
      .innerJoin(
        watchlistEntry,
        and(
          eq(watchlistEntry.userId, notification.userId),
          eq(watchlistEntry.filmId, notification.filmId),
        ),
      )
      .where(
        and(
          eq(notification.userId, userId),
          isWaiting(time),
          isNull(watchlistEntry.removedAt),
          isNull(watchlistEntry.seenAt),
        ),
      )
      .orderBy(notification.id)
      .for("update", { of: delivery, skipLocked: true });

    const { due = [], outdated = [] } = Object.groupBy(waiting, ({ reminder, releases }) =>
      isStillDue(reminder, releases, { country, timeZone }, time) ? "due" : "outdated",
    );
    const idsOf = (deliveries: typeof waiting) => deliveries.map(({ deliveryId }) => deliveryId);
    await transaction
      .update(delivery)
      .set({ status: "outdated" })
      .where(inArray(delivery.id, idsOf(outdated)));
    await transaction
      .update(delivery)
      .set({ nextAttemptAt: new Date(time.getTime() + retryMs) })
      .where(inArray(delivery.id, idsOf(due)));

    return due.map(({ deliveryId, sessionId, ...reminder }) => ({
      deliveryId,
      sessionId,
      message: toMessage(reminder, timeZone, time),
    }));
  });
}

// Removes the registration of a phone that takes no messages any more. Nothing else has to be done
// about a failure, because the reminder is sent again.
async function handleFailure(
  { isRegistered, reason }: PushFailure,
  { sessionId, pushToken }: { sessionId: string; pushToken: string },
  db: Database,
): Promise<void> {
  if (isRegistered) {
    console.error(`A reminder did not arrive and is sent again: ${reason}`);
    return;
  }
  // By now, the app can have registered the same phone with another token.
  await db
    .delete(device)
    .where(and(eq(device.sessionId, sessionId), eq(device.pushToken, pushToken)));
}

async function sendRemindersTo(
  recipient: Recipient,
  db: Database,
  push: PushSender,
  now: () => Date,
): Promise<void> {
  const outgoing = await reserveReminders(recipient, db, now());
  const results = await push.send(outgoing.map(({ message }) => message));
  for (const [index, { deliveryId, sessionId, message }] of outgoing.entries()) {
    const result = results[index];
    if (result?.isAccepted) {
      await db
        .update(delivery)
        .set({
          status: "accepted",
          acceptedAt: now(),
          ticketId: result.ticketId,
          pushToken: message.to,
        })
        .where(eq(delivery.id, deliveryId));
    } else if (result) {
      await handleFailure(result, { sessionId, pushToken: message.to }, db);
    }
  }
}

// Sends the recorded reminders that have not reached Expo Push yet. Like recording them, this waits for
// 10:00 where the user is, so that a late one wakes nobody at night.
export async function sendReminders(
  db: Database,
  push: PushSender,
  now: () => Date,
): Promise<void> {
  const time = now();
  const recipients = await db
    .selectDistinct({
      userId: settings.userId,
      country: settings.country,
      timeZone: settings.timeZone,
    })
    .from(delivery)
    .innerJoin(notification, eq(notification.id, delivery.notificationId))
    .innerJoin(settings, eq(settings.userId, notification.userId))
    .where(isWaiting(time));
  for (const { userId, country, timeZone } of recipients) {
    if (country === null || timeZone === null || !isReminderTime(time, timeZone)) {
      continue;
    }
    try {
      await sendRemindersTo({ userId, country, timeZone }, db, push, now);
    } catch (error) {
      console.error("Sending the reminders of a user failed", error);
    }
  }
}

// Reads what became of the reminders that Expo Push has accepted.
export async function readDeliveryReports(
  db: Database,
  push: PushSender,
  time: Date,
): Promise<void> {
  const accepted = await db
    .select({
      id: delivery.id,
      sessionId: delivery.sessionId,
      ticketId: delivery.ticketId,
      pushToken: delivery.pushToken,
    })
    .from(delivery)
    .where(
      and(
        eq(delivery.status, "accepted"),
        lte(delivery.acceptedAt, new Date(time.getTime() - reportDelayMs)),
        gt(delivery.acceptedAt, new Date(time.getTime() - reportsKeptMs)),
      ),
    );
  const reports = await push.fetchReports(
    accepted.flatMap(({ ticketId }) => (ticketId === null ? [] : [ticketId])),
  );
  for (const { id, sessionId, ticketId, pushToken } of accepted) {
    const report = ticketId === null ? undefined : reports.get(ticketId);
    if (!report || ticketId === null || pushToken === null) {
      continue;
    }
    // Another server can have read the same report and sent the reminder again since.
    await db
      .update(delivery)
      .set({ status: report.isDelivered ? "delivered" : "waiting" })
      .where(and(eq(delivery.id, id), eq(delivery.ticketId, ticketId)));
    if (!report.isDelivered) {
      await handleFailure(report, { sessionId, pushToken }, db);
    }
  }
}
