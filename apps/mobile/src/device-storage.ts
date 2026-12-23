import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

// For what this device alone has to remember, also while nobody is signed in.
export const deviceStorage: Pick<Storage, "getItem" | "setItem"> =
  Platform.OS === "web" ? localStorage : SecureStore;
