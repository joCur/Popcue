import { z } from "zod";

// The ways to sign in that a server is set up for. The app offers no others.
export const signInMethodsSchema = z.object({
  apple: z.boolean(),
  google: z.boolean(),
  development: z.boolean(),
});

export type SignInMethods = z.infer<typeof signInMethodsSchema>;
