import { ImageResponse } from "next/og";
import { SITE } from "@/lib/site";

/** The picture shown when an Emmaus link is shared (WhatsApp, Facebook, X, iMessage). */
export const alt = `${SITE.name}: ${SITE.tagline}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamic = "force-static";

const PATHS = [
  "M16 58 C10 44 26 36 24 24 C23 16 27 10 32 5",
  "M48 58 C54 44 38 36 40 24 C41 16 37 10 32 5",
];

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "72px 80px",
        background: "#10231a",
        color: "#f4f6f1",
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
        <svg width="72" height="72" viewBox="0 0 64 64">
          {PATHS.map((d) => (
            <path
              key={d}
              d={d}
              fill="none"
              stroke="#f4f6f1"
              strokeWidth="6"
              strokeLinecap="round"
            />
          ))}
          <circle cx="32" cy="41" r="5" fill="#c8f04a" stroke="#f4f6f1" strokeWidth="2" />
        </svg>
        <span style={{ fontSize: 52, fontWeight: 700, letterSpacing: -1 }}>emmaus</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
        <div style={{ fontSize: 76, fontWeight: 700, lineHeight: 1.05, letterSpacing: -2 }}>
          Gather your church online.
        </div>
        <div style={{ fontSize: 76, fontWeight: 700, lineHeight: 1.05, color: "#c8f04a" }}>
          Walk the Word together.
        </div>
        <div style={{ fontSize: 30, lineHeight: 1.35, color: "#c9d4cc", maxWidth: 980 }}>
          {SITE.description}
        </div>
      </div>
    </div>,
    size,
  );
}
