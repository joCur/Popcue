import { minSearchLength } from "@popcue/contracts";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Text } from "react-native";
import { FilmSearchResults } from "../../components/film-search-results.tsx";
import { SearchField } from "../../components/search-field.tsx";
import { TabScreen } from "../../components/tab-screen.tsx";
import { useTypedText } from "../../film-search.ts";

export default function DiscoverScreen() {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const query = useTypedText(search.trim());

  return (
    <TabScreen title={t("discover.title")} testID="discover-screen">
      <SearchField
        testID="search-film"
        label={t("discover.search")}
        value={search}
        onChangeText={setSearch}
      />
      {query.length < minSearchLength ? (
        <Text className="font-medium text-lg text-muted">{t("discover.intro")}</Text>
      ) : (
        <FilmSearchResults query={query} />
      )}
    </TabScreen>
  );
}
