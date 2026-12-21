"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { MIN_PASSWORD, PasswordInput, passwordError } from "./password-input";

/**
 * Choose a new password for the signed-in account: after a reset link, or from the
 * account page (people who joined with an email link can add one here).
 */
export function SetPasswordForm({
  submitLabel = "Save password",
  onDone,
}: {
  submitLabel?: string;
  onDone?: () => void;
}) {
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(undefined);
    setSaved(false);
    if (password !== again) {
      setError("The two passwords do not match.");
      return;
    }
    setSaving(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setSaving(false);
    if (updateError) {
      setError(passwordError(updateError.message));
      return;
    }
    setPassword("");
    setAgain("");
    setSaved(true);
    onDone?.();
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <PasswordInput
        label="New password"
        hint={`At least ${MIN_PASSWORD} characters.`}
        autoComplete="new-password"
        required
        minLength={MIN_PASSWORD}
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
      <PasswordInput
        label="Type it again"
        autoComplete="new-password"
        required
        minLength={MIN_PASSWORD}
        value={again}
        onChange={(event) => setAgain(event.target.value)}
        error={error}
      />
      <Button type="submit" variant="secondary" disabled={saving}>
        {saving ? "Saving…" : submitLabel}
      </Button>
      {saved && (
        <p role="status" className="text-small text-success">
          Password saved. Next time you can sign in with your email and this password.
        </p>
      )}
    </form>
  );
}
