import * as SecureStore from "expo-secure-store";

const KEY = "emmaus.onboarding-seen";

/** Whether this phone has already shown the introduction. If the phone cannot say, the
 * introduction is shown again rather than failing. */
export async function hasSeenOnboarding(): Promise<boolean> {
  try {
    return (await SecureStore.getItemAsync(KEY)) === "yes";
  } catch {
    return false;
  }
}

export async function markOnboardingSeen(): Promise<void> {
  try {
    await SecureStore.setItemAsync(KEY, "yes");
  } catch {
    // Only means the introduction shows once more next time.
  }
}
