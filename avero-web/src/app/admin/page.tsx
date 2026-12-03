"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/providers/AuthProvider";

export default function AdminPage() {
  const router = useRouter();
  const { user, isLoading, logout } = useAuth();

  useEffect(() => {
    if (isLoading) return;
    if (!user || user.role !== "admin") {
      router.replace("/login");
    }
  }, [user, isLoading, router]);

  if (isLoading || !user || user.role !== "admin") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream text-teal-navy">
        <p className="font-serif text-lg">Checking admin authorization…</p>
      </div>
    );
  }

  function handleLogout() {
    logout();
    router.push("/login");
  }

  return (
    <div className="flex min-h-screen flex-col bg-cream text-foreground">
      {/* Simple Admin Header (NOT the traveller navbar) */}
      <header className="sticky top-0 z-50 w-full border-b border-border/60 bg-cream/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <div
              aria-hidden="true"
              className="flex size-8 items-center justify-center rounded-lg bg-teal-navy shadow-sm"
            >
              <svg viewBox="0 0 32 32" className="size-5" fill="none">
                <path
                  d="M5 10.2 27.5 5 10.2 16.3l4.7-1.1L5 27l5.8-9.2 8.5-5.3-9.1 1.8L5 10.2Z"
                  fill="var(--amber)"
                />
                <path
                  d="m5 10.2 14.3 2.3-9.1 5.3-5.2-7.6Z"
                  fill="var(--primary-foreground)"
                />
              </svg>
            </div>
            <span className="font-serif text-2xl font-semibold tracking-tight text-teal-navy">
              Avero Admin
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs font-medium text-teal-navy/80">
              {user.email}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-full bg-teal-navy px-4 py-1.5 text-xs font-semibold text-cream transition-colors hover:bg-teal-navy/90"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      {/* Main Admin Content */}
      <main className="avero-gradient flex flex-1 items-center justify-center p-6 sm:p-12">
        <div className="flex w-full max-w-md flex-col items-center justify-center rounded-3xl border border-border/80 bg-card p-10 text-center shadow-sm sm:p-14">
          <div className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-amber/20 text-teal-navy">
            <svg
              viewBox="0 0 24 24"
              className="size-7"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="3" y="4" width="18" height="16" rx="2" />
              <path d="m9 12 2 2 4-4" />
            </svg>
          </div>
          <h1 className="font-serif text-2xl font-bold tracking-tight text-teal-navy sm:text-3xl">
            Admin Verification Queue - coming soon
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Manage business partner applications and listings verification.
          </p>
        </div>
      </main>
    </div>
  );
}
