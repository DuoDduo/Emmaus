import { ChevronDown } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "@/components/layout/page-shell";

export const metadata: Metadata = {
  title: "FAQs",
  description:
    "How to sign in, join your church, join a session, stop emails and register " +
    "a church: answers to common Emmaus questions.",
  alternates: { canonical: "faq/" },
};

const QUESTIONS: { question: string; answer: string }[] = [
  {
    question: "How do I sign in?",
    answer:
      "Type your email and password on the sign-in page. If you joined with an email link " +
      "or forgot your password, ask for a sign-in link instead, or choose “Forgot your " +
      "password?”. Links work once and expire, so ask for a new one if it is old.",
  },
  {
    question: "The sign-in email has not arrived.",
    answer:
      "Look in your spam or promotions folder, and check the address you typed. Wait a " +
      "minute before asking again: sign-in emails are limited per hour.",
  },
  {
    question: "How do I join my church?",
    answer:
      "There are two ways in. An invitation link from your church lets you in straight " +
      "away: sign in with the email it was sent to. Or open the church's page and choose " +
      "Ask to join, if the church allows it: an admin approves the request, then the " +
      "church appears under Your churches.",
  },
  {
    question: "Why am I waiting to be let in to a session?",
    answer:
      "Church members go straight in once a leader has started the session. Guests wait until " +
      "a leader lets them in, and so does everyone in a private session, or after being " +
      "taken out. Keep the page open; it moves you in by itself.",
  },
  {
    question: "Can I listen without video?",
    answer:
      "Yes. Voice rooms are audio only, and in any room you can keep your camera off. " +
      "Recordings uploaded as audio play as audio.",
  },
  {
    question: "Who can see my Bible notes?",
    answer: "Only you. Your notes and bookmarks are private, even from your pastors and leaders.",
  },
  {
    question: "How do I stop emails?",
    answer:
      "Open the church, then Notifications, and turn off the emails you do not want. " +
      "Reminders are sent only for sessions you asked to be reminded about.",
  },
  {
    question: "How do I register a church?",
    answer:
      "Sign in, then choose Register a church. You become its owner, and a checklist walks " +
      "you through branding, inviting leaders and planning the first session.",
  },
  {
    question: "Can I hand my church to someone else?",
    answer:
      "Yes. The owner opens Manage > Settings and chooses Hand the church on. The new " +
      "owner must already be a member. You stay on as an admin.",
  },
  {
    question: "How do I delete my account?",
    answer:
      "Open Account and choose Ask to delete my account. If you own a church, hand it on or " +
      "close it first. You can take the request back until it has been carried out.",
  },
];

export default function Page() {
  return (
    <PageShell
      eyebrow="Help"
      title="Questions and help"
      intro="Short answers to what people ask most."
    >
      <div className="-mt-4 flex max-w-3xl flex-col">
        {QUESTIONS.map(({ question, answer }) => (
          <details key={question} className="group border-b border-line">
            <summary
              className={
                "flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 " +
                "py-3 text-body font-semibold hover:text-link [&::-webkit-details-marker]:hidden"
              }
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
      </div>
      <p className="text-body">
        Still stuck? If you have an Emmaus account,{" "}
        <Link href="/support">ask the Emmaus team</Link> and follow the answer in the app.
        Otherwise, <Link href="/contact">write to us</Link>.
      </p>
    </PageShell>
  );
}
