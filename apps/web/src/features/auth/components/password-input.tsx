"use client";

import { useState } from "react";
import { Input, type InputProps } from "@/components/ui";

export const MIN_PASSWORD = 8;

/** A password field with a "Show password" switch, so people can check what they typed. */
export function PasswordInput(props: Omit<InputProps, "type">) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="flex flex-col gap-1.5">
      <Input {...props} type={visible ? "text" : "password"} />
      <label className="flex items-center gap-2 self-start text-small text-text-2">
        <input
          type="checkbox"
          className="size-4 accent-action"
          checked={visible}
          onChange={(event) => setVisible(event.target.checked)}
        />
        Show password
      </label>
    </div>
  );
}

/** Supabase's error messages, in plain language. */
export function passwordError(message: string): string {
  if (/invalid login credentials/i.test(message)) {
    return "That email and password do not match. Try again, or get a sign-in link instead.";
  }
  if (/email not confirmed/i.test(message)) {
    return "Confirm your email first: open the link we sent when you joined.";
  }
  if (/already registered|already been registered|already exists/i.test(message)) {
    return "There is already an account with this email. Sign in instead.";
  }
  if (/password should be|weak password|at least/i.test(message)) {
    return `Choose a stronger password: at least ${MIN_PASSWORD} characters.`;
  }
  if (/same password|different from the old/i.test(message)) {
    return "Choose a password different from your current one.";
  }
  if (/rate limit|too many/i.test(message)) {
    return "Too many tries. Wait a minute, then try again.";
  }
  return message;
}
