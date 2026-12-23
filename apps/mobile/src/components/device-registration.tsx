import { useDeviceRegistration, useReminderTaps } from "../notifications.ts";
import { useTimeZoneReport } from "../time-zone.ts";

// Shows nothing. Telling the server about the device needs the query client, and opening a film needs
// the navigation. The root layout itself is outside of both.
export function DeviceRegistration() {
  useDeviceRegistration();
  useTimeZoneReport();
  useReminderTaps();
  return null;
}
