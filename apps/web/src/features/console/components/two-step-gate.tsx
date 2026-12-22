"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button, Card, CardEyebrow, Input, LoadingText, Notice } from "@/components/ui";
import { ErrorText } from "@/components/ui/spinner-text";
import { supabase } from "@/lib/supabase";
import { useRefreshConsole } from "../api";

type Step =
  | { kind: "loading" }
  | { kind: "setup"; factorId: string; qrCode: string; secret: string }
  | { kind: "verify"; factorId: string }
  | { kind: "failed"; message: string };

/**
 * Staff sign in with their password and then a six-digit code from an authenticator app
 * (Google Authenticator, Microsoft Authenticator, 1Password and the like). The first time,
 * this shows a QR code to scan; after that it only asks for the code. It uses Supabase
 * Auth's built-in two-step sign-in, and the API refuses staff tools until it is done.
 */
export function TwoStepGate() {
  const refresh = useRefreshConsole();
  const [step, setStep] = useState<Step>({ kind: "loading" });
  const [code, setCode] = useState("");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string>();
  const started = useRef(false);

  useEffect(() => {
    // Strict mode runs effects twice in development; one set-up is enough.
    if (started.current) return;
    started.current = true;
    void prepare().then(setStep);
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (step.kind !== "setup" && step.kind !== "verify") return;
    setChecking(true);
    setError(undefined);
    const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({
      factorId: step.factorId,
      code: code.replace(/\s/g, ""),
    });
    setChecking(false);
    if (verifyError) {
      setError(
        "That code did not work. Use the newest code in the app, and check the time on your " +
          "phone is set automatically.",
      );
      setCode("");
      return;
    }
    // The sign-in now counts as two-step, so the console can load.
    await refresh();
  }

  if (step.kind === "loading") return <LoadingText>Getting two-step sign-in ready…</LoadingText>;
  if (step.kind === "failed") {
    return (
      <Notice tone="error" title="Two-step sign-in could not start">
        {step.message} Sign out and in again, or ask an Emmaus owner for help.
      </Notice>
    );
  }

  return (
    <Card className="flex max-w-xl flex-col gap-5">
      <div className="flex flex-col gap-1">
        <CardEyebrow>Staff console</CardEyebrow>
        <h1 className="font-display text-title">
          {step.kind === "setup" ? "Set up two-step sign-in" : "Enter your two-step code"}
        </h1>
        <p className="text-body text-text-2">
          {step.kind === "setup"
            ? "Every member of Emmaus staff uses an authenticator app on their phone, because " +
              "staff can see every church's information. You only set it up once."
            : "Open the authenticator app on your phone and type the six-digit code for Emmaus."}
        </p>
      </div>

      {step.kind === "setup" && (
        <ol className="flex flex-col gap-4 text-body">
          <li className="flex flex-col gap-1">
            <span className="font-semibold">1. Get an authenticator app</span>
            <span className="text-small text-text-2">
              Google Authenticator, Microsoft Authenticator or 1Password all work. Install one from
              your phone&apos;s app store if you don&apos;t have one.
            </span>
          </li>
          <li className="flex flex-col gap-2">
            <span className="font-semibold">2. Scan this code with the app</span>
            <img
              src={step.qrCode}
              alt="QR code to add Emmaus to your authenticator app"
              width={180}
              height={180}
              className="rounded-input border border-line bg-white p-2"
            />
            <span className="text-small text-text-2">
              Can&apos;t scan it? Choose to enter a key in the app and type{" "}
              <code className="break-all rounded bg-chip px-1 font-mono">{step.secret}</code>
            </span>
          </li>
          <li className="font-semibold">3. Type the six-digit code the app shows</li>
        </ol>
      )}

      <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
        <Input
          label="Six-digit code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9 ]{6,7}"
          maxLength={7}
          required
          autoFocus
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className="w-40 tracking-widest"
        />
        <Button type="submit" disabled={checking || code.replace(/\s/g, "").length !== 6}>
          {checking ? "Checking…" : step.kind === "setup" ? "Turn it on" : "Continue"}
        </Button>
      </form>
      {error && <ErrorText>{error}</ErrorText>}
      {step.kind === "verify" && (
        <p className="text-small text-text-2">
          Lost or changed your phone? Ask an Emmaus owner to reset your two-step sign-in.
        </p>
      )}
    </Card>
  );
}

/** Finds their authenticator app, or starts adding one. */
async function prepare(): Promise<Step> {
  const listed = await supabase.auth.mfa.listFactors();
  if (listed.error) return { kind: "failed", message: listed.error.message };
  const verified = listed.data.totp[0];
  if (verified) return { kind: "verify", factorId: verified.id };

  // A set-up that was started and never finished: clear it and start again.
  for (const factor of listed.data.all) {
    if (factor.factor_type === "totp" && factor.status !== "verified") {
      await supabase.auth.mfa.unenroll({ factorId: factor.id });
    }
  }
  const enrolled = await supabase.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: "Emmaus staff",
    issuer: "Emmaus",
  });
  if (enrolled.error) return { kind: "failed", message: enrolled.error.message };
  return {
    kind: "setup",
    factorId: enrolled.data.id,
    qrCode: enrolled.data.totp.qr_code,
    secret: enrolled.data.totp.secret,
  };
}
