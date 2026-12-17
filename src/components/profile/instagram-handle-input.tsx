// The Instagram handle input shared by onboarding and Edit profile, so the two
// can't drift: a fixed muted "@" inside the field, placeholder "yourhandle"
// (so nobody wonders whether to type the @), and "@" plus whitespace stripped
// as the user types. onChange receives the cleaned handle.
//
// Only the input is shared. Each screen keeps its own label, "(optional)"
// note, helper text, and look: pass the input's classes in className, minus
// the left padding, which this component sets (pl-7) to clear the "@".
export function cleanInstagramHandle(value: string): string {
  return value.replace(/[@\s]/g, "");
}

export default function InstagramHandleInput({
  id,
  value,
  onChange,
  className,
}: {
  id?: string;
  value: string;
  onChange: (handle: string) => void;
  className: string;
}) {
  return (
    <div className="relative">
      <span
        aria-hidden="true"
        className="absolute left-4 top-1/2 -translate-y-1/2 text-sm text-brand-muted select-none"
      >
        @
      </span>
      <input
        id={id}
        type="text"
        value={value}
        onChange={(e) => onChange(cleanInstagramHandle(e.target.value))}
        placeholder="yourhandle"
        className={`pl-7 ${className}`}
      />
    </div>
  );
}
