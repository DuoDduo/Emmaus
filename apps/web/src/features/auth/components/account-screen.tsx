"use client";

import { LogOut } from "lucide-react";
import Link from "next/link";
import { CHURCH_ROW } from "@/features/church/components/church-row";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Badge, Button, Card, CardEyebrow, Input } from "@/components/ui";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import { ChurchMark } from "@/features/church/components/church-mark";
import { churchHref } from "@/lib/church-path";
import { useMe, useUpdateMe } from "../api";
import { ROLE_LABELS } from "../role-labels";
import { useAuth } from "../use-auth";
import { DeleteAccount } from "./delete-account";
import { SetPasswordForm } from "./set-password-form";

/** The person's own page: name, churches and signing out. */
export function AccountScreen() {
  const router = useRouter();
  const { signOut } = useAuth();
  const { data: me, isPending, isError, error } = useMe();
  const update = useUpdateMe();
  // Undefined until the person starts typing, so the saved name shows first.
  const [name, setName] = useState<string>();

  if (isPending) return <LoadingText />;
  if (isError) return <ErrorText>{error.message}</ErrorText>;

  const value = name ?? me.displayName;

  function handleSave(event: FormEvent) {
    event.preventDefault();
    update.mutate({ displayName: value.trim() }, { onSuccess: () => setName(undefined) });
  }

  async function handleSignOut(everywhere: boolean) {
    await signOut(everywhere);
    router.replace("/sign-in");
  }

  return (
    <div className="flex flex-col gap-8">
      {me.isPlatformAdmin && (
        <Link href="/platform" className="self-start text-small font-semibold">
          Open the staff console
        </Link>
      )}
      {/* Who you are on the left; where you belong on the right. */}
      <div className="grid items-start gap-8 lg:grid-cols-2">
        <div className="flex flex-col gap-6">
          <Card className="flex flex-col gap-4">
            <CardEyebrow>Your details</CardEyebrow>
            <p className="text-small text-text-2">Signed in as {me.email}</p>
            <form onSubmit={handleSave} className="flex flex-col gap-3">
              <Input
                label="Your name"
                required
                maxLength={60}
                value={value}
                onChange={(event) => setName(event.target.value)}
                error={update.isError ? update.error.message : undefined}
              />
              <Button
                type="submit"
                variant="secondary"
                disabled={update.isPending || value.trim() === me.displayName}
              >
                Save name
              </Button>
            </form>
            {update.isSuccess && name === undefined && (
              <p role="status" className="text-small text-success">
                Saved.
              </p>
            )}
          </Card>

          <Card className="flex flex-col gap-4">
            <CardEyebrow>Password</CardEyebrow>
            <p className="text-small text-text-2">
              Set or change the password you sign in with. If you joined with an email link, this
              adds a password; sign-in links keep working too.
            </p>
            <SetPasswordForm />
          </Card>
        </div>

        <section className="flex flex-col gap-3">
          <h2 className="text-title">Your churches</h2>
          {me.churches.length === 0 && (
            <p className="text-body text-text-2">You have not joined a church yet.</p>
          )}
          <ul className="flex flex-col gap-2">
            {me.churches.map((church) => (
              <li key={church.id}>
                <Link href={churchHref(church.slug)} className={CHURCH_ROW}>
                  <ChurchMark
                    name={church.name}
                    logoUrl={church.logoUrl}
                    brandColor={church.brandColor}
                  />
                  <span className="flex-1 font-semibold">{church.name}</span>
                  <Badge>
                    {church.status === "pending" ? "Waiting" : ROLE_LABELS[church.role]}
                  </Badge>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="max-w-xl">
        <DeleteAccount />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => handleSignOut(false)}>
          <LogOut size={16} aria-hidden /> Sign out
        </Button>
        <Button variant="ghost" onClick={() => handleSignOut(true)}>
          Sign out on all devices
        </Button>
      </div>
    </div>
  );
}
