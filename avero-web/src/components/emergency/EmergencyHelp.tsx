"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { emergencyContacts } from "@/data/emergencyContacts";

function SosIcon() {
  return (
    <svg
      aria-hidden="true"
      className="size-4"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 3v2M5.64 5.64l1.42 1.42M3 12h2m14 0h2m-3.06-6.36-1.42 1.42" />
      <path d="M5 13a7 7 0 0 1 14 0v6H5z" />
      <path d="M9 16h6m-3-3v6" />
    </svg>
  );
}

export function EmergencyHelp() {
  const [isOpen, setIsOpen] = useState(false);
  const [portalElement, setPortalElement] = useState<HTMLElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  const allInOneContact = emergencyContacts.find(
    (contact) => contact.number === "112"
  );
  const otherContacts = emergencyContacts.filter(
    (contact) => contact.number !== "112"
  );

  useEffect(() => {
    const frame = window.requestAnimationFrame(() =>
      setPortalElement(document.body)
    );
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!isOpen || !portalElement) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setIsOpen(false);
        return;
      }

      if (event.key !== "Tab" || !dialogRef.current) return;

      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((element) => element.getClientRects().length > 0);
      if (focusable.length === 0) {
        event.preventDefault();
        dialogRef.current.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const activeElement = document.activeElement;

      if (event.shiftKey && (activeElement === first || !dialogRef.current.contains(activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        (activeElement === last || !dialogRef.current.contains(activeElement))
      ) {
        event.preventDefault();
        first.focus();
      }
    };

    closeButtonRef.current?.focus();
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      if (triggerRef.current?.isConnected) triggerRef.current.focus();
    };
  }, [isOpen, portalElement]);

  function openPanel(event: MouseEvent<HTMLButtonElement>) {
    triggerRef.current = event.currentTarget;
    setIsOpen(true);
  }

  function closeFromBackdrop(event: MouseEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget) setIsOpen(false);
  }

  const panel = portalElement
    ? createPortal(
        <>
          <button
            type="button"
            aria-label="Emergency help"
            onClick={openPanel}
            className="fixed bottom-[calc(env(safe-area-inset-bottom)+1rem)] right-4 z-[60] inline-flex min-h-14 items-center justify-center gap-2 rounded-full bg-terracotta px-5 text-sm font-bold text-white shadow-lg transition-colors hover:bg-terracotta/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta sm:hidden"
          >
            <SosIcon />
            <span>SOS</span>
          </button>

          {isOpen && allInOneContact && (
            <div
              className="fixed inset-0 z-[100] flex items-end justify-center bg-teal-navy/55 p-0 sm:items-center sm:p-4"
              data-testid="emergency-backdrop"
              onClick={closeFromBackdrop}
            >
              <div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="emergency-help-title"
                tabIndex={-1}
                className="max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl bg-cream px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5 text-teal-navy shadow-2xl outline-none sm:rounded-3xl sm:p-7"
              >
                <div className="mb-5 flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-terracotta">
                      Traveller support
                    </p>
                    <h2
                      id="emergency-help-title"
                      className="mt-1 font-serif text-2xl font-semibold sm:text-3xl"
                    >
                      Emergency help
                    </h2>
                  </div>
                  <button
                    ref={closeButtonRef}
                    type="button"
                    aria-label="Close emergency help"
                    onClick={() => setIsOpen(false)}
                    className="flex size-11 shrink-0 items-center justify-center rounded-full text-teal-navy transition-colors hover:bg-teal-navy/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
                  >
                    <svg
                      aria-hidden="true"
                      className="size-5"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    >
                      <path d="m18 6-12 12M6 6l12 12" />
                    </svg>
                  </button>
                </div>

                <a
                  href={`tel:${allInOneContact.number}`}
                  className="flex min-h-20 items-center justify-between gap-4 rounded-2xl bg-terracotta px-5 py-4 text-white shadow-sm transition-colors hover:bg-terracotta/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
                >
                  <span>
                    <span className="block text-lg font-bold">
                      Call {allInOneContact.number}
                    </span>
                    <span className="mt-0.5 block text-sm text-white/90">
                      One number for police, fire and ambulance
                    </span>
                  </span>
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/15">
                    <SosIcon />
                  </span>
                </a>

                <ul aria-label="Other emergency numbers" className="mt-4 space-y-2">
                  {otherContacts.map((contact) => {
                    const isTouristHelpline = contact.number === "1363";
                    return (
                      <li
                        key={contact.number}
                        className={`flex min-h-16 items-center justify-between gap-3 rounded-2xl border px-4 py-3 ${
                          isTouristHelpline
                            ? "border-terracotta/40 bg-terracotta/10"
                            : "border-teal-navy/10 bg-white/80"
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="font-semibold">{contact.label}</p>
                          <p className="text-xs leading-relaxed text-teal-navy/70">
                            {contact.description}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-3">
                          <span className="font-bold tabular-nums">
                            {contact.number}
                          </span>
                          <a
                            href={`tel:${contact.number}`}
                            className="inline-flex min-h-11 items-center justify-center rounded-full border border-terracotta/40 px-4 text-sm font-semibold text-terracotta transition-colors hover:bg-terracotta hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
                          >
                            Call
                          </a>
                        </div>
                      </li>
                    );
                  })}
                </ul>

                <div className="mt-4 rounded-2xl border border-teal-navy/10 bg-white/75 p-4">
                  <p className="text-sm font-semibold leading-relaxed">
                    Stay calm. Say where you are. Say what happened. Stay on
                    the line.
                  </p>
                </div>
                <p className="mt-4 text-center text-xs leading-relaxed text-teal-navy/65">
                  In a real emergency, call from your phone. This demo only
                  shows the numbers.
                </p>
              </div>
            </div>
          )}
        </>,
        portalElement
      )
    : null;

  return (
    <>
      <button
        type="button"
        aria-label="Emergency help"
        onClick={openPanel}
        className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full bg-terracotta px-3 text-xs font-bold text-white shadow-sm transition-colors hover:bg-terracotta/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
      >
        <SosIcon />
        <span>SOS</span>
      </button>
      {panel}
    </>
  );
}
