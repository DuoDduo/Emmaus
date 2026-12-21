"use client";

import { Button, Card, CardEyebrow } from "@/components/ui";
import { ErrorText } from "@/components/ui/spinner-text";
import { usePlatformChurches, useReviewChurch } from "../api";

/** Churches waiting for review: who applied, from where, and why. */
export function ApplicationsPanel() {
  const churches = usePlatformChurches("");
  const review = useReviewChurch();
  const waiting = churches.data?.filter((church) => church.status === "pending") ?? [];

  function decline(id: string, name: string) {
    const reason = window.prompt(`Why are you declining ${name}? The applicant sees this.`);
    if (!reason || reason.trim().length < 3) return;
    review.mutate({ id, approve: false, reason: reason.trim() });
  }

  return (
    <Card className="flex flex-col gap-3">
      <CardEyebrow>Church applications ({waiting.length})</CardEyebrow>
      {churches.isError && <ErrorText>{churches.error.message}</ErrorText>}
      {waiting.length === 0 && (
        <p className="text-small text-text-2">No churches are waiting for review.</p>
      )}
      <ul className="flex flex-col gap-4">
        {waiting.map((church) => (
          <li key={church.id} className="flex flex-col gap-2 border-t border-line pt-3">
            <p className="text-body">
              <strong>{church.name}</strong> /c/{church.slug}
            </p>
            <dl className="grid gap-1 text-small sm:grid-cols-[10rem_1fr]">
              <dt className="text-text-2">Applied by</dt>
              <dd>
                {church.applicantName ?? "Unknown"} ({church.applicantEmail ?? "no email"}),{" "}
                {church.applicantRole ?? "role not given"}
              </dd>
              <dt className="text-text-2">Where</dt>
              <dd>{[church.city, church.country].filter(Boolean).join(", ") || "Not given"}</dd>
              <dt className="text-text-2">Website</dt>
              <dd>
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
              <p className="text-small text-text-2">&ldquo;{church.applicationNote}&rdquo;</p>
            )}
            <div className="flex gap-2">
              <Button
                size="sm"
                disabled={review.isPending}
                onClick={() => {
                  if (window.confirm(`Approve ${church.name}? Its owner is emailed.`)) {
                    review.mutate({ id: church.id, approve: true });
                  }
                }}
              >
                Approve
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={review.isPending}
                onClick={() => decline(church.id, church.name)}
              >
                Decline
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {review.isError && <ErrorText>{review.error.message}</ErrorText>}
    </Card>
  );
}
