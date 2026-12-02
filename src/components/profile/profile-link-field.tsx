"use client";

import type { UsernameStatus } from "@/types";

// The username input shown as a profile URL: muted host prefix inside the
// field shell, live availability icon, helper text, and the status hint.
// Shared by onboarding and Edit profile so the field never forks.
export default function ProfileLinkField({
  id = "username",
  value,
  onChange,
  status,
  hint,
  prefix,
}: {
  id?: string;
  value: string;
  // Receives the value with whitespace stripped and lowercased.
  onChange: (value: string) => void;
  status: UsernameStatus;
  hint: { color: string; text: string } | null;
  // From getProfileUrlPrefix(), resolved on the server.
  prefix: string;
}) {
  const shellCls =
    status === "taken" || status === "error"
      ? "border-brand-danger focus-within:ring-brand-danger/30"
      : status === "available"
        ? "border-brand-teal focus-within:ring-brand-teal/40"
        : "focus-within:ring-brand-teal";

  return (
    <div className="flex flex-col gap-1.5">
      <label className="field-label" htmlFor={id}>
        Profile link
      </label>
      <div className="relative">
        {/* The field shell moves to this wrapper so the host prefix can sit
            inside it with the input. That also means the focus ring has to key
            off focus-within: field-base styles :focus on itself, and a div
            never takes focus. */}
        <div
          className={`field-base flex items-center px-4 py-3 pr-8 focus-within:ring-[1.5px] ${shellCls}`}
        >
          <span className="flex-none text-sm text-brand-muted select-none">
            {prefix}
          </span>
          <input
            id={id}
            type="text"
            value={value}
            onChange={(e) =>
              onChange(e.target.value.replace(/\s/g, "").toLowerCase())
            }
            placeholder="username"
            className="autofill-brand min-w-0 flex-1 bg-transparent text-base xl:text-sm text-brand-text placeholder:text-brand-muted outline-none"
          />
        </div>
        <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
          {status === "checking" && (
            <svg
              className="animate-spin w-4 h-4 text-brand-muted"
              viewBox="0 0 24 24"
              fill="none"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="3"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8v8H4z"
              />
            </svg>
          )}
          {status === "available" && (
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M3 8.5L6.5 12L13 5"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
          {(status === "taken" || status === "error") && (
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M4 4L12 12M12 4L4 12"
                stroke="#CC3333"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          )}
        </div>
      </div>
      <p className="text-xs text-brand-muted">Your shareable profile address</p>
      {hint && <p className={`text-xs ${hint.color}`}>{hint.text}</p>}
    </div>
  );
}
