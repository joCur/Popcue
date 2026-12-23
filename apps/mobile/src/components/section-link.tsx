import { Link } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, Text, useColorScheme } from "react-native";
import type { FilmListName } from "../film-lists.ts";
import { palettes } from "../theme.ts";

// The heading above the first films of a list, which leads to all of them.
export function SectionLink({ name, testID }: { name: FilmListName; testID: string }) {
  const { t } = useTranslation();
  const palette = palettes[useColorScheme() === "dark" ? "dark" : "light"];

  return (
    <Link href={{ pathname: "/films/[list]", params: { list: name } }} asChild>
      <Pressable
        testID={testID}
        className="min-h-[52px] flex-row items-center gap-1 self-start active:opacity-60"
      >
        <Text className="shrink font-heading text-foreground text-section">
          {t(`discover.${name}`)}
        </Text>
        <SymbolView
          name={{ ios: "chevron.right", android: "chevron_right", web: "chevron_right" }}
          tintColor={palette.muted}
          size={24}
        />
      </Pressable>
    </Link>
  );
}
