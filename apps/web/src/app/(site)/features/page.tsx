import {
  BookOpen,
  Building2,
  CalendarDays,
  Check,
  Hand,
  LibraryBig,
  type LucideIcon,
  Mail,
  ShieldCheck,
  Video,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "@/components/layout/page-shell";
import { buttonStyles } from "@/components/ui";

export const metadata: Metadata = {
  title: "Features",
  description:
    "Live video Bible studies, voice prayer rooms, Sunday livestreams, a shared " +
    "Bible that follows the leader, quizzes, recordings and reminders.",
  alternates: { canonical: "features/" },
};

const FEATURES: { icon: LucideIcon; title: string; points: string[] }[] = [
  {
    icon: Video,
    title: "Live services and studies",
    points: [
      "Video, voice-only rooms and livestreams",
      "Members come straight in; leaders let guests in",
      "Leaders can mute, remove and end for everyone",
    ],
  },
  {
    icon: Hand,
    title: "Taking part",
    points: [
      "Chat that is kept with the session",
      "Raise a hand and wait your turn",
      "Live quizzes with a results board",
    ],
  },
  {
    icon: BookOpen,
    title: "The Bible together",
    points: [
      "The leader moves everyone to the passage",
      "A Bible reader with private notes and bookmarks",
      "Text from a licensed provider, never invented",
    ],
  },
  {
    icon: LibraryBig,
    title: "Media library",
    points: [
      "Record sessions straight to the library",
      "Upload sermons and videos",
      "Series, speakers, chapters, and publish when ready",
    ],
  },
  {
    icon: CalendarDays,
    title: "Schedule and events",
    points: [
      "Weekly sessions planned in one go",
      "Registration with a limit on places",
      "Email reminders in the church's time zone",
    ],
  },
  {
    icon: Building2,
    title: "Running the church",
    points: [
      "Campuses, ministries and small groups",
      "Attendance from the room, or marked by hand",
      "Roles from member to owner, and an audit log",
    ],
  },
  {
    icon: Mail,
    title: "Keeping in touch",
    points: [
      "Announcements in the app and by email",
      "Each person chooses which emails they get",
      "Invitations by link, and requests to join",
    ],
  },
  {
    icon: ShieldCheck,
    title: "Private by design",
    points: [
      "Sign in with a password or a one-time email link",
      "Each church sees only its own people and media",
      "Recordings play through links that expire",
    ],
  },
];

export default function Page() {
  return (
    <PageShell
      eyebrow="Features"
      title="Everything your church does together, online"
      intro="One place for services, Bible study, media and the people who run them."
    >
      <ul className="-mt-8 grid xl:grid-cols-2 xl:gap-x-16">
        {FEATURES.map(({ icon: Icon, title, points }) => (
          <li
            key={title}
            className="grid gap-3 border-b border-line py-6 sm:grid-cols-[14rem_minmax(0,1fr)]"
          >
            <h2 className="flex items-center gap-2.5 text-title">
              <Icon size={20} aria-hidden className="shrink-0 text-action" />
              {title}
            </h2>
            <ul className="flex flex-col gap-1.5 text-body text-text-2">
              {points.map((point) => (
                <li key={point} className="flex gap-2.5">
                  <Check size={18} aria-hidden className="mt-0.5 shrink-0 text-success" />
                  {point}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-3 pt-2">
        <Link href="/register" className={buttonStyles("primary")}>
          Register your church
        </Link>
        <Link href="/pricing" className={buttonStyles("secondary")}>
          See the plans
        </Link>
      </div>
    </PageShell>
  );
}
