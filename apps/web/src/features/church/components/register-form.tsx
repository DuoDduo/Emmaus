"use client";

import { SLUG_PATTERN } from "@emmaus/shared";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Card, CardEyebrow, Input, Textarea } from "@/components/ui";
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
  const [city, setCity] = useState("");
  const [role, setRole] = useState("");
  const [website, setWebsite] = useState("");
  const [note, setNote] = useState("");
  const [sent, setSent] = useState<string | null>(null);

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
    const site = website.trim();
    register.mutate(
      {
        name: name.trim(),
        slug: address,
        timezone: browserTimezone(),
        city: city.trim(),
        applicantRole: role.trim(),
        websiteUrl: site ? (site.startsWith("https://") ? site : `https://${site}`) : undefined,
        applicationNote: note.trim() || undefined,
      },
      {
        onSuccess: (church) => {
          // Staff's own churches open at once; everyone else waits for review.
          if (church.status === "active") router.push(churchHref(church.slug, "admin"));
          else setSent(church.name);
        },
      },
    );
  }

  if (sent) {
    return (
      <Card className="flex max-w-lg flex-col gap-3">
        <CardEyebrow>Application sent</CardEyebrow>
        <p className="text-body">
          Thank you. We will look at {sent} and email you, usually within two working days.
        </p>
        <p className="text-small text-text-2">
          You can see where it stands under Your churches. Once it is approved, you can set it up
          and invite your leaders.
        </p>
      </Card>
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
        <Input
          label="Town or city"
          required
          minLength={2}
          maxLength={120}
          value={city}
          onChange={(event) => setCity(event.target.value)}
        />
        <Input
          label="Your role at the church"
          required
          minLength={2}
          maxLength={80}
          placeholder="Senior pastor"
          value={role}
          onChange={(event) => setRole(event.target.value)}
        />
        <Input
          label="Church website (optional)"
          maxLength={480}
          placeholder="https://"
          value={website}
          onChange={(event) => setWebsite(event.target.value)}
        />
        <Textarea
          label="Anything we should know? (optional)"
          maxLength={1000}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
        {register.isError && <ErrorText>{register.error.message}</ErrorText>}
        <Button
          type="submit"
          disabled={
            !available ||
            !name.trim() ||
            city.trim().length < 2 ||
            role.trim().length < 2 ||
            register.isPending
          }
        >
          {register.isPending ? "Sending…" : "Send application"}
        </Button>
        <p className="text-small text-text-2">
          Emmaus checks each church before it opens. You will be its owner, on the free plan for up
          to 50 members.
        </p>
      </form>
    </Card>
  );
}
