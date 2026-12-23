import { z } from "zod";
import { countryCodeSchema } from "./country.ts";
import { leadTimeChoiceSchema, leadTimeSchema } from "./lead-time.ts";
import { timeZoneSchema } from "./time-zone.ts";

export const settingsResponseSchema = z.object({
  // Decides which release dates count. Null until a device has saved one for the user.
  country: countryCodeSchema.nullable(),
  // Applies to every film without a lead time of its own.
  leadTimeDays: leadTimeSchema,
});

export type SettingsResponse = z.infer<typeof settingsResponseSchema>;

// What is left out stays as it is.
export const settingsUpdateSchema = z
  .object({
    country: countryCodeSchema,
    leadTimeDays: leadTimeChoiceSchema,
    // Of the device, because reminders come at the same local time everywhere.
    timeZone: timeZoneSchema,
  })
  .partial()
  .refine((update) => Object.keys(update).length > 0);

export const settingsErrorSchema = z.object({ error: z.enum(["invalid_request"]) });

export type SettingsError = z.infer<typeof settingsErrorSchema>;
