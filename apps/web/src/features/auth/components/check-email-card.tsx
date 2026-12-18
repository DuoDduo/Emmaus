import { Card } from "@/components/ui";

/** Shown after a sign-in or join link has been emailed. */
export function CheckEmailCard({ email }: { email: string }) {
  return (
    <Card role="status" className="max-w-md">
      <p className="font-display text-title">Check your email</p>
      <p className="mt-1 text-body text-text-2">
        We sent a link to <strong className="text-text">{email}</strong>. Open it on this
        device to continue.
      </p>
    </Card>
  );
}
