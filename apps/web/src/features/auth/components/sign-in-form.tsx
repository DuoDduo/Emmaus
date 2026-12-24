"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Card, Input } from "@/components/ui";
import { safeNext } from "@/lib/church-path";
import { supabase } from "@/lib/supabase";
import { CheckEmailCard } from "./check-email-card";
import { PasswordInput, passwordError } from "./password-input";

type Method = "password" | "link";
type Status = "idle" | "sending" | "sent" | "reset-sent";

const TEXT_BUTTON =
  "min-h-6 self-start text-small font-semibold text-action underline-offset-4 hover:underline";

/**
 * Sign-in for people who already joined: email and password, or a one-time link by
 * email (for people who never set a password, or prefer it). Both bring them back to
 * `?next=` (or their churches). New people are sent to /sign-up.
 */
export function SignInForm() {
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const [method, setMethod] = useState<Method>("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string>();

  async function sendLink() {
    const { error: linkError } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${window.location.origin}${next}`, shouldCreateUser: false },
    });
    if (!linkError) {
      setStatus("sent");
      return;
    }
    const notMember = /signups not allowed|not found/i.test(linkError.message);
    setError(
      notMember
        ? "We could not find an account with that email. Join Emmaus first."
        : "We could not send the link. Check the address and try again.",
    );
    setStatus("idle");
  }

  async function signInWithPassword() {
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
    if (signInError) {
      setError(passwordError(signInError.message));
      setStatus("idle");
      return;
    }
    router.replace(next);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setStatus("sending");
    setError(undefined);
    await (method === "password" ? signInWithPassword() : sendLink());
  }

  async function handleForgot() {
    if (!email) {
      setError("Type your email above first, then choose “Forgot your password?”.");
      return;
    }
    setStatus("sending");
    setError(undefined);
    const redirectTo = `${window.location.origin}/reset-password?next=${encodeURIComponent(next)}`;
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
    if (resetError) {
      setError(passwordError(resetError.message));
      setStatus("idle");
      return;
    }
    setStatus("reset-sent");
  }

  function switchMethod() {
    setMethod(method === "password" ? "link" : "password");
    setError(undefined);
  }

  if (status === "sent") return <CheckEmailCard email={email} />;
  if (status === "reset-sent") {
    return (
      <CheckEmailCard email={email}>
        Open it to choose a new password. The link works once and expires.
      </CheckEmailCard>
    );
  }

  const sending = status === "sending";
  const submitLabel = method === "password" ? "Sign in" : "Email me a sign-in link";
  return (
    <Card className="max-w-md">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Input
          label="Email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={method === "link" ? error : undefined}
        />
        {method === "password" && (
          <>
            <PasswordInput
              label="Password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              error={error}
            />
            <button
              type="button"
              onClick={handleForgot}
              disabled={sending}
              className={TEXT_BUTTON}
            >
              Forgot your password?
            </button>
          </>
        )}
        <Button type="submit" disabled={sending}>
          {sending ? "Please wait…" : submitLabel}
        </Button>
        <button type="button" onClick={switchMethod} className={TEXT_BUTTON}>
          {method === "password"
            ? "No password yet? Email me a sign-in link instead"
            : "Sign in with a password instead"}
        </button>
        <p className="border-t border-line pt-4 text-small text-text-2">
          New here?{" "}
          <Link href={`/sign-up?next=${encodeURIComponent(next)}`} className="font-semibold">
            Join Emmaus
          </Link>
        </p>
      </form>
    </Card>
  );
}
