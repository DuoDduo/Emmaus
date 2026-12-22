"use client";

import { useAsk, useConfirm } from "@/components/ui/dialog-provider";
import { Button } from "@/components/ui";
import { ErrorText, LoadingRows } from "@/components/ui/spinner-text";
import { usePlatformChurches, useReviewChurch } from "../api";

/** Churches waiting for review: who applied, from where, and why. */
export function ApplicationsPanel() {
  const churches = usePlatformChurches("");
  const ask = useAsk();
  const confirm = useConfirm();
  const review = useReviewChurch();
  const waiting = churches.data?.filter((church) => church.status === "pending") ?? [];

  async function decline(id: string, name: string) {
    const reason = await ask({
      title: `Decline ${name}?`,
      body: "The applicant sees this reason in their email.",
      label: "Reason",
      hint: "At least 3 characters.",
      confirmLabel: "Decline",
      danger: true,
    });
    if (!reason || reason.length < 3) return;
    review.mutate({ id, approve: false, reason });
  }

  return (
    <div className="flex flex-col gap-3">
      {churches.isPending && <LoadingRows rows={1} />}
      {churches.isError && <ErrorText>{churches.error.message}</ErrorText>}
      {review.isError && <ErrorText>{review.error.message}</ErrorText>}
      {churches.data && (
        <p className="text-small text-text-2" role="status">
          {waiting.length === 0
            ? "No churches are waiting for review."
            : `${waiting.length} waiting for review.`}
        </p>
      )}
      <ul className="flex flex-col gap-3">
        {waiting.map((church) => (
          <li
            key={church.id}
            className="flex flex-col gap-4 rounded-card border border-line bg-surface p-5"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-display text-title">{church.name}</p>
              <p className="text-small text-text-2">/c/{church.slug}</p>
            </div>
            <dl className="grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-1.5 text-small sm:grid-cols-[9rem_1fr]">
              <dt className="text-text-2">Applied by</dt>
              <dd>
                {church.applicantName ?? "Unknown"} ({church.applicantEmail ?? "no email"}),{" "}
                {church.applicantRole ?? "role not given"}
              </dd>
              <dt className="text-text-2">Where</dt>
              <dd>
                {[church.address, church.city, church.country].filter(Boolean).join(", ") ||
                  "Not given"}
              </dd>
              {church.denomination && (
                <>
                  <dt className="text-text-2">Denomination</dt>
                  <dd>{church.denomination}</dd>
                </>
              )}
              {(church.phone || church.contactEmail) && (
                <>
                  <dt className="text-text-2">Church contact</dt>
                  <dd className="break-all">
                    {[church.phone, church.contactEmail].filter(Boolean).join(" · ")}
                  </dd>
                </>
              )}
              <dt className="text-text-2">Website</dt>
              <dd className="break-all">
                {church.websiteUrl ? (
                  <a href={church.websiteUrl} target="_blank" rel="noreferrer noopener">
                    {church.websiteUrl}
                  </a>
                ) : (
                  "None"
                )}
              </dd>
              <dt className="text-text-2">Plan chosen</dt>
              <dd>{church.requestedPlan ?? "Free"}</dd>
              <dt className="text-text-2">Applied</dt>
              <dd>{new Date(church.createdAt).toLocaleString()}</dd>
            </dl>
            {church.applicationNote && (
              <blockquote className="border-l-2 border-line pl-4 text-small text-text-2">
                {church.applicationNote}
              </blockquote>
            )}
            <div className="flex flex-wrap gap-2 border-t border-line pt-4">
              <Button
                size="sm"
                disabled={review.isPending}
                onClick={async () => {
                  const ok = await confirm({
                    title: `Approve ${church.name}?`,
                    body: "Its owner is emailed and sees the news in Emmaus.",
                    confirmLabel: "Approve",
                  });
                  if (ok) review.mutate({ id: church.id, approve: true });
                }}
              >
                Approve
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={review.isPending}
                onClick={() => decline(church.id, church.name)}
              >
                Decline
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
