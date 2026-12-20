import { Bento } from "@/features/marketing/components/bento";
import { ClosingCta } from "@/features/marketing/components/closing-cta";
import { DuoSection } from "@/features/marketing/components/duo-section";
import { FactsBand } from "@/features/marketing/components/facts-band";
import { Hero } from "@/features/marketing/components/hero";
import { Marquee } from "@/features/marketing/components/marquee";
import { StoryCard } from "@/features/marketing/components/story-card";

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
      <Bento />
      <FactsBand />
      <StoryCard />
      <ClosingCta />
    </main>
  );
}
