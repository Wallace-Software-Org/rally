import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

// Prose styling for the legal pages. Server component: react-markdown renders
// to plain elements, so nothing here ships to the client.
const components: Components = {
  h1: ({ children }) => (
    <h1 className="text-2xl font-semibold text-brand-text">{children}</h1>
  ),
  h2: ({ children }) => (
    <h2 className="mt-6 text-lg font-semibold text-brand-text">{children}</h2>
  ),
  h3: ({ children }) => (
    <h3 className="mt-4 text-base font-semibold text-brand-text">{children}</h3>
  ),
  p: ({ children }) => (
    <p className="text-sm leading-relaxed text-brand-text">{children}</p>
  ),
  ul: ({ children }) => (
    <ul className="list-disc pl-5 flex flex-col gap-1.5 text-sm leading-relaxed text-brand-text">
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className="list-decimal pl-5 flex flex-col gap-1.5 text-sm leading-relaxed text-brand-text">
      {children}
    </ol>
  ),
  a: ({ href, children }) => (
    <a href={href} className="link-action underline underline-offset-2">
      {children}
    </a>
  ),
  strong: ({ children }) => (
    <strong className="font-semibold">{children}</strong>
  ),
  // The wrapper scrolls on narrow screens so a wide table never pushes the page
  // sideways. The border lives on the wrapper so its rounded corners clip.
  table: ({ children }) => (
    <div className="overflow-x-auto scrollbar-brand rounded-xl border-[0.5px] border-brand-border bg-brand-surface">
      <table className="w-full min-w-120 border-collapse text-left text-sm text-brand-text">
        {children}
      </table>
    </div>
  ),
  th: ({ children }) => (
    <th className="px-3 py-2.5 align-top font-semibold border-b-[0.5px] border-brand-border">
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="px-3 py-2.5 align-top leading-relaxed border-t-[0.5px] border-brand-border">
      {children}
    </td>
  ),
};

export default function LegalMarkdown({ markdown }: { markdown: string }) {
  return (
    <div className="flex flex-col gap-4">
      <Markdown remarkPlugins={[remarkGfm]} components={components}>
        {markdown}
      </Markdown>
    </div>
  );
}
