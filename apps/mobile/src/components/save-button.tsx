import type { ComponentProps } from "react";
import { useTranslation } from "react-i18next";
import { MarkButton } from "./mark-button.tsx";

// Saves a film or removes it.
export function SaveButton({
  isSaved,
  ...button
}: { isSaved: boolean } & Omit<
  ComponentProps<typeof MarkButton>,
  "label" | "symbol" | "isMarked"
>) {
  const { t } = useTranslation();

  return (
    <MarkButton
      {...button}
      label={t(isSaved ? "film.saved" : "film.save")}
      symbol={
        isSaved
          ? { ios: "bookmark.fill", android: "bookmark_added", web: "bookmark_added" }
          : { ios: "bookmark", android: "bookmark_add", web: "bookmark_add" }
      }
      isMarked={isSaved}
    />
  );
}
