import { z } from "zod";

export const posterSchema = z.object({
  url: z.url(),
  // Main colour of the poster as #rrggbb. Null while the server could not read the picture.
  color: z
    .string()
    .regex(/^#[0-9a-f]{6}$/)
    .nullable(),
});

export type Poster = z.infer<typeof posterSchema>;
