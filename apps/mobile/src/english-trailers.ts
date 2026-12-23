import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { deviceStorage } from "./device-storage.ts";

const storageKey = "popcue.english-trailers";
const queryKey = ["english-trailers"];

// Whether trailers come in English instead of the language of the app. Undefined until it is loaded.
export function useEnglishTrailers() {
  return useQuery({
    queryKey,
    queryFn: () => deviceStorage.getItem(storageKey) === "true",
    // The page of a film waits for it.
    retry: (_, error) => {
      console.error("Loading the choice of English trailers failed", error);
      return true;
    },
    retryDelay: 5_000,
    networkMode: "always",
  });
}

export function useChooseEnglishTrailers() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (isOn: boolean) => deviceStorage.setItem(storageKey, String(isOn)),
    onError: (error) => console.error("Saving the choice of English trailers failed", error),
    onSuccess: (_, isOn) => queryClient.setQueryData<boolean>(queryKey, isOn),
    networkMode: "always",
  });
}
