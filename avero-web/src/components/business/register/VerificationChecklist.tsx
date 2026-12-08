import {
  buildVerificationChecklist,
  type ChecklistTone,
  type VerificationChecklistInput,
} from "@/lib/verificationChecklist";

export { buildVerificationChecklist };

function ToneBadge({ tone }: { tone: ChecklistTone }) {
  if (tone === "pass") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-teal-navy/10 px-2.5 py-0.5 text-[11px] font-semibold text-teal-navy">
        <svg viewBox="0 0 24 24" className="size-3 stroke-current fill-none stroke-[2.5]">
          <polyline points="20 6 9 17 4 12" />
        </svg>
        Pass
      </span>
    );
  }
  if (tone === "warn") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber/25 px-2.5 py-0.5 text-[11px] font-semibold text-teal-navy">
        <svg viewBox="0 0 24 24" className="size-3 stroke-current fill-none stroke-2">
          <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
          <line x1="12" y1="9" x2="12" y2="13" />
          <line x1="12" y1="17" x2="12.01" y2="17" />
        </svg>
        Warn
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-terracotta/15 px-2.5 py-0.5 text-[11px] font-semibold text-terracotta">
      <svg viewBox="0 0 24 24" className="size-3 stroke-current fill-none stroke-2">
        <circle cx="12" cy="12" r="10" />
        <line x1="12" y1="8" x2="12" y2="12" />
        <line x1="12" y1="16" x2="12.01" y2="16" />
      </svg>
      Missing
    </span>
  );
}

export function VerificationChecklist(props: VerificationChecklistInput) {
  const items = buildVerificationChecklist(props);

  return (
    <div className="rounded-3xl border border-border/80 bg-card p-5 shadow-xs sm:p-6">
      <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-3">
        <div>
          <h3 className="font-serif text-base font-semibold text-teal-navy">
            Verification checklist
          </h3>
          <p className="text-xs text-muted-foreground">
            Live trust signals evaluated for this listing.
          </p>
        </div>
      </div>

      <ul className="mt-4 divide-y divide-border/50">
        {items.map((item) => (
          <li
            key={item.id}
            className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
          >
            <div className="min-w-0">
              <p className="text-xs font-semibold text-teal-navy">
                {item.label}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground leading-relaxed">
                {item.detail}
              </p>
            </div>
            <div className="shrink-0 pt-0.5">
              <ToneBadge tone={item.tone} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
