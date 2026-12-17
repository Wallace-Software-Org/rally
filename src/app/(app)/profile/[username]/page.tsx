import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getProfileByUsername } from "@/lib/queries/profiles";
import ProfileView from "@/components/profile/profile-view";
import NowProvider from "@/components/ui/now-provider";
import { requestNow } from "@/lib/utils/activity-lifecycle";

export default async function ProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ username: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { username } = await params;
  const query = await searchParams;
  const supabase = await createClient();

  // The viewer is resolved first: the profile query needs it to decide whether
  // to fetch the owner-only Attending list at all.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const profile = await getProfileByUsername(username, user?.id ?? null);

  if (!profile) notFound();

  // Edit profile lands here with ?updated=1 after a save. Owner only: anyone
  // else opening a URL with the param sees nothing.
  const showUpdatedBanner =
    query.updated === "1" && !!user && user.id === profile.id;

  // One "now" per request: Upcoming/Past and Happening now depend on it, and
  // the client's first render must match this one (see NowProvider).
  const now = requestNow();

  return (
    <NowProvider now={now}>
      <ProfileView
        profile={profile}
        currentUserId={user?.id ?? null}
        showUpdatedBanner={showUpdatedBanner}
      />
    </NowProvider>
  );
}
