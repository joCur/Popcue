import { type Href, Link } from "expo-router";
import { SymbolView } from "expo-symbols";
import { Pressable, Text, useColorScheme } from "react-native";
import { palettes } from "../theme.ts";

// A heading that leads to a list of films.
export function SectionLink({
  title,
  href,
  testID,
}: {
  title: string;
  href: Href;
  testID: string;
}) {
  const palette = palettes[useColorScheme() === "dark" ? "dark" : "light"];

  return (
    <Link href={href} asChild>
      <Pressable
        testID={testID}
        className="min-h-[52px] flex-row items-center gap-1 self-start active:opacity-60"
      >
        <Text className="shrink font-heading text-foreground text-section">{title}</Text>
        <SymbolView
          name={{ ios: "chevron.right", android: "chevron_right", web: "chevron_right" }}
          tintColor={palette.muted}
          size={24}
        />
      </Pressable>
    </Link>
  );
}
