import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/supabase";
import { endedFilter } from "@/lib/utils/activity-lifecycle";

// The one definition of the profile stats, shared by the profile header and
// the activity detail page's "N activities hosted" pill so they can't disagree.
// Only activities that actually happened count: ended (see activity-lifecycle;
// null ends_at = start + 1 hour) and not cancelled. Upcoming and live
// activities count toward neither.
//
// Both are head-only exact counts through the caller's (RLS-scoped) client, so
// a viewer only counts what they can already see; nothing here widens access.

type Client = SupabaseClient<Database>;

// Hosted: activities the user created that have ended and were not cancelled.
export async function countHostedActivities(
  supabase: Client,
  userId: string,
  now: number = Date.now(),
): Promise<number> {
  const { count } = await supabase
    .from("activities")
    .select("id", { count: "exact", head: true })
    .eq("creator_id", userId)
    .neq("status", "cancelled")
    .or(endedFilter(now));
  return count ?? 0;
}

// Attended: activities the user joined as a guest (not their own, so the
// host's auto-join row never counts) that have ended and were not cancelled.
// The inner join filters participant rows by their activity.
export async function countAttendedActivities(
  supabase: Client,
  userId: string,
  now: number = Date.now(),
): Promise<number> {
  const { count } = await supabase
    .from("participants")
    .select("id, activities!inner(id)", { count: "exact", head: true })
    .eq("user_id", userId)
    .neq("activities.creator_id", userId)
    .neq("activities.status", "cancelled")
    .or(endedFilter(now), { referencedTable: "activities" });
  return count ?? 0;
}
