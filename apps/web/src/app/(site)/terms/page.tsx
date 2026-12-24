import type { Metadata } from "next";
import { LegalPage, type LegalSection } from "@/components/layout/legal-page";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: "Terms of service" };

/* Plain-language terms. Have them reviewed by someone qualified before launch. */
const SECTIONS: LegalSection[] = [
  {
    id: "agreement",
    heading: "Using Emmaus",
    body: [
      "By joining Emmaus or registering a church, you agree to these terms. If you " +
        "register a church, you agree to them on behalf of that church.",
    ],
  },
  {
    id: "accounts",
    heading: "Your account",
    body: [
      "You sign in with a link sent to your email. Keep access to that email safe: anyone " +
        "who can open it can sign in as you. Give your real name, so your church knows who " +
        "you are.",
    ],
  },
  {
    id: "churches",
    heading: "Churches and their leaders",
    body: [
      "The person who registers a church is its owner. The owner and the admins they " +
        "choose decide who can join, who leads, and what is recorded. They are responsible " +
        "for how their church uses Emmaus, including safeguarding and getting permission " +
        "before recording anyone.",
    ],
  },
  {
    id: "acceptable-use",
    heading: "What is not allowed",
    body: [
      "• Anything illegal, hateful, threatening or sexually explicit.",
      "• Recording people without telling them, or sharing recordings outside the church " +
        "without permission.",
      "• Trying to access another church's data, or to break or overload the service.",
      "• Pretending to be someone else, or registering a church you do not represent.",
      "We may suspend an account or a church that breaks these rules.",
    ],
  },
  {
    id: "content",
    heading: "Your content",
    body: [
      "Recordings, quizzes, schedules and other content belong to the church or person " +
        "who made them. You allow Emmaus to store and show that content only so the service " +
        "works for your church.",
    ],
  },
  {
    id: "plans",
    heading: "Plans",
    body: [
      "Emmaus is free for churches of up to 200 members. Paid plans with higher limits are " +
        "on the pricing page, by the month or by the year.",
      "Plans paid with Stripe renew until the church's owner stops them under Manage > " +
        "Billing. Plans paid with Paystack last for the time paid for and do not renew by " +
        "themselves. A plan that is stopped runs until its paid-until date.",
      "When a plan ends, the free plan's limits apply. Recordings are kept for another 30 " +
        "days; after that, recordings more than 7 days old are deleted, as on the free plan.",
    ],
  },
  {
    id: "availability",
    heading: "Availability",
    body: [
      "We work to keep Emmaus running well, but we cannot promise it will always be " +
        "available or free of errors. Live video depends on each person's internet " +
        "connection.",
    ],
  },
  {
    id: "liability",
    heading: "Limits of our responsibility",
    body: [
      "Emmaus is provided as it is. As far as the law allows, we are not responsible for " +
        "indirect losses, or for what churches and members say or share on Emmaus.",
    ],
  },
  {
    id: "ending",
    heading: "Leaving Emmaus",
    body: [
      "You can leave a church or ask us to delete your account at any time. A church owner " +
        "can close their church; its data is then deleted as described in the privacy policy.",
    ],
  },
  {
    id: "changes",
    heading: "Changes and contact",
    body: [
      "If we change these terms, we will update the date at the top and tell church owners " +
        "about important changes. Questions: use the contact page.",
    ],
  },
];

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of service"
      intro="The plain-language rules for using Emmaus, for members and for churches."
      updated={SITE.legalUpdated}
      sections={SECTIONS}
    />
  );
}
