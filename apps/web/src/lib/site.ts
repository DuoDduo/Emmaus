/**
 * Public details about Emmaus itself, shown on the contact, terms and privacy pages.
 * The contact address comes from NEXT_PUBLIC_CONTACT_EMAIL (apps/web/.env.local,
 * or a repository variable for the GitHub Pages build).
 */
export const SITE = {
  name: "Emmaus",
  contactEmail: process.env.NEXT_PUBLIC_CONTACT_EMAIL || "",
  legalUpdated: "21 December 2026",
};
