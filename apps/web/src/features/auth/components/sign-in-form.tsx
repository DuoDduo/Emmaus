"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Button, Card, Input } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { CheckEmailCard } from "./check-email-card";

type Status = "idle" | "sending" | "sent";

/**
 * Passwordless sign-in for existing members: they type their email and get a
 * link. New people are sent to /sign-up instead, so every account has a name.
 */
export function SignInForm() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string>();

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setStatus("sending");
    setError(undefined);

    const { error: signInError } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: window.location.origin, shouldCreateUser: false },
    });

    if (signInError) {
      const notMember = /signups not allowed|not found/i.test(signInError.message);
      setError(
        notMember
          ? "We could not find a member with that email. Join Emmaus first."
          : "We could not send the link. Check the address and try again.",
      );
      setStatus("idle");
      return;
    }
    setStatus("sent");
  }

  if (status === "sent") return <CheckEmailCard email={email} />;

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
          error={error}
        />
        <Button type="submit" disabled={status === "sending"}>
          {status === "sending" ? "Sending…" : "Email me a sign-in link"}
        </Button>
        <p className="text-small text-text-2">
          New here?{" "}
          <Link href="/sign-up" className="font-semibold">
            Join Emmaus
          </Link>
        </p>
      </form>
    </Card>
  );
}
