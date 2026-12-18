import { Figtree, Fraunces } from "next/font/google";

/**
 * Brand fonts, downloaded at build time and served from our own domain.
 * Fraunces: headings and Scripture. Figtree: everything else.
 */
export const fraunces = Fraunces({
  subsets: ["latin"],
  weight: ["400", "600"],
  style: ["normal", "italic"],
  variable: "--font-fraunces",
  display: "swap",
});

export const figtree = Figtree({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-figtree",
  display: "swap",
});
