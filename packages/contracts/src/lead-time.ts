import { z } from "zod";

// How many days before the release of a film its reminder can come. Always whole weeks.
export const leadTimes = [7, 14, 28, 42, 56] as const;

export type LeadTime = (typeof leadTimes)[number];

// Applies to everyone who has chosen no other one.
export const initialLeadTime: LeadTime = 28;

export const leadTimeChoiceSchema = z.literal(leadTimes);

// Accepts any number of days, so that an old app version can read one that is added to the choices
// later.
export const leadTimeSchema = z.number().int().positive();
