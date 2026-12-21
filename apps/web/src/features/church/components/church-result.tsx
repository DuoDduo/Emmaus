"use client";

import type { ChurchSearchResult, MyChurch } from "@emmaus/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge, Button, buttonStyles } from "@/components/ui";
import { ErrorText } from "@/components/ui/spinner-text";
import { churchHref } from "@/lib/church-path";
import { useJoinChurch } from "../api";
import { ChurchMark } from "./church-mark";
import { CHURCH_ROW_STATIC } from "./church-row";

interface Props {
  church: ChurchSearchResult;
  /** The person's own place in this church, if they have one. */
  mine?: MyChurch;
  signedIn: boolean;
}

/** Where a church is, e.g. "Ibadan, NG · Baptist", to tell same-named churches apart. */
function placeLine(church: ChurchSearchResult): string {
  const where = [church.city, church.country].filter(Boolean).join(", ");
  return [where, church.denomination].filter(Boolean).join(" · ");
}

/** One church in the search results, with the next step for this person. */
export function ChurchResult({ church, mine, signedIn }: Props) {
  const router = useRouter();
  const join = useJoinChurch(church.slug);
  const home = churchHref(church.slug);
  const place = placeLine(church);

  function action() {
    if (!signedIn) {
      return (
        <Link
          href={`/sign-up?next=${encodeURIComponent(home)}`}
          className={buttonStyles("primary", "sm")}
        >
          Join
        </Link>
      );
    }
    if (mine?.status === "active") {
      return (
        <Link href={home} className={buttonStyles("secondary", "sm")}>
          Open
        </Link>
      );
    }
    if (mine?.status === "pending" || join.data?.status === "pending") {
      return <Badge tone="warning">Request sent</Badge>;
    }
    if (!church.allowJoinRequests) {
      return <Badge tone="neutral">By invitation</Badge>;
    }
    return (
      <Button
        size="sm"
        disabled={join.isPending}
        onClick={() =>
          join.mutate(undefined, {
            onSuccess: (result) => {
              if (result.status === "active") router.push(home);
            },
          })
        }
      >
        {join.isPending ? "Sending…" : "Ask to join"}
      </Button>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className={CHURCH_ROW_STATIC}>
        <ChurchMark
          name={church.name}
          logoUrl={church.logoUrl}
          brandColor={church.brandColor}
          size={48}
        />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-display text-title">{church.name}</span>
          <span className="truncate text-small text-text-2">
            {place || church.tagline || `/c/${church.slug}`}
          </span>
        </span>
        {action()}
      </div>
      {join.isError && <ErrorText>{join.error.message}</ErrorText>}
    </div>
  );
}
