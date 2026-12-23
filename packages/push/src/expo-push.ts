import { z } from "zod";
import type { PushMessage, PushResult, PushSender } from "./push-sender.ts";

const sendUrl = "https://exp.host/--/api/v2/push/send";
const timeoutMs = 10_000;

const answerSchema = z.object({
  data: z.array(
    z.discriminatedUnion("status", [
      z.object({ status: z.literal("ok") }),
      z.object({ status: z.literal("error"), message: z.string() }),
    ]),
  ),
});

export function createExpoPush({ fetch }: { fetch: typeof globalThis.fetch }): PushSender {
  return {
    send: async (messages) => {
      const response = await fetch(sendUrl, {
        method: "POST",
        headers: { accept: "application/json", "content-type": "application/json" },
        body: JSON.stringify(messages.map((message) => ({ ...message, sound: "default" }))),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) {
        throw new Error(`Expo Push answered with status ${response.status}`);
      }
      const { data: tickets } = answerSchema.parse(await response.json());
      return messages.map(({ to }: PushMessage, index): PushResult => {
        const ticket = tickets[index];
        if (!ticket) {
          throw new Error("Expo Push answered for fewer messages than it was sent");
        }
        return ticket.status === "ok"
          ? { isAccepted: true }
          : // Expo names the token in its message. Whoever has it can send to the device, so it must
            // not reach a log.
            { isAccepted: false, reason: ticket.message.replaceAll(to, "The device") };
      });
    },
  };
}
