import { useDeviceRegistration } from "../notifications.ts";

// Shows nothing. The registration needs the query client, which the root layout itself is outside of.
export function DeviceRegistration() {
  useDeviceRegistration();
  return null;
}
