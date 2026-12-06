export function VerifiedBusinessBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-terracotta/25 bg-amber/20 px-2.5 py-0.5 text-[11px] font-semibold text-terracotta">
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        fill="none"
        className="size-3"
      >
        <path
          d="m3.25 8 3 3 6.5-6.5"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle
          cx="8"
          cy="8"
          r="6.25"
          stroke="currentColor"
          strokeWidth="1.2"
        />
      </svg>
      Local Partner
    </span>
  );
}
