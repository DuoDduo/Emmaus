import { focusManager } from "@tanstack/react-query";
import { AppState } from "react-native";

/**
 * Tells the data library whether the app is on screen. Away from it, nothing is asked of
 * the server (which would use up battery and data); on coming back, what is showing is
 * read again, so nobody looks at an old schedule.
 */
focusManager.setEventListener((setFocused) => {
  const subscription = AppState.addEventListener("change", (state) => {
    setFocused(state === "active");
  });
  return () => subscription.remove();
});
