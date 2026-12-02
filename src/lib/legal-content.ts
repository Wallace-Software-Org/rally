import "server-only";
import { readFile } from "fs/promises";
import path from "path";
import { type LegalDocument, fillLegalPlaceholders } from "@/lib/legal";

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
