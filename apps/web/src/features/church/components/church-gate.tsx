"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Button, buttonStyles, Card, CardEyebrow } from "@/components/ui";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import { ApiError } from "@/lib/api-client";
import { useChurchView, useJoinChurch, usePublicChurch } from "../api";
import { ChurchProvider } from "../church-context";
import { ChurchMark } from "./church-mark";

function Centered({ children }: { children: ReactNode }) {
  return <main className="mx-auto flex max-w-md flex-col gap-4 px-5 py-16">{children}</main>;
}

/** Shown to signed-in people who are not members: the church's public card and a join button. */
function NotAMember({ slug }: { slug: string }) {
  const church = usePublicChurch(slug);
  const join = useJoinChurch(slug);

  if (church.isPending) return <LoadingText />;
  if (church.isError) {
    return (
      <Card className="flex flex-col gap-3">
        <p className="font-display text-title">This church is private</p>
        <p className="text-body text-text-2">
          You need an invitation link from one of its leaders to join.
        </p>
        <Link href="/churches" className={buttonStyles("secondary")}>
          Your churches
        </Link>
      </Card>
    );
  }

  const info = church.data;
  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <ChurchMark
          name={info.name}
          logoUrl={info.logoUrl}
          brandColor={info.brandColor}
          size={48}
        />
        <div className="flex flex-col">
          <CardEyebrow>Church</CardEyebrow>
          <p className="font-display text-title">{info.name}</p>
        </div>
      </div>
      {info.tagline && <p className="text-body text-text-2">{info.tagline}</p>}
      {info.allowJoinRequests ? (
        <>
          <Button onClick={() => join.mutate()} disabled={join.isPending}>
            {join.isPending ? "Sending…" : "Ask to join"}
          </Button>
          <p className="text-small text-text-2">
            A church admin will approve your request. Have an invitation link from this church?
            Open it instead: it lets you in straight away.
          </p>
        </>
      ) : (
        <p className="text-body text-text-2">
          This church joins by invitation. Ask a leader for a link.
        </p>
      )}
      {join.isError && <ErrorText>{join.error.message}</ErrorText>}
    </Card>
  );
}

/**
 * Loads the church named in the URL and checks the signed-in person belongs to it.
 * Everything under /c/[slug] renders inside this gate.
 */
export function ChurchGate({ slug, children }: { slug: string; children: ReactNode }) {
  const church = useChurchView(slug);

  if (church.isPending) {
    return (
      <Centered>
        <LoadingText>Opening your church…</LoadingText>
      </Centered>
    );
  }

  if (church.isError) {
    const error = church.error;
    const status = error instanceof ApiError ? error.status : 0;
    return (
      <Centered>
        {status === 403 && error.message.includes("not a member") ? (
          <NotAMember slug={slug} />
        ) : (
          <Card className="flex flex-col gap-3">
            <p className="font-display text-title">
              {status === 404 ? "We could not find that church" : "This church is not open to you"}
            </p>
            <p className="text-body text-text-2">{error.message}</p>
            <Link href="/churches" className={buttonStyles("secondary")}>
              Your churches
            </Link>
          </Card>
        )}
      </Centered>
    );
  }

  return <ChurchProvider church={church.data}>{children}</ChurchProvider>;
}
