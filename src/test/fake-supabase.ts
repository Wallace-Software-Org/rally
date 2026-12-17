// A tiny in-memory stand-in for the Supabase query builder, enough to run the
// real query code (not a mock of its result) against fixture rows. Supports
// select (with { count: "exact", head: true }), eq, neq, in, or (PostgREST
// filter strings, including and(...) groups and { referencedTable }), order,
// single, maybeSingle, and rpc via a handler map. A "rel!inner(...)" select
// joins participants to activities by activity_id, and filters on "rel.col"
// or a referenced or() apply to the joined row (inner: failing rows drop).
// Embedded relations other than that join are not materialized.

type Row = Record<string, unknown>;
export type Tables = Record<string, Row[]>;

type Filter = (row: Row) => boolean;

function compare(actual: unknown, op: string, raw: string): boolean {
  if (op === "is") return raw === "null" ? actual == null : actual === raw;
  if (op === "eq") return String(actual) === raw;
  if (op === "neq") return actual == null || String(actual) !== raw;
  if (actual == null) return false;
  const a = String(actual);
  if (op === "gt") return a > raw;
  if (op === "gte") return a >= raw;
  if (op === "lt") return a < raw;
  if (op === "lte") return a <= raw;
  throw new Error(`fake-supabase: unsupported op ${op}`);
}

// Split a PostgREST logic list on top-level commas.
function splitTop(list: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of list) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) {
      parts.push(cur);
      cur = "";
    } else cur += ch;
  }
  if (cur) parts.push(cur);
  return parts;
}

function parseCondition(expr: string): Filter {
  const group = expr.match(/^(and|or)\((.*)\)$/);
  if (group) {
    const subs = splitTop(group[2]).map(parseCondition);
    return group[1] === "and"
      ? (r) => subs.every((f) => f(r))
      : (r) => subs.some((f) => f(r));
  }
  // col.op.value, where the value may itself contain dots (timestamps).
  const [col, op, ...rest] = expr.split(".");
  const value = rest.join(".");
  return (r) => compare(r[col], op, value);
}

export function parseOr(list: string): Filter {
  const subs = splitTop(list).map(parseCondition);
  return (r) => subs.some((f) => f(r));
}

class Query implements PromiseLike<{ data: unknown; count: number | null; error: null }> {
  private filters: Filter[] = [];
  private joinFilters: Filter[] = [];
  private head = false;
  private counting = false;
  private join: { rel: string; inner: boolean } | null = null;
  private one: "single" | "maybe" | null = null;
  private sortKey: { col: string; asc: boolean } | null = null;

  constructor(
    private tables: Tables,
    private table: string,
  ) {}

  select(cols = "*", opts: { count?: string; head?: boolean } = {}) {
    this.head = !!opts.head;
    this.counting = opts.count === "exact";
    const m = cols.match(/(\w+)!inner\(/);
    if (m) this.join = { rel: m[1], inner: true };
    return this;
  }

  private add(col: string, f: (v: unknown) => boolean) {
    const [rel, field] = col.includes(".") ? col.split(".") : [null, col];
    if (rel) this.joinFilters.push((j) => f(j[field]));
    else this.filters.push((r) => f(r[field]));
    return this;
  }

  eq(col: string, v: unknown) {
    return this.add(col, (a) => compare(a, "eq", String(v)));
  }
  neq(col: string, v: unknown) {
    return this.add(col, (a) => compare(a, "neq", String(v)));
  }
  in(col: string, vs: unknown[]) {
    return this.add(col, (a) => vs.map(String).includes(String(a)));
  }
  or(list: string, opts: { referencedTable?: string } = {}) {
    const f = parseOr(list);
    if (opts.referencedTable) this.joinFilters.push(f);
    else this.filters.push(f);
    return this;
  }
  order(col: string, opts: { ascending?: boolean } = {}) {
    this.sortKey = { col, asc: opts.ascending !== false };
    return this;
  }
  single() {
    this.one = "single";
    return this;
  }
  maybeSingle() {
    this.one = "maybe";
    return this;
  }

  private run() {
    let rows = (this.tables[this.table] ?? []).filter((r) =>
      this.filters.every((f) => f(r)),
    );
    if (this.join) {
      const joined = this.tables[this.join.rel] ?? [];
      rows = rows
        .map((r) => {
          const j = joined.find((a) => a.id === r.activity_id) ?? null;
          const ok = j != null && this.joinFilters.every((f) => f(j));
          return ok ? { ...r, [this.join!.rel]: j } : this.join!.inner ? null : r;
        })
        .filter((r): r is Row => r !== null);
    }
    if (this.sortKey) {
      const { col, asc } = this.sortKey;
      rows = [...rows].sort((a, b) =>
        String(a[col]) < String(b[col]) ? (asc ? -1 : 1) : asc ? 1 : -1,
      );
    }
    const count = this.counting ? rows.length : null;
    if (this.head) return { data: null, count, error: null };
    if (this.one) return { data: rows[0] ?? null, count, error: null };
    return { data: rows, count, error: null };
  }

  then<T1, T2 = never>(
    ok?: ((v: { data: unknown; count: number | null; error: null }) => T1 | PromiseLike<T1>) | null,
    fail?: ((e: unknown) => T2 | PromiseLike<T2>) | null,
  ): PromiseLike<T1 | T2> {
    return Promise.resolve(this.run()).then(ok, fail);
  }
}

export function fakeSupabase(
  tables: Tables,
  rpc: Record<string, (args: Record<string, unknown>) => unknown> = {},
) {
  return {
    from: (table: string) => new Query(tables, table),
    rpc: async (fn: string, args: Record<string, unknown>) => ({
      data: rpc[fn] ? rpc[fn](args) : null,
      error: null,
    }),
    auth: { getUser: async () => ({ data: { user: null } }) },
  };
}
