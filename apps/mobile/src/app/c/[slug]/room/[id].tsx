import { router, useLocalSearchParams } from "expo-router";
import { Button, EmptyState, ErrorState, LoadingState, Screen } from "@/components/ui";
import { useChurchSlug } from "@/features/church/church-slug";
import { useJoin } from "@/features/room/api";
import { canHoldRooms, NoRoomsHere } from "@/features/room/can-hold-rooms";
import { formatWhen, useSession } from "@/features/sessions/api";
import { errorMessage } from "@/lib/api-client";

/** Gets a place in the room, waits until it starts or a leader lets them in, then opens it. */
export default function RoomScreen() {
  const slug = useChurchSlug();
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const session = useSession(slug, id);
  const join = useJoin(id, canHoldRooms);
  const back = <Button label="Go back" variant="secondary" onPress={() => router.back()} />;

  if (!canHoldRooms) return <NoRoomsHere onBack={() => router.back()} />;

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
    const early = join.data.reason === "not_started";
    const title = session.data?.title ?? "This session";
    const planned = session.data ? ` It is planned for ${formatWhen(session.data.startsAt)}.` : "";
    return (
      <Screen edges={["top", "bottom"]}>
        <EmptyState
          title={early ? "Starting soon" : "Waiting for a leader to let you in"}
          message={
            early
              ? `${title} has not started yet.${planned} Keep this page open: it takes you in ` +
                "by itself when a leader starts it."
              : `A leader of ${title} needs to let you in. Keep this page ` +
                "open: it takes you in by itself."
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
  const { token, url, startMuted = true } = join.data;
  return <RoomView session={session.data} seat={{ token, url, startMuted }} />;
}
