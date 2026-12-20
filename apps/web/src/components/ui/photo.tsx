"use client";

import Image, { type ImageLoaderProps } from "next/image";
import { PHOTOS, type PhotoName } from "@/lib/photos";
import { cn } from "@/lib/cn";

/** Asks Unsplash's CDN for the exact width the browser needs (no server fetch). */
function unsplashLoader({ src, width, quality }: ImageLoaderProps): string {
  return `${src}?auto=format&fit=crop&w=${width}&q=${quality ?? 72}`;
}

interface PhotoProps {
  name: PhotoName;
  className?: string;
  /** How wide the photo is on screen, for responsive loading. */
  sizes?: string;
  priority?: boolean;
}

/** A credited site photograph that fills its box. */
export function Photo({ name, className, sizes = "50vw", priority = false }: PhotoProps) {
  const photo = PHOTOS[name];
  // cn() does not resolve class conflicts, so only add `relative` when the caller
  // has not positioned the box itself (e.g. "absolute inset-0" to fill a card).
  const positioned = /\b(absolute|fixed|sticky)\b/.test(className ?? "");
  return (
    <div className={cn(!positioned && "relative", "overflow-hidden bg-chip", className)}>
      <Image
        loader={unsplashLoader}
        src={photo.src}
        alt={photo.alt}
        fill
        sizes={sizes}
        priority={priority}
        className="object-cover"
        style={{ objectPosition: "position" in photo ? photo.position : "50% 50%" }}
      />
    </div>
  );
}
