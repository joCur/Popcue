import { useDeviceRegistration } from "../notifications.ts";
import { useTimeZoneReport } from "../time-zone.ts";

// Shows nothing. Telling the server about the device needs the query client, which the root layout
// itself is outside of.
export function DeviceRegistration() {
  useDeviceRegistration();
  useTimeZoneReport();
  return null;
}
