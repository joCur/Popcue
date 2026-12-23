import type { ComponentProps } from "react";
import { useTranslation } from "react-i18next";
import { MarkButton } from "./mark-button.tsx";

// Moves a film from the watchlist to the seen ones or back.
export function SeenButton({
  isSeen,
  ...button
}: { isSeen: boolean } & Omit<ComponentProps<typeof MarkButton>, "label" | "symbol" | "isMarked">) {
  const { t } = useTranslation();

  return (
    <MarkButton
      {...button}
      label={t(isSeen ? "film.seen" : "film.markSeen")}
      symbol={{ ios: "checkmark", android: "check", web: "check" }}
      isMarked={isSeen}
    />
  );
}
