import type { Metadata } from "next";
import { AppDownload } from "@/features/marketing/components/app-download";
import { Bento } from "@/features/marketing/components/bento";
import { ClosingCta } from "@/features/marketing/components/closing-cta";
import { DuoSection } from "@/features/marketing/components/duo-section";
import { FactsBand } from "@/features/marketing/components/facts-band";
import { Hero } from "@/features/marketing/components/hero";
import { Marquee } from "@/features/marketing/components/marquee";
import { StoryCard } from "@/features/marketing/components/story-card";
import { Walkthrough } from "@/features/marketing/components/walkthrough";

/** The home page is the canonical address of the site root. */
export const metadata: Metadata = { alternates: { canonical: "./" } };

/**
 * The public home page. Section flow: promise and product, a scrolling band,
 * two big cards, a grid of tools, a photo band of facts, the story, the close.
 */
export default function LandingPage() {
  return (
    <main>
      <Hero />
      <Marquee />
      <DuoSection />
      <Walkthrough />
      <Bento />
      <FactsBand />
      <StoryCard />
      <AppDownload />
      <ClosingCta />
    </main>
  );
}
