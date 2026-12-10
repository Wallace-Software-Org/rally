"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signOut } from "@/lib/actions/profiles";
import {
  FilterPanel,
  useDropdown,
} from "@/components/activities/activity-filters";
import { EditIcon, LogoutIcon, SettingsIcon } from "@/components/ui/icons";

// Owner-only gear in the corner of the profile identity card. Opens a small
// menu on the shared dropdown primitives (useDropdown + FilterPanel), so it
// closes on outside click, scroll, and Escape like every filter. The panel is
// right-aligned under the gear. Menu semantics: focus lands on the first item
// when it opens, arrows and Home/End move between items, Tab closes it.

const itemCls =
  "cursor-pointer w-full flex items-center gap-2.5 px-4 py-3 text-base xl:px-3.5 xl:py-2 xl:text-sm font-medium outline-none hover:bg-brand-map-bg focus-visible:bg-brand-map-bg transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-60";

export default function ProfileSettingsMenu() {
  const router = useRouter();
  const { open, setOpen, ref } = useDropdown();
  const menuRef = useRef<HTMLDivElement>(null);
  const [signingOut, setSigningOut] = useState(false);

  const items = () =>
    Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [],
    );

  useEffect(() => {
    if (open) items()[0]?.focus();
  }, [open]);

  function onMenuKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const list = items();
    const i = list.indexOf(document.activeElement as HTMLElement);
    const focus = (n: number) => {
      e.preventDefault();
      list[(n + list.length) % list.length]?.focus();
    };
    if (e.key === "ArrowDown") focus(i + 1);
    else if (e.key === "ArrowUp") focus(i - 1);
    else if (e.key === "Home") focus(0);
    else if (e.key === "End") focus(list.length - 1);
    else if (e.key === "Tab") setOpen(false);
  }

  async function handleSignOut() {
    setSigningOut(true);
    const { error } = await signOut();
    if (error) {
      console.error("[auth] sign out failed", error);
      setSigningOut(false);
      return;
    }
    // Same landing as the Edit profile page: the feed, logged out. refresh()
    // drops cached server components so no signed-in UI carries over.
    setOpen(false);
    router.push("/");
    router.refresh();
  }

  return (
    <div ref={ref} className="relative flex-none">
      <button
        type="button"
        aria-label="Profile settings"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        // Visible box is 32px, standard brand border, no fill, so the border
        // sits close to the 18px icon. The ::after hit area extends 4px on
        // every side for a 40px tap target without growing the layout box,
        // so the gear's top and right edges stay where they are placed.
        className="relative w-8 h-8 flex items-center justify-center rounded-lg border border-brand-border bg-transparent text-brand-warm hover:border-brand-border-hover hover:text-brand-text transition-colors duration-200 cursor-pointer after:absolute after:-inset-1"
      >
        <SettingsIcon size={18} />
      </button>

      {open && (
        <FilterPanel align="end" minWidth="min-w-44">
          <div
            ref={menuRef}
            role="menu"
            aria-label="Profile settings"
            onKeyDown={onMenuKeyDown}
          >
            <Link
              href="/profile/edit"
              role="menuitem"
              onClick={() => setOpen(false)}
              className={`${itemCls} text-brand-text`}
            >
              <EditIcon size={15} />
              Edit profile
            </Link>
            <button
              type="button"
              role="menuitem"
              onClick={handleSignOut}
              disabled={signingOut}
              className={`${itemCls} text-brand-danger`}
            >
              <LogoutIcon size={15} />
              {signingOut ? "Signing out..." : "Sign out"}
            </button>
          </div>
        </FilterPanel>
      )}
    </div>
  );
}
