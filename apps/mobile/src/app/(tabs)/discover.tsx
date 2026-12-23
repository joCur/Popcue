import { minSearchLength } from "@popcue/contracts";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { ScrollViewInstance } from "react-native";
import { FilmSearchResults } from "../../components/film-search-results.tsx";
import { SearchField } from "../../components/search-field.tsx";
import { Suggestions } from "../../components/suggestions.tsx";
import { TabScreen } from "../../components/tab-screen.tsx";
import { useTypedText } from "../../film-search.ts";

export default function DiscoverScreen() {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const typed = search.trim();
  const query = useTypedText(typed);
  const scrollView = useRef<ScrollViewInstance>(null);

  return (
    <TabScreen
      title={t("discover.title")}
      testID="discover-screen"
      scrollRef={scrollView}
      tool={
        <SearchField
          testID="search-film"
          label={t("discover.search")}
          value={search}
          onChangeText={(text) => {
            setSearch(text);
            // Whoever starts to type further down would otherwise miss the first films found.
            scrollView.current?.scrollTo({ y: 0, animated: false });
          }}
        />
      }
    >
      {typed.length < minSearchLength ? (
        <Suggestions />
      ) : (
        query.length >= minSearchLength && <FilmSearchResults query={query} />
      )}
    </TabScreen>
  );
}
