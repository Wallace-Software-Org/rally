import "server-only";
import { readFile } from "fs/promises";
import path from "path";

// Values filled into the draft legal text in src/content/legal at render time.
// The markdown carries {{CONTACT_EMAIL}}, {{EFFECTIVE_DATE}}, and
// {{RETENTION_PERIOD}} placeholders, so the documents themselves never change
// when these do.
export const LEGAL_CONTACT_EMAIL = "hello@rallytime.xyz";
export const LEGAL_EFFECTIVE_DATE = "TBD";
export const WAIVER_RETENTION_PERIOD = "TBD";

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

// Literal paths per document so Next's file tracing bundles both files with the
// server functions (the pages render per request, not at build).
const LEGAL_PATHS: Record<LegalDocument, string> = {
  privacy: path.join(process.cwd(), "src/content/legal/privacy.md"),
  terms: path.join(process.cwd(), "src/content/legal/terms.md"),
};

export async function getLegalMarkdown(doc: LegalDocument): Promise<string> {
  const raw = await readFile(LEGAL_PATHS[doc], "utf8");
  return fillLegalPlaceholders(raw);
}
