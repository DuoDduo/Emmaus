import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

export const dynamic = "force-static";

/**
 * Lets phones add Emmaus to the home screen with its own name, icon and colours.
 * Paths are relative to this file, so they also work under the GitHub Pages base path.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE.name,
    short_name: SITE.name,
    description: SITE.description,
    start_url: ".",
    display: "standalone",
    background_color: "#f4f6f1",
    theme_color: "#10231a",
    icons: [{ src: "icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
