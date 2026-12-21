import type { ReactNode } from "react";
import { Eyebrow } from "@/components/ui/eyebrow";
import { cn } from "@/lib/cn";
import { GUTTER } from "./gutter";

export interface LegalSection {
  id: string;
  heading: string;
  /** Paragraphs; a string starting with "• " is shown as a list item. */
  body: string[];
}

function Paragraphs({ body }: { body: string[] }) {
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  const flush = () => {
    if (list.length) {
      blocks.push(
        <ul key={`list-${blocks.length}`} className="flex list-disc flex-col gap-1.5 pl-5">
          {list.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>,
      );
      list = [];
    }
  };
  for (const text of body) {
    if (text.startsWith("• ")) {
      list.push(text.slice(2));
    } else {
      flush();
      blocks.push(<p key={text}>{text}</p>);
    }
  }
  flush();
  return <>{blocks}</>;
}

/** Terms and privacy: a contents list on the left, readable sections on the right. */
export function LegalPage({
  title,
  intro,
  updated,
  sections,
}: {
  title: string;
  intro: string;
  updated: string;
  sections: LegalSection[];
}) {
  return (
    <main className={cn("grid w-full gap-12 py-12 sm:py-16 lg:grid-cols-[16rem_1fr]", GUTTER)}>
      <aside className="lg:sticky lg:top-24 lg:self-start">
        <nav aria-label="On this page" className="flex flex-col gap-2 text-small">
          <p className="text-label font-semibold uppercase text-text-2">On this page</p>
          {sections.map((section) => (
            <a
              key={section.id}
              href={`#${section.id}`}
              className={cn("text-text no-underline hover:underline")}
            >
              {section.heading}
            </a>
          ))}
        </nav>
      </aside>
      <article className="flex max-w-3xl flex-col gap-10">
        <header className="flex flex-col gap-3">
          <Eyebrow>Last updated {updated}</Eyebrow>
          <h1 className="text-h1 xl:text-[3rem] xl:leading-tight">{title}</h1>
          <p className="text-title font-normal text-text-2">{intro}</p>
        </header>
        {sections.map((section) => (
          <section key={section.id} id={section.id} className="flex scroll-mt-24 flex-col gap-3">
            <h2 className="text-h2">{section.heading}</h2>
            <div className="flex flex-col gap-3 text-body text-text-2">
              <Paragraphs body={section.body} />
            </div>
          </section>
        ))}
      </article>
    </main>
  );
}
