'use server'

import { createClient } from '@/lib/supabase/server'
import { isValidSport } from '@/lib/utils/activity-validation'
import { normalizeSportKeys } from '@/lib/utils/sport-config'
import { writeProfileWithUsername } from '@/lib/queries/profiles'

export async function createProfile({
  full_name,
  sports,
  bio,
  instagram_handle,
}: {
  full_name: string
  sports: string[]
  bio: string
  instagram_handle: string
}): Promise<{ error?: string }> {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return { error: 'Not authenticated' }

  const displayName = full_name.trim()
  if (!displayName) return { error: 'Display name is required' }

  // Same rule as updateProfile: lowercase keys (matching activities.sport),
  // and only activities in the current list.
  const sportKeys = normalizeSportKeys(sports)
  if (!sportKeys.every(isValidSport)) {
    return { error: 'Choose activities from the list' }
  }

  // Onboarding no longer asks for a username: it is generated from the
  // display name (shared with the quick-join callback) and stays editable in
  // Edit profile. A profile row that already exists (a repeat visit) keeps the
  // username it has.
  const { data: existing } = await supabase
    .from('profiles')
    .select('username')
    .eq('id', user.id)
    .maybeSingle()

  const { error } = await writeProfileWithUsername(
    supabase,
    displayName,
    (username) =>
      supabase.from('profiles').upsert(
        {
          id: user.id,
          full_name: displayName,
          username,
          bio: bio.trim() || null,
          instagram_handle: instagram_handle.replace(/^@/, '').trim() || null,
          sports: sportKeys,
        },
        { onConflict: 'id' },
      ),
    { fixedUsername: existing?.username },
  )

  if (error) return { error: error.message }
  return {}
}
