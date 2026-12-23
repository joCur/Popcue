import { z } from "zod";
import { countryCodeSchema } from "./country.ts";

export const settingsResponseSchema = z.object({
  // Decides which release dates count. Null until a device has saved one for the user.
  country: countryCodeSchema.nullable(),
});

export type SettingsResponse = z.infer<typeof settingsResponseSchema>;

export const settingsUpdateSchema = z.object({ country: countryCodeSchema });

export const settingsErrorSchema = z.object({ error: z.enum(["invalid_request"]) });

export type SettingsError = z.infer<typeof settingsErrorSchema>;
