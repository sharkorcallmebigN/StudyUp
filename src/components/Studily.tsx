import { cn } from "../lib/utils";

/**
 * Studily: the StudyUp study buddy. A friendly yellow pencil with a pink eraser,
 * a sharpened tip, small arms, and a simple face. Drawn in SVG so it stays
 * sharp at any size and needs no image files.
 */
export function Studily({
  size = 64,
  className,
  title,
}: {
  size?: number;
  className?: string;
  title?: string;
}) {
  const decorative = !title;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 164"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("select-none overflow-visible", className)}
      role={decorative ? undefined : "img"}
      aria-hidden={decorative ? true : undefined}
      aria-label={title}
    >
      {title && <title>{title}</title>}

      {/* Small coil binding just for a pencil feel */}
      <g stroke="#5b3b22" strokeLinecap="round">
        {/* Left arm, resting on the hip */}
        <path d="M43 88c-10 2-17 6-20 13" strokeWidth="4.2" />
        {/* Right arm, waving hello */}
        <path d="M77 73c10-2 18-8 22-18" strokeWidth="4.2" />
      </g>
      <circle cx="22" cy="103" r="6.2" fill="#ffd869" stroke="#5b3b22" strokeWidth="3.2" />
      <circle cx="101" cy="53" r="6.6" fill="#ffd869" stroke="#5b3b22" strokeWidth="3.2" />

      {/* Pink eraser */}
      <path d="M42 19c0-8 6-13 18-13s18 5 18 13v13H42V19Z" fill="#ff8fb1" />
      <path d="M47 9.5c2.4-2.2 6-3.3 9.5-3.3 2 0 3.8.3 5.2.8-3.2.6-5.8 2-7.6 4.2-1.9-.9-4.3-1.4-7.1-1.7Z" fill="#ffc0d4" opacity="0.85" />

      {/* Metal ferrule */}
      <rect x="41" y="30" width="38" height="15" rx="3.2" fill="#d3dbea" />
      <rect x="41" y="30" width="38" height="4.2" rx="2.1" fill="#e8edf6" />
      <path d="M50 32v11M60 32v11M70 32v11" stroke="#9aa8c0" strokeWidth="1.7" strokeLinecap="round" opacity="0.85" />

      {/* Yellow pencil body */}
      <rect x="42" y="43" width="36" height="73" rx="5.5" fill="#ffc83d" />
      <rect x="46.5" y="47" width="6" height="64" rx="3" fill="#ffe58a" opacity="0.9" />
      <rect x="69" y="47" width="5" height="64" rx="2.5" fill="#e9a71c" opacity="0.75" />

      {/* Sharpened wood and graphite tip */}
      <path d="M42 113h36L60 142 42 113Z" fill="#f7d9a8" />
      <path d="M60 113h18L60 142V113Z" fill="#e7bd83" />
      <path d="M53.6 132h12.8L60 144 53.6 132Z" fill="#3b3442" />
      <path d="M57.5 137.4h5L60 144l-2.5-6.6Z" fill="#5a5266" />

      {/* Face */}
      <g>
        <path d="M47.5 64.8c3-2.3 6.2-2.6 9.3-.8M63.2 64c3.1-1.8 6.3-1.5 9.3.8" stroke="#5b3b22" strokeWidth="2.1" strokeLinecap="round" />
        <circle cx="52.2" cy="71.2" r="2.7" fill="#3a2a1e" />
        <circle cx="67.8" cy="71.2" r="2.7" fill="#3a2a1e" />
        <circle cx="51.3" cy="70.2" r="0.9" fill="#ffffff" />
        <circle cx="66.9" cy="70.2" r="0.9" fill="#ffffff" />
        <circle cx="46.4" cy="78.4" r="3.3" fill="#ff9a7a" opacity="0.42" />
        <circle cx="73.6" cy="78.4" r="3.3" fill="#ff9a7a" opacity="0.42" />
        <path d="M52 80.2c2.2 4 5 6 8 6s5.8-2 8-6" stroke="#5b3b22" strokeWidth="2.6" strokeLinecap="round" />
      </g>
    </svg>
  );
}

/**
 * Studily in a warm rounded tile. Use this for avatars and small helper cards
 * so the mascot keeps the same look on light and dark themes.
 */
export function StudilyAvatar({
  size = 40,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-grid shrink-0 place-items-center rounded-2xl border border-[#FFC233]/60 bg-gradient-to-br from-[#fff7dd] via-[#FFD87A] to-[#FFC233] shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_8px_20px_-12px_rgba(255,194,51,0.55)]",
        className,
      )}
      style={{ width: size, height: size }}
    >
      <Studily size={Math.round(size * 0.98)} />
    </span>
  );
}

export default Studily;
