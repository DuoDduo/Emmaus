/**
 * Text colour that stays readable on a church's own brand colour.
 * Uses the WCAG luminance formula; returns white or Night (near-black).
 */
export function readableTextOn(hex: string): string {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  const digits = match?.[1];
  if (!digits) return "#FFFFFF";
  const linear = [0, 2, 4].map((i) => {
    const c = parseInt(digits.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!;
  // Night (#10231A) has a luminance of about 0.015.
  const onWhite = 1.05 / (luminance + 0.05);
  const onNight = (luminance + 0.05) / 0.065;
  return onWhite >= onNight ? "#FFFFFF" : "#10231A";
}
