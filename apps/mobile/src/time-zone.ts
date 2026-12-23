import { useQuery } from "@tanstack/react-query";
import { api, checkAnswer } from "./api.ts";
import { authClient, personalRequest } from "./auth.ts";

async function reportTimeZone(): Promise<string> {
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
  checkAnswer(await api.settings.$patch({ json: { timeZone } }, await personalRequest()));
  return timeZone;
}

// Tells the server the time zone of this device, because reminders come at 10:00 where the user is.
// That happens whenever the app starts or comes back to the front, so it follows a journey.
export function useTimeZoneReport(): void {
  const { data: session } = authClient.useSession();
  const userId = session?.user.id;

  useQuery({
    queryKey: ["time-zone-report", userId],
    queryFn: reportTimeZone,
    enabled: userId !== undefined,
    // The next time the app comes to the front is early enough.
    retry: (_, error) => {
      console.error("Reporting the time zone failed", error);
      return false;
    },
    networkMode: "always",
  });
}
