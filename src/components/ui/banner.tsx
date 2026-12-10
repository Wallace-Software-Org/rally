import type { ReactNode } from "react";

// Teal confirmation banner with a dismiss button in the top right corner, as
// shown after posting an activity and after saving Edit profile. The caller
// owns the content and its layout (className adds to the box); the box, colors,
// and dismiss button live here so every confirmation reads the same.
export default function Banner({
  onDismiss,
  className = "",
  children,
}: {
  onDismiss: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      role="status"
      className={`relative rounded-xl border border-brand-teal bg-brand-teal/10 px-4 py-3 pr-12 text-sm font-medium text-brand-teal ${className}`}
    >
      {children}
      <button
        onClick={onDismiss}
        aria-label="Dismiss"
        className="absolute top-3 right-3 w-8 h-8 flex items-center justify-center rounded-full text-brand-teal hover:bg-brand-teal/10 transition-colors duration-200"
      >
        ×
      </button>
    </div>
  );
}
