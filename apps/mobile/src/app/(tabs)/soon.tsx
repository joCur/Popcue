import { useTranslation } from "react-i18next";
import { TabScreen } from "../../components/tab-screen.tsx";
import { Timeline } from "../../components/timeline.tsx";
import { useFilmList } from "../../film-lists.ts";

export default function SoonScreen() {
  const { t } = useTranslation();
  const upcoming = useFilmList("upcoming");

  return (
    <TabScreen title={t("soon.title")} testID="soon-screen" onNearEnd={upcoming.loadMore}>
      <Timeline {...upcoming} />
    </TabScreen>
  );
}
