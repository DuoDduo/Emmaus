import type { ExpoConfig } from "expo/config";

/**
 * Emmaus app settings.
 *
 * Bundle IDs below are PLACEHOLDERS: confirm them with the owner before the first store
 * build. Once an app is published under an ID, that ID can never change.
 */
const config: ExpoConfig = {
  name: "Emmaus",
  slug: "emmaus",
  scheme: "emmaus",
  version: "0.1.0",
  orientation: "portrait",
  userInterfaceStyle: "automatic",
  backgroundColor: "#f4f6f1",
  ios: {
    bundleIdentifier: "com.emmaus.app", // placeholder: confirm with the owner
    supportsTablet: true,
  },
  android: {
    package: "com.emmaus.app", // placeholder: confirm with the owner
  },
  plugins: [
    "expo-router",
    "expo-secure-store",
    "expo-font",
    "expo-web-browser",
    [
      "expo-splash-screen",
      { backgroundColor: "#1f4030", dark: { backgroundColor: "#10231a" } },
    ],
  ],
};

export default config;
