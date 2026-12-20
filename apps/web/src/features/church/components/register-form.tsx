"use client";

import { SLUG_PATTERN } from "@emmaus/shared";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Card, Input } from "@/components/ui";
import { ErrorText } from "@/components/ui/spinner-text";
import { churchHref } from "@/lib/church-path";
import { useRegisterChurch, useSlugCheck } from "../api";
import { slugFromName } from "../slug";

function browserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

/** Register a church: a name and an address. Everything else can be set up later. */
export function RegisterForm() {
  const router = useRouter();
  const register = useRegisterChurch();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  // The address follows the name until the person edits it themselves.
  const [slugEdited, setSlugEdited] = useState(false);

  const address = slugEdited ? slug : slugFromName(name);
  const wellFormed = SLUG_PATTERN.test(address);
  const check = useSlugCheck(address, wellFormed);
  const available = wellFormed && check.data?.available === true;

  let addressHint = "Lowercase letters, numbers and hyphens.";
  if (address && !wellFormed) addressHint = "Use 3 to 40 lowercase letters, numbers and hyphens.";
  else if (check.data && !check.data.available) addressHint = check.data.reason ?? "Taken.";
  else if (available) addressHint = "This address is free.";

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!available) return;
    register.mutate(
      { name: name.trim(), slug: address, timezone: browserTimezone() },
      { onSuccess: (church) => router.push(churchHref(church.slug, "admin")) },
    );
  }

  return (
    <Card className="max-w-lg">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Input
          label="Church name"
          required
          minLength={2}
          maxLength={120}
          placeholder="Grace Chapel"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <div className="flex flex-col gap-1.5">
          <Input
            label="Church address"
            required
            maxLength={40}
            value={address}
            onChange={(event) => {
              setSlugEdited(true);
              setSlug(event.target.value.toLowerCase());
            }}
          />
          <p
            aria-live="polite"
            className={
              address && (!wellFormed || check.data?.available === false)
                ? "text-small text-error"
                : "text-small text-text-2"
            }
          >
            {address ? `/c/${address} · ` : ""}
            {addressHint}
          </p>
        </div>
        {register.isError && <ErrorText>{register.error.message}</ErrorText>}
        <Button type="submit" disabled={!available || !name.trim() || register.isPending}>
          {register.isPending ? "Registering…" : "Register church"}
        </Button>
        <p className="text-small text-text-2">
          You will be its owner. It starts on the free plan, for up to 50 members.
        </p>
      </form>
    </Card>
  );
}
