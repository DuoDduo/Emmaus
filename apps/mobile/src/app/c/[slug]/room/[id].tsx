import Constants, { ExecutionEnvironment } from "expo-constants";
import { router, useLocalSearchParams } from "expo-router";
import { Button, EmptyState, ErrorState, LoadingState, Screen } from "@/components/ui";
import { useChurchSlug } from "@/features/church/church-slug";
import { useJoin } from "@/features/room/api";
import { useSession } from "@/features/sessions/api";
import { errorMessage } from "@/lib/api-client";

/** Expo Go, the preview app, does not contain LiveKit's camera and microphone code. */
const canHoldRooms = Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

/** Gets a place in the room, waits to be let in if the church asks for that, then opens it. */
export default function RoomScreen() {
  const slug = useChurchSlug();
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const session = useSession(slug, id);
  const join = useJoin(id, canHoldRooms);
  const back = <Button label="Go back" variant="secondary" onPress={() => router.back()} />;

  if (!canHoldRooms) {
    return (
      <Screen edges={["top", "bottom"]}>
        <EmptyState
          title="Live rooms need the Emmaus app itself"
          message={
            "You are using Expo Go, a preview app that cannot open the camera and microphone " +
            "for live rooms. Install the Emmaus test build to join."
          }
        >
          {back}
        </EmptyState>
      </Screen>
    );
  }

  // Once inside, a failed check in the background is no reason to close the room. Before
  // that an error matters: it may be a leader turning this person away.
  const seated = Boolean(session.data && join.data?.token);
  const error = seated ? null : (session.error ?? join.error);
  if (error) {
    return (
      <Screen edges={["top", "bottom"]}>
        <ErrorState
          message={errorMessage(error)}
          onRetry={() => {
            if (session.isError) void session.refetch();
            if (join.isError) void join.refetch();
          }}
        />
        {back}
      </Screen>
    );
  }

  if (join.data?.status === "waiting") {
    return (
      <Screen edges={["top", "bottom"]}>
        <EmptyState
          title="Waiting for a leader to let you in"
          message={
            `A leader of ${session.data?.title ?? "this session"} lets people in from the ` +
            "waiting room. The room opens by itself as soon as you are admitted."
          }
        >
          {back}
        </EmptyState>
      </Screen>
    );
  }

  if (!session.data || !join.data?.token || !join.data.url) {
    return (
      <Screen edges={["top", "bottom"]}>
        <LoadingState label="Getting your seat ready…" />
      </Screen>
    );
  }

  // Loaded only here: importing LiveKit in Expo Go would crash the whole app.
  const { RoomView } = require("@/features/room/room") as typeof import("@/features/room/room");
  const { token, url, startMuted = false } = join.data;
  return <RoomView session={session.data} seat={{ token, url, startMuted }} />;
}
