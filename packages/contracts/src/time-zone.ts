import { z } from "zod";

// Tries the name out, because Intl.supportedValuesOf("timeZone") leaves out UTC and names such
// as "Asia/Kolkata".
function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

// IANA name, such as "Europe/Berlin".
export const timeZoneSchema = z.string().refine(isTimeZone);
