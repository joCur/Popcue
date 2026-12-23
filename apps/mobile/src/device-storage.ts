import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

// Keeps choices on this device, also while nobody is signed in.
export const deviceStorage: Pick<Storage, "getItem" | "setItem"> =
  Platform.OS === "web" ? localStorage : SecureStore;
