"use client";

import Link from "next/link";
import { CHURCH_ROW } from "@/features/church/components/church-row";
import { Badge, buttonStyles, EmptyState } from "@/components/ui";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import { useMe } from "@/features/auth/api";
import { ROLE_LABELS } from "@/features/auth/role-labels";
import { churchHref } from "@/lib/church-path";
import { ChurchMark } from "./church-mark";

/** The churches the signed-in person belongs to, and how to find one. */
export function MyChurches() {
  const { data: me, isPending, isError, error } = useMe();

  if (isPending) return <LoadingText />;
  if (isError) return <ErrorText>{error.message}</ErrorText>;

  if (me.churches.length === 0) {
    return (
      <EmptyState
        title="You are not in a church on Emmaus yet"
        description={
          "Find your church by name and ask to join, or open the invitation link your " +
          "church sent you. Leading a church? Register it."
        }
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Link href="/join" className={buttonStyles("primary")}>
              Find your church
            </Link>
            <Link href="/register" className={buttonStyles("secondary")}>
              Register a church
            </Link>
          </div>
        }
      />
    );
  }

  // Only people who run a church are offered another; members just see theirs.
  const runsAChurch = me.churches.some(
    (church) => church.role === "owner" && church.churchStatus === "active",
  );

  return (
    <div className="flex flex-col gap-4">
      <ul className="grid gap-3 sm:grid-cols-2">
        {me.churches.map((church) => (
          <li key={church.id}>
            {church.churchStatus === "pending" || church.churchStatus === "declined" ? (
              <div className={CHURCH_ROW}>
                <ChurchMark
                  name={church.name}
                  logoUrl={church.logoUrl}
                  brandColor={church.brandColor}
                  size={48}
                />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-display text-title">{church.name}</span>
                  <span className="text-small text-text-2">
                    {church.churchStatus === "pending"
                      ? "We are reviewing your application"
                      : `Not approved: ${church.reviewNote ?? "see your email"}`}
                  </span>
                </span>
                <Badge tone="warning">
                  {church.churchStatus === "pending" ? "In review" : "Declined"}
                </Badge>
              </div>
            ) : (
              <Link href={churchHref(church.slug)} className={CHURCH_ROW}>
                <ChurchMark
                  name={church.name}
                  logoUrl={church.logoUrl}
                  brandColor={church.brandColor}
                  size={48}
                />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-display text-title">{church.name}</span>
                  <span className="text-small text-text-2">/c/{church.slug}</span>
                </span>
                <Badge tone={church.status === "pending" ? "warning" : "neutral"}>
                  {church.status === "pending" ? "Waiting" : ROLE_LABELS[church.role]}
                </Badge>
              </Link>
            )}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Link href="/join" className={buttonStyles("secondary")}>
          Join another church
        </Link>
        {runsAChurch && (
          <Link href="/register" className={buttonStyles("secondary")}>
            Bring another church
          </Link>
        )}
      </div>
    </div>
  );
}
