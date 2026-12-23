import { type LeadTime, settingsResponseSchema } from "@popcue/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, readJson } from "./api.ts";
import { authClient, personalRequest } from "./auth.ts";

function defaultLeadTimeKey(userId: string | undefined) {
  return ["default-lead-time", userId];
}

async function loadDefaultLeadTime(): Promise<number> {
  const response = await api.settings.$get(undefined, await personalRequest());
  return settingsResponseSchema.parse(await readJson(response)).leadTimeDays;
}

// The number of days that applies to every film without a lead time of its own. Undefined while
// nobody is signed in.
export function useDefaultLeadTime() {
  const { data: session } = authClient.useSession();
  const userId = session?.user.id;

  return useQuery({
    queryKey: defaultLeadTimeKey(userId),
    queryFn: loadDefaultLeadTime,
    enabled: userId !== undefined,
    // The notice about the connection tells what is wrong until this succeeds.
    retry: (_, error) => {
      console.error("Loading the default lead time failed", error);
      return true;
    },
    retryDelay: 5_000,
    networkMode: "always",
  });
}

export function useChooseDefaultLeadTime() {
  const { data: session } = authClient.useSession();
  const queryClient = useQueryClient();
  const queryKey = defaultLeadTimeKey(session?.user.id);

  return useMutation({
    mutationFn: async (leadTimeDays: LeadTime) =>
      readJson(await api.settings.$patch({ json: { leadTimeDays } }, await personalRequest())),
    onError: (error) => console.error("Saving the default lead time failed", error),
    onSuccess: async (_, leadTimeDays) => {
      // An answer that is still on its way can hold the previous one.
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<number>(queryKey, leadTimeDays);
    },
    // One after the other, so that the last tap wins.
    scope: { id: "default-lead-time" },
    networkMode: "always",
  });
}
