/** A page address that is safe to put in the error log: the last part of an invitation or
 * guest link lets anyone who has it in, so it is left out. */
export function withoutLinkKey(path: string): string {
  return path.replace(/^(\/(?:invite(?:\/(?:session|staff))?|guest))\/[^/?#]+.*$/, "$1/[link]");
}
