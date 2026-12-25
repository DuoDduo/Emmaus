import type { ExpoConfig } from "expo/config";
import release from "./release.json";

/** The website whose invitation links the app opens by itself. */
const website = new URL(process.env.EXPO_PUBLIC_WEB_URL ?? "https://emmaus-one.vercel.app").host;

/** Firebase's file for Android notifications, kept as a file variable at expo.dev and
 * never in the repository. Without it the app says notifications are not available. */
const firebaseFile = process.env.GOOGLE_SERVICES_JSON;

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
  // Raise it in release.json for every app that is given out: phones compare it.
  version: release.version,
  owner: "duodduo",
  // The project at expo.dev that builds the app. Not a secret.
  extra: {
    eas: { projectId: "c769f355-8ff3-4777-a347-09cbadf64ad5" },
    push: Boolean(firebaseFile),
  },
  orientation: "portrait",
  userInterfaceStyle: "automatic",
  backgroundColor: "#f4f6f1",
  icon: "./assets/icon.png",
  ios: {
    bundleIdentifier: "com.emmaus.app", // placeholder: confirm with the owner
    supportsTablet: true,
    // LiveKit remote audio can continue while the screen is locked.
    infoPlist: { UIBackgroundModes: ["audio"] },
  },
  android: {
    package: "com.emmaus.app", // placeholder: confirm with the owner
    googleServicesFile: firebaseFile,
    // Nothing goes into the phone's cloud backup: people just sign in again.
    allowBackup: false,
    // Android checks these against the website's /.well-known/assetlinks.json.
    intentFilters: [
      {
        action: "VIEW",
        autoVerify: true,
        category: ["BROWSABLE", "DEFAULT"],
        data: ["/invite/", "/guest/"].map((pathPrefix) => ({
          scheme: "https",
          host: website,
          pathPrefix,
        })),
      },
    ],
    // Android cuts its own shape out of these, so the logo keeps to the middle.
    adaptiveIcon: {
      foregroundImage: "./assets/icon-android.png",
      monochromeImage: "./assets/icon-android-mono.png",
      backgroundColor: "#10231a",
    },
    // Only developers' builds draw over other apps; people should not be asked for it.
    // Spreadsheets go through the app's own folder, so no access to the phone's files either.
    blockedPermissions: [
      "android.permission.SYSTEM_ALERT_WINDOW",
      "android.permission.READ_EXTERNAL_STORAGE",
      "android.permission.WRITE_EXTERNAL_STORAGE",
    ],
  },
  plugins: [
    "expo-router",
    "expo-secure-store",
    "expo-font",
    "expo-web-browser",
    [
      "expo-notifications",
      {
        icon: "./assets/icon-android-mono.png",
        color: "#1f4030",
        defaultChannel: "default",
      },
    ],
    // Live rooms: camera, microphone and the audio session.
    ["@livekit/react-native-expo-plugin", { android: { audioType: "communication" } }],
    [
      "@config-plugins/react-native-webrtc",
      {
        cameraPermission: "Emmaus uses your camera so others can see you in a live study.",
        microphonePermission: "Emmaus uses your microphone so others can hear you in a room.",
      },
    ],
    // A church's logo comes from the phone's own picker, which shares only what is chosen.
    // Never set this plugin's camera or microphone to false: that blocks them in live rooms.
    [
      "expo-image-picker",
      {
        photosPermission: "Emmaus uses the picture you choose as your church's logo.",
        cameraPermission: "Emmaus uses your camera so others can see you in a live study.",
        microphonePermission: "Emmaus uses your microphone so others can hear you in a room.",
        colors: {
          cropToolbarColor: "#10231a",
          cropToolbarIconColor: "#ffffff",
          cropToolbarActionTextColor: "#ffffff",
          cropBackgroundColor: "#10231a",
        },
      },
    ],
    ["expo-splash-screen", { backgroundColor: "#1f4030", dark: { backgroundColor: "#10231a" } }],
  ],
};

export default config;
