import { type ReactNode, useEffect, useState } from "react";
import { Keyboard, Platform, View, type ViewProps } from "react-native";

// The part of the screen that the keyboard covers.
function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);

  useEffect(() => {
    const isIos = Platform.OS === "ios";
    const shown = Keyboard.addListener(
      isIos ? "keyboardWillShow" : "keyboardDidShow",
      ({ endCoordinates }) => setHeight(endCoordinates.height),
    );
    const hidden = Keyboard.addListener(isIos ? "keyboardWillHide" : "keyboardDidHide", () =>
      setHeight(0),
    );
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);

  return height;
}

// The only content of a screen, in the middle of the space that is free. Everything around it has to
// grow as well.
export function CenteredGroup({
  children,
  ...view
}: { children: ReactNode } & Pick<
  ViewProps,
  "role" | "testID" | "aria-live" | "aria-label" | "accessible"
>) {
  const keyboardHeight = useKeyboardHeight();

  return (
    <View className="grow justify-center" style={{ paddingBottom: keyboardHeight }}>
      <View {...view} className="w-full max-w-sm items-center gap-3 self-center py-6">
        {children}
      </View>
    </View>
  );
}
