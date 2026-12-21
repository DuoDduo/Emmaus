"use client";

import { SLUG_PATTERN } from "@emmaus/shared";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Button, buttonStyles, Card, Input, Notice, Textarea } from "@/components/ui";
import { ErrorText } from "@/components/ui/spinner-text";
import { churchHref } from "@/lib/church-path";
import { useRegisterChurch, useSlugCheck } from "../api";
import { slugFromName } from "../slug";
import { PlanPicker } from "./plan-picker";

const STEP = "text-label font-semibold uppercase text-text-2";
const GROUP = "flex flex-col gap-4 border-t border-line pt-5 first:border-0 first:pt-0";
const GROUP_TITLE = "mb-1 text-small font-semibold";
/** The same check the API makes: digits, spaces, brackets, dashes and a leading +. */
const PHONE = /^\+?[0-9 ()-]{5,40}$/;

function browserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

/**
 * Apply for a church: choose a plan, then the church's details. Everything here becomes
 * the church's profile, which admins can change later under Manage > Settings.
 */
export function RegisterForm() {
  const router = useRouter();
  // The plan chosen on the pricing page, e.g. /register?plan=growth.
  const initialPlan = useSearchParams().get("plan");
  const register = useRegisterChurch();
  const [plan, setPlan] = useState<{ id: string; name: string }>({
    id: initialPlan || "free",
    name: "",
  });
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  // The address follows the name until the person edits it themselves.
  const [slugEdited, setSlugEdited] = useState(false);
  const [city, setCity] = useState("");
  const [role, setRole] = useState("");
  const [website, setWebsite] = useState("");
  const [note, setNote] = useState("");
  const [about, setAbout] = useState("");
  const [denomination, setDenomination] = useState("");
  const [street, setStreet] = useState("");
  const [country, setCountry] = useState("");
  const [phone, setPhone] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [sent, setSent] = useState<string | null>(null);

  const address = slugEdited ? slug : slugFromName(name);
  const wellFormed = SLUG_PATTERN.test(address);
  const check = useSlugCheck(address, wellFormed);
  const available = wellFormed && check.data?.available === true;

  let addressHint = "Lowercase letters, numbers and hyphens.";
  if (address && !wellFormed) addressHint = "Use 3 to 40 lowercase letters, numbers and hyphens.";
  else if (check.data && !check.data.available) addressHint = check.data.reason ?? "Taken.";
  else if (available) addressHint = "This address is free.";

  const phoneProblem =
    phone.trim() && !PHONE.test(phone.trim()) ? "Use digits, spaces and a leading +" : undefined;
  const countryProblem =
    country && !/^[A-Za-z]{2}$/.test(country) ? "Use a two-letter code, e.g. NG or GB" : undefined;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!available || phoneProblem || countryProblem) return;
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
        description: about.trim() || undefined,
        denomination: denomination.trim() || undefined,
        address: street.trim() || undefined,
        country: country ? country.toUpperCase() : undefined,
        phone: phone.trim() || undefined,
        contactEmail: contactEmail.trim() || undefined,
        planId: plan.id,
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
      <Notice
        tone="success"
        title="Application sent"
        className="max-w-xl"
        action={
          <Link href="/churches" className={buttonStyles("secondary", "sm")}>
            Your churches
          </Link>
        }
      >
        <div className="flex flex-col gap-2">
          <p>Thank you. We will look at {sent} and email you, usually within two working days.</p>
          <p className="text-text-2">
            You can see where it stands under Your churches. Once it is approved, you can set it up
            and invite your leaders.
          </p>
          {plan.id !== "free" && (
            <p className="text-text-2">
              You chose {plan.name || "a paid plan"}. Your church starts on Free; upgrade from
              Manage &gt; Billing once it is approved.
            </p>
          )}
        </div>
      </Notice>
    );
  }

  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-col gap-2">
        <p className={STEP}>Step 1 of 2</p>
        <PlanPicker value={plan.id} onChange={setPlan} />
      </section>
      <section className="flex max-w-xl flex-col gap-3">
        <p className={STEP}>Step 2 of 2</p>
        <h2 className="font-display text-title">Tell us about your church</h2>
        <Card>
          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            <fieldset className={GROUP}>
              <legend className={GROUP_TITLE}>The church</legend>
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
                label="Denomination or network (optional)"
                maxLength={80}
                placeholder="Anglican, Baptist, independent…"
                value={denomination}
                onChange={(event) => setDenomination(event.target.value)}
              />
              <Textarea
                label="About the church (optional)"
                hint="A few words your members will see on the church's home page."
                maxLength={2000}
                value={about}
                onChange={(event) => setAbout(event.target.value)}
              />
            </fieldset>
            <fieldset className={GROUP}>
              <legend className={GROUP_TITLE}>Where it meets</legend>
              <Input
                label="Street address (optional)"
                autoComplete="street-address"
                maxLength={240}
                value={street}
                onChange={(event) => setStreet(event.target.value)}
              />
              <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
                <Input
                  label="Town or city"
                  required
                  minLength={2}
                  maxLength={120}
                  value={city}
                  onChange={(event) => setCity(event.target.value)}
                />
                <Input
                  label="Country code"
                  maxLength={2}
                  placeholder="NG"
                  value={country}
                  error={countryProblem}
                  onChange={(event) => setCountry(event.target.value)}
                />
              </div>
            </fieldset>
            <fieldset className={GROUP}>
              <legend className={GROUP_TITLE}>How people reach it</legend>
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Phone (optional)"
                  type="tel"
                  autoComplete="tel"
                  maxLength={40}
                  value={phone}
                  error={phoneProblem}
                  onChange={(event) => setPhone(event.target.value)}
                />
                <Input
                  label="Church email (optional)"
                  type="email"
                  maxLength={254}
                  placeholder="office@yourchurch.org"
                  value={contactEmail}
                  onChange={(event) => setContactEmail(event.target.value)}
                />
              </div>
              <Input
                label="Church website (optional)"
                maxLength={480}
                placeholder="https://"
                value={website}
                onChange={(event) => setWebsite(event.target.value)}
              />
            </fieldset>
            <fieldset className={GROUP}>
              <legend className={GROUP_TITLE}>About you</legend>
              <Input
                label="Your role at the church"
                required
                minLength={2}
                maxLength={80}
                placeholder="Senior pastor"
                value={role}
                onChange={(event) => setRole(event.target.value)}
              />
              <Textarea
                label="Anything Emmaus should know? (optional)"
                hint="Only Emmaus staff see this, while they review the church."
                maxLength={1000}
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            </fieldset>
            {register.isError && <ErrorText>{register.error.message}</ErrorText>}
            <Button
              type="submit"
              disabled={
                !available ||
                !name.trim() ||
                city.trim().length < 2 ||
                role.trim().length < 2 ||
                Boolean(phoneProblem || countryProblem) ||
                register.isPending
              }
            >
              {register.isPending ? "Sending…" : "Send application"}
            </Button>
            <p className="text-small text-text-2">
              Emmaus checks each church before it opens. You will be its owner. Every church starts
              on Free
              {plan.id !== "free" && plan.name
                ? ` and can upgrade to ${plan.name} from Billing`
                : ""}
              .
            </p>
          </form>
        </Card>
      </section>
    </div>
  );
}
