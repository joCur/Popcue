import { healthResponseSchema } from "@popcue/contracts";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";
import { api } from "../api.ts";

const timeoutMs = 10_000;
const recheckMs = 5_000;

async function checkHealth() {
  const response = await api.health.$get(undefined, {
    init: { signal: AbortSignal.timeout(timeoutMs) },
  });
  const health = healthResponseSchema.parse(await response.json());
  if (health.status !== "ok") {
    throw new Error(`The server answers but is ${health.status}`);
  }
  return health;
}

export function ConnectionNotice() {
  const { t } = useTranslation();
  const { isSuccess, errorUpdateCount } = useQuery({
    queryKey: ["health"],
    queryFn: checkHealth,
    retry: false,
    refetchInterval: ({ state }) => (state.status === "success" ? false : recheckMs),
    // Without a network connection the check would otherwise wait instead of failing.
    networkMode: "always",
  });

  // While it checks again, the query is pending as if it had never failed.
  if (isSuccess || errorUpdateCount === 0) {
    return null;
  }
  return (
    <View
      role="alert"
      testID="connection-notice"
      className="gap-1 rounded-xl border border-border bg-surface p-4"
    >
      <Text className="font-semibold text-base text-foreground">{t("connection.title")}</Text>
      <Text className="text-base text-muted">{t("connection.hint")}</Text>
    </View>
  );
}
