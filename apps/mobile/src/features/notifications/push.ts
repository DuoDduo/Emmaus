import Constants, { ExecutionEnvironment } from "expo-constants";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { send } from "@/lib/api-client";

/**
 * Notifications on this phone. The server sends what the person was just told in the app,
 * so this file only says which phone is theirs. Nothing is asked of the phone until they
 * switch it on themselves (the Notifications page).
 */

/** Whether this build can receive notifications: it was built with a Firebase key (see
 * app.config.ts), and it is not Expo Go. */
export const canPush =
  Constants.expoConfig?.extra?.push === true &&
  Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

/** Loaded only when it can work: it fails in Expo Go. */
const native = () => require("expo-notifications") as typeof import("expo-notifications");

const KEY = "emmaus.push-device";

/** Remembered with the person's id, so the next person to sign in here is asked afresh. */
interface Phone {
  person: string;
  id: string;
}

async function saved(): Promise<Phone | null> {
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    return raw ? (JSON.parse(raw) as Phone) : null;
  } catch {
    return null;
  }
}

/** Thrown when the person, or the phone's settings, said no. */
export class PushDenied extends Error {
  constructor() {
    super("Your phone is not letting Emmaus show notifications. Allow it in the settings.");
    this.name = "PushDenied";
  }
}

async function register(person: string) {
  const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
  const { data: token } = await native().getExpoPushTokenAsync({ projectId });
  const { id } = await send<{ id: string }>("POST", "/me/devices", {
    token,
    platform: Platform.OS === "ios" ? "ios" : "android",
  });
  await SecureStore.setItemAsync(KEY, JSON.stringify({ person, id } satisfies Phone));
}

export async function isPushOn(person: string): Promise<boolean> {
  if (!canPush || (await saved())?.person !== person) return false;
  return (await native().getPermissionsAsync()).granted;
}

/** Asks the phone for permission, then tells the server about it. */
export async function turnPushOn(person: string) {
  const notifications = native();
  if (Platform.OS === "android") {
    await notifications.setNotificationChannelAsync("default", {
      name: "Your church",
      importance: notifications.AndroidImportance.HIGH,
    });
  }
  if (!(await notifications.requestPermissionsAsync()).granted) throw new PushDenied();
  await register(person);
}

export async function turnPushOff() {
  const phone = await saved();
  if (phone) await send("DELETE", `/me/devices/${encodeURIComponent(phone.id)}`);
  await native().unregisterForNotificationsAsync();
  await SecureStore.deleteItemAsync(KEY);
}

/** Phones are given new addresses now and then, so each opening of the app says it again. */
export async function refreshPush(person: string) {
  try {
    if (await isPushOn(person)) await register(person);
  } catch {
    // Offline, most likely. The next opening tries again.
  }
}

/** Signing out: this phone (or all of them) must stop getting this person's notices. */
export async function forgetPhone(everywhere: boolean) {
  if (!canPush) return;
  const phone = await saved();
  if (!phone && !everywhere) return;
  const path = everywhere ? "/me/devices" : `/me/devices/${encodeURIComponent(phone?.id ?? "")}`;
  // Offline, the server cannot be told, but taking back the phone's address still works:
  // the server drops it the next time it tries to use it.
  const done = Promise.allSettled([
    send("DELETE", path),
    native().unregisterForNotificationsAsync(),
    SecureStore.deleteItemAsync(KEY),
  ]);
  // A slow connection must not keep someone from signing out.
  await Promise.race([done, new Promise((resolve) => setTimeout(resolve, 5000))]);
}

const handled = new Set<string>();

type Response = import("expo-notifications").NotificationResponse;

/** The link in a tapped notification, once: Android can report the same tap twice. */
function linkOf(response: Response | null): string | null {
  const request = response?.notification.request;
  const link = request?.content.data?.link;
  if (!request || typeof link !== "string" || handled.has(request.identifier)) return null;
  handled.add(request.identifier);
  return link;
}

/** The link of the notification that opened the app from closed, if one did. */
export function takeOpeningLink(): string | null {
  if (!canPush) return null;
  const notifications = native();
  const link = linkOf(notifications.getLastNotificationResponse());
  notifications.clearLastNotificationResponse();
  return link;
}

/** Calls `onOpen` with the link of each notification tapped while the app runs, and
 * `onArrive` when one comes in. Returns a way to stop. */
export function listenForPush(onOpen: (link: string) => void, onArrive: () => void): () => void {
  if (!canPush) return () => undefined;
  const notifications = native();
  notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
  const opened = notifications.addNotificationResponseReceivedListener((response) => {
    const link = linkOf(response);
    if (link) onOpen(link);
  });
  const arrived = notifications.addNotificationReceivedListener(onArrive);
  return () => {
    opened.remove();
    arrived.remove();
  };
}
