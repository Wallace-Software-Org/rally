import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  getMyNotificationEmails,
  getProfileById,
} from "@/lib/queries/profiles";
import EditProfileForm from "@/components/profile/edit-profile-form";
import BackButton from "@/components/ui/back-button";
import { getProfileUrlPrefix } from "@/lib/utils/site-url";

export default async function EditProfilePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // notification_emails is owner-only and not selectable, so it comes from
  // get_my_notification_emails() rather than the profile row.
  const [profile, notificationEmails] = await Promise.all([
    getProfileById(user.id),
    getMyNotificationEmails(supabase),
  ]);
  if (!profile) redirect("/login");

  // The real profile route, host included, minus the scheme: the field shows
  // where the username lands, not a copyable URL, and https:// in front of it
  // is noise. Resolved here so the server and client renders agree.
  const profileUrlPrefix = getProfileUrlPrefix();

  return (
    <>
      <BackButton />
      <EditProfileForm
        profile={{ ...profile, notification_emails: notificationEmails }}
        profileUrlPrefix={profileUrlPrefix}
      />
    </>
  );
}
