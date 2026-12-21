"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Card, Input } from "@/components/ui";
import { safeNext } from "@/lib/church-path";
import { supabase } from "@/lib/supabase";
import { CheckEmailCard } from "./check-email-card";
import { MIN_PASSWORD, PasswordInput, passwordError } from "./password-input";

type Status = "idle" | "sending" | "sent";

/**
 * Joining Emmaus: a name, an email and a password. Supabase may first email a link
 * to confirm the address (a project setting); the database copies the name into the
 * new profile. Joining Emmaus does not join a church: that needs an invitation, a
 * request, or registering your own church.
 */
export function SignUpForm() {
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string>();

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setStatus("sending");
    setError(undefined);

    const { data, error: signUpError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}${next}`,
        // Read by the handle_new_user trigger in supabase/migrations.
        data: { full_name: name.trim() },
      },
    });

    if (signUpError) {
      setError(passwordError(signUpError.message));
      setStatus("idle");
      return;
    }
    // With email confirmation turned off, the person is signed in straight away.
    if (data.session) {
      router.replace(next);
      return;
    }
    setStatus("sent");
  }

  if (status === "sent") {
    return (
      <CheckEmailCard email={email}>
        Open it to confirm your email. After that you can sign in with your email and password.
      </CheckEmailCard>
    );
  }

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
        />
        <PasswordInput
          label="Choose a password"
          hint={`At least ${MIN_PASSWORD} characters.`}
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={error}
        />
        <Button type="submit" disabled={status === "sending"}>
          {status === "sending" ? "Please wait…" : "Join Emmaus"}
        </Button>
        <p className="border-t border-line pt-4 text-small text-text-2">
          Already joined?{" "}
          <Link href={`/sign-in?next=${encodeURIComponent(next)}`} className="font-semibold">
            Sign in
          </Link>
        </p>
      </form>
    </Card>
  );
}
