import { Clock, Mail, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { GUTTER } from "@/components/layout/gutter";
import { Eyebrow } from "@/components/ui/eyebrow";
import { ContactForm } from "@/features/marketing/components/contact-form";
import { cn } from "@/lib/cn";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Contact",
  description: "How to reach the Emmaus team.",
  alternates: { canonical: "contact/" },
};

const POINTS = [
  {
    icon: Mail,
    title: "Write to us",
    text: "For churches thinking of joining, members who need help, and privacy requests.",
  },
  { icon: Clock, title: "When we reply", text: "Usually within two working days." },
  {
    icon: ShieldCheck,
    title: "Privacy requests",
    text: "To see, correct or delete your data, choose Privacy request.",
  },
];

export default function ContactPage() {
  return (
    <main className={cn("grid w-full gap-12 py-12 sm:py-20 lg:grid-cols-[1fr_1.2fr]", GUTTER)}>
      <div className="flex flex-col gap-6">
        <Eyebrow>Contact</Eyebrow>
        <h1 className="text-h1 xl:text-[3rem] xl:leading-tight">We would love to hear from you</h1>
        <p className="max-w-md text-title font-normal text-text-2">
          Questions about Emmaus, help for your church, or something you would like us to build.
        </p>
        <ul className="flex flex-col gap-5">
          {POINTS.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex gap-4">
              <span
                className={cn(
                  "grid size-10 shrink-0 place-items-center rounded-full",
                  "bg-chip text-action",
                )}
              >
                <Icon size={18} aria-hidden />
              </span>
              <span className="flex flex-col">
                <span className="font-semibold">{title}</span>
                <span className="text-small text-text-2">{text}</span>
              </span>
            </li>
          ))}
        </ul>
        {SITE.contactEmail && (
          <p className="text-body">
            Or email us directly: <a href={`mailto:${SITE.contactEmail}`}>{SITE.contactEmail}</a>
          </p>
        )}
        <p className="text-small text-text-2">
          See our <Link href="/privacy">privacy policy</Link> and{" "}
          <Link href="/terms">terms of service</Link>.
        </p>
      </div>
      <ContactForm />
    </main>
  );
}
