import { BookOpen, Calendar, Mic, Radio, Sparkles, Users, Video } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/cn";
import { buttonStyles, Card } from "@/components/ui";

const FEATURES = [
  {
    icon: Video,
    title: "Video Bible studies",
    text: "Small groups meet face to face from any phone or laptop. Nothing to install.",
  },
  {
    icon: Mic,
    title: "Voice prayer rooms",
    text: "Audio-only rooms that work on weak connections and save data.",
  },
  {
    icon: Radio,
    title: "Service livestreams",
    text: "Leaders broadcast; the congregation watches and listens.",
  },
  {
    icon: BookOpen,
    title: "A shared Bible",
    text: "When the leader turns to a passage, everyone's screen follows.",
  },
  {
    icon: Sparkles,
    title: "Live quizzes",
    text: "Questions appear for everyone at once; faster right answers score more.",
  },
  {
    icon: Calendar,
    title: "Schedule and reminders",
    text: "One calendar for studies, prayer and services, with reminders.",
  },
  {
    icon: Users,
    title: "Your people, your roles",
    text: "Invite members, choose leaders and pastors, approve join requests.",
  },
] as const;

const STEPS = [
  { title: "Register your church", text: "Choose a name and an address like /c/grace-chapel." },
  { title: "Make it yours", text: "Add your logo, colour and a welcome message." },
  { title: "Invite your people", text: "Send invitation links by email or WhatsApp." },
  { title: "Gather", text: "Plan a study or service and open the room." },
] as const;

/** The public home page of Emmaus. */
export default function LandingPage() {
  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-16 px-5 py-12 sm:px-6 sm:py-20">
      <section className="flex max-w-3xl flex-col gap-6">
        <p className="text-label font-semibold uppercase text-text-2">Emmaus · Luke 24</p>
        <h1 className="text-h1 sm:text-[3.25rem] sm:leading-tight">
          Your church, gathered online. Walk the Word together.
        </h1>
        <p className="text-title text-text-2">
          Emmaus gives every church its own place for Bible study, prayer and services: video and
          voice rooms, a shared Bible, live quizzes and recordings, under your church&apos;s own
          name.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href="/register" className={buttonStyles("primary", "lg")}>
            Register your church
          </Link>
          <Link href="/sign-in" className={buttonStyles("secondary", "lg")}>
            Sign in
          </Link>
        </div>
        <p className="text-small text-text-2">Free to start, for up to 50 members.</p>
      </section>

      <section aria-labelledby="features" className="flex flex-col gap-6">
        <h2 id="features" className="text-h2">
          Everything church life needs online
        </h2>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <li key={title}>
              <Card className="flex h-full flex-col gap-2">
                <Icon size={22} aria-hidden className="text-action" />
                <h3 className="text-title">{title}</h3>
                <p className="text-body text-text-2">{text}</p>
              </Card>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="how" className="flex flex-col gap-6">
        <h2 id="how" className="text-h2">
          How it works
        </h2>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step, index) => (
            <li key={step.title} className="flex flex-col gap-2">
              <span className="font-display text-h2 text-action">{index + 1}</span>
              <h3 className="text-title">{step.title}</h3>
              <p className="text-body text-text-2">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section
        className={cn(
          "flex flex-col items-start gap-4",
          "rounded-card border border-line bg-surface p-8",
        )}
      >
        <p className="font-display text-h2">
          &ldquo;Did not our hearts burn within us, while he talked with us by the way, and while he
          opened to us the scriptures?&rdquo;
        </p>
        <p className="text-small text-text-2">Luke 24:32 (KJV)</p>
        <Link href="/register" className={buttonStyles("primary")}>
          Start your church on Emmaus
        </Link>
      </section>
    </main>
  );
}
