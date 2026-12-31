import type { ReactNode } from "react";
import { View, type ViewProps } from "react-native";
import { useKeyboardHeight } from "../keyboard.ts";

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
