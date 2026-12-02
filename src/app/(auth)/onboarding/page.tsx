import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import OnboardingFlow from './onboarding-flow'

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>
}) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const params = await searchParams
  const redirectTo =
    params.next ?? (params.activityId ? `/activity/${params.activityId}` : '/')

  const meta = user.user_metadata ?? {}
  const defaultName = (meta.full_name || meta.name || '') as string

  return (
    <OnboardingFlow
      defaultName={defaultName}
      redirectTo={redirectTo}
    />
  )
}
