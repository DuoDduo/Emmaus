import { router } from "expo-router";
import { Button, EmptyState, Screen } from "@/components/ui";

/** A link to a page that does not exist. */
export default function NotFound() {
  return (
    <Screen edges={["top", "bottom"]}>
      <EmptyState
        title="We could not find that page"
        message="The link may be old or incomplete. Everything else in Emmaus still works."
      >
        <Button label="Go to Emmaus" onPress={() => router.replace("/")} />
      </EmptyState>
    </Screen>
  );
}
