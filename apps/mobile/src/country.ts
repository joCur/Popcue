import {
  type Country,
  countriesResponseSchema,
  countryCodeSchema,
  settingsResponseSchema,
} from "@popcue/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getLocales } from "expo-localization";
import * as SecureStore from "expo-secure-store";
import i18next from "i18next";
import { useTranslation } from "react-i18next";
import { Platform } from "react-native";
import { api, readJson, requestTimeoutMs } from "./api.ts";
import { authClient, personalRequest } from "./auth.ts";

// Nothing with a release date works without them, so loading goes on until it succeeds.
const retryUntilLoaded = {
  retry: (_: number, error: Error) => {
    console.error("Loading the country or the list of countries failed", error);
    return true;
  },
  retryDelay: 5_000,
  networkMode: "always",
} as const;

interface AppliedCountry {
  // Null where neither the user nor the device names one.
  code: string | null;
  // Whether it comes from the device and nobody has confirmed it.
  isSuggestion: boolean;
}

const storageKey = "popcue.country";
const storage: Pick<Storage, "getItem" | "setItem"> =
  Platform.OS === "web" ? localStorage : SecureStore;

function suggestCountry(): string | null {
  const [{ regionCode, languageTag }] = getLocales();
  // A browser knows languages but no region. One such as "de" then stands for the country where most
  // people speak it.
  const region =
    Platform.OS === "web" ? new Intl.Locale(languageTag).maximize().region : regionCode;
  // A region can be larger than a country, such as 419 for Latin America.
  return countryCodeSchema.safeParse(region).data ?? null;
}

function readDeviceCountry(): AppliedCountry {
  const chosen = storage.getItem(storageKey);
  return chosen
    ? { code: chosen, isSuggestion: false }
    : { code: suggestCountry(), isSuggestion: true };
}

async function saveAccountCountry(country: string): Promise<void> {
  await readJson(await api.settings.$patch({ json: { country } }, await personalRequest()));
}

// An account without a country takes over the one of the device, also when that is only a
// suggestion, because the server needs one to know when to remind.
async function loadAccountCountry(): Promise<AppliedCountry> {
  const response = await api.settings.$get(undefined, await personalRequest());
  const { country } = settingsResponseSchema.parse(await readJson(response));
  if (country) {
    return { code: country, isSuggestion: false };
  }
  const device = readDeviceCountry();
  if (!device.code) {
    return device;
  }
  await saveAccountCountry(device.code);
  return { code: device.code, isSuggestion: false };
}

function countryKey(userId: string | undefined) {
  return ["country", userId ?? "device"];
}

// The country that decides which release dates count: the one in the account, or the one of the
// device while nobody is signed in.
export function useCountry() {
  const { data: session, isPending } = authClient.useSession();
  const userId = session?.user.id;

  return useQuery({
    queryKey: countryKey(userId),
    queryFn: userId ? loadAccountCountry : readDeviceCountry,
    enabled: !isPending,
    ...retryUntilLoaded,
  });
}

export function useChooseCountry() {
  const { data: session } = authClient.useSession();
  const queryClient = useQueryClient();
  const userId = session?.user.id;

  return useMutation({
    mutationFn: async (country: string) =>
      userId ? saveAccountCountry(country) : storage.setItem(storageKey, country),
    onError: (error) => console.error("Saving the country failed", error),
    onSuccess: async (_, country) => {
      const queryKey = countryKey(userId);
      // An answer that is still on its way can hold the previous country.
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<AppliedCountry>(queryKey, { code: country, isSuggestion: false });
    },
    networkMode: "always",
  });
}

async function loadCountries(language: string): Promise<Country[]> {
  const response = await api.countries.$get(
    { query: { language } },
    { init: { signal: AbortSignal.timeout(requestTimeoutMs) } },
  );
  const { countries } = countriesResponseSchema.parse(await readJson(response));
  const { compare } = new Intl.Collator(language);
  return (
    countries
      .map(({ code, name }) => ({
        code,
        // The server has only the English name of some former countries.
        name: i18next.t(`countryNames.${code}`, { lng: language, defaultValue: name }),
      }))
      // The JavaScript engine of the phone app has no toSorted.
      .sort((a, b) => compare(a.name, b.name))
  );
}

// Every country there is to choose from, in the order of the alphabet.
export function useCountries() {
  const { i18n } = useTranslation();

  return useQuery({
    queryKey: ["countries", i18n.language],
    queryFn: () => loadCountries(i18n.language),
    staleTime: Number.POSITIVE_INFINITY,
    ...retryUntilLoaded,
  });
}
