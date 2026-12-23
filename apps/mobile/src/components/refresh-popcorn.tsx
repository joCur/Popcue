import { useEffect, useState } from "react";
import { View } from "react-native";
import { PopcornScene, sceneHeight } from "./popcorn-scene.tsx";

// Fills the space of 60 that iOS keeps open above the content while it refreshes.
const bucketHeight = 36;
// Until that space is closed again.
const closingMs = 600;

// The bucket above the first content of a screen, where only pulling the content down shows it.
export function RefreshPopcorn({ isRefreshing }: { isRefreshing: boolean }) {
  const [round, setRound] = useState(0);

  // Clears the popcorn away once nobody sees it any more.
  useEffect(() => {
    if (isRefreshing) {
      return;
    }
    const timer = setTimeout(() => setRound((before) => before + 1), closingMs);
    return () => clearTimeout(timer);
  }, [isRefreshing]);

  return (
    // With `bottom: "100%"` it would stand behind the films on a phone, because React Native takes the
    // height without the paddings for that.
    <View className="absolute right-0 left-0" style={{ top: -sceneHeight(bucketHeight) }}>
      <PopcornScene
        key={round}
        bucketHeight={bucketHeight}
        rhythm={isRefreshing ? "hurried" : "still"}
      />
    </View>
  );
}
