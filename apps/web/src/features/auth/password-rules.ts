/**
 * The password rules, matching the Supabase Auth settings for Emmaus (Authentication >
 * Sign In / Providers > Email): at least 8 characters, with a lowercase letter, an
 * uppercase letter, a digit and a symbol. Change these together with that setting.
 */

export const MIN_PASSWORD = 8;

export interface PasswordRule {
  key: string;
  label: string;
  test: (password: string) => boolean;
}

export const PASSWORD_RULES: PasswordRule[] = [
  {
    key: "length",
    label: `At least ${MIN_PASSWORD} characters`,
    test: (p) => p.length >= MIN_PASSWORD,
  },
  { key: "lower", label: "A lowercase letter (a to z)", test: (p) => /[a-z]/.test(p) },
  { key: "upper", label: "A capital letter (A to Z)", test: (p) => /[A-Z]/.test(p) },
  { key: "digit", label: "A number (0 to 9)", test: (p) => /[0-9]/.test(p) },
  {
    key: "symbol",
    label: "A symbol, such as ! @ # $ or ?",
    test: (p) => /[^A-Za-z0-9\s]/.test(p),
  },
];

/** A one-line summary of the rules, for hints and error messages. */
export const PASSWORD_RULES_SUMMARY =
  `At least ${MIN_PASSWORD} characters, with a capital letter, a lowercase letter, ` +
  "a number and a symbol.";

/** True when every rule is met, so Supabase will accept the password. */
export function meetsPasswordRules(password: string): boolean {
  return PASSWORD_RULES.every((rule) => rule.test(password));
}

export type Strength = "empty" | "weak" | "fair" | "good" | "strong";

/**
 * A rough strength for the meter: the rules met, plus a bonus for length. It is a guide
 * for people, not a security check; the rules above decide what is accepted.
 */
export function passwordStrength(password: string): Strength {
  if (!password) return "empty";
  const met = PASSWORD_RULES.filter((rule) => rule.test(password)).length;
  if (met < PASSWORD_RULES.length) return met <= 2 ? "weak" : "fair";
  return password.length >= 12 ? "strong" : "good";
}
