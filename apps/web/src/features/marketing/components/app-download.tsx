import { Download } from "lucide-react";
import { GUTTER } from "@/components/layout/gutter";
import { Reveal } from "@/components/motion/reveal";
import { cn } from "@/lib/cn";
import { ANDROID_APP, publicFile } from "@/lib/site";
import { AppSplash } from "./app-splash";
import { SECTION } from "./styles";

const STEPS = [
  "Tap Download on your Android phone and open the file.",
  "If your phone asks, allow your browser to install apps. This is normal for an app that " +
    "is not in the Play Store yet.",
  "Open Emmaus and sign in with the same email you use here.",
];

const LIME_BUTTON =
  "inline-flex h-12 items-center gap-2 self-start rounded-pill bg-brand-lime px-6 " +
  "font-semibold text-brand-night no-underline hover:opacity-90";

/** The Android app: a dark band with the download button and how to install it. */
export function AppDownload() {
  return (
    <section id="app" className={cn(SECTION, "scroll-mt-16")}>
      <div className={cn("w-full py-24", GUTTER)}>
        <Reveal>
          <div
            className={cn(
              "grid items-center overflow-hidden rounded-card bg-brand-forest",
              "text-brand-paper md:grid-cols-[1.2fr_1fr]",
            )}
          >
            <div className="flex flex-col gap-6 px-6 py-10 lg:px-12 lg:py-14">
              <p className="text-label font-semibold uppercase text-brand-lime">
                Emmaus for Android
              </p>
              <h2 className="font-display text-[2.25rem] font-semibold leading-tight lg:text-[3rem]">
                Want to experience Emmaus on mobile?
              </h2>
              <p className="max-w-xl text-body text-brand-paper/90">
                Your church, the live rooms, the Bible and the library in one app, with notices on
                your phone when a session is about to start.
              </p>
              <a href={ANDROID_APP.url} className={LIME_BUTTON}>
                <Download size={18} aria-hidden /> Download for Android
              </a>
              <ol className="flex max-w-xl flex-col gap-2 text-small text-brand-paper/90">
                {STEPS.map((step, index) => (
                  <li key={step} className="flex gap-3">
                    <span aria-hidden className="font-semibold text-brand-lime">
                      {index + 1}
                    </span>
                    {step}
                  </li>
                ))}
              </ol>
              <p className="text-small text-brand-paper/80">
                {ANDROID_APP.size}. On iPhone, use Emmaus in your browser for now.
              </p>
            </div>
            {/* A generated picture of a made-up person. The app's real opening screen is laid
                exactly over the phone's blank screen, so the name and mark stay sharp. */}
            <div className="relative self-end">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={publicFile("/walkthrough/app-person.jpg")}
                alt="A smiling woman on her sofa, holding up a phone with Emmaus opening on it"
                width={1080}
                height={1433}
                loading="lazy"
                className="block h-auto w-full"
              />
              <AppSplash
                className={cn(
                  "absolute left-[36.15%] top-[49.3%] h-[45.15%] w-[27.8%]",
                  "rounded-[9.9%/4.6%]",
                )}
              />
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
