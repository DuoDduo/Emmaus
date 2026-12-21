import type { ReactNode } from "react";
import { Eyebrow } from "@/components/ui/eyebrow";
import { Photo } from "@/components/ui/photo";
import type { PhotoName } from "@/lib/photos";
import { cn } from "@/lib/cn";
import { GUTTER } from "./gutter";

interface SplitPageProps {
  eyebrow: string;
  title: string;
  intro?: string;
  photo: PhotoName;
  /** A short line shown over the photo. */
  caption: string;
  children: ReactNode;
  /** Give the form most of the width (a long form, such as registering a church). */
  narrowPhoto?: boolean;
}

/** Account pages: the form on the left, a full-height photograph on the right. */
export function SplitPage({
  eyebrow,
  title,
  intro,
  photo,
  caption,
  children,
  narrowPhoto = false,
}: SplitPageProps) {
  return (
    <main
      className={cn(
        "grid min-h-[calc(100dvh-6.5rem)] w-full",
        narrowPhoto ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]" : "lg:grid-cols-2",
      )}
    >
      <div className={cn("flex min-w-0 flex-col justify-center gap-8 py-12", GUTTER)}>
        <div className="flex flex-col gap-3">
          <Eyebrow>{eyebrow}</Eyebrow>
          <h1 className="text-h1 xl:text-[3rem] xl:leading-tight">{title}</h1>
          {intro && <p className="max-w-md text-body text-text-2">{intro}</p>}
        </div>
        {children}
      </div>
      <div className="relative hidden lg:block">
        <Photo name={photo} sizes="50vw" priority className="absolute inset-0" />
        <div
          aria-hidden
          className={cn(
            "absolute inset-0 bg-gradient-to-t from-brand-night/85",
            "via-brand-night/10 to-transparent",
          )}
        />
        <p className="absolute inset-x-12 bottom-12 max-w-md font-display text-h2 text-brand-paper">
          {caption}
        </p>
      </div>
    </main>
  );
}
