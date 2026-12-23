import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";

// Shorter than this, an indicator only flashes up.
const minShownMs = 1_200;

// Loads everything again that a screen shows.
export function useRefresh() {
  const queryClient = useQueryClient();
  const [isRefreshing, setIsRefreshing] = useState(false);

  const refresh = useCallback(async () => {
    setIsRefreshing(true);
    await Promise.all([
      // Does not throw. A query keeps its error, and its screen decides what to say about it.
      queryClient.refetchQueries({ type: "active" }),
      new Promise((resolve) => setTimeout(resolve, minShownMs)),
    ]);
    setIsRefreshing(false);
  }, [queryClient]);

  return { isRefreshing, refresh };
}
