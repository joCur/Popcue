import { maxNoteLength, ratings, type SeenFilmUpdate } from "@popcue/contracts";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { type RefObject, useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, Text, TextInput, type TextInputInstance, View } from "react-native";
import type { FilmColors } from "../film-colors.ts";
import { useToday } from "../today.ts";
import { useChangeWatchlist, useSeenFilm } from "../watchlist.ts";
import { Choice } from "./choice.tsx";

const pauseMs = 1_000;

// Saves a note as soon as its writer pauses, and at the latest when the page closes.
function useNoteDraft(onSave: (note: string | null) => void) {
  const [draft, setDraft] = useState<string>();
  const unsaved = useRef<string>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const save = useCallback(() => {
    clearTimeout(timer.current);
    if (unsaved.current !== undefined) {
      onSave(unsaved.current.trim() || null);
      unsaved.current = undefined;
    }
  }, [onSave]);

  useEffect(() => save, [save]);

  return {
    draft,
    write: (text: string) => {
      setDraft(text);
      unsaved.current = text;
      clearTimeout(timer.current);
      timer.current = setTimeout(save, pauseMs);
    },
  };
}

function YearButton({
  label,
  symbol,
  disabled = false,
  colors,
  testID,
  onPress,
}: {
  label: string;
  symbol: SymbolViewProps["name"];
  disabled?: boolean;
  colors: FilmColors;
  testID: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      role="button"
      testID={testID}
      aria-label={label}
      disabled={disabled}
      onPress={onPress}
      className="h-11 w-11 items-center justify-center rounded-full active:opacity-70 disabled:opacity-50"
      style={{ backgroundColor: colors.tint }}
    >
      <SymbolView name={symbol} tintColor={colors.text} size={22} />
    </Pressable>
  );
}

// Lets the user rate a seen film, write a note about it and choose the year in which they saw it.
// Shows nothing for any other film.
export function FilmOpinion({
  id,
  colors,
  noteField,
}: {
  id: number;
  colors: FilmColors;
  noteField: RefObject<TextInputInstance | null>;
}) {
  const { t } = useTranslation();
  const thisYear = new Date(useToday()).getUTCFullYear();
  const film = useSeenFilm(id);
  const { mutate: changeWatchlist } = useChangeWatchlist();
  const update = useCallback(
    (changed: SeenFilmUpdate) => changeWatchlist({ action: "updateSeen", id, update: changed }),
    [changeWatchlist, id],
  );
  const { draft, write } = useNoteDraft(useCallback((note) => update({ note }), [update]));

  if (!film) {
    return null;
  }
  const { rating, note, seenYear } = film;
  const color = { color: colors.text };

  return (
    <View
      testID="film-opinion"
      className="gap-5 rounded-card p-4"
      style={{ backgroundColor: colors.tint }}
    >
      <View className="gap-2">
        <Text role="heading" className="font-semibold text-body" style={color}>
          {t("seen.rating")}
        </Text>
        <View role="radiogroup" aria-label={t("seen.rating")} className="flex-row flex-wrap gap-2">
          {ratings.map((value) => (
            // Two rows of five on every screen.
            <View key={value} className="grow basis-[16%]">
              <Choice
                testID={`rating-${value}`}
                text={String(value)}
                label={t("seen.ratingValue", { rating: value })}
                isChosen={value === rating}
                colors={colors}
                onPress={() => update({ rating: value === rating ? null : value })}
              />
            </View>
          ))}
        </View>
      </View>
      <View className="gap-2">
        <Text className="font-semibold text-body" style={color}>
          {t("seen.note")}
        </Text>
        <TextInput
          ref={noteField}
          testID="film-note"
          aria-label={t("seen.note")}
          placeholder={t("seen.noteHint")}
          placeholderTextColor={colors.quiet}
          multiline
          textAlignVertical="top"
          maxLength={maxNoteLength}
          // A line height would push the text of a field down on iOS.
          className="min-h-[96px] rounded-poster px-3 py-2.5 text-[1.0625rem] web:[field-sizing:content]"
          style={{ backgroundColor: colors.surface, color: colors.body }}
          value={draft ?? note ?? ""}
          onChangeText={write}
        />
      </View>
      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <Text className="font-semibold text-body" style={color}>
          {t("seen.year")}
        </Text>
        <View className="flex-row items-center gap-3">
          <YearButton
            testID="seen-year-earlier"
            label={t("seen.yearEarlier")}
            symbol={{ ios: "chevron.left", android: "chevron_left", web: "chevron_left" }}
            colors={colors}
            onPress={() => update({ seenYear: seenYear - 1 })}
          />
          <Text testID="seen-year" aria-live="polite" className="font-bold text-name" style={color}>
            {seenYear}
          </Text>
          <YearButton
            testID="seen-year-later"
            label={t("seen.yearLater")}
            symbol={{ ios: "chevron.right", android: "chevron_right", web: "chevron_right" }}
            disabled={seenYear >= thisYear}
            colors={colors}
            onPress={() => update({ seenYear: seenYear + 1 })}
          />
        </View>
      </View>
    </View>
  );
}
