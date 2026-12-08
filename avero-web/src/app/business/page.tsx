"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/providers/AuthProvider";
import { useBusiness } from "@/providers/BusinessProvider";
import { CATEGORY_REQUIREMENTS } from "@/lib/businessTypes";
import { isDemoMode } from "@/lib/demoMode";
import { decodeGstin } from "@/lib/gst";
import { formatGoogleMapsUrl } from "@/lib/locationUtils";
import { VerificationChecklist } from "@/components/business/register/VerificationChecklist";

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

export default function BusinessStatusPage() {
  const router = useRouter();
  const { user, isLoading: authLoading, logout } = useAuth();
  const {
    getBusinessByOwner,
    refreshBusinesses,
    approveBusiness,
    rejectBusiness,
    markBusinessPending,
    resetBusiness,
    isLoading: businessLoading,
  } = useBusiness();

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
    CATEGORY_REQUIREMENTS[business.category]?.label ||
    business.category ||
    "Not provided";
  const displayBusinessName = business.name?.trim() || "Untitled Business (Not provided)";
  const displayOwnerName = business.ownerName?.trim() || "Not provided";
  const displayPhone = business.phone?.trim() || "Not provided";
  const displayArea = business.area?.trim() || "Not provided";
  const safeInterestTags = Array.isArray(business.interestTags)
    ? business.interestTags
    : [];

  const isPending = business.status === "pending";
  const isVerified = business.status === "verified";
  const isRejected = business.status === "rejected";

  function handleLogout() {
    logout();
    router.push("/login");
  }

  async function handleConfirmReset() {
    if (!business) return;
    await resetBusiness(business.id);
    try {
      if (typeof sessionStorage !== "undefined") {
        sessionStorage.removeItem("avero_business_draft");
      }
    } catch {
      // ignore sessionStorage errors
    }
    setConfirmResetOpen(false);
  }

  const verificationSource = business.verificationSource ?? "not_run";
  const isCheckUnavailable =
    verificationSource === "service_unavailable" ||
    business.verificationNote === "Automatic check unavailable";
  const hasVerificationData =
    verificationSource !== "not_run" ||
    typeof business.trustScore === "number" ||
    Boolean(business.trustReasons?.length) ||
    Boolean(business.verificationCheckedAt) ||
    Boolean(business.verificationSources?.length) ||
    typeof business.onlineCheckFound === "boolean";
  const statusLabel = isPending ? "Pending" : isVerified ? "Verified" : "Rejected";
  const decodedGst = business.gstNumber ? decodeGstin(business.gstNumber) : null;
  const coverPhoto = business.photos?.[0];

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
          {/* Top Business Title & Badge */}
          <div className="overflow-hidden rounded-3xl border border-border/80 bg-card shadow-xs">
            {coverPhoto && (
              <div className="h-44 w-full overflow-hidden border-b border-border/60 bg-cream sm:h-52">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={coverPhoto}
                  alt={`${business.name} storefront cover`}
                  className="h-full w-full object-cover"
                />
              </div>
            )}
            <div className="flex flex-col items-start justify-between gap-2 p-5 sm:flex-row sm:items-center sm:p-6">
              <div>
                <h1 className="font-serif text-2xl font-bold tracking-tight text-teal-navy sm:text-3xl">
                  {displayBusinessName}
                </h1>
                <p className="mt-1 text-xs text-muted-foreground">
                  Managed by {displayOwnerName} • {displayPhone}
                  {business.operatingHours ? ` • ${business.operatingHours}` : ""}
                </p>
              </div>
              <span className="inline-flex items-center rounded-full bg-teal-navy/10 px-3 py-1 text-xs font-semibold text-teal-navy">
                {categoryLabel}
              </span>
            </div>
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

          {/* Owner verification report */}
          <section
            aria-labelledby="verification-report-title"
            className="rounded-3xl border border-border/80 bg-card p-6 shadow-sm sm:p-8"
          >
            <h3
              id="verification-report-title"
              className="font-serif text-lg font-semibold text-teal-navy"
            >
              Verification report
            </h3>
            <div className="mt-4 space-y-4 text-xs">
              <p className="font-semibold text-foreground">Status: {statusLabel}</p>
              <div>
                <p className="font-semibold text-foreground">
                  Trust score:{" "}
                  {typeof business.trustScore === "number"
                    ? business.trustScore
                    : "Not available"}
                </p>
                <p className="mt-1 text-muted-foreground">
                  A score of 50 or more is verified automatically. Lower scores are checked by a reviewer.
                </p>
              </div>

              {hasVerificationData ? (
                <>
                  {business.trustReasons && business.trustReasons.length > 0 && (
                    <div className="border-t border-border/60 pt-3">
                      <p className="mb-2 font-semibold text-teal-navy">
                        Why this status
                      </p>
                      <ul className="space-y-1.5">
                        {business.trustReasons.map((reason, idx) => (
                          <li
                            key={`${reason.label}-${idx}`}
                            className="flex items-center justify-between gap-3"
                          >
                            <span className="text-foreground">{reason.label}</span>
                            <span
                              className={`shrink-0 font-semibold ${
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
                    </div>
                  )}

                  <p className="border-t border-border/60 pt-3 text-muted-foreground">
                    Checked on {formatDateTime(business.verificationCheckedAt) || "Not available"}.
                  </p>

                  {isCheckUnavailable && (
                    <p className="text-foreground">
                      Our automatic check was unavailable. A reviewer will check your listing.
                    </p>
                  )}

                  {business.verificationSources &&
                    business.verificationSources.length > 0 && (
                      <div className="border-t border-border/60 pt-3">
                        <p className="font-semibold text-teal-navy">Where we found you</p>
                        <ul className="mt-2 space-y-1.5">
                          {business.verificationSources.map((source, idx) => (
                            <li key={`${source}-${idx}`} className="break-all">
                              <a
                                href={source}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-primary underline"
                              >
                                {source}
                              </a>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                </>
              ) : (
                <p className="border-t border-border/60 pt-3 text-muted-foreground">
                  No automatic check was run for this listing.
                </p>
              )}
            </div>
          </section>

          {/* Verification Checklist */}
          <VerificationChecklist
            gstNumber={business.gstNumber}
            noGstin={business.noGstin}
            gstDetails={business.gstDetails}
            city={business.city}
            place={business.place}
            area={business.area}
            state={business.state}
            location={business.location}
            photosCount={business.photos?.length ?? 0}
            onlineCheckFound={business.onlineCheckFound}
            verificationSource={verificationSource}
            mode="submitted"
          />

          {/* GST Details Tile Card */}
          {(business.gstNumber || business.noGstin) && (
            <section className="rounded-3xl border border-border/80 bg-card p-6 shadow-sm sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-3">
                <div>
                  <h3 className="font-serif text-lg font-semibold text-teal-navy">
                    GSTIN Details
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {business.noGstin && !business.gstNumber
                      ? "Registered as a small home business without GSTIN."
                      : business.gstDetails?.tradeName || "Not available"}
                  </p>
                </div>
                {business.gstDetails?.isTestRecord ? (
                  <span className="rounded-full border border-amber/60 bg-amber/20 px-2.5 py-0.5 text-[10px] font-semibold text-teal-navy">
                    Test record
                  </span>
                ) : business.gstDetails?.source === "live" ? (
                  <span className="rounded-full bg-teal-navy px-2.5 py-0.5 text-[10px] font-semibold text-primary-foreground">
                    Verified with GST records
                  </span>
                ) : null}
              </div>

              {business.gstNumber && decodedGst ? (
                <div className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
                  <div className="rounded-xl border border-border/70 bg-cream/50 p-3">
                    <p className="text-[10px] font-semibold uppercase text-muted-foreground">
                      GSTIN Number
                    </p>
                    <p className="mt-1 font-mono font-bold text-teal-navy">
                      {decodedGst.gstin}
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      Reg: {business.gstDetails?.registrationDate || "Not available"}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border/70 bg-cream/50 p-3">
                    <p className="text-[10px] font-semibold uppercase text-muted-foreground">
                      PAN &amp; Type
                    </p>
                    <p className="mt-1 font-mono font-bold text-teal-navy">
                      {decodedGst.pan}
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      {decodedGst.panHolderType}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border/70 bg-cream/50 p-3">
                    <p className="text-[10px] font-semibold uppercase text-muted-foreground">
                      State &amp; Status
                    </p>
                    <p className="mt-1 font-bold text-teal-navy">
                      {decodedGst.stateName} ({decodedGst.stateCode})
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      {business.gstDetails?.status || "Not available"}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border/70 bg-cream/50 p-3 sm:col-span-3">
                    <p className="text-[10px] font-semibold uppercase text-muted-foreground">
                      Registered Address
                    </p>
                    <p className="mt-1 text-foreground">
                      {business.gstDetails?.registeredAddress || "Not available"}
                    </p>
                  </div>
                </div>
              ) : null}
            </section>
          )}

          {/* Store Location + Open in Maps */}
          <section className="rounded-3xl border border-border/80 bg-card p-6 shadow-sm sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-3">
              <div>
                <h3 className="font-serif text-lg font-semibold text-teal-navy">
                  Store Location
                </h3>
                <p className="text-xs text-muted-foreground">
                  {[
                    business.shopBuildingNo,
                    business.floor,
                    business.area,
                    business.city || business.place,
                    business.state,
                  ]
                    .filter(Boolean)
                    .join(", ") || "Not provided"}
                </p>
              </div>
              {business.location && (
                <a
                  href={formatGoogleMapsUrl(
                    business.location.lat,
                    business.location.lng
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-teal-navy px-4 py-1.5 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90"
                >
                  <span>Open in Maps</span>
                  <svg
                    viewBox="0 0 24 24"
                    className="size-3.5 stroke-current fill-none stroke-2"
                    aria-hidden="true"
                  >
                    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                    <polyline points="15 3 21 3 21 9" />
                    <line x1="10" y1="14" x2="21" y2="3" />
                  </svg>
                </a>
              )}
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
              <div>
                <p className="text-muted-foreground">Full Address</p>
                <p className="mt-0.5 font-medium text-foreground">
                  {business.address || "Not provided"}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">GPS Coordinates</p>
                <p className="mt-0.5 font-mono font-medium text-foreground">
                  {business.location
                    ? `${business.location.lat}, ${business.location.lng}${
                        typeof business.location.accuracy === "number"
                          ? ` (±${business.location.accuracy} m)`
                          : ""
                      }`
                    : "Not captured"}
                </p>
              </div>
            </div>
          </section>

          {/* Shop Photo Gallery */}
          <section className="rounded-3xl border border-border/80 bg-card p-6 shadow-sm sm:p-8">
            <div className="flex items-center justify-between border-b border-border/60 pb-3">
              <h3 className="font-serif text-lg font-semibold text-teal-navy">
                Shop Photo Gallery ({business.photos?.length ?? 0})
              </h3>
              {business.photos && business.photos.length > 0 && (
                <span className="text-xs text-muted-foreground">
                  Cover photo shown first
                </span>
              )}
            </div>
            {business.photos && business.photos.length > 0 ? (
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {business.photos.map((photoSrc, idx) => (
                  <div
                    key={`gallery-${idx}`}
                    className="overflow-hidden rounded-2xl border border-border/70 bg-cream"
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={photoSrc}
                        alt={`${displayBusinessName} photo ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-4 rounded-2xl border border-dashed border-border/80 bg-cream/60 p-6 text-center text-xs text-muted-foreground">
                No shop photos uploaded yet.
              </div>
            )}
          </section>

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
                <dd className="mt-0.5 font-medium text-foreground">{displayArea}</dd>
              </div>

              <div className="sm:col-span-2">
                <dt className="text-muted-foreground">Address</dt>
                <dd className="mt-0.5 font-medium text-foreground">
                  {business.address || "Not provided"}
                </dd>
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
                  {business.licenseNumber
                    ? `${business.licenseType}: ${business.licenseNumber}`
                    : "Not provided"}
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
                    {business.licenseDocName || "Not provided"}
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
                  {safeInterestTags.length > 0 ? (
                    safeInterestTags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full bg-teal-navy px-2.5 py-0.5 text-[11px] font-medium text-primary-foreground capitalize"
                      >
                        {tag}
                      </span>
                    ))
                  ) : (
                    <span className="text-muted-foreground">Not provided</span>
                  )}
                </dd>
              </div>

              <div className="sm:col-span-2">
                <dt className="text-muted-foreground">Description</dt>
                <dd className="mt-0.5 italic text-foreground leading-relaxed">
                  {business.description || "Not provided"}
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
                      Switch listing verification status immediately in Supabase.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void markBusinessPending(business.id)}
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
                    onClick={() => void approveBusiness(business.id)}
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
                    onClick={() =>
                      void rejectBusiness(business.id, SAMPLE_REJECTION_REASON)
                    }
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
                      <span>Reset demo data (back to pending)</span>
                    </button>
                  </div>
                ) : (
                  <div
                    role="alertdialog"
                    aria-label="Confirm reset listing"
                    className="flex flex-col gap-3 rounded-2xl border border-destructive/40 bg-destructive/10 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <p className="text-xs font-semibold text-destructive">
                      This resets your listing back to pending and clears review and trust fields. Continue?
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
                        onClick={() => void handleConfirmReset()}
                        className="rounded-full bg-destructive px-4 py-1.5 text-xs font-semibold text-primary-foreground shadow-xs transition-opacity hover:opacity-90 cursor-pointer"
                      >
                        Reset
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
