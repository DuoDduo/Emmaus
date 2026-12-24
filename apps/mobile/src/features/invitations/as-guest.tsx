import type { GuestJoinResult, GuestPass, SessionLinkPreview } from "@emmaus/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { Body, Button, Message, TextField, TextLink } from "@/components/ui";
import { EMAIL_PATTERN } from "@/features/auth/password-rules";
import { ChurchSlugProvider } from "@/features/church/church-slug";
import { canHoldRooms, NoRoomsHere } from "@/features/room/can-hold-rooms";
import { guestCall, GuestProvider, linkApi } from "@/features/room/guest";
import { api, errorMessage } from "@/lib/api-client";
import { SessionInvitationPage } from "./parts";

/** Joining one session without an account: a name and an email, the wait for a host, and
 * the room itself. */
export function AsGuest({
  token,
  preview,
  onStop,
  onLeft,
}: {
  token: string;
  preview: SessionLinkPreview;
  onStop: () => void;
  onLeft: () => void;
}) {
  const { church, session } = preview;
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  // `round` counts how often they asked, so each new pass asks for its own seat.
  const [entry, setEntry] = useState<{ pass: GuestPass; round: number }>();
  const [left, setLeft] = useState<"removed" | "left">();
  const pass = entry?.pass;

  const ask = useMutation({
    mutationFn: () =>
      api<GuestPass>(`${linkApi(token)}/guests`, {
        method: "POST",
        // Someone coming back shows the key they have, so they need not wait again.
        headers: pass && { "X-Guest-Key": pass.key },
        body: JSON.stringify({ name: name.trim(), email: email.trim() }),
      }),
    onSuccess: (next) => {
      setLeft(undefined);
      setEntry((last) => ({ pass: next, round: (last?.round ?? 0) + 1 }));
    },
  });

  const join = useQuery({
    queryKey: ["guest-seat", token, pass?.guestId, entry?.round],
    queryFn: () => guestCall<GuestJoinResult>({ token, pass: pass! }, "POST", "/join"),
    enabled: Boolean(pass) && !left,
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
    refetchInterval: (query) => (query.state.data?.status === "waiting" ? 3000 : false),
  });

  const onRoomLeft = useCallback(
    (removed: boolean) => {
      setLeft(removed ? "removed" : "left");
      // It may have ended for everyone: the page then says so.
      onLeft();
    },
    [onLeft],
  );

  if (!canHoldRooms) return <NoRoomsHere onBack={onStop} />;

  if (pass && !left && join.data?.token && join.data.url) {
    // Loaded only here: importing LiveKit in Expo Go would crash the whole app.
    const { RoomView } = require("@/features/room/room") as typeof import("@/features/room/room");
    const { token: seat, url, startMuted } = join.data;
    return (
      <ChurchSlugProvider slug={`guest-${pass.guestId}`}>
        <GuestProvider value={{ token, pass }}>
          <RoomView
            session={session}
            seat={{ token: seat, url, startMuted }}
            onLeft={onRoomLeft}
          />
        </GuestProvider>
      </ChurchSlugProvider>
    );
  }

  const again = (label: string) => (
    <>
      <Button label={label} busy={ask.isPending} onPress={() => ask.mutate()} />
      <Message text={ask.error ? errorMessage(ask.error) : undefined} />
    </>
  );
  const change = (
    <TextLink label="Use another name or email" onPress={() => setEntry(undefined)} />
  );

  return (
    <SessionInvitationPage preview={preview}>
      {pass && left ? (
        <>
          <Body>
            {left === "removed"
              ? "A host took you out of the room. If that was a mistake, ask to join again. " +
                "You wait until a host lets you back in."
              : "You left the room. You can go back in."}
          </Body>
          {again(left === "removed" ? "Ask to join again" : "Go back in")}
        </>
      ) : pass && join.isError ? (
        <>
          <Message text={errorMessage(join.error)} />
          {again("Ask to join again")}
          {change}
        </>
      ) : pass && join.data?.status === "waiting" ? (
        <>
          <Body>Waiting for a host to let you in.</Body>
          <Body muted>
            You asked to join as {pass.displayName}. Keep Emmaus open: the room opens by itself as
            soon as a host lets you in.
          </Body>
          {change}
        </>
      ) : pass ? (
        <Body muted>Getting your seat ready…</Body>
      ) : (
        <>
          <Body>Join as a guest with your name and email. You do not need an account.</Body>
          <TextField
            label="Your name"
            hint="This is how others in the session see you."
            input={{
              value: name,
              onChangeText: setName,
              maxLength: 80,
              autoComplete: "name",
              textContentType: "name",
            }}
          />
          <TextField
            label="Your email"
            hint="The church sees it. It does not make you a member."
            input={{
              value: email,
              onChangeText: setEmail,
              maxLength: 254,
              autoCapitalize: "none",
              autoComplete: "email",
              autoCorrect: false,
              keyboardType: "email-address",
              textContentType: "emailAddress",
            }}
          />
          <Button
            label="Join as a guest"
            busy={ask.isPending}
            disabled={!name.trim() || !EMAIL_PATTERN.test(email.trim())}
            onPress={() => ask.mutate()}
          />
          <Message text={ask.error ? errorMessage(ask.error) : undefined} />
          <TextLink label="Sign in or create an account instead" onPress={onStop} />
        </>
      )}
      <Body muted>
        Joining as a guest does not make you a member of {church.name}. To become a member, create
        an account.
      </Body>
    </SessionInvitationPage>
  );
}
