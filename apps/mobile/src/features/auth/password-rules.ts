/**
 * Password rules, the same as apps/web/src/features/auth/password-rules.ts and the
 * Supabase Auth setting for Emmaus: 8+ characters, lowercase, capital, number, symbol.
 * Change all three together.
 */
export const MIN_PASSWORD = 8;

export const PASSWORD_RULES: { key: string; label: string; test: (p: string) => boolean }[] = [
  { key: "length", label: `At least ${MIN_PASSWORD} characters`, test: (p) => p.length >= 8 },
  { key: "lower", label: "A lowercase letter (a to z)", test: (p) => /[a-z]/.test(p) },
  { key: "upper", label: "A capital letter (A to Z)", test: (p) => /[A-Z]/.test(p) },
  { key: "digit", label: "A number (0 to 9)", test: (p) => /[0-9]/.test(p) },
  {
    key: "symbol",
    label: "A symbol, such as ! @ # $ or ?",
    test: (p) => /[^A-Za-z0-9\s]/.test(p),
  },
];

export const meetsPasswordRules = (password: string) =>
  PASSWORD_RULES.every((rule) => rule.test(password));

export type Strength = "empty" | "weak" | "fair" | "good" | "strong";

/** For the meter only: a guide for people. The rules above decide what is accepted. */
export function passwordStrength(password: string): Strength {
  if (!password) return "empty";
  const met = PASSWORD_RULES.filter((rule) => rule.test(password)).length;
  if (met < PASSWORD_RULES.length) return met <= 2 ? "weak" : "fair";
  return password.length >= 12 ? "strong" : "good";
}

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Supabase's English error messages, turned into plain words. */
export function authErrorMessage(message: string): string {
  if (/invalid login credentials/i.test(message)) {
    return "That email and password do not match. Try again, or use an email code.";
  }
  if (/email not confirmed/i.test(message)) {
    return "Please confirm your email first: open the email we sent and tap Confirm.";
  }
  if (/already registered|already been registered/i.test(message)) {
    return "There is already an account with this email. Sign in instead.";
  }
  if (/password/i.test(message) && /(weak|characters|should)/i.test(message)) {
    return (
      "Your password needs a little more: 8+ characters, a capital letter, a lowercase " +
      "letter, a number and a symbol."
    );
  }
  if (/rate limit|security purposes|seconds/i.test(message)) {
    return "Please wait a minute before trying again.";
  }
  if (/network|fetch/i.test(message)) {
    return "Could not reach Emmaus. Check your internet connection.";
  }
  return "Something went wrong. Please try again.";
}
