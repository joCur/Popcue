import { useCallback, useEffect, useRef, useState } from "react";
import { Keyboard, Platform, type ScrollViewInstance, type TextInputInstance } from "react-native";

const fieldGap = 16;

// The part of the screen that the keyboard covers.
export function useKeyboardHeight(): number {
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

// Keeps a field that grows with its text above the keyboard. React Native moves the page only once, when
// the keyboard appears, and only as far as the line with the cursor. The page calls `reveal` whenever its
// content changes its size.
export function useFieldAboveKeyboard() {
  const pageRef = useRef<ScrollViewInstance>(null);
  const fieldRef = useRef<TextInputInstance>(null);

  const reveal = useCallback(() => {
    const page = pageRef.current;
    const field = fieldRef.current;
    if (!page || !field?.isFocused() || !Keyboard.isVisible()) {
      return;
    }
    page.measureInWindow((_pageLeft, pageTop) => {
      field.measureInWindow((_left, top, _width, height) => {
        const keyboard = Keyboard.metrics();
        if (keyboard && top + height + fieldGap > keyboard.screenY) {
          // React Native takes for granted that the page starts at the upper edge of the screen. On Android
          // it starts below the header.
          page.scrollResponderScrollNativeHandleToKeyboard(field, pageTop + fieldGap, true);
        }
      });
    });
  }, []);

  useEffect(() => {
    const shown = Keyboard.addListener("keyboardDidShow", reveal);
    return () => shown.remove();
  }, [reveal]);

  return { pageRef, fieldRef, reveal };
}
