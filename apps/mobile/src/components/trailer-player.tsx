import Constants from "expo-constants";
import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import {
  Linking,
  Modal,
  Platform,
  Pressable,
  StatusBar,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";

const closeButtonHeight = 56;

// The address without cookies, because nobody has agreed to any.
function playerUrl(youtubeId: string, language: string): string {
  const options = `autoplay=1&playsinline=1&rel=0&hl=${language}`;
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(youtubeId)}?${options}`;
}

// YouTube plays videos only for apps that say who they are, in the form of a web address.
function appReferrer(): string {
  const { ios, android } = Constants.expoConfig ?? {};
  const appId = Platform.OS === "ios" ? ios?.bundleIdentifier : android?.package;
  if (!appId) {
    throw new Error("The app was built without its ID");
  }
  return `https://${appId}`;
}

function YoutubeVideo({ youtubeId, title }: { youtubeId: string; title: string }) {
  const { i18n } = useTranslation();
  const url = playerUrl(youtubeId, i18n.language);

  return Platform.OS === "web" ? (
    <iframe
      data-testid="trailer"
      title={title}
      src={url}
      allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
      referrerPolicy="strict-origin-when-cross-origin"
      style={{ width: "100%", height: "100%", border: "none" }}
    />
  ) : (
    <WebView
      testID="trailer"
      aria-label={title}
      source={{ uri: url, headers: { Referer: appReferrer() } }}
      allowsInlineMediaPlayback
      allowsFullscreenVideo
      mediaPlaybackRequiresUserAction={false}
      // Links to YouTube itself would otherwise replace the player.
      onOpenWindow={({ nativeEvent }) => Linking.openURL(nativeEvent.targetUrl)}
      style={{ backgroundColor: "black" }}
    />
  );
}

// Plays a trailer in front of the whole app, as large as the screen allows.
export function TrailerPlayer({
  youtubeId,
  title,
  onClose,
}: {
  youtubeId: string;
  title: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const window = useWindowDimensions();
  const { top, right, bottom, left } = useSafeAreaInsets();
  const width = Math.min(
    window.width - left - right,
    ((window.height - top - bottom - closeButtonHeight) * 16) / 9,
  );

  return (
    <Modal
      animationType="fade"
      onRequestClose={onClose}
      supportedOrientations={["portrait", "landscape"]}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <StatusBar barStyle="light-content" />
      <View
        className="flex-1"
        style={{
          backgroundColor: "black",
          paddingTop: top,
          paddingRight: right,
          paddingBottom: bottom,
          paddingLeft: left,
        }}
      >
        <Pressable
          role="button"
          testID="close-trailer"
          aria-label={t("film.closeTrailer")}
          onPress={onClose}
          className="w-14 items-center justify-center self-end active:opacity-60"
          style={{ height: closeButtonHeight }}
        >
          <SymbolView
            name={{ ios: "xmark", android: "close", web: "close" }}
            tintColor="white"
            size={24}
          />
        </Pressable>
        <View className="flex-1 items-center justify-center">
          <View style={{ width, height: (width * 9) / 16 }}>
            <YoutubeVideo youtubeId={youtubeId} title={t("film.trailer", { title })} />
          </View>
        </View>
      </View>
    </Modal>
  );
}
