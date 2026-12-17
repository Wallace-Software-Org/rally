import { ImageResponse } from "next/og";
import { ACTIVITY_TIME_ZONE } from "@/lib/utils/format-time";
import { readFile } from "fs/promises";
import { join } from "path";
import { createClient } from "@/lib/supabase/server";
import { getInvitePhrase } from "@/lib/utils/invite-phrase";
import { SHARE_CARD } from "@/lib/brand";

async function loadFonts() {
  const [bold, medium] = await Promise.all([
    readFile(join(process.cwd(), "public/fonts/Quicksand-Bold.ttf")),
    readFile(join(process.cwd(), "public/fonts/Quicksand-Medium.ttf")),
  ]);
  return [
    {
      name: "Quicksand",
      data: bold.buffer as ArrayBuffer,
      weight: 700 as const,
      style: "normal" as const,
    },
    {
      name: "Quicksand",
      data: medium.buffer as ArrayBuffer,
      weight: 500 as const,
      style: "normal" as const,
    },
  ];
}

const WIDTH = SHARE_CARD.width;
const HEIGHT = SHARE_CARD.height;
const CACHE_CONTROL = "public, max-age=3600";
// The share card intentionally renders activity-local time (Phoenix) so the
// invite shows the same time to everyone, whereas the in-app UI renders in the
// viewer's local timezone. See the code-audit date-handling notes.
// Activity-local, the same zone every in-app time renders in.
const APP_TIME_ZONE = ACTIVITY_TIME_ZONE;
const BG = SHARE_CARD.bg;
const CREAM = SHARE_CARD.cream;
const CONTENT_WIDTH = WIDTH - 160; // 80px padding each side

// Derive the largest font size where the longest word in the phrase still fits
// within the content width. Quicksand Bold has an empirical ~0.62 width-to-size
// ratio for mixed-case latin text. Each word now occupies its own line so the
// cap is 220px (short words). Floor stays at 72px.
function getHeadlineFontSize(phrase: string): number {
  const maxWordLen = Math.max(...phrase.split(" ").map((w) => w.length));
  return Math.min(
    220,
    Math.max(72, Math.floor(CONTENT_WIDTH / (maxWordLen * 0.62))),
  );
}

type ActivityCardData = {
  sport: string;
  starts_at: string;
  visibility: string;
};

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function formatInviteDate(startsAt: string): string {
  const date = new Date(startsAt);
  const time = date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: APP_TIME_ZONE,
  });
  // Within the current week (7 days or fewer out): weekday name, for example
  // "Saturday". Further out: full month and day, for example "July 18".
  const withinWeek = date.getTime() - Date.now() <= WEEK_MS;
  const datePart = withinWeek
    ? date.toLocaleDateString("en-US", {
        weekday: "long",
        timeZone: APP_TIME_ZONE,
      })
    : date.toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        timeZone: APP_TIME_ZONE,
      });
  return `${datePart}, ${time}`;
}

// "Any authenticated user may still generate the card" (see the visibility
// check below) means this route has to resolve a private activity for a
// signed-in viewer who is neither its creator nor a participant yet — the
// activities table policy no longer allows that via a plain select (see
// restrict_activities_visibility), so this goes through the same
// get_activity_for_viewer() RPC as getActivityById. Not yet in the generated
// types (src/types/supabase.ts hasn't been regenerated since that migration
// landed); same temporary cast, same removal plan once it has been.
async function getActivityCardData(
  id: string,
): Promise<ActivityCardData | null> {
  const supabase = await createClient();

  const { data, error } = await (
    supabase.rpc as unknown as (
      fn: "get_activity_for_viewer",
      args: { p_activity_id: string },
    ) => PromiseLike<{
      data: { sport: string; starts_at: string; visibility: string }[] | null;
      error: { message: string } | null;
    }>
  )("get_activity_for_viewer", { p_activity_id: id });

  if (error) throw error;
  const activity = data?.[0];
  if (!activity) return null;

  return activity;
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  try {
    const cardData = await getActivityCardData(id);
    if (!cardData) {
      return new Response("Activity not found", { status: 404 });
    }

    // Private is unlisted, not invite-only: any authenticated user may still
    // generate the card (hosts share private activities to their own story),
    // but an anonymous caller — the proxy now lets this route through
    // unauthenticated so OG crawlers can fetch public activity cards — must
    // not get a private activity's details this way. 404 reads the same as
    // "no such activity" rather than confirming the id exists but is private.
    if (cardData.visibility === "private") {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        return new Response("Activity not found", { status: 404 });
      }
    }

    const phrase = getInvitePhrase(cardData.sport);
    const dateTime = formatInviteDate(cardData.starts_at);
    const headlineFontSize = getHeadlineFontSize(phrase);
    const fonts = await loadFonts();

    return new ImageResponse(
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          backgroundColor: BG,
          padding: 80,
          fontFamily: "Quicksand",
        }}
      >
        {/* Headline + date/time — left-aligned, vertically centered */}
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              fontSize: headlineFontSize,
              fontWeight: 700,
              color: CREAM,
              lineHeight: 1.05,
              letterSpacing: -1,
            }}
          >
            {phrase.split(" ").map((word, i) => (
              <div key={i} style={{ display: "flex" }}>
                {word.charAt(0).toUpperCase() + word.slice(1)}
              </div>
            ))}
          </div>
          <div
            style={{
              display: "flex",
              marginTop: 48,
              fontSize: 52,
              fontWeight: 500,
              color: CREAM,
              opacity: 0.6,
              letterSpacing: 0,
              lineHeight: 1,
            }}
          >
            {dateTime}
          </div>
        </div>

        {/* Rally wordmark — bottom right, three-ring mark. The card
              background is brand teal, so the bands are inverted from the
              standard mark (cream outer, teal middle, cream centre) instead
              of teal outer, or the outer band would disappear into the card. */}
        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            alignItems: "center",
            flexShrink: 0,
          }}
        >
          <svg
            width={52}
            height={52}
            viewBox="0 0 100 100"
            style={{ marginRight: 20, flexShrink: 0, opacity: 0.6 }}
          >
            <circle cx="50" cy="50" r="50" fill={CREAM} />
            <circle cx="50" cy="50" r="38.5" fill={BG} />
            <circle cx="50" cy="50" r="27" fill={CREAM} />
          </svg>
          <div
            style={{
              display: "flex",
              fontSize: 96,
              fontWeight: 700,
              color: CREAM,
              letterSpacing: -3,
              lineHeight: 1,
            }}
          >
            Rally
          </div>
        </div>
      </div>,
      {
        width: WIDTH,
        height: HEIGHT,
        fonts,
        headers: { "cache-control": CACHE_CONTROL },
      },
    );
  } catch (error) {
    console.error("Failed to generate activity card image", error);
    return new Response("Failed to generate activity card image", {
      status: 500,
    });
  }
}
