import { cn } from "@/lib/utils";

export function LogoMark({ size = 36, className }: { size?: number; className?: string }) {
  // The gradient is painted with CSS (not an SVG <linearGradient>): several marks can be on the page
  // at once, some inside display:none containers, which breaks shared SVG gradient ids.
  return (
    <span
      className={cn("inline-grid shrink-0 place-items-center", className)}
      style={{ width: size, height: size, borderRadius: size * 0.3, background: "linear-gradient(135deg,#9A7BFF 0%,#6638F5 55%,#4522AD 100%)" }}
      aria-hidden
    >
      <svg width={size} height={size} viewBox="0 0 40 40">
        <path
          d="M20 8.5c.9 5.6 3.9 8.6 9.5 9.5-5.6.9-8.6 3.9-9.5 9.5-.9-5.6-3.9-8.6-9.5-9.5 5.6-.9 8.6-3.9 9.5-9.5Z"
          fill="#fff"
        />
        <circle cx="29.5" cy="29" r="3.2" fill="#FFCF33" />
      </svg>
    </span>
  );
}

export function Logo({ className, size = 34 }: { className?: string; size?: number }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark size={size} />
      <span className="font-display text-[1.45rem] leading-none font-extrabold tracking-tight">
        lumi
      </span>
    </span>
  );
}

/**
 * Shared SVG paint servers, rendered once in the root layout (never inside display:none, which would
 * break every url(#id) reference to them).
 */
export function BrandDefs() {
  return (
    <svg width="0" height="0" aria-hidden focusable="false" style={{ position: "absolute", width: 0, height: 0, overflow: "hidden" }}>
      <defs>
        <radialGradient id="lumi-body" cx="35%" cy="30%" r="75%">
          <stop offset="0" stopColor="#B9A2FF" />
          <stop offset="0.5" stopColor="#7A52FF" />
          <stop offset="1" stopColor="#4F2BD0" />
        </radialGradient>
        <radialGradient id="lumi-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#FFCF33" stopOpacity="0.55" />
          <stop offset="1" stopColor="#FFCF33" stopOpacity="0" />
        </radialGradient>
      </defs>
    </svg>
  );
}

/** Lumi, the mascot: a little ball of light. Used in empty states and as the tutor's avatar. */
export function Mascot({
  size = 96,
  mood = "happy",
  className,
}: {
  size?: number;
  mood?: "happy" | "thinking" | "wow" | "sleep";
  className?: string;
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" className={className} aria-hidden>
      <circle cx="60" cy="64" r="54" fill="url(#lumi-glow)" />
      {/* antenna spark */}
      <path d="M60 30 C 60 20, 66 14, 72 12" stroke="#6638F5" strokeWidth="3.5" fill="none" strokeLinecap="round" />
      <path
        d="M74 4c.6 3.4 2.4 5.2 5.8 5.8-3.4.6-5.2 2.4-5.8 5.8-.6-3.4-2.4-5.2-5.8-5.8 3.4-.6 5.2-2.4 5.8-5.8Z"
        fill="#FFCF33"
      />
      {/* body */}
      <circle cx="60" cy="68" r="38" fill="url(#lumi-body)" />
      <ellipse cx="46" cy="52" rx="10" ry="6" fill="#fff" opacity="0.25" transform="rotate(-25 46 52)" />
      {/* cheeks */}
      <circle cx="38" cy="78" r="5.5" fill="#FF6FB5" opacity="0.55" />
      <circle cx="82" cy="78" r="5.5" fill="#FF6FB5" opacity="0.55" />
      {/* eyes */}
      {mood === "sleep" ? (
        <>
          <path d="M42 68 q6 5 12 0" stroke="#17152A" strokeWidth="3.5" fill="none" strokeLinecap="round" />
          <path d="M66 68 q6 5 12 0" stroke="#17152A" strokeWidth="3.5" fill="none" strokeLinecap="round" />
        </>
      ) : (
        <>
          <ellipse cx="48" cy="67" rx="7" ry={mood === "wow" ? 9 : 8} fill="#fff" />
          <ellipse cx="72" cy="67" rx="7" ry={mood === "wow" ? 9 : 8} fill="#fff" />
          <circle cx={mood === "thinking" ? 50 : 49} cy={mood === "thinking" ? 64 : 68} r="4" fill="#17152A" />
          <circle cx={mood === "thinking" ? 74 : 73} cy={mood === "thinking" ? 64 : 68} r="4" fill="#17152A" />
          <circle cx="50.5" cy="65.5" r="1.4" fill="#fff" />
          <circle cx="74.5" cy="65.5" r="1.4" fill="#fff" />
        </>
      )}
      {/* mouth */}
      {mood === "wow" ? (
        <ellipse cx="60" cy="86" rx="5" ry="6" fill="#17152A" />
      ) : mood === "thinking" ? (
        <path d="M53 87 h12" stroke="#17152A" strokeWidth="3.5" strokeLinecap="round" />
      ) : (
        <path d="M51 83 q9 9 18 0" stroke="#17152A" strokeWidth="3.5" fill="none" strokeLinecap="round" />
      )}
    </svg>
  );
}
