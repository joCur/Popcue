import { z } from "zod";
import type { PushFailure, PushMessage, PushResult, PushSender } from "./push-sender.ts";

const baseUrl = "https://exp.host/--/api/v2/push";
const timeoutMs = 10_000;
// What Expo takes in one request.
const maxMessages = 100;
const maxTickets = 1000;

const errorSchema = z.object({
  status: z.literal("error"),
  message: z.string(),
  details: z.object({ error: z.string().optional() }).nullish(),
});

const ticketsSchema = z.object({
  data: z.array(
    z.discriminatedUnion("status", [
      z.object({ status: z.literal("ok"), id: z.string() }),
      errorSchema,
    ]),
  ),
});

const reportsSchema = z.object({
  data: z.record(
    z.string(),
    z.discriminatedUnion("status", [z.object({ status: z.literal("ok") }), errorSchema]),
  ),
});

function toFailure({ message, details }: z.infer<typeof errorSchema>): PushFailure {
  return {
    isRegistered: details?.error !== "DeviceNotRegistered",
    // Expo names the token in its message. Whoever has it can send to the device, so it must not
    // reach a log.
    reason: message.replaceAll(/Expo(nent)?PushToken\[[^\]]*\]/g, "The device"),
  };
}

function toExpoMessage({ id, expiresAt, ...message }: PushMessage) {
  return {
    ...message,
    sound: "default",
    // The first one is for iOS and the second one for Android.
    ...(id && { collapseId: id, tag: id }),
    ...(expiresAt && { expiration: Math.floor(expiresAt.getTime() / 1000) }),
  };
}

function split<Item>(items: Item[], size: number): Item[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size),
  );
}

export function createExpoPush({ fetch }: { fetch: typeof globalThis.fetch }): PushSender {
  async function request(path: string, body: object): Promise<unknown> {
    const response = await fetch(`${baseUrl}/${path}`, {
      method: "POST",
      headers: { accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      throw new Error(`Expo Push answered with status ${response.status}`);
    }
    return response.json();
  }

  async function sendTogether(messages: PushMessage[]): Promise<PushResult[]> {
    try {
      const { data: tickets } = ticketsSchema.parse(
        await request("send", messages.map(toExpoMessage)),
      );
      return messages.map((_, index): PushResult => {
        const ticket = tickets[index];
        if (!ticket) {
          return { isAccepted: false, isRegistered: true, reason: "Expo Push did not mention it" };
        }
        return ticket.status === "ok"
          ? { isAccepted: true, ticketId: ticket.id }
          : { isAccepted: false, ...toFailure(ticket) };
      });
    } catch (error) {
      // Other messages can have been accepted before, so this must not hide their results.
      const reason = `Expo Push failed: ${error instanceof Error ? (error.cause ?? error) : error}`;
      return messages.map(() => ({ isAccepted: false, isRegistered: true, reason }));
    }
  }

  return {
    send: async (messages) => {
      const results: PushResult[] = [];
      for (const together of split(messages, maxMessages)) {
        results.push(...(await sendTogether(together)));
      }
      return results;
    },
    fetchReports: async (ticketIds) => {
      const reports: Awaited<ReturnType<PushSender["fetchReports"]>> = new Map();
      for (const ids of split(ticketIds, maxTickets)) {
        const { data } = reportsSchema.parse(await request("getReceipts", { ids }));
        for (const [ticketId, report] of Object.entries(data)) {
          reports.set(
            ticketId,
            report.status === "ok"
              ? { isDelivered: true }
              : { isDelivered: false, ...toFailure(report) },
          );
        }
      }
      return reports;
    },
  };
}
