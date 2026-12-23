import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";
import { authClient, throwOnError } from "../auth.ts";
import { Button } from "./button.tsx";

// Asks before it deletes anything, because nobody can bring an account back.
export function DeleteAccount({
  onResize,
  onDeleted,
}: {
  // Called when the question appears or grows, because it can be below the edge of the screen.
  onResize: () => void;
  onDeleted: () => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [isAsking, setIsAsking] = useState(false);
  const {
    mutate: deleteAccount,
    isPending,
    isError,
    reset,
  } = useMutation({
    mutationFn: async () => throwOnError(await authClient.deleteUser()),
    onError: (error) => {
      console.error("Deleting the account failed", error);
      // The account is gone all the same when only the answer got lost.
      authClient.$store.notify("$sessionSignal");
    },
    onSuccess: () => {
      queryClient.clear();
      onDeleted();
    },
    networkMode: "always",
  });

  if (!isAsking) {
    return (
      <Button
        testID="delete-account"
        look="plain"
        label={t("deleteAccount.action")}
        onPress={() => setIsAsking(true)}
      />
    );
  }
  return (
    <View
      role="alert"
      testID="delete-account-question"
      onLayout={onResize}
      className="gap-1 rounded-card bg-surface p-4"
    >
      <Text className="font-bold text-foreground text-name">{t("deleteAccount.question")}</Text>
      <Text className="text-body text-muted">{t("deleteAccount.hint")}</Text>
      {isError && (
        <Text
          testID="delete-account-failed"
          className="mt-2 font-semibold text-body text-foreground"
        >
          {t("deleteAccount.failed")}
        </Text>
      )}
      <View className="mt-3 gap-3">
        <Button
          testID="confirm-delete-account"
          label={t("deleteAccount.confirm")}
          disabled={isPending}
          onPress={() => deleteAccount()}
        />
        <Button
          testID="cancel-delete-account"
          look="tonal"
          label={t("deleteAccount.cancel")}
          disabled={isPending}
          onPress={() => {
            reset();
            setIsAsking(false);
          }}
        />
      </View>
    </View>
  );
}
