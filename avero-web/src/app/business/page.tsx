"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/providers/AuthProvider";
import { useBusiness } from "@/providers/BusinessProvider";
import { CATEGORY_REQUIREMENTS } from "@/lib/businessTypes";
import { runBusinessVerificationCheck } from "@/lib/verifyBusinessClient";

function formatDate(dateStr?: string): string {
  if (!dateStr) return "";
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return dateStr;
  }
}

function formatDateTime(dateStr?: string): string {
  if (!dateStr) return "";
  try {
    const d = new Date(dateStr);
    return d.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return dateStr;
  }
}

const SAMPLE_REJECTION_REASON =
  "License document scan is blurry. Please upload a clearer photo or PDF and resubmit.";

const isDemoMode = process.env.NEXT_PUBLIC_DEMO_MODE === "true";

export default function BusinessStatusPage() {
  const router = useRouter();
  const { user, isLoading: authLoading, logout } = useAuth();
  const {
    getBusinessByOwner,
    refreshBusinesses,
    approveBusiness,
    rejectBusiness,
    markBusinessPending,
    updateBusinessVerification,
    deleteBusiness,
    isLoading: businessLoading,
  } = useBusiness();

  const [isRechecking, setIsRechecking] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const isLoading = authLoading || businessLoading;
  const business = user?.email ? getBusinessByOwner(user.email) : undefined;

  // Sync state when tab regains focus or visibility
  useEffect(() => {
    const handleSync = () => {
      refreshBusinesses();
    };
    window.addEventListener("focus", handleSync);
    window.addEventListener("visibilitychange", handleSync);
    return () => {
      window.removeEventListener("focus", handleSync);
      window.removeEventListener("visibilitychange", handleSync);
    };
  }, [refreshBusinesses]);

  // Route protection
  useEffect(() => {
    if (isLoading) return;
    if (!user || user.role !== "business") {
      router.replace("/login");
      return;
    }
    if (!business) {
      router.replace("/business/register");
    }
  }, [user, isLoading, business, router]);

  if (isLoading || !user || user.role !== "business") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream text-teal-navy">
        <p className="font-serif text-lg">Checking business credentials…</p>
      </div>
    );
  }

  if (!business) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream text-teal-navy">
        <p className="font-serif text-lg">Redirecting to registration…</p>
      </div>
    );
  }

  const categoryLabel =
    CATEGORY_REQUIREMENTS[business.category]?.label || business.category;

  const isPending = business.status === "pending";
  const isVerified = business.status === "verified";
  const isRejected = business.status === "rejected";

  function handleLogout() {
    logout();
    router.push("/login");
  }

  async function handleRerunCheck() {
    if (!business || isRechecking) return;
    setIsRechecking(true);
    try {
      const outcome = await runBusinessVerificationCheck({
        name: business.name,
        ownerName: business.ownerName,
        phone: business.phone,
        category: business.category,
        area: business.area,
        address: business.address,
        priceRange: business.priceRange,
        interestTags: business.interestTags,
        description: business.description,
        licenseType: business.licenseType,
        licenseNumber: business.licenseNumber,
        licenseDocName: business.licenseDocName,
        gstNumber: business.gstNumber,
        link: business.websiteLink || business.socialLink,
      });
      updateBusinessVerification(business.id, outcome);
    } finally {
      setIsRechecking(false);
    }
  }

  function handleConfirmReset() {
    if (!business) return;
    deleteBusiness(business.id);
    try {
      if (typeof sessionStorage !== "undefined") {
        sessionStorage.removeItem("avero_business_draft");
      }
    } catch {
      // ignore sessionStorage errors
    }
    setConfirmResetOpen(false);
    router.push("/business/register");
  }

  const verificationSource = business.verificationSource ?? "not_run";
  const isCheckUnavailable =
    verificationSource === "service_unavailable" ||
    business.verificationNote === "Automatic check unavailable";

  return (
    <div className="flex min-h-screen flex-col bg-cream text-foreground">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-50 border-b border-border/60 bg-cream/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link
            href="/business"
            className="flex items-center gap-2.5 transition-opacity hover:opacity-90"
          >
            <div
              aria-hidden="true"
              className="flex size-8 items-center justify-center rounded-lg bg-teal-navy shadow-sm"
            >
              <svg viewBox="0 0 32 32" className="size-5" fill="none">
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
          </Link>

          {/* Business Header & Logout */}
          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="truncate text-xs font-semibold text-teal-navy max-w-[200px]">
                {business.name}
              </p>
              <p className="text-[10px] text-muted-foreground capitalize">
                {categoryLabel}
              </p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-semibold text-teal-navy shadow-sm transition-colors hover:bg-secondary cursor-pointer"
            >
              <svg
                viewBox="0 0 24 24"
                className="size-3.5 stroke-current fill-none stroke-[2] stroke-linecap-round stroke-linejoin-round"
              >
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="avero-gradient flex-1 px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <div className="mx-auto max-w-3xl space-y-6">
          {/* Top Business Title & Badge on Mobile */}
          <div className="flex flex-col items-start justify-between gap-2 sm:flex-row sm:items-center">
            <div>
              <h1 className="font-serif text-2xl font-bold tracking-tight text-teal-navy sm:text-3xl">
                {business.name}
              </h1>
              <p className="mt-1 text-xs text-muted-foreground">
                Managed by {business.ownerName} • {business.phone}
              </p>
            </div>
            <span className="inline-flex items-center rounded-full bg-teal-navy/10 px-3 py-1 text-xs font-semibold text-teal-navy">
              {categoryLabel}
            </span>
          </div>

          {/* 3-Step Progress Tracker */}
          <div className="rounded-3xl border border-border/80 bg-card p-6 shadow-sm sm:p-8">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Verification Progress
            </h2>
            <div className="mt-6 flex items-center justify-between">
              {/* Step 1: Submitted */}
              <div className="flex flex-1 flex-col items-center text-center">
                <div className="flex size-9 items-center justify-center rounded-full bg-teal-navy text-primary-foreground shadow-sm">
                  <svg
                    viewBox="0 0 24 24"
                    className="size-4 stroke-current fill-none stroke-[2.5]"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                </div>
                <span className="mt-2 text-xs font-semibold text-teal-navy">
                  Submitted
                </span>
              </div>

              {/* Connecting Line 1-2 */}
              <div
                className={`h-0.5 flex-1 transition-colors ${
                  isPending || isVerified
                    ? "bg-amber"
                    : isRejected
                    ? "bg-terracotta"
                    : "bg-border"
                }`}
              />

              {/* Step 2: Under review */}
              <div className="flex flex-1 flex-col items-center text-center">
                <div
                  className={`flex size-9 items-center justify-center rounded-full shadow-sm transition-colors ${
                    isVerified
                      ? "bg-teal-navy text-primary-foreground"
                      : isPending
                      ? "bg-amber text-teal-navy ring-4 ring-amber/20"
                      : "bg-terracotta text-primary-foreground ring-4 ring-terracotta/20"
                  }`}
                >
                  {isVerified ? (
                    <svg
                      viewBox="0 0 24 24"
                      className="size-4 stroke-current fill-none stroke-[2.5]"
                    >
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  ) : isPending ? (
                    <svg
                      viewBox="0 0 24 24"
                      className="size-4 stroke-current fill-none stroke-[2] animate-spin"
                    >
                      <path d="M21 12a9 9 0 1 1-6.219-8.56" />
                    </svg>
                  ) : (
                    <svg
                      viewBox="0 0 24 24"
                      className="size-4 stroke-current fill-none stroke-[2.5]"
                    >
                      <line x1="18" y1="6" x2="6" y2="18" />
                      <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                  )}
                </div>
                <span
                  className={`mt-2 text-xs font-semibold ${
                    isPending
                      ? "text-amber font-bold"
                      : isRejected
                      ? "text-terracotta font-bold"
                      : "text-teal-navy"
                  }`}
                >
                  {isRejected ? "Needs review" : "Under review"}
                </span>
              </div>

              {/* Connecting Line 2-3 */}
              <div
                className={`h-0.5 flex-1 transition-colors ${
                  isVerified ? "bg-teal-navy" : "bg-border"
                }`}
              />

              {/* Step 3: Verified */}
              <div className="flex flex-1 flex-col items-center text-center">
                <div
                  className={`flex size-9 items-center justify-center rounded-full shadow-sm transition-colors ${
                    isVerified
                      ? "bg-teal-navy text-primary-foreground ring-4 ring-teal-navy/20"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="size-4 stroke-current fill-none stroke-[2]"
                  >
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                    {isVerified && <polyline points="9 12 11 14 15 10" />}
                  </svg>
                </div>
                <span
                  className={`mt-2 text-xs font-semibold ${
                    isVerified ? "text-teal-navy font-bold" : "text-muted-foreground"
                  }`}
                >
                  Verified
                </span>
              </div>
            </div>
          </div>

          {/* Big Status Card */}
          {/* A) PENDING STATUS */}
          {isPending && (
            <div className="rounded-3xl border-2 border-amber/50 bg-amber/10 p-6 shadow-sm sm:p-8">
              <div className="flex items-start gap-4">
                <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-amber text-teal-navy shadow-sm">
                  <svg
                    viewBox="0 0 24 24"
                    className="size-6 stroke-current fill-none stroke-2 stroke-linecap-round stroke-linejoin-round"
                  >
                    <circle cx="12" cy="12" r="10" />
                    <polyline points="12 6 12 12 16 14" />
                  </svg>
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center rounded-full bg-amber px-2.5 py-0.5 text-[11px] font-bold text-teal-navy uppercase tracking-wider">
                      Pending Verification
                    </span>
                  </div>
                  <h2 className="mt-2 font-serif text-xl font-bold text-teal-navy sm:text-2xl">
                    {isCheckUnavailable
                      ? "Our automatic check is unavailable right now. A reviewer will check your listing."
                      : business.onlineCheckFound === true
                      ? "Your listing is under review."
                      : "We could not confirm your listing yet. A reviewer will check it."}
                  </h2>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Submitted on {formatDate(business.submittedAt)}.
                  </p>
                  {business.onlineCheckFound === true && (
                    <p className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1 text-xs font-medium text-teal-navy shadow-2xs">
                      <svg
                        viewBox="0 0 24 24"
                        className="size-3.5 shrink-0 stroke-current fill-none stroke-2"
                        aria-hidden="true"
                      >
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                      <span>We found your business online.</span>
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* B) VERIFIED STATUS */}
          {isVerified && (
            <div className="rounded-3xl border-2 border-teal-navy/40 bg-teal-navy/10 p-6 shadow-sm sm:p-8">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-4">
                  <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-teal-navy text-primary-foreground shadow-sm">
                    <svg
                      viewBox="0 0 24 24"
                      className="size-6 stroke-current fill-none stroke-[2.5] stroke-linecap-round stroke-linejoin-round"
                    >
                      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                      <polyline points="9 12 11 14 15 10" />
                    </svg>
                  </div>
                  <div>
                    <span className="inline-flex items-center rounded-full bg-teal-navy px-2.5 py-0.5 text-[11px] font-bold text-primary-foreground uppercase tracking-wider">
                      Verified Partner
                    </span>
                    <h2 className="mt-2 font-serif text-xl font-bold text-teal-navy sm:text-2xl">
                      Your listing is live! Travellers can now discover your business.
                    </h2>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Verified on {formatDate(business.reviewedAt || business.submittedAt)}.
                    </p>
                    {business.onlineCheckFound === true && (
                      <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1 text-xs font-medium text-teal-navy shadow-2xs">
                        <svg
                          viewBox="0 0 24 24"
                          className="size-3.5 shrink-0 stroke-current fill-none stroke-2"
                          aria-hidden="true"
                        >
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                        <span>We found your business online.</span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="shrink-0">
                  <Link
                    href="/business/dashboard"
                    className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-2.5 text-xs font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90"
                  >
                    <span>Go to dashboard</span>
                    <svg
                      viewBox="0 0 24 24"
                      className="size-3.5 stroke-current fill-none stroke-[2] stroke-linecap-round stroke-linejoin-round"
                      aria-hidden="true"
                    >
                      <path d="M5 12h14" />
                      <path d="m12 5 7 7-7 7" />
                    </svg>
                  </Link>
                </div>
              </div>
            </div>
          )}

          {/* C) REJECTED STATUS */}
          {isRejected && (
            <div className="rounded-3xl border-2 border-terracotta/40 bg-terracotta/10 p-6 shadow-sm sm:p-8">
              <div className="flex items-start gap-4">
                <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-terracotta text-primary-foreground shadow-sm">
                  <svg
                    viewBox="0 0 24 24"
                    className="size-6 stroke-current fill-none stroke-[2.5] stroke-linecap-round stroke-linejoin-round"
                  >
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                  </svg>
                </div>
                <div className="flex-1">
                  <span className="inline-flex items-center rounded-full bg-terracotta px-2.5 py-0.5 text-[11px] font-bold text-primary-foreground uppercase tracking-wider">
                    Action Required
                  </span>
                  <h2 className="mt-2 font-serif text-xl font-bold text-teal-navy sm:text-2xl">
                    Your listing was not approved.
                  </h2>

                  {/* Highlighted rejection box */}
                  <div className="mt-3.5 rounded-2xl border border-destructive/20 bg-card p-4 shadow-sm">
                    <p className="text-xs font-semibold uppercase tracking-wider text-destructive">
                      Reason for rejection:
                    </p>
                    <p className="mt-1 text-xs font-medium text-foreground leading-relaxed">
                      {business.rejectionReason || "Details did not meet our verification criteria."}
                    </p>
                  </div>

                  {/* Fix & Resubmit Button */}
                  <div className="mt-5">
                    <Link
                      href="/business/register?edit=true"
                      className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-2.5 text-xs font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90"
                    >
                      <span>Fix details and resubmit</span>
                      <svg
                        viewBox="0 0 24 24"
                        className="size-3.5 stroke-current fill-none stroke-[2] stroke-linecap-round stroke-linejoin-round"
                      >
                        <path d="M5 12h14" />
                        <path d="m12 5 7 7-7 7" />
                      </svg>
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Read-Only Summary of Submitted Details */}
          <div className="rounded-3xl border border-border/80 bg-card p-6 shadow-sm sm:p-8">
            <div className="flex items-center justify-between border-b border-border/60 pb-4">
              <div>
                <h3 className="font-serif text-lg font-semibold text-teal-navy">
                  Submitted Details
                </h3>
                <p className="text-xs text-muted-foreground">
                  The information currently saved for this listing.
                </p>
              </div>
              {isRejected && (
                <Link
                  href="/business/register?edit=true"
                  className="text-xs font-semibold text-primary underline-offset-2 hover:underline"
                >
                  Edit details
                </Link>
              )}
            </div>

            <dl className="mt-5 grid grid-cols-1 gap-y-4 gap-x-6 text-xs sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground">Category</dt>
                <dd className="mt-0.5 font-medium text-foreground">{categoryLabel}</dd>
              </div>

              <div>
                <dt className="text-muted-foreground">Area</dt>
                <dd className="mt-0.5 font-medium text-foreground">{business.area}</dd>
              </div>

              <div className="sm:col-span-2">
                <dt className="text-muted-foreground">Address</dt>
                <dd className="mt-0.5 font-medium text-foreground">{business.address}</dd>
              </div>

              <div>
                <dt className="text-muted-foreground">Price Range</dt>
                <dd className="mt-0.5 font-medium capitalize text-foreground">
                  {business.priceRange}
                </dd>
              </div>

              <div>
                <dt className="text-muted-foreground">License</dt>
                <dd className="mt-0.5 font-medium text-foreground">
                  {business.licenseType}: {business.licenseNumber}
                </dd>
              </div>

              {business.gstNumber && (
                <div>
                  <dt className="text-muted-foreground">GSTIN</dt>
                  <dd className="mt-0.5 font-medium uppercase text-foreground">
                    {business.gstNumber}
                  </dd>
                </div>
              )}

              <div>
                <dt className="text-muted-foreground">Uploaded Document</dt>
                <dd className="mt-0.5 flex items-center gap-1.5 font-medium text-foreground">
                  <svg
                    viewBox="0 0 24 24"
                    className="size-3.5 shrink-0 stroke-current fill-none stroke-2 text-primary"
                  >
                    <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
                    <polyline points="14 2 14 8 20 8" />
                  </svg>
                  <span className="truncate">
                    {business.licenseDocName || "Document attached"}
                  </span>
                </dd>
              </div>

              <div className="sm:col-span-2">
                <dt className="text-muted-foreground">Website / Social Link</dt>
                <dd className="mt-0.5 break-all font-medium text-foreground">
                  {business.websiteLink || business.socialLink ? (
                    <a
                      href={business.websiteLink || business.socialLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary underline"
                    >
                      {business.websiteLink || business.socialLink}
                    </a>
                  ) : (
                    <span className="text-muted-foreground">Not provided</span>
                  )}
                </dd>
              </div>

              <div className="sm:col-span-2">
                <dt className="text-muted-foreground">Interest Tags</dt>
                <dd className="mt-1.5 flex flex-wrap gap-1.5">
                  {business.interestTags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full bg-teal-navy px-2.5 py-0.5 text-[11px] font-medium text-primary-foreground capitalize"
                    >
                      {tag}
                    </span>
                  ))}
                </dd>
              </div>

              <div className="sm:col-span-2">
                <dt className="text-muted-foreground">Description</dt>
                <dd className="mt-0.5 italic text-foreground leading-relaxed">
                  {business.description}
                </dd>
              </div>
            </dl>
          </div>

          {/* Demo Controls (for presentation only) */}
          {isDemoMode && (
            <section
              aria-label="Demo controls (for presentation only)"
              className="rounded-3xl border-2 border-dashed border-amber/70 bg-card p-5 shadow-sm sm:p-6"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber/20 text-teal-navy">
                    <svg
                      viewBox="0 0 24 24"
                      className="size-4 stroke-current fill-none stroke-2 stroke-linecap-round stroke-linejoin-round"
                      aria-hidden="true"
                    >
                      <path d="M12 20h9" />
                      <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z" />
                    </svg>
                  </div>
                  <div>
                    <h3 className="font-serif text-base font-semibold text-teal-navy">
                      Demo controls (for presentation only)
                    </h3>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Switch listing verification status immediately in localStorage.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => markBusinessPending(business.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-all cursor-pointer ${
                      isPending
                        ? "bg-amber text-teal-navy ring-2 ring-amber/40 shadow-sm"
                        : "border border-amber/60 bg-amber/15 text-teal-navy hover:bg-amber/30"
                    }`}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className="size-3.5 stroke-current fill-none stroke-2"
                      aria-hidden="true"
                    >
                      <circle cx="12" cy="12" r="10" />
                      <polyline points="12 6 12 12 16 14" />
                    </svg>
                    <span>Mark as Pending</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => approveBusiness(business.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-all cursor-pointer ${
                      isVerified
                        ? "bg-teal-navy text-primary-foreground ring-2 ring-teal-navy/30 shadow-sm"
                        : "border border-teal-navy/40 bg-teal-navy/10 text-teal-navy hover:bg-teal-navy/20"
                    }`}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className="size-3.5 stroke-current fill-none stroke-[2.5]"
                      aria-hidden="true"
                    >
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                    <span>Approve</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => rejectBusiness(business.id, SAMPLE_REJECTION_REASON)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-all cursor-pointer ${
                      isRejected
                        ? "bg-terracotta text-primary-foreground ring-2 ring-terracotta/30 shadow-sm"
                        : "border border-terracotta/50 bg-terracotta/15 text-teal-navy hover:bg-terracotta/25"
                    }`}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className="size-3.5 stroke-current fill-none stroke-[2.5]"
                      aria-hidden="true"
                    >
                      <line x1="18" y1="6" x2="6" y2="18" />
                      <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                    <span>Reject</span>
                  </button>
                </div>
              </div>

              {/* Verification Details */}
              <div className="mt-5 rounded-2xl border border-border/70 bg-cream/60 p-4 space-y-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-teal-navy">
                      Verification details
                    </h4>
                    <p className="mt-1 text-xs font-medium text-foreground">
                      {verificationSource === "olostep_live" &&
                      business.verificationCheckedAt
                        ? `Automatic check ran at ${formatDateTime(
                            business.verificationCheckedAt
                          )}`
                        : verificationSource === "service_unavailable"
                        ? "Automatic check unavailable (service error)"
                        : "Automatic check did not run for this listing (older listing)"}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={isRechecking}
                    onClick={handleRerunCheck}
                    className="inline-flex items-center justify-center gap-1.5 self-start rounded-full border border-teal-navy/30 bg-card px-4 py-1.5 text-xs font-semibold text-teal-navy shadow-2xs transition-colors hover:bg-secondary disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer sm:self-center"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className={`size-3.5 stroke-current fill-none stroke-2 ${
                        isRechecking ? "animate-spin" : ""
                      }`}
                      aria-hidden="true"
                    >
                      <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
                      <path d="M21 3v5h-5" />
                    </svg>
                    <span>{isRechecking ? "Checking..." : "Re-run automatic check"}</span>
                  </button>
                </div>

                {/* Score & Reasons */}
                {typeof business.trustScore === "number" && (
                  <div className="border-t border-border/50 pt-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-teal-navy">Score</span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          business.trustScore >= 50
                            ? "bg-teal-navy text-primary-foreground"
                            : "bg-amber text-teal-navy"
                        }`}
                      >
                        {business.trustScore}
                      </span>
                    </div>
                    {business.trustReasons && business.trustReasons.length > 0 && (
                      <ul className="mt-2 space-y-1 text-xs text-foreground">
                        {business.trustReasons.map((reason, idx) => (
                          <li
                            key={`${reason.label}-${idx}`}
                            className="flex items-center justify-between gap-2"
                          >
                            <span>{reason.label}</span>
                            <span
                              className={`font-semibold ${
                                reason.points > 0
                                  ? "text-teal-navy"
                                  : reason.points < 0
                                  ? "text-terracotta"
                                  : "text-muted-foreground"
                              }`}
                            >
                              {reason.points > 0 ? `+${reason.points}` : reason.points}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                {/* Sources */}
                <div className="border-t border-border/50 pt-3 text-xs">
                  <span className="font-semibold text-teal-navy">Sources:</span>
                  {business.verificationSources &&
                  business.verificationSources.length > 0 ? (
                    <ul className="mt-1.5 space-y-1">
                      {business.verificationSources.map((srcUrl, idx) => (
                        <li key={`${srcUrl}-${idx}`} className="truncate">
                          <a
                            href={srcUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-primary underline break-all"
                          >
                            {srcUrl}
                          </a>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <span className="ml-1.5 text-muted-foreground">No sources</span>
                  )}
                </div>
              </div>

              {/* Reset Demo Data */}
              <div className="mt-4 flex flex-col gap-3 border-t border-border/60 pt-4">
                {!confirmResetOpen ? (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setConfirmResetOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-destructive/40 bg-destructive/10 px-4 py-1.5 text-xs font-semibold text-destructive transition-colors hover:bg-destructive/20 cursor-pointer"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        className="size-3.5 stroke-current fill-none stroke-2"
                        aria-hidden="true"
                      >
                        <path d="M3 6h18" />
                        <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                        <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                      </svg>
                      <span>Reset demo data (delete my listing)</span>
                    </button>
                  </div>
                ) : (
                  <div
                    role="alertdialog"
                    aria-label="Confirm delete listing"
                    className="flex flex-col gap-3 rounded-2xl border border-destructive/40 bg-destructive/10 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <p className="text-xs font-semibold text-destructive">
                      This deletes your listing from this browser. Continue?
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmResetOpen(false)}
                        className="rounded-full border border-border bg-card px-4 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-secondary cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirmReset}
                        className="rounded-full bg-destructive px-4 py-1.5 text-xs font-semibold text-primary-foreground shadow-xs transition-opacity hover:opacity-90 cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
