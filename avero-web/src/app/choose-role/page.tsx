"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/providers/AuthProvider";

export default function ChooseRolePage() {
  const router = useRouter();
  const { user, isLoading, setUserRole } = useAuth();

  useEffect(() => {
    if (isLoading) return;

    if (!user) {
      router.replace("/login");
      return;
    }

    if (user.role === "admin" || user.email.toLowerCase() === "admin@avero.com") {
      router.replace("/admin");
    }
  }, [user, isLoading, router]);

  if (isLoading || !user || user.role === "admin") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-cream">
        <div className="size-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </main>
    );
  }

  function handleSelectRole(role: "traveller" | "business") {
    setUserRole(role);
    if (role === "traveller") {
      router.push("/onboarding/trip-setup");
    } else {
      router.push("/business");
    }
  }

  return (
    <main className="flex min-h-screen flex-1 items-center justify-center bg-cream px-4 py-8 sm:px-6">
      <div className="w-full max-w-3xl flex flex-col items-center">
        {/* Brand Mark */}
        <div className="flex flex-col items-center text-center mb-8 sm:mb-10">
          <div
            aria-hidden="true"
            className="mb-4 flex size-12 items-center justify-center rounded-xl bg-teal-navy shadow-sm"
          >
            <svg viewBox="0 0 32 32" className="size-8" fill="none">
              <path
                d="M5 10.2 27.5 5 10.2 16.3l4.7-1.1L5 27l5.8-9.2 8.5-5.3-9.1 1.8L5 10.2Z"
                fill="#f2a93b"
              />
              <path
                d="m5 10.2 14.3 2.3-9.1 5.3-5.2-7.6Z"
                fill="#faf6f1"
              />
            </svg>
          </div>
          <span className="font-serif text-2xl font-semibold tracking-tight text-teal-navy">
            Avero
          </span>
          <p className="mt-1 text-xs text-teal-navy/70">
            Your journey, your way.
          </p>
        </div>

        {/* Heading */}
        <div className="text-center mb-8">
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold tracking-tight text-teal-navy">
            How will you use Avero?
          </h1>
          <p className="mt-2 text-sm text-teal-navy/70">
            Choose how you would like to get started.
          </p>
        </div>

        {/* Two large clickable cards */}
        <div className="grid w-full grid-cols-1 gap-5 sm:grid-cols-2">
          {/* Card 1: Traveller */}
          <button
            type="button"
            onClick={() => handleSelectRole("traveller")}
            className="group relative flex flex-col items-start rounded-2xl border-2 border-border/80 bg-card p-6 sm:p-8 text-left shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-terracotta hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta cursor-pointer"
          >
            <div className="mb-5 flex size-14 items-center justify-center rounded-2xl bg-cream text-teal-navy group-hover:bg-terracotta/10 group-hover:text-terracotta transition-colors">
              {/* Inline SVG: Compass */}
              <svg
                viewBox="0 0 24 24"
                className="size-7 stroke-current fill-none stroke-[1.8] stroke-linecap-round stroke-linejoin-round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="10" />
                <polygon
                  points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"
                  className="fill-current/20"
                />
              </svg>
            </div>
            <h2 className="font-serif text-xl sm:text-2xl font-semibold text-teal-navy group-hover:text-terracotta transition-colors">
              I&apos;m a Traveller
            </h2>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              Plan a personalised trip with local places.
            </p>
            <div className="mt-6 flex items-center gap-1.5 text-xs font-semibold text-terracotta">
              <span>Get started</span>
              <svg
                viewBox="0 0 24 24"
                className="size-4 stroke-current fill-none stroke-[2] stroke-linecap-round stroke-linejoin-round transition-transform group-hover:translate-x-1"
                aria-hidden="true"
              >
                <path d="M5 12h14" />
                <path d="m12 5 7 7-7 7" />
              </svg>
            </div>
          </button>

          {/* Card 2: Business */}
          <button
            type="button"
            onClick={() => handleSelectRole("business")}
            className="group relative flex flex-col items-start rounded-2xl border-2 border-border/80 bg-card p-6 sm:p-8 text-left shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-terracotta hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta cursor-pointer"
          >
            <div className="mb-5 flex size-14 items-center justify-center rounded-2xl bg-cream text-teal-navy group-hover:bg-terracotta/10 group-hover:text-terracotta transition-colors">
              {/* Inline SVG: Storefront */}
              <svg
                viewBox="0 0 24 24"
                className="size-7 stroke-current fill-none stroke-[1.8] stroke-linecap-round stroke-linejoin-round"
                aria-hidden="true"
              >
                <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                <path d="M9 22V12h6v10" />
              </svg>
            </div>
            <h2 className="font-serif text-xl sm:text-2xl font-semibold text-teal-navy group-hover:text-terracotta transition-colors">
              I own a local business
            </h2>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              List your restaurant, stay, shop or tour and reach visitors.
            </p>
            <div className="mt-6 flex items-center gap-1.5 text-xs font-semibold text-terracotta">
              <span>List your business</span>
              <svg
                viewBox="0 0 24 24"
                className="size-4 stroke-current fill-none stroke-[2] stroke-linecap-round stroke-linejoin-round transition-transform group-hover:translate-x-1"
                aria-hidden="true"
              >
                <path d="M5 12h14" />
                <path d="m12 5 7 7-7 7" />
              </svg>
            </div>
          </button>
        </div>
      </div>
    </main>
  );
}
