import { z } from "zod";

// ISO 3166-1, such as "DE".
export const countryCodeSchema = z.string().regex(/^[A-Z]{2}$/);

// ISO 639-1, such as "de".
export const languageSchema = z.string().regex(/^[a-z]{2}$/);

// The languages the app speaks.
export const appLanguages = ["en", "de"] as const;

export type AppLanguage = (typeof appLanguages)[number];

export const countriesRequestSchema = z.object({ language: languageSchema });

const countrySchema = z.object({
  code: countryCodeSchema,
  // In the requested language, or in English where nobody has translated it.
  name: z.string(),
});

export type Country = z.infer<typeof countrySchema>;

export const countriesResponseSchema = z.object({ countries: z.array(countrySchema) });

export type CountriesResponse = z.infer<typeof countriesResponseSchema>;

export const countriesErrorSchema = z.object({
  error: z.enum(["invalid_request", "film_source_failed"]),
});

export type CountriesError = z.infer<typeof countriesErrorSchema>;
