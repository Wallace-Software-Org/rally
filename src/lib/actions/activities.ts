"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { redirect, RedirectType } from "next/navigation";
import { SPORT_KEYS } from "@/lib/utils/sport-config";
import { repeatStartsAt } from "@/lib/utils/next-occurrence";
import {
  DEFAULT_ACTIVITY_DURATION_MS,
  activityDurationMs,
  getActivityPhase,
} from "@/lib/utils/activity-lifecycle";
import { validateActivityInput } from "@/lib/utils/activity-validation";
import { requireUser } from "@/lib/actions/require-user";
import {
  ACTIVITY_ENDED_ERROR,
  ACTIVITY_FULL_ERROR,
} from "@/lib/utils/activity-participants";
import { hasAcceptedWaiver } from "@/lib/queries/waivers";
import { WAIVER_REQUIRED_ERROR } from "@/lib/waivers";
import {
  notifyActivityCancelled,
  notifyFounderNewActivity,
  notifyParticipantJoined,
  notifyParticipantLeft,
} from "@/lib/email/notify";

function normalizeExternalLink(link: string | null | undefined): string | null {
  const value = link?.trim();
  if (!value) return null;

  try {
    const url = new URL(value);
    if (url.protocol === "http:" || url.protocol === "https:") {
      return url.toString();
    }
  } catch {
    // handled below
  }

  throw new Error("External link must be a valid http or https URL");
}

function normalizeSport(sport: string): string {
  const key = sport.trim().toLowerCase();
  if (!key) throw new Error("Activity is required");
  if (!SPORT_KEYS.has(key)) throw new Error("Invalid activity");
  return key;
}

// Joining or leaving changes joined state everywhere it is shown, and a stale
// client router cache (staleTimes, and back/forward which reuses cached pages
// outright) would otherwise replay the pre-change page. Invalidate the detail
// page plus every listing that shows the viewer's joined state: the feed, profile
// hosting/attending, and personal feeds.
function revalidateJoinedState(activityId: string) {
  revalidatePath("/");
  revalidatePath(`/activity/${activityId}`);
  revalidatePath("/profile/[username]", "page");
  revalidatePath("/feed/[username]", "page");
}

export async function joinActivity(activityId: string): Promise<{
  ok: boolean;
  error: string | null;
  waiverRequired?: boolean;
}> {
  const { supabase, user, error: authError } = await requireUser();
  if (authError) return { ok: false, error: authError };

  // The participant waiver gates every join, checked here (not just in the UI) so
  // a stale client or a direct call cannot skip it. Checked against the current
  // version, so a version bump sends everyone back through the first-time modal.
  const accepted = await hasAcceptedWaiver(supabase, user.id, "participant");
  if (!accepted) {
    return { ok: false, error: WAIVER_REQUIRED_ERROR, waiverRequired: true };
  }

  // Atomic capacity + status check server-side (see join_activity RPC). The
  // function locks the activity row so concurrent joins can't exceed the cap.
  const { data, error } = await supabase.rpc("join_activity", {
    p_activity_id: activityId,
  });
  if (error) return { ok: false, error: error.message };

  switch (data) {
    case "ok":
      // Email the host after responding. Swallow-and-log: a mail failure must
      // never change the { error } contract. The idempotency key inside makes a
      // double submit a no-op.
      after(async () => {
        try {
          await notifyParticipantJoined(supabase, activityId, user.id);
        } catch (err) {
          console.error("[email] join notification failed", err);
        }
      });
      revalidateJoinedState(activityId);
      return { ok: true, error: null };
    case "full":
      return { ok: false, error: ACTIVITY_FULL_ERROR };
    case "ended":
      return { ok: false, error: ACTIVITY_ENDED_ERROR };
    case "closed":
      return { ok: false, error: "This activity is no longer open" };
    case "not_found":
      return { ok: false, error: "Activity not found" };
    default:
      return { ok: false, error: "Could not join this activity" };
  }
}

export async function leaveActivity(
  activityId: string,
): Promise<{ error: string | null }> {
  const { supabase, user, error: authError } = await requireUser();
  if (authError) return { error: authError };

  // No leaving after the end: the participant list of an ended activity is
  // its record of who went. A participant can read the row under RLS.
  const { data: timing } = await supabase
    .from("activities")
    .select("starts_at, ends_at")
    .eq("id", activityId)
    .maybeSingle();
  if (timing && getActivityPhase(timing, Date.now()) === "ended") {
    return { error: ACTIVITY_ENDED_ERROR };
  }

  // select() returns the deleted rows so we only notify on a real leave, never
  // on a no-op delete (user was not a participant).
  const { data: removed, error } = await supabase
    .from("participants")
    .delete()
    .eq("activity_id", activityId)
    .eq("user_id", user.id)
    .select("id");

  if (!error && removed && removed.length > 0) {
    // Email the host after responding. Swallow-and-log; return value untouched.
    // Pass the deleted row id so the notice is keyed to this leave event.
    const removedRowId = removed[0].id;
    after(async () => {
      try {
        await notifyParticipantLeft(supabase, activityId, user.id, removedRowId);
      } catch (err) {
        console.error("[email] leave notification failed", err);
      }
    });
  }

  if (!error) revalidateJoinedState(activityId);

  return { error: error?.message ?? null };
}

export async function createActivity(data: {
  sport: string;
  title: string;
  starts_at: string;
  ends_at?: string | null;
  visibility?: "public" | "private";
  max_participants: number | null;
  skill_level: string;
  description: string;
  external_link?: string | null;
  location_name: string;
  lat: number | null;
  lng: number | null;
},
  // Where the post started. Only "profile" (Repeat from the profile) is used.
  options: { from?: string } = {},
): Promise<{ error: string | null; waiverRequired?: boolean }> {
  const { supabase, user, error: authError } = await requireUser();
  if (authError) return { error: authError };

  const validationError = validateActivityInput(data, { requireFuture: true });
  if (validationError) return { error: validationError };

  // The host waiver gates posting, against the current version. This covers the
  // duplicate and repeat flows too, which post through this same action. The
  // host's own auto-join below is a direct participants insert and deliberately
  // does NOT require the participant waiver: the host waiver covers the host.
  const hostAccepted = await hasAcceptedWaiver(supabase, user.id, "host");
  if (!hostAccepted) {
    return { error: WAIVER_REQUIRED_ERROR, waiverRequired: true };
  }

  let externalLink: string | null;
  let sport: string;
  try {
    externalLink = normalizeExternalLink(data.external_link);
    sport = normalizeSport(data.sport);
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Invalid activity",
    };
  }

  const { ends_at: rawEndsAt, visibility, ...rest } = data;
  const endsAt =
    rawEndsAt ??
    new Date(
      new Date(data.starts_at).getTime() + DEFAULT_ACTIVITY_DURATION_MS,
    ).toISOString();

  const { data: activity, error: actErr } = await supabase
    .from("activities")
    .insert({
      ...rest,
      sport,
      external_link: externalLink,
      ends_at: endsAt,
      visibility: visibility ?? "public",
      creator_id: user.id,
      status: "open",
    })
    .select("id")
    .single();

  if (actErr) return { error: actErr.message };

  const { error: partErr } = await supabase
    .from("participants")
    .insert({ activity_id: activity.id, user_id: user.id, status: "joined" });

  if (partErr) {
    await supabase
      .from("activities")
      .delete()
      .eq("id", activity.id)
      .eq("creator_id", user.id);

    return { error: partErr.message };
  }

  // Tell the founder inbox about new public activities. Private ones are
  // unlisted and edits never notify. Runs after the response via after(), and
  // swallow-and-log: a mail failure must never block or fail the create.
  if ((visibility ?? "public") === "public") {
    const notice = {
      id: activity.id,
      title: data.title,
      sport,
      startsAt: data.starts_at,
      locationName: data.location_name,
      maxParticipants: data.max_participants,
    };
    after(async () => {
      try {
        await notifyFounderNewActivity(supabase, notice, user.id);
      } catch (err) {
        console.error("[email] founder new activity notice failed", err);
      }
    });
  }

  revalidatePath("/");
  revalidatePath(`/activity/${activity.id}`);
  // Replace, so Back from the new activity never shows the submitted form.
  // from=profile (a Repeat opened from the profile) adds the banner's "Back to
  // your activities" link; any other value is ignored.
  const fromParam = options.from === "profile" ? "&from=profile" : "";
  redirect(
    `/activity/${activity.id}?posted=true${fromParam}`,
    RedirectType.replace,
  );
}

export async function updateActivity(
  activityId: string,
  data: {
    sport: string;
    title: string;
    description: string;
    starts_at: string;
    ends_at?: string | null;
    visibility?: "public" | "private";
    max_participants: number | null;
    skill_level: string;
    external_link?: string | null;
    location_name: string;
    lat: number | null;
    lng: number | null;
  },
): Promise<{ error: string | null }> {
  const { supabase, user, error: authError } = await requireUser();
  if (authError) return { error: authError };

  const validationError = validateActivityInput(data, { requireFuture: false });
  if (validationError) return { error: validationError };

  let externalLink: string | null;
  let sport: string;
  try {
    externalLink = normalizeExternalLink(data.external_link);
    sport = normalizeSport(data.sport);
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Invalid activity",
    };
  }

  const { error } = await supabase
    .from("activities")
    .update({ ...data, sport, external_link: externalLink })
    .eq("id", activityId)
    .eq("creator_id", user.id);

  if (error) return { error: error.message };

  revalidatePath("/");
  revalidatePath(`/activity/${activityId}`);
  return { error: null };
}

export async function cancelActivity(
  activityId: string,
): Promise<{ error: string | null }> {
  const { supabase, user, error: authError } = await requireUser();
  if (authError) return { error: authError };

  // Soft cancel: flip status only. Participants are kept so people who joined
  // still see it as cancelled and the host card can show how many had joined.
  // neq("status", "cancelled") makes this a real open->cancelled transition:
  // select() then returns a row only the first time, so a re-cancel does not
  // re-fire the fan-out (and never inflates the send log).
  const { data: cancelled, error } = await supabase
    .from("activities")
    .update({ status: "cancelled" })
    .eq("id", activityId)
    .eq("creator_id", user.id)
    .neq("status", "cancelled")
    .select("id");

  if (error) return { error: error.message };

  if (cancelled && cancelled.length > 0) {
    // Fan out to participants (except the creator) after responding.
    // Swallow-and-log; return value untouched.
    after(async () => {
      try {
        await notifyActivityCancelled(supabase, activityId);
      } catch (err) {
        console.error("[email] cancel notification failed", err);
      }
    });
  }

  revalidatePath("/");
  revalidatePath(`/activity/${activityId}`);
  revalidatePath("/profile/[username]", "page");
  return { error: null };
}

// Repeat: open the create form pre-filled from an owned activity, dated by
// repeatStartsAt (one week after an upcoming or live source, the next
// occurrence from now for an ended or cancelled one). It inserts nothing; the
// host reviews and posts through the normal create flow. The redirect pushes,
// so Back from the form returns to the page Repeat was opened from.
export async function repeatActivity(
  activityId: string,
  options: { from?: "profile" } = {},
): Promise<{ error: string | null }> {
  const { supabase, user, error: authError } = await requireUser();
  if (authError) return { error: authError };

  const { data: source } = await supabase
    .from("activities")
    .select(
      `
      title, sport, description, external_link, location_name, starts_at,
      ends_at, status, visibility, max_participants, skill_level, lat, lng
    `,
    )
    .eq("id", activityId)
    .eq("creator_id", user.id)
    .single();

  if (!source) return { error: "Activity not found" };

  const params = new URLSearchParams();
  params.set("title", source.title ?? "");
  params.set("sport", source.sport ?? "");
  params.set("location", source.location_name ?? "");
  params.set("description", source.description ?? "");
  params.set("skill_level", source.skill_level ?? "");
  params.set("visibility", source.visibility ?? "public");
  if (source.starts_at) {
    const nextStart = repeatStartsAt(source);
    params.set("starts_at", nextStart);
    // Same duration as the source (null ends_at counts as 1 hour).
    params.set(
      "ends_at",
      new Date(
        new Date(nextStart).getTime() + activityDurationMs(source),
      ).toISOString(),
    );
  }
  if (typeof source.lat === "number") params.set("lat", String(source.lat));
  if (typeof source.lng === "number") params.set("lng", String(source.lng));
  if (source.max_participants != null) {
    params.set("max_participants", String(source.max_participants));
  }
  if (source.external_link) params.set("external_link", source.external_link);
  if (options.from === "profile") params.set("from", "profile");

  redirect(`/activity/new?${params.toString()}`, RedirectType.push);
}
