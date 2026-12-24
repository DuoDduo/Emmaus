import type { Metadata } from "next";
import { LegalPage, type LegalSection } from "@/components/layout/legal-page";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: "Privacy policy" };

/*
  Written to match what Emmaus actually stores and which services it uses
  (see supabase/migrations and docs/architecture.md). Have it reviewed by
  someone qualified for your country (for Nigeria, the NDPA 2023) before launch.
*/
const SECTIONS: LegalSection[] = [
  {
    id: "who",
    heading: "Who we are",
    body: [
      "Emmaus is an online home for churches: video Bible studies, voice prayer rooms, " +
        "livestreams, a shared Bible, quizzes and recordings. Each church on Emmaus manages " +
        "its own members. This policy explains what we collect and why.",
    ],
  },
  {
    id: "collect",
    heading: "What we collect",
    body: [
      "• Your account: your name and email address, which you give when you join.",
      "• Your churches: which churches you belong to and your role in each.",
      "• Church activity: sessions you join, quiz answers and scores, and reminders you set.",
      "• Messages: what you write on the contact page, with your name and email address, " +
        "so we can answer you.",
      "• Recordings: video and sound of a session, only when a leader starts recording. " +
        "Everyone in the room sees a Recording label while it runs.",
      "• Technical data needed to run the service, such as sign-in sessions kept in your " +
        "browser and server logs.",
      "We do not ask for your phone number, address, date of birth or payment card on " +
        "the free plan.",
    ],
  },
  {
    id: "use",
    heading: "How we use it",
    body: [
      "• To sign you in and show you the churches you belong to.",
      "• To run live sessions, the shared Bible, quizzes and reminders.",
      "• To let church leaders manage members, roles and recordings.",
      "• To keep Emmaus secure and fix problems.",
      "We do not sell your data, show advertising, or use your data to train AI models.",
    ],
  },
  {
    id: "see",
    heading: "Who can see your information",
    body: [
      "• Members of your church can see your name and role in that church.",
      "• Pastors, admins and the owner of your church can also see your email address and " +
        "attendance.",
      "• Leaders of your church can see who came to each session, when they joined and how " +
        "long they stayed.",
      "• If you join a session as a guest, the church's leaders see your name, email and " +
        "when you were in that session.",
      "• People in other churches cannot see anything about you, and Emmaus is built so " +
        "that one church's data stays separate from another's.",
      "• Emmaus staff can access data only when needed to run or support the service.",
    ],
  },
  {
    id: "providers",
    heading: "Services we use",
    body: [
      "Emmaus relies on these providers, who process data on our behalf:",
      "• Supabase: accounts, sign-in emails and the database.",
      "• LiveKit: live video and audio during sessions.",
      "• Cloudflare R2: storage for recordings, when a church records.",
      "• Brevo: sending emails, such as reminders and contact messages.",
      "• Paystack and Stripe: payments, when a church's owner pays for a plan. Card " +
        "details go to them, never to Emmaus.",
      "• Unsplash: photographs on the public website are loaded from Unsplash.",
      "Some of these providers store data outside Nigeria. We use them because they " +
        "offer strong security, and we only share what each service needs.",
    ],
  },
  {
    id: "keep",
    heading: "How long we keep it",
    body: [
      "We keep your account while you use Emmaus. If you leave a church, your membership " +
        "there is removed. If you ask us to delete your account, we delete your personal " +
        "data within 30 days, apart from anything the law requires us to keep.",
      "Recordings stay until the church deletes them or closes its account.",
    ],
  },
  {
    id: "rights",
    heading: "Your rights",
    body: [
      "You can ask to see the data we hold about you, correct it, download it, or delete " +
        "it. You can change your name at any time on your account page, and leave any church.",
      "To make a request, contact us. We reply within 30 days.",
    ],
  },
  {
    id: "children",
    heading: "Children",
    body: [
      "Emmaus is for adults and for young people with the permission of a parent or " +
        "guardian. Churches that include children must get that permission and follow " +
        "their own safeguarding policies.",
    ],
  },
  {
    id: "cookies",
    heading: "Cookies and local storage",
    body: [
      "Emmaus stores your sign-in session and your light or dark theme choice in your " +
        "browser. We do not use advertising or tracking cookies.",
    ],
  },
  {
    id: "changes",
    heading: "Changes and contact",
    body: [
      "If we change this policy, we will update the date at the top and tell church " +
        "owners about important changes.",
      "Questions or requests: use the contact page.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy policy"
      intro="What Emmaus collects, why, who can see it, and the choices you have."
      updated={SITE.legalUpdated}
      sections={SECTIONS}
    />
  );
}
