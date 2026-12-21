"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Card, Input } from "@/components/ui";
import { safeNext } from "@/lib/church-path";
import { cn } from "@/lib/cn";
import { supabase } from "@/lib/supabase";
import { CheckEmailCard } from "./check-email-card";
import { meetsPasswordRules, PASSWORD_RULES_SUMMARY } from "../password-rules";
import { MIN_PASSWORD, PasswordInput, passwordError } from "./password-input";
import { PasswordRulesList } from "./password-rules-list";

type Status = "idle" | "sending" | "sent";
type Path = "person" | "church";

const PATHS: { value: Path; title: string; body: string }[] = [
  {
    value: "person",
    title: "Join as an individual",
    body:
      "Attend your church's Bible studies, prayer and services. " +
      "Next you search for your church by name and ask to join.",
  },
  {
    value: "church",
    title: "Register a church",
    body:
      "For pastors and church leaders. " +
      "Next you add your church's details, and Emmaus reviews it.",
  },
];

/**
 * Joining Emmaus: a name, an email and a password. Supabase may first email a link
 * to confirm the address (a project setting); the database copies the name into the
 * new profile. Joining Emmaus does not join a church: that needs an invitation, a
 * request, or registering your own church.
 *
 * Everyone has the same kind of account. Choosing "Register a church" only decides
 * where they go next: the church form at /register, where they become its owner.
 * Someone arriving from an invitation link skips the choice and goes back to accept it.
 */
export function SignUpForm() {
  const router = useRouter();
  const params = useSearchParams();
  const asked = params.get("next");
  // An individual with nowhere else to go is taken to find their church.
  const requested = safeNext(asked, "/join");
  const invited = requested.startsWith("/invite/");
  const [path, setPath] = useState<Path>(
    params.get("as") === "church" || requested.startsWith("/register") ? "church" : "person",
  );
  const church = !invited && path === "church";
  const next = church ? (requested.startsWith("/register") ? requested : "/register") : requested;
  const findsChurchNext = !church && !invited && !asked;
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string>();

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!meetsPasswordRules(password)) {
      setError(`Your password needs a little more. ${PASSWORD_RULES_SUMMARY}`);
      return;
    }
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
        Open it to confirm your email.{" "}
        {church
          ? "The link brings you back here to add your church's details."
          : invited
            ? "The link brings you back to your invitation."
            : findsChurchNext
              ? "The link brings you back here to find your church and ask to join."
              : "After that you can sign in with your email and password."}
      </CheckEmailCard>
    );
  }

  return (
    <Card className="max-w-md">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {invited ? (
          <p className="rounded-input bg-chip px-3 py-2 text-small">
            You are joining from an invitation. Use the email address it was sent to, then you go
            straight back to accept it.
          </p>
        ) : (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-small font-semibold">I want to</legend>
            {PATHS.map((option) => (
              <label
                key={option.value}
                className={cn(
                  "flex cursor-pointer gap-3 rounded-input border p-3 transition-colors",
                  path === option.value
                    ? "border-action bg-chip"
                    : "border-line hover:border-text-2",
                )}
              >
                <input
                  type="radio"
                  name="path"
                  value={option.value}
                  checked={path === option.value}
                  onChange={() => setPath(option.value)}
                  className="mt-1 accent-[var(--role-action)]"
                />
                <span className="flex flex-col gap-0.5">
                  <span className="font-semibold">{option.title}</span>
                  <span className="text-small text-text-2">{option.body}</span>
                </span>
              </label>
            ))}
          </fieldset>
        )}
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
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD}
          aria-describedby="sign-up-password-rules"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={error}
        />
        <PasswordRulesList id="sign-up-password-rules" password={password} />
        <Button type="submit" disabled={status === "sending"}>
          {status === "sending"
            ? "Please wait…"
            : church
              ? "Create account and add your church"
              : "Join Emmaus"}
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
