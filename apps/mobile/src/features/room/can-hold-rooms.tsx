import { NativeModules } from "react-native";
import { Button, EmptyState, Screen } from "@/components/ui";

/** Expo Go, the preview app, does not contain LiveKit's camera and microphone code. */
export const canHoldRooms = Boolean(NativeModules.LKRNWebRTCModule);

export function NoRoomsHere({ onBack }: { onBack: () => void }) {
  return (
    <Screen edges={["top", "bottom"]}>
      <EmptyState
        title="Live rooms need the Emmaus app itself"
        message={
          "You are using Expo Go, a preview app that cannot open the camera and microphone " +
          "for live rooms. Install the Emmaus test build to join."
        }
      >
        <Button label="Go back" variant="secondary" onPress={onBack} />
      </EmptyState>
    </Screen>
  );
}
