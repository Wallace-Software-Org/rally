// Client-safe: plain constants and a pure helper, so client components (the
// activity form's contact line) can import the email. The server-only file
// reader lives in src/lib/legal-content.ts.

// Values filled into the draft legal text in src/content/legal at render time.
// The markdown carries {{CONTACT_EMAIL}}, {{EFFECTIVE_DATE}}, and
// {{RETENTION_PERIOD}} placeholders, so the documents themselves never change
// when these do.
export const LEGAL_CONTACT_EMAIL = "hello@rallytime.xyz";
// Founder inbox for internal notices (a new public activity was posted). Sent
// through the same Resend path as every other email, so EMAIL_TEST_REDIRECT
// reroutes it to the test inbox outside Production.
export const FOUNDER_NOTIFY_EMAIL = "hello@rallytime.xyz";
export const LEGAL_EFFECTIVE_DATE = "December 11, 2026";
export const WAIVER_RETENTION_PERIOD =
  "as long as reasonably needed to resolve potential legal claims";

export const LEGAL_DOCUMENTS = ["privacy", "terms"] as const;
export type LegalDocument = (typeof LEGAL_DOCUMENTS)[number];

// The email goes in as a markdown link so it renders as a mailto link.
export function fillLegalPlaceholders(markdown: string): string {
  return markdown
    .replaceAll(
      "{{CONTACT_EMAIL}}",
      `[${LEGAL_CONTACT_EMAIL}](mailto:${LEGAL_CONTACT_EMAIL})`,
    )
    .replaceAll("{{EFFECTIVE_DATE}}", LEGAL_EFFECTIVE_DATE)
    .replaceAll("{{RETENTION_PERIOD}}", WAIVER_RETENTION_PERIOD);
}
