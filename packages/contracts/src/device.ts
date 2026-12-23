import { z } from "zod";
import { appLanguages } from "./country.ts";

export const deviceUpdateSchema = z.object({
  // The one Expo gives the app on this device.
  pushToken: z
    .string()
    .max(200)
    .regex(/^Expo(nent)?PushToken\[.+\]$/),
  // The one the app is shown in. Notifications come in the same.
  language: z.enum(appLanguages),
});

export const deviceErrorSchema = z.object({ error: z.enum(["invalid_request", "no_device"]) });

export type DeviceError = z.infer<typeof deviceErrorSchema>;
