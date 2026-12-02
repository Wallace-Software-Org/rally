// OAuth redirect target — Google sends the user back here with ?code=... after they approve access.
// This is the second leg of the PKCE flow: we swap the one-time code for access + refresh tokens.
import { createClient } from '@/lib/supabase/server'
import { NextResponse, type NextRequest } from 'next/server'
import { writeProfileWithUsername } from '@/lib/queries/profiles'

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const next = searchParams.get('next')
  const join = searchParams.get('join')

  if (code) {
    const supabase = await createClient()

    // Exchanges the code for a session; sets the auth cookies on the response via setAll
    const { error } = await supabase.auth.exchangeCodeForSession(code)

    if (!error) {
      // Re-fetch the verified user after the session is established
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (user) {
        // Check whether this user has already completed onboarding
        // maybeSingle() returns null (not an error) when no row is found
        const { data: profile } = await supabase
          .from('profiles')
          .select('id')
          .eq('id', user.id)
          .maybeSingle()

        // `next` is only ever trusted when it points at an activity (set by
        // activityLoginHref, src/lib/utils/activity-participants.ts): the
        // quick-join flow (join=true, auto-opens the join modal) and the
        // private-activity gate (plain view) both set it this way, so this is
        // the one check that returns either flow to the right activity instead
        // of the feed.
        const isActivityReturn = typeof next === 'string' && next.startsWith('/activity/')
        const isQuickJoin = join === 'true' && isActivityReturn

        if (!profile) {
          if (isQuickJoin) {
            // New user via quick-join: create a minimal profile and skip the
            // onboarding flow. The username comes from the shared generator
            // (availability check, 20-char cap, short-name fallback, random
            // suffix, retry on a unique clash), same as onboarding.
            const displayName = (
              (user.user_metadata?.full_name as string | undefined) ??
              (user.user_metadata?.name as string | undefined) ??
              ''
            ).trim()
            const { username, error: insertError } =
              await writeProfileWithUsername(supabase, displayName, (u) =>
                supabase.from('profiles').insert({
                  id: user.id,
                  full_name: displayName || null,
                  username: u,
                }),
              )
            if (insertError) {
              // Never continue without a profile: log it and fall back to
              // onboarding, which creates the profile itself and then returns
              // the user to the activity.
              console.error('Quick-join profile insert failed', {
                userId: user.id,
                username,
                code: insertError.code,
                message: insertError.message,
              })
              return NextResponse.redirect(
                new URL(
                  `/onboarding?next=${encodeURIComponent(next as string)}`,
                  origin,
                ),
              )
            }
            return NextResponse.redirect(new URL(`${next}?join=true`, origin))
          }
          // A brand new user from a plain activity return (e.g. the private
          // gate) still completes onboarding first; there is no activity to
          // return to yet without a profile.
          return NextResponse.redirect(new URL('/onboarding', origin))
        }

        if (isQuickJoin) {
          return NextResponse.redirect(new URL(`${next}?join=true`, origin))
        }

        if (isActivityReturn) {
          return NextResponse.redirect(new URL(next as string, origin))
        }
      }

      return NextResponse.redirect(new URL('/', origin))
    }
  }

  // Code missing or exchange failed — send back to login with an error flag
  return NextResponse.redirect(new URL('/login?error=auth', origin))
}
