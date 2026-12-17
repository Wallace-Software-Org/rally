// Takes the Join/Leave area's place once an activity has ended (see
// activity-lifecycle): a plain line in a bordered box, deliberately not a
// disabled button, since there is nothing left to press.
export default function EndedNotice() {
  return (
    <p className="w-full rounded-xl border border-brand-border px-4 py-3 text-center text-sm text-brand-muted">
      This activity has ended
    </p>
  );
}
