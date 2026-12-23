import { useSyncExternalStore } from "react";
import { AppState } from "react-native";

const dayMs = 24 * 60 * 60 * 1000;
const checkMs = 60_000;

// Midnight in UTC, because a local day can have 23 or 25 hours.
function readToday(): number {
  const now = new Date();
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
}

// Timers stand still while a phone has the app in the background.
function watchDay(onChange: () => void) {
  const subscription = AppState.addEventListener("change", onChange);
  const timer = setInterval(onChange, checkMs);
  return () => {
    subscription.remove();
    clearInterval(timer);
  };
}

// The current day on this device for daysUntil. It moves on while the app stays open.
export function useToday(): number {
  return useSyncExternalStore(watchDay, readToday);
}

// Returns the number of days from today to a calendar day, negative for a past one.
export function daysUntil(day: string, today: number): number {
  return (Date.parse(day) - today) / dayMs;
}

// Returns the day a reminder comes that is due some days before the release of a film, or null when
// none is ahead.
export function findReminderDay(
  releaseDate: string | null,
  leadTimeDays: number,
  today: number,
): string | null {
  if (!releaseDate) {
    return null;
  }
  const day = Date.parse(releaseDate) - leadTimeDays * dayMs;
  return day > today ? new Date(day).toISOString().slice(0, 10) : null;
}
