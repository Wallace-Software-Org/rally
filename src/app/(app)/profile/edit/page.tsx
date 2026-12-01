import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getProfileById } from "@/lib/queries/profiles";
import EditProfileForm from "@/components/profile/edit-profile-form";
import BackButton from "@/components/ui/back-button";
import { getSiteUrl } from "@/lib/utils/site-url";

export default async function EditProfilePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const profile = await getProfileById(user.id);
  if (!profile) redirect("/login");

  // The real profile route, host included, minus the scheme: the field shows
  // where the username lands, not a copyable URL, and https:// in front of it
  // is noise. Resolved here so the server and client renders agree.
  const profileUrlPrefix = `${getSiteUrl().replace(/^https?:\/\//, "")}/profile/`;

  return (
    <>
      <BackButton />
      <EditProfileForm profile={profile} profileUrlPrefix={profileUrlPrefix} />
    </>
  );
}
