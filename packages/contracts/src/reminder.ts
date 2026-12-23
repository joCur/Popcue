import { z } from "zod";

// What the notification of a reminder hands to the app when somebody opens it.
export const reminderDataSchema = z.object({
  // TMDB's number.
  filmId: z.number().int(),
});

export type ReminderData = z.infer<typeof reminderDataSchema>;
