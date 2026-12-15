export function getInitials(name: string | null | undefined): string {
  const trimmedName = name?.trim();

  if (!trimmedName) return "?";

  return trimmedName
    .split(/\s+/)
    .map((word) => word[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export function shouldBlurAvatarForViewer(
  viewerUserId: string | null,
  isHostAvatar: boolean,
): boolean {
  return viewerUserId === null && !isHostAvatar;
}

// Storage path for a new avatar upload: unique per upload (timestamped) inside
// the user's own folder, which the avatars bucket policies require.
export function avatarPath(
  userId: string,
  ext: string,
  now: number = Date.now(),
): string {
  return `${userId}/avatar-${now}.${ext}`;
}
