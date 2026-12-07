import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "fs";
import path from "path";
import {
  OWNER_ONLY_PROFILE_COLUMNS,
  PUBLIC_PROFILE_COLUMNS,
} from "@/lib/queries/profiles";

// Static scan of every client-side read of public.profiles. anon and
// authenticated can select only PUBLIC_PROFILE_COLUMNS (see migration
// 20261207120100_profiles_privacy_b_column_grants), so any other column here would
// fail at runtime, and an owner-only one would be a privacy leak.
const ROOT = path.join(process.cwd(), "src");
const migration = (name: string) =>
  readFileSync(path.join(process.cwd(), "supabase/migrations", name), "utf8")
    .split("\n")
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n")
    .replace(/\s+/g, " ");
const PART_A = "20261207120000_profiles_privacy_a_additive.sql";
const PART_B = "20261207120100_profiles_privacy_b_column_grants.sql";

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) {
      return name === "__tests__" || name === "test" ? [] : sourceFiles(full);
    }
    return /\.(ts|tsx)$/.test(name) && !full.endsWith("types/supabase.ts")
      ? [full]
      : [];
  });
}

type Read = { file: string; kind: string; columns: string[] };

function columnsOf(list: string): string[] {
  return list
    .split(",")
    .map((c) => c.trim())
    .filter(Boolean)
    .map((c) => c.split(":").pop()!.trim()); // alias:column -> column
}

function profileReads(): Read[] {
  const reads: Read[] = [];
  for (const file of sourceFiles(ROOT)) {
    const src = readFileSync(file, "utf8");
    // Service-role reads bypass the grant on purpose and are reviewed apart.
    if (src.includes("getAdminClient")) continue;
    const rel = path.relative(process.cwd(), file);

    // .from("profiles") ... .select("cols") (possibly over several lines).
    for (const m of src.matchAll(/\.from\(\s*["']profiles["']\s*\)\s*\.select\(\s*(["'`])([^"'`]*)\1/g)) {
      reads.push({ file: rel, kind: "select", columns: columnsOf(m[2]) });
    }
    // .from("profiles") followed by insert/update/upsert has no select list.
    // Embedded relations inside another table's select string.
    for (const m of src.matchAll(/profiles(?:![a-z_]+)?\s*\(\s*([a-z_,\s]+)\)/g)) {
      reads.push({ file: rel, kind: "embed", columns: columnsOf(m[1]) });
    }
    // Realtime participant profile fetches.
    for (const m of src.matchAll(/(?:profileColumns:|PARTICIPANT_COLUMNS\s*=)\s*["']([^"']+)["']/g)) {
      reads.push({ file: rel, kind: "realtime", columns: columnsOf(m[1]) });
    }
  }
  return reads;
}

describe("client reads of public.profiles", () => {
  const reads = profileReads();
  const allowed = new Set<string>(PUBLIC_PROFILE_COLUMNS);

  it("finds the known read sites (scan sanity check)", () => {
    const files = new Set(reads.map((r) => r.file));
    for (const f of [
      "src/lib/queries/profiles.ts",
      "src/lib/queries/activities.ts",
      "src/app/(app)/layout.tsx",
      "src/hooks/use-realtime-participants.ts",
      "src/components/activities/activity-detail.tsx",
    ]) {
      if (f === "src/hooks/use-realtime-participants.ts") continue; // columns come from callers
      expect(files).toContain(f);
    }
    expect(reads.length).toBeGreaterThanOrEqual(15);
  });

  it("never selects *", () => {
    for (const r of reads) expect(r.columns, `${r.kind} in ${r.file}`).not.toContain("*");
  });

  it.each(OWNER_ONLY_PROFILE_COLUMNS)("never selects %s", (col) => {
    for (const r of reads) {
      expect(r.columns, `${r.kind} in ${r.file}`).not.toContain(col);
    }
  });

  it("selects only granted public columns", () => {
    for (const r of reads) {
      for (const c of r.columns) {
        expect(allowed.has(c), `${c} (${r.kind} in ${r.file})`).toBe(true);
      }
    }
  });
});

describe("migration part A (additive, before deploy)", () => {
  const sql = migration(PART_A);

  it("records city idempotently", () => {
    expect(sql).toContain("alter table public.profiles add column if not exists city text;");
  });

  it("creates get_my_notification_emails as an auth.uid()-only definer function", () => {
    expect(sql).toContain("create or replace function public.get_my_notification_emails() returns boolean");
    expect(sql).toContain("security definer");
    expect(sql).toContain("set search_path = public");
    expect(sql).toContain("where p.id = auth.uid()");
    expect(sql).toContain("revoke execute on function public.get_my_notification_emails() from anon;");
    expect(sql).toContain("grant execute on function public.get_my_notification_emails() to authenticated;");
    expect(sql).not.toMatch(/grant execute on function public\.get_my_notification_emails\(\) to [^;]*anon/);
  });

  it("removes no access", () => {
    expect(sql).not.toMatch(/revoke select/);
  });
});

describe("migration part B (column grants, after deploy)", () => {
  const sql = migration(PART_B);

  it("drops the table-wide select from client roles", () => {
    expect(sql).toContain(
      "revoke select on public.profiles from public, anon, authenticated;",
    );
    expect(sql).toContain(
      "revoke select (lat, lng, notification_emails) on public.profiles from public, anon, authenticated;",
    );
  });

  it("grants select on exactly the public columns", () => {
    const m = sql.match(/grant select \(([^)]+)\) on public\.profiles to anon, authenticated;/);
    expect(m).not.toBeNull();
    expect(columnsOf(m![1]).sort()).toEqual([...PUBLIC_PROFILE_COLUMNS].sort());
  });

  it("sorts after part A", () => {
    expect(PART_B > PART_A).toBe(true);
  });
});
