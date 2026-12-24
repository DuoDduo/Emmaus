import type { SessionLinkAccepted, SessionLinkPreview } from "@emmaus/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { Body, Button, Message } from "@/components/ui";
import { useAuth } from "@/features/auth/auth-provider";
import { meKey, ROLE_LABELS, useMe } from "@/features/church/api";
import { AsGuest } from "@/features/invitations/as-guest";
import {
  enterChurch,
  InvitationWaiting,
  SessionInvitationPage,
  SignedInAs,
  SignInFirst,
} from "@/features/invitations/parts";
import { linkApi } from "@/features/room/guest";
import { api, errorMessage, send } from "@/lib/api-client";

/** Rooms open 15 minutes before the start, as on the schedule. */
const OPENS_EARLY_MS = 15 * 60_000;

/**
 * A session's share link, as on the website. Members say they are coming; someone new joins
 * the church on the way; and when the session allows it, a guest joins with only a name and
 * an email. The server decides each of these.
 */
export default function SessionInvitation() {
  const { token = "" } = useLocalSearchParams<{ token: string }>();
  const { session: auth } = useAuth();
  const [asGuest, setAsGuest] = useState(false);
  const preview = useQuery({
    queryKey: ["session-link", token],
    queryFn: () => api<SessionLinkPreview>(linkApi(token)),
  });
  const { refetch } = preview;
  const reload = useCallback(() => void refetch(), [refetch]);

  if (!preview.data) return <InvitationWaiting error={preview.error} retry={reload} />;
  const { church, session } = preview.data;
  const over = session.status === "ended" || session.status === "cancelled";

  if (asGuest && !auth && !over) {
    return (
      <AsGuest
        token={token}
        preview={preview.data}
        onStop={() => setAsGuest(false)}
        onLeft={reload}
      />
    );
  }

  return (
    <SessionInvitationPage preview={preview.data}>
      {over ? (
        <Message
          text={
            session.status === "ended"
              ? "This session has already happened."
              : "This session was cancelled."
          }
        />
      ) : auth ? (
        <SignedIn token={token} preview={preview.data} />
      ) : (
        <>
          <SignInFirst newLabel="I am new: join and save my place" />
          <Body muted>
            New people join {church.name} as members and are added to this session.
          </Body>
          {session.allowGuests ? (
            <>
              <Button
                label="Join as a guest, without an account"
                variant="ghost"
                onPress={() => setAsGuest(true)}
              />
              <Body muted>Guests give their name and email and are not members.</Body>
            </>
          ) : null}
        </>
      )}
    </SessionInvitationPage>
  );
}

/** Someone with an account: say they are coming, then the way in. */
function SignedIn({ token, preview }: { token: string; preview: SessionLinkPreview }) {
  const { church } = preview;
  const me = useMe();
  const queryClient = useQueryClient();
  const accept = useMutation({
    mutationFn: () =>
      send<SessionLinkAccepted>("POST", `/session-links/${encodeURIComponent(token)}/accept`),
    onSuccess: ({ slug }) => {
      void queryClient.invalidateQueries({ queryKey: meKey });
      void queryClient.invalidateQueries({ queryKey: ["sessions", slug] });
    },
  });

  if (accept.data) {
    const { slug, sessionId, sessionStatus, startsAt, joinedChurch, registered } = accept.data;
    const open =
      sessionStatus === "live" || new Date(startsAt).getTime() - Date.now() <= OPENS_EARLY_MS;
    return (
      <>
        <Body>
          {joinedChurch ? `You are now a member of ${church.name}. ` : ""}
          {registered
            ? "Your place is saved."
            : "The session is full, so no place is saved, but you can still see the schedule."}
        </Body>
        {registered && open ? (
          <Button
            label="Go to the session"
            onPress={() => enterChurch(`/c/${slug}/sessions/${sessionId}`)}
          />
        ) : registered ? (
          <Body muted>
            The room opens 15 minutes before it starts. Open it from your church's schedule.
          </Body>
        ) : null}
        <Button
          label="See the schedule"
          variant="secondary"
          onPress={() => enterChurch(`/c/${slug}/schedule`)}
        />
      </>
    );
  }

  // Already in this church: nothing to join.
  const membership = me.data?.churches.find((c) => c.id === church.id && c.status === "active");
  return (
    <>
      <Button label="I will be there" busy={accept.isPending} onPress={() => accept.mutate()} />
      <Message text={accept.error ? errorMessage(accept.error) : undefined} />
      {membership ? (
        <Body muted>
          You already belong to {church.name} ({ROLE_LABELS[membership.role]}).
        </Body>
      ) : me.data ? (
        <Body muted>
          Not a member of {church.name} yet? You join it as a member when you say you are coming.
        </Body>
      ) : null}
      <SignedInAs onChange={accept.reset} />
    </>
  );
}
