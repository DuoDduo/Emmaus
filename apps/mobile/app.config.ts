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
  owner: "duodduo",
  // The project at expo.dev that builds the app. Not a secret.
  extra: { eas: { projectId: "c769f355-8ff3-4777-a347-09cbadf64ad5" } },
  orientation: "portrait",
  userInterfaceStyle: "automatic",
  backgroundColor: "#f4f6f1",
  icon: "./assets/icon.png",
  ios: {
    bundleIdentifier: "com.emmaus.app", // placeholder: confirm with the owner
    supportsTablet: true,
  },
  android: {
    package: "com.emmaus.app", // placeholder: confirm with the owner
    // Android cuts its own shape out of these, so the logo keeps to the middle.
    adaptiveIcon: {
      foregroundImage: "./assets/icon-android.png",
      monochromeImage: "./assets/icon-android-mono.png",
      backgroundColor: "#10231a",
    },
    // Only developers' builds draw over other apps; people should not be asked for it.
    blockedPermissions: ["android.permission.SYSTEM_ALERT_WINDOW"],
  },
  plugins: [
    "expo-router",
    "expo-secure-store",
    "expo-font",
    "expo-web-browser",
    // Live rooms: camera, microphone and the audio session.
    ["@livekit/react-native-expo-plugin", { android: { audioType: "communication" } }],
    [
      "@config-plugins/react-native-webrtc",
      {
        cameraPermission: "Emmaus uses your camera so others can see you in a live study.",
        microphonePermission: "Emmaus uses your microphone so others can hear you in a room.",
      },
    ],
    ["expo-splash-screen", { backgroundColor: "#1f4030", dark: { backgroundColor: "#10231a" } }],
  ],
};

export default config;
