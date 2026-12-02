import { toKnownSport } from "@/lib/utils/sport-config";

// Emoji are stripped — @vercel/og/satori requires a dedicated emoji font
// (e.g. Noto Emoji) loaded in the ImageResponse fonts array to render them.
// Add an emoji font to /public/fonts/ and the route's loadFonts() to re-enable.
const INVITE_PHRASES: Record<string, string> = {
  running: "Let's go running!",
  hiking: "Let's go hiking!",
  walking: "Let's go for a walk!",
  cycling: "Let's go cycling!",
  pickleball: "Let's go play pickleball!",
  tennis: "Let's go play tennis!",
  golf: "Let's go play golf!",
  camping: "Let's go camping!",
  paddleboard: "Let's go paddleboarding!",
  // Fallback for any stored activity no longer in the list.
  other: "Let's go!",
};

// An activity no longer in the list reads as Other ("Let's go!").
export function getInvitePhrase(sport: string): string {
  return INVITE_PHRASES[toKnownSport(sport)] ?? INVITE_PHRASES.other;
}
