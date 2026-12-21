import { ImageResponse } from "next/og";

/** The home-screen icon for iPhones and iPads (they need a PNG, not the SVG favicon). */
export const size = { width: 180, height: 180 };
export const contentType = "image/png";
export const dynamic = "force-static";

const PATHS = [
  "M16 58 C10 44 26 36 24 24 C23 16 27 10 32 5",
  "M48 58 C54 44 38 36 40 24 C41 16 37 10 32 5",
];

export default function AppleIcon() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#10231a",
      }}
    >
      <svg width="132" height="132" viewBox="0 0 64 64">
        {PATHS.map((d) => (
          <path key={d} d={d} fill="none" stroke="#f4f6f1" strokeWidth="6" strokeLinecap="round" />
        ))}
        <circle cx="32" cy="41" r="5" fill="#c8f04a" stroke="#f4f6f1" strokeWidth="2" />
      </svg>
    </div>,
    size,
  );
}
