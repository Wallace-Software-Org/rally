import type { Metadata } from "next";
import LegalMarkdown from "@/components/ui/legal-markdown";
import SiteFooter from "@/components/nav/site-footer";
import { getLegalMarkdown } from "@/lib/legal-content";

export async function generateMetadata(): Promise<Metadata> {
  return {
    // absolute: the root template would append a second "| Rally".
    title: { absolute: "Privacy policy · Rally" },
    description: "How Rally collects, uses, and shares your data.",
  };
}

// Public (listed in proxy.ts PUBLIC_PATHS). Renders src/content/legal/privacy.md
// as written, with placeholders filled from src/lib/legal.ts.
export default async function PrivacyPage() {
  const markdown = await getLegalMarkdown("privacy");
  return (
    <div className="flex-1 overflow-y-auto bg-brand-bg">
      <article className="px-4 py-6 xl:py-8 max-w-2xl mx-auto w-full">
        <LegalMarkdown markdown={markdown} />
      </article>
      <SiteFooter />
    </div>
  );
}
