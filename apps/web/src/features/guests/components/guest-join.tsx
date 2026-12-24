"use client";

import Link from "next/link";
import { useCallback, useState, type FormEvent } from "react";
import { Button, buttonStyles, Card, CardEyebrow, Input } from "@/components/ui";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import { ChurchMark } from "@/features/church/components/church-mark";
import { KIND_LABELS } from "@/features/sessions/kind-labels";
import { formatSessionTime } from "@/lib/format";
import { useAskToJoin, useGuestJoin, useGuestPass, useGuestPreview } from "../api";
import { GuestRoom } from "./guest-room";

/**
 * Joining one session as a guest: a name and an email, no account. The host lets the
 * guest in from the waiting room (unless the session has none). A guest is not a church
 * member; the page says how to become one (create an account).
 */
export function GuestJoin({ token }: { token: string }) {
  const preview = useGuestPreview(token);
  const { pass, loaded, setPass } = useGuestPass(token);
  const ask = useAskToJoin(token);
  const join = useGuestJoin(token, pass);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [left, setLeft] = useState<"removed" | "left" | null>(null);
  const here = `/invite/session/${encodeURIComponent(token)}`;

  const askAgain = useCallback(
    (details: { name: string; email: string; key?: string }) =>
      ask.mutate(details, {
        onSuccess: (next) => {
          setLeft(null);
          setPass({ ...next, email: details.email });
        },
      }),
    [ask, setPass],
  );

  const { refetch } = preview;
  const onLeft = useCallback(
    (removed: boolean) => {
      setLeft(removed ? "removed" : "left");
      // It may have ended for everyone: the page then says so instead of "Go back in".
      void refetch();
    },
    [refetch],
  );

  if (preview.isPending || !loaded) return <LoadingText />;
  if (preview.isError) {
    return (
      <Card className="flex max-w-md flex-col gap-3">
        <p className="font-display text-title">This link does not work</p>
        <p className="text-body text-text-2">Ask your church for a new link.</p>
      </Card>
    );
  }

  const { church, session } = preview.data;

  // In the room.
  if (pass && !left && join.data?.status === "admitted" && join.data.token && join.data.url) {
    return (
      <GuestRoom
        token={token}
        preview={preview.data}
        pass={pass}
        join={{
          token: join.data.token,
          url: join.data.url,
          startMuted: join.data.startMuted,
          identity: join.data.identity,
        }}
        onLeft={onLeft}
      />
    );
  }

  const header = (
    <div className="flex items-center gap-3">
      <ChurchMark
        name={church.name}
        logoUrl={church.logoUrl}
        brandColor={church.brandColor}
        size={48}
      />
      <div className="flex flex-col">
        <CardEyebrow>{church.name}</CardEyebrow>
        <p className="font-display text-title">{session.title}</p>
      </div>
    </div>
  );

  const becomeMember = (
    <p className="text-small text-text-2">
      Joining as a guest does not make you a member of {church.name}. To become a member,{" "}
      <Link href={`/sign-up?next=${encodeURIComponent(here)}`} className="font-semibold">
        create an account
      </Link>
      .
    </p>
  );

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    askAgain({ name: name.trim(), email: email.trim() });
  }

  const over = session.status === "ended" || session.status === "cancelled";

  return (
    <main className="mx-auto max-w-md px-5 py-12">
      <Card className="flex flex-col gap-4">
        {header}
        <p className="text-body text-text-2">
          {KIND_LABELS[session.kind]} · {formatSessionTime(session.startsAt)}
          {session.passage && ` · ${session.passage}`}
        </p>

        {over ? (
          <ErrorText>This session is no longer running.</ErrorText>
        ) : !session.allowGuests ? (
          <>
            <p className="text-body">This session is for church members.</p>
            <Link href={here} className={buttonStyles("primary")}>
              Sign in or create an account
            </Link>
          </>
        ) : left && pass ? (
          <>
            <p className="font-display text-title">
              {left === "removed" ? "A host took you out of the room" : "You left the room"}
            </p>
            <p className="text-body text-text-2">
              {left === "removed"
                ? "If that was a mistake, ask to join again. You wait until a host lets you back in."
                : "You can go back in."}
            </p>
            <Button
              disabled={ask.isPending}
              onClick={() =>
                askAgain({ name: pass.displayName, email: pass.email, key: pass.key })
              }
            >
              {left === "removed" ? "Ask to join again" : "Go back in"}
            </Button>
            {ask.isError && <ErrorText>{ask.error.message}</ErrorText>}
          </>
        ) : pass && join.isError ? (
          <>
            <ErrorText>{join.error.message}</ErrorText>
            <Button
              disabled={ask.isPending}
              onClick={() =>
                askAgain({ name: pass.displayName, email: pass.email, key: pass.key })
              }
            >
              Ask to join again
            </Button>
            <Button variant="ghost" onClick={() => setPass(null)}>
              Use another name or email
            </Button>
          </>
        ) : pass ? (
          <>
            <p className="font-display text-title">Waiting for a host to let you in</p>
            <p role="status" className="text-body text-text-2">
              You asked to join as {pass.displayName}. Keep this page open: the room opens by
              itself as soon as a host lets you in.
            </p>
            <Button variant="ghost" onClick={() => setPass(null)}>
              Use another name or email
            </Button>
          </>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-3">
            <p className="text-body">
              Join as a guest with your name and email. You do not need an account.
            </p>
            <Input
              label="Your name"
              hint="This is how others in the session see you."
              required
              maxLength={80}
              autoComplete="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            <Input
              label="Your email"
              hint="The church sees it. It does not make you a member."
              type="email"
              required
              maxLength={254}
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
            <Button type="submit" disabled={ask.isPending || !name.trim() || !email.trim()}>
              {ask.isPending ? "Asking to join…" : "Join as a guest"}
            </Button>
            {ask.isError && <ErrorText>{ask.error.message}</ErrorText>}
            <p className="text-small text-text-2">
              Already a member?{" "}
              <Link href={here} className="font-semibold">
                Sign in instead
              </Link>
              .
            </p>
          </form>
        )}
        {becomeMember}
      </Card>
    </main>
  );
}
