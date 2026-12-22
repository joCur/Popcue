import Constants from "expo-constants";

const version = Constants.expoConfig?.version;
if (!version) {
  throw new Error("The app was built without its version");
}

export const appVersion = version;
