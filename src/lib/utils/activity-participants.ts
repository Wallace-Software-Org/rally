type ParticipantWithProfile<Profile> = {
  id: string;
  user_id: string;
  profiles: Profile | null;
};

// The exact error joinActivity returns when the atomic capacity check rejects a
// join. The UI keys its immediate "Full" state off this so a rejected join
// reflects Full even before realtime catches up.
export const ACTIVITY_FULL_ERROR = "This activity is full";

// The exact error joinActivity returns when join_activity() refuses because the
// activity has ended (see activity-lifecycle), and leaveActivity returns after
// the end. Join surfaces key their ended state off it.
export const ACTIVITY_ENDED_ERROR = "This activity has ended";

// A user can appear at most once per activity (DB unique constraint), so user_id
// is the identity key. Keeps the first occurrence, preserving order. The realtime
// hook already dedupes its returned list; this guards the render boundary so a
// strip can never show the same person twice regardless of how it was assembled.
export function dedupeByUserId<T extends { user_id: string }>(list: T[]): T[] {
  const seen = new Set<string>();
  return list.filter((item) => {
    if (seen.has(item.user_id)) return false;
    seen.add(item.user_id);
    return true;
  });
}

// Shared base for every "log in, then come back to this activity" link: sets
// `next` to the activity so the OAuth callback (src/app/auth/callback/route.ts)
// returns the user there instead of the feed. `join` additionally auto-opens
// the join modal on arrival (quick-join); omit it for a plain return, such as
// the private-activity gate, which only needs the user back on the page to
// view it.
export function activityLoginHref(
  activityId: string,
  options: { join?: boolean } = {},
): string {
  const next = `/activity/${activityId}`;
  return options.join ? `/login?next=${next}&join=true` : `/login?next=${next}`;
}

// Quick-join login link for logged-out viewers. After Google OAuth the user
// returns to the activity and auto-joins via the next and join params.
export function quickJoinLoginHref(activityId: string): string {
  return activityLoginHref(activityId, { join: true });
}

// Availability label for an activity's capacity. Singular/plural aware:
// "Open" (no cap), "Full" (none left), "1 spot left", "2 spots left".
export function spotsLeftText(
  maxParticipants: number | null,
  participantCount: number,
): string {
  if (maxParticipants === null) return "Open";

  const spotsLeft = Math.max(0, maxParticipants - participantCount);
  if (spotsLeft === 0) return "Full";

  return `${spotsLeft} spot${spotsLeft === 1 ? "" : "s"} left`;
}

// Who was going, for a cancelled activity's card. `others` excludes the host:
// "No one else had joined", "1 person was going", "2 people were going".
export function wereGoingText(others: number): string {
  if (others === 0) return "No one else had joined";
  return others === 1 ? "1 person was going" : `${others} people were going`;
}

export function getParticipantsWithHostFirst<
  Participant extends ParticipantWithProfile<Profile>,
  Profile,
>({
  participants,
  creatorId,
  hostProfile,
  createHostParticipant,
}: {
  participants: Participant[];
  creatorId: string;
  hostProfile?: Profile | null;
  createHostParticipant?: (profile: Profile | null) => Participant;
}): Participant[] {
  const uniqueParticipants = dedupeByUserId(participants);

  const hostParticipant = uniqueParticipants.find(
    (participant) => participant.user_id === creatorId,
  );
  const otherParticipants = uniqueParticipants.filter(
    (participant) => participant.user_id !== creatorId,
  );

  if (hostParticipant) {
    return [
      hostProfile
        ? ({ ...hostParticipant, profiles: hostProfile } as Participant)
        : hostParticipant,
      ...otherParticipants,
    ];
  }

  if (createHostParticipant) {
    return [createHostParticipant(hostProfile ?? null), ...otherParticipants];
  }

  return otherParticipants;
}
