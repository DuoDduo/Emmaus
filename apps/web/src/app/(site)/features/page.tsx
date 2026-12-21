import {
  BookOpen,
  Building2,
  CalendarDays,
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
import { buttonStyles, Card } from "@/components/ui";

export const metadata: Metadata = { title: "Features" };

const FEATURES: { icon: LucideIcon; title: string; points: string[] }[] = [
  {
    icon: Video,
    title: "Live services and studies",
    points: [
      "Video, voice-only rooms and livestreams",
      "A waiting room: leaders let people in",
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
      "Sign in with an email link, no passwords",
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
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {FEATURES.map(({ icon: Icon, title, points }) => (
          <li key={title}>
            <Card className="flex h-full flex-col gap-3">
              <Icon size={22} aria-hidden className="text-action" />
              <h2 className="text-title">{title}</h2>
              <ul className="flex list-disc flex-col gap-1 pl-5 text-small text-text-2">
                {points.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
            </Card>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-3">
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
