import { Redirect } from "expo-router";
import { useTranslation } from "react-i18next";
import { authClient } from "../auth.ts";
import { FilmList } from "../components/film-list.tsx";
import { Loading } from "../components/loading.tsx";
import { Message } from "../components/message.tsx";
import { Screen } from "../components/screen.tsx";
import { useFilmsBehindPage } from "../films-behind-page.ts";
import { useSeenFilms } from "../watchlist.ts";

function SeenFilms() {
  const { t } = useTranslation();
  const { data, isError, refetch } = useSeenFilms();
  const films = useFilmsBehindPage(data, "seen");

  if (!films) {
    return isError ? (
      <Message
        testID="seen-failed"
        title={t("seen.loadFailed")}
        action={{ testID: "retry-seen", label: t("seen.retry"), onPress: () => refetch() }}
      />
    ) : (
      <Loading />
    );
  }
  if (films.length === 0) {
    return (
      <Message
        testID="seen-empty"
        symbol={{ ios: "checkmark", android: "check", web: "check" }}
        title={t("seen.emptyTitle")}
        hint={t("seen.empty")}
      />
    );
  }
  return <FilmList films={films} button="none" />;
}

// The films that the user has seen, the one marked last first.
export default function SeenScreen() {
  const { data: session, isPending } = authClient.useSession();

  if (!session && !isPending) {
    return <Redirect href="/" />;
  }
  return <Screen testID="seen-screen">{session && <SeenFilms />}</Screen>;
}
