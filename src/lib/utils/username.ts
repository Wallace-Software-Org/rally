import type { UsernameStatus } from "@/types";

export const USERNAME_RE = /^[a-z0-9-]{3,20}$/;
export const USERNAME_MAX = 20;

// Fallback base when a display name has fewer than 3 usable characters (an
// empty name, or one written entirely outside a-z/0-9).
export const USERNAME_FALLBACK_BASE = "rallier";

// Base suggestion from a display name: lowercase a-z/0-9 only, capped at 20.
// Always matches USERNAME_RE.
export function toBaseUsername(displayName: string): string {
  const base = displayName
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, USERNAME_MAX);
  return base.length >= 3 ? base : USERNAME_FALLBACK_BASE;
}

// base + suffix, trimming the base so the result stays within 20 characters.
export function withUsernameSuffix(base: string, suffix: string): string {
  return base.slice(0, USERNAME_MAX - suffix.length) + suffix;
}

export function usernameHint(
  status: UsernameStatus,
  username: string,
): { color: string; text: string } | null {
  if (!username) return null;
  if (status === "invalid") {
    if (username.length < 3)
      return { color: "text-brand-muted", text: "At least 3 characters required." };
    return {
      color: "text-brand-danger",
      text: "Lowercase letters, numbers, and hyphens only, no spaces.",
    };
  }
  if (status === "checking")
    return { color: "text-brand-muted", text: "Checking..." };
  if (status === "available")
    return { color: "text-brand-teal-text", text: "Available." };
  if (status === "taken")
    return { color: "text-brand-danger", text: "That username is taken." };
  if (status === "error")
    return { color: "text-brand-danger", text: "Could not check availability. Try again." };
  return null;
}
