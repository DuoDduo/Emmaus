import { ChevronDown } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "@/components/layout/page-shell";
import { buttonStyles } from "@/components/ui";
import { PricingTable } from "@/features/marketing/components/pricing-table";
import { cn } from "@/lib/cn";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "Emmaus plans for churches of every size, by the month or by the year. Register your " +
    "church free, and upgrade when you need more.",
  alternates: { canonical: "pricing/" },
};

const QUESTIONS: { question: string; answer: string }[] = [
  {
    question: "When do I pay?",
    answer:
      "Not when you register. Every church starts on Free once it is approved. The owner " +
      "upgrades from Manage > Billing whenever the church is ready.",
  },
  {
    question: "How can I pay?",
    answer:
      "With Paystack or Stripe, on their own secure payment page. Emmaus never sees or keeps " +
      "your card number.",
  },
  {
    question: "Will I be charged again automatically?",
    answer:
      "With Paystack, no: a payment buys one month or one year, and we email the owner before " +
      "it ends. With Stripe, yes: the plan renews each month or year until the owner stops it " +
      "under Manage > Billing.",
  },
  {
    question: "Can I cancel?",
    answer:
      "Yes, at any time. You keep the plan until the date you have paid for, then the church " +
      "moves to Free.",
  },
  {
    question: "What happens if a payment is missed?",
    answer:
      "The plan carries on for three more days, then Free's limits apply. Nobody is removed. " +
      "Recordings are kept for another 30 days, so there is time to renew or download them; " +
      "after that, Free keeps recordings for 7 days only.",
  },
  {
    question: "How much recording space do we need?",
    answer:
      "A church that records two hours of video a week uses about 5 GB a month, so Growth " +
      "holds about five months of it. Leaders can delete old recordings to make room. When " +
      "the space is full, new recordings wait until there is room; live sessions carry on.",
  },
  {
    question: "Can I change plan later?",
    answer:
      "Yes. The new plan starts the day you pay and replaces the old one, so time left on the " +
      "old plan is not carried over. Renewing the same plan early with Paystack adds to the " +
      "time you have.",
  },
];

export default function Page() {
  return (
    <PageShell
      eyebrow="Pricing"
      title="Start free, grow when you are ready"
      intro="One price for the whole church. Members never pay to join."
    >
      <PricingTable />

      <section className="mt-8 flex max-w-3xl flex-col gap-2">
        <h2 className="text-h2">Questions about paying</h2>
        {QUESTIONS.map(({ question, answer }) => (
          <details key={question} className="group border-b border-line">
            <summary
              className={cn(
                "flex min-h-14 cursor-pointer list-none items-center justify-between gap-4",
                "py-3 text-body font-semibold hover:text-link",
                "[&::-webkit-details-marker]:hidden",
              )}
            >
              {question}
              <ChevronDown
                size={20}
                aria-hidden
                className="shrink-0 text-text-2 transition-transform group-open:rotate-180"
              />
            </summary>
            <p className="pb-5 pr-10 text-body text-text-2">{answer}</p>
          </details>
        ))}
      </section>

      <section
        className={cn(
          "mt-8 flex flex-wrap items-center justify-between gap-4 rounded-card",
          "border border-line bg-panel p-6",
        )}
      >
        <div className="flex flex-col gap-1">
          <h2 className="text-title">Several churches, or something particular?</h2>
          <p className="text-body text-text-2">Tell us what you need and we will reply.</p>
        </div>
        <Link href="/contact?topic=plans" className={buttonStyles("primary")}>
          Contact us
        </Link>
      </section>
    </PageShell>
  );
}
