import { cn } from "@/lib/cn";
import { readableTextOn } from "@/lib/contrast";

interface ChurchMarkProps {
  name: string;
  logoUrl?: string | null;
  brandColor?: string | null;
  size?: number;
  className?: string;
}

/** A church's logo, or its first letter on its brand colour. */
export function ChurchMark({ name, logoUrl, brandColor, size = 32, className }: ChurchMarkProps) {
  if (logoUrl) {
    return (
      // A plain img: church logos can come from any host, so next/image is not used.
      <img
        src={logoUrl}
        alt=""
        width={size}
        height={size}
        className={cn("shrink-0 rounded-input object-cover", className)}
        style={{ width: size, height: size }}
      />
    );
  }
  const background = brandColor ?? "#2B2A5C";
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-input font-display font-semibold",
        className,
      )}
      style={{
        width: size,
        height: size,
        background,
        color: readableTextOn(background),
        fontSize: size * 0.5,
      }}
    >
      {name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}
