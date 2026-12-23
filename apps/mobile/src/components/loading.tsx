import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import Animated, { FadeIn } from "react-native-reanimated";
import { CenteredGroup } from "./centered-group.tsx";
import { PopcornScene } from "./popcorn-scene.tsx";

// Most answers come sooner, and the bucket would only flash up.
const noticeableMs = 500;
const fadeMs = 200;

// For a screen that has nothing to show yet. Where only a part of it is missing, a small indicator is
// enough.
export function Loading() {
  const { t } = useTranslation();
  const [isNoticeable, setIsNoticeable] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setIsNoticeable(true), noticeableMs);
    return () => clearTimeout(timer);
  }, []);

  if (!isNoticeable) {
    return null;
  }
  return (
    <CenteredGroup
      testID="loading"
      role="progressbar"
      aria-live="polite"
      aria-label={t("loading")}
      accessible
    >
      <Animated.View entering={FadeIn.duration(fadeMs)} style={{ alignSelf: "stretch" }}>
        <PopcornScene bucketHeight={64} rhythm="steady" />
      </Animated.View>
    </CenteredGroup>
  );
}
