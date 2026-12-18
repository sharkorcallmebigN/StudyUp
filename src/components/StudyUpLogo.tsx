import { cn } from "../lib/utils";

/**
 * StudyUp brand mark: an open book whose pages rise into an upward arrow.
 * One color, bold geometric shapes, sharp at favicon size.
 */
export const STUDYUP_MARK_PATH =
  "M32 4L52 26H42V37H22V26H12L32 4ZM5 39L27 45V58L5 52V39ZM59 39L37 45V58L59 52V39Z";

export function StudyUpMark({
  className,
  title,
}: {
  className?: string;
  title?: string;
}) {
  const decorative = !title;
  return (
    <svg
      viewBox="0 0 64 64"
      xmlns="http://www.w3.org/2000/svg"
      fill="currentColor"
      className={cn("block", className)}
      role={decorative ? undefined : "img"}
      aria-hidden={decorative ? true : undefined}
      aria-label={title}
    >
      {title && <title>{title}</title>}
      <path d={STUDYUP_MARK_PATH} />
    </svg>
  );
}

/**
 * Deep dark rounded-square badge with the StudyUp accent mark.
 * Works on light and dark backgrounds, so the same badge is used in the
 * app header, sidebar, sign-in page, and app icons.
 */
export function StudyUpBadge({
  size = 36,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-grid shrink-0 place-items-center overflow-hidden rounded-[27%] bg-[#131627] shadow-[0_8px_22px_-10px_rgba(19,22,39,0.75)] ring-1 ring-white/10",
        className,
      )}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <StudyUpMark className="h-[74%] w-[74%] text-[#a18afb]" />
    </span>
  );
}

export default StudyUpMark;
