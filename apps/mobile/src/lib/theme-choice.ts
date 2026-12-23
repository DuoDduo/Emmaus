import * as SecureStore from "expo-secure-store";
import { useSyncExternalStore } from "react";

/** "system" follows the phone's own light or dark setting. */
export type ThemeChoice = "system" | "light" | "dark";

const KEY = "emmaus.theme";
const listeners = new Set<() => void>();
let choice: ThemeChoice = read();

/** Read at once (not later), so the app never opens in the wrong colours. */
function read(): ThemeChoice {
  try {
    const saved = SecureStore.getItem(KEY);
    return saved === "light" || saved === "dark" ? saved : "system";
  } catch {
    return "system";
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Change the app's colours now and remember the choice on this phone. */
export function setThemeChoice(next: ThemeChoice) {
  choice = next;
  listeners.forEach((listener) => listener());
  // If it cannot be saved, the choice still holds until the app is closed.
  void SecureStore.setItemAsync(KEY, next).catch(() => undefined);
}

export function useThemeChoice(): ThemeChoice {
  return useSyncExternalStore(subscribe, () => choice);
}
