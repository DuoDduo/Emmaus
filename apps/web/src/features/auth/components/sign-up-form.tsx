"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Button, Card, Input } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { CheckEmailCard } from "./check-email-card";

type Status = "idle" | "sending" | "sent";

/**
 * Joining Emmaus: a name and an email, no password. Supabase emails a link that
 * creates the account, and the database copies the name into the new profile.
 */
export function SignUpForm() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string>();

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setStatus("sending");
    setError(undefined);

    const { error: signUpError } = await supabase.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: window.location.origin,
        shouldCreateUser: true,
        // Read by the handle_new_user trigger in supabase/migrations.
        data: { full_name: name.trim() },
      },
    });

    if (signUpError) {
      setError("We could not send the link. Check the address and try again.");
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
          label="Your name"
          autoComplete="name"
          required
          maxLength={60}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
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
          {status === "sending" ? "Sending…" : "Join Emmaus"}
        </Button>
        <p className="text-small text-text-2">
          Already a member?{" "}
          <Link href="/sign-in" className="font-semibold">
            Sign in
          </Link>
        </p>
      </form>
    </Card>
  );
}
