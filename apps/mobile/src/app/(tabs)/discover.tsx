import { minSearchLength } from "@popcue/contracts";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator } from "react-native";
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

  return (
    <TabScreen title={t("discover.title")} testID="discover-screen">
      <SearchField
        testID="search-film"
        label={t("discover.search")}
        value={search}
        onChangeText={setSearch}
      />
      {typed.length < minSearchLength ? (
        <Suggestions />
      ) : query.length < minSearchLength ? (
        <ActivityIndicator />
      ) : (
        <FilmSearchResults query={query} />
      )}
    </TabScreen>
  );
}
