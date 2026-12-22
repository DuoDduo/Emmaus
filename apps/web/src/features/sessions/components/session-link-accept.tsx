"use client";

import type { SessionLinkAccepted } from "@emmaus/shared";
import Link from "next/link";
import { Button, buttonStyles, Card, CardEyebrow } from "@/components/ui";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import { useMe } from "@/features/auth/api";
import { ROLE_LABELS } from "@/features/auth/role-labels";
import { useAuth } from "@/features/auth/use-auth";
import { ChurchMark } from "@/features/church/components/church-mark";
import { churchHref } from "@/lib/church-path";
import { formatSessionTime } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import { useAcceptSessionLink, useSessionLinkPreview } from "../api";
import { KIND_LABELS } from "../kind-labels";

/** Rooms open 15 minutes before the start, as on the schedule. */
const OPENS_EARLY_MS = 15 * 60 * 1000;

function openNow(result: SessionLinkAccepted): boolean {
  if (result.sessionStatus === "live") return true;
  return new Date(result.startsAt).getTime() - Date.now() <= OPENS_EARLY_MS;
}

/** After accepting: what happened, and the way into the room or the schedule. */
function Accepted({ result, church }: { result: SessionLinkAccepted; church: string }) {
  const room = churchHref(result.slug, `sessions/${result.sessionId}`);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-body">
        {result.joinedChurch && <>You are now a member of {church}. </>}
        {result.registered
          ? "Your place is saved."
          : "The session is full, so no place is saved, but you can still see the schedule."}
      </p>
      {result.registered && openNow(result) ? (
        <Link href={room} className={buttonStyles("primary")}>
          Join now
        </Link>
      ) : (
        result.registered && (
          <p className="text-small text-text-2">
            The room opens 15 minutes before it starts. Come back to this link, or open it from
            your church&apos;s schedule.
          </p>
        )
      )}
      <Link href={churchHref(result.slug, "schedule")} className={buttonStyles("secondary")}>
        See the schedule
      </Link>
    </div>
  );
}

/**
 * Someone opened a session's share link: show the church and the session, then they
 * sign in (or join Emmaus) and say they are coming. People who are not members yet
 * join the church as members on the way.
 */
export function SessionLinkAccept({ token }: { token: string }) {
  const { session: auth, loading } = useAuth();
  const preview = useSessionLinkPreview(token);
  const accept = useAcceptSessionLink(token);
  const me = useMe();
  const here = `/invite/session/${encodeURIComponent(token)}`;

  if (preview.isPending || loading) return <LoadingText />;
  if (preview.isError) {
    return (
      <Card className="flex max-w-md flex-col gap-3">
        <p className="font-display text-title">This link does not work</p>
        <p className="text-body text-text-2">
          Check you copied the whole link, or ask your church for a new one.
        </p>
      </Card>
    );
  }

  const { church, session } = preview.data;
  const over = session.status === "ended" || session.status === "cancelled";
  // Already in this church (its owner, a leader or a member): nothing to join.
  const membership = auth
    ? me.data?.churches.find((c) => c.id === church.id && c.status === "active")
    : undefined;

  return (
    <Card className="flex max-w-md flex-col gap-4">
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
      <p className="text-body text-text-2">
        {KIND_LABELS[session.kind]} · {formatSessionTime(session.startsAt)}
        {session.passage && ` · ${session.passage}`}
      </p>

      {over ? (
        <ErrorText>
          {session.status === "ended"
            ? "This session has already happened."
            : "This session was cancelled."}
        </ErrorText>
      ) : accept.data ? (
        <Accepted result={accept.data} church={church.name} />
      ) : auth ? (
        <>
          <Button disabled={accept.isPending} onClick={() => accept.mutate()}>
            {accept.isPending ? "Saving your place…" : "I will be there"}
          </Button>
          {accept.isError && <ErrorText>{accept.error.message}</ErrorText>}
          <p className="text-small text-text-2">
            {membership
              ? `You already belong to ${church.name} (${ROLE_LABELS[membership.role]}).`
              : me.isPending
                ? ""
                : `Not a member of ${church.name} yet? You join it as a member when you say you are coming.`}{" "}
            Signed in as {auth.user.email}.{" "}
            <button
              type="button"
              className="font-semibold text-text underline underline-offset-2"
              onClick={async () => {
                await supabase.auth.signOut({ scope: "local" });
                accept.reset();
              }}
            >
              Use another account
            </button>
          </p>
        </>
      ) : (
        <div className="flex flex-col gap-2">
          <Link
            href={`/sign-up?next=${encodeURIComponent(here)}`}
            className={buttonStyles("primary")}
          >
            I am new: join and save my place
          </Link>
          <Link
            href={`/sign-in?next=${encodeURIComponent(here)}`}
            className={buttonStyles("secondary")}
          >
            I have an account: sign in
          </Link>
          <p className="text-small text-text-2">
            New people join {church.name} as members and are added to this session.
          </p>
          {session.allowGuests && (
            <>
              <Link href={`/guest/${encodeURIComponent(token)}`} className={buttonStyles("ghost")}>
                Join as a guest, without an account
              </Link>
              <p className="text-small text-text-2">
                Guests give their name and email and are not members. To become a member, create an
                account.
              </p>
            </>
          )}
        </div>
      )}
    </Card>
  );
}
