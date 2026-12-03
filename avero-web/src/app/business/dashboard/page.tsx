"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/providers/AuthProvider";
import { useBusiness } from "@/providers/BusinessProvider";
import { CATEGORY_REQUIREMENTS } from "@/lib/businessTypes";
import { getInterestById } from "@/data/interests";
import { MOCK_DASHBOARD_METRICS } from "@/data/mockDashboard";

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

const PRICE_RANGE_LABELS: Record<string, string> = {
  budget: "Budget (₹)",
  mid: "Mid-range (₹₹)",
  premium: "Premium (₹₹₹)",
};

export default function BusinessDashboardPage() {
  const router = useRouter();
  const { user, isLoading: authLoading, logout } = useAuth();
  const {
    getBusinessByOwner,
    refreshBusinesses,
    isLoading: businessLoading,
  } = useBusiness();

  const isLoading = authLoading || businessLoading;
  const business = user?.email ? getBusinessByOwner(user.email) : undefined;

  // Refresh from localStorage on mount and when tab regains visibility
  useEffect(() => {
    queueMicrotask(() => {
      refreshBusinesses();
    });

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

  // Access rules: only verified business listings may view the dashboard
  useEffect(() => {
    if (isLoading) return;
    if (!user || user.role !== "business") {
      router.replace("/login");
      return;
    }
    if (!business) {
      router.replace("/business/register");
      return;
    }
    if (business.status !== "verified") {
      router.replace("/business");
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

  if (business.status !== "verified") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream text-teal-navy">
        <p className="font-serif text-lg">Redirecting to listing status…</p>
      </div>
    );
  }

  const categoryLabel =
    CATEGORY_REQUIREMENTS[business.category]?.label || business.category;
  const verifiedDate = formatDate(business.reviewedAt || business.submittedAt);

  // Chart geometry for 7-day SVG line chart
  const weeklyViews = MOCK_DASHBOARD_METRICS.weeklyViews;
  const maxViews = Math.max(...weeklyViews.map((d) => d.views), 10);
  const yCeiling = Math.ceil(maxViews / 20) * 20;
  const chartWidth = 640;
  const chartHeight = 220;
  const padLeft = 42;
  const padRight = 24;
  const padTop = 28;
  const padBottom = 34;
  const plotWidth = chartWidth - padLeft - padRight;
  const plotHeight = chartHeight - padTop - padBottom;

  const points = weeklyViews.map((item, idx) => {
    const x =
      weeklyViews.length > 1
        ? padLeft + (idx / (weeklyViews.length - 1)) * plotWidth
        : padLeft + plotWidth / 2;
    const y = padTop + plotHeight - (item.views / yCeiling) * plotHeight;
    return { ...item, x, y };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");

  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(
          padTop + plotHeight
        ).toFixed(1)} L ${points[0].x.toFixed(1)} ${(
          padTop + plotHeight
        ).toFixed(1)} Z`
      : "";

  const gridValues = [0, Math.round(yCeiling / 2), yCeiling];

  function handleLogout() {
    logout();
    router.push("/login");
  }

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
                  fill="var(--amber)"
                />
                <path
                  d="m5 10.2 14.3 2.3-9.1 5.3-5.2-7.6Z"
                  fill="var(--primary-foreground)"
                />
              </svg>
            </div>
            <span className="font-serif text-2xl font-semibold tracking-tight text-teal-navy">
              Avero
            </span>
          </Link>

          <div className="flex items-center gap-3">
            <Link
              href="/business"
              className="rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-semibold text-teal-navy shadow-sm transition-colors hover:bg-secondary"
            >
              Listing status
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-semibold text-teal-navy shadow-sm transition-colors hover:bg-secondary cursor-pointer"
            >
              <svg
                viewBox="0 0 24 24"
                className="size-3.5 stroke-current fill-none stroke-[2] stroke-linecap-round stroke-linejoin-round"
                aria-hidden="true"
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
        <div className="mx-auto max-w-5xl space-y-6">
          {/* 1. Header */}
          <div className="flex flex-col gap-3 rounded-3xl border border-border/80 bg-card p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-8">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="font-serif text-2xl font-bold tracking-tight text-teal-navy sm:text-3xl">
                  Welcome, {business.name}
                </h1>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-navy/25 bg-teal-navy px-3 py-1 text-xs font-semibold text-cream shadow-sm">
                  <span
                    aria-hidden="true"
                    className="size-2 rounded-full bg-emerald-400"
                  />
                  <span>Live</span>
                </span>
              </div>
              <p className="mt-1.5 text-sm text-muted-foreground">
                Your verified business performance and traveller reach at a glance.
              </p>
            </div>
            <div className="flex items-center gap-2 self-start rounded-2xl bg-cream px-3.5 py-2 text-xs font-medium text-teal-navy sm:self-center">
              <svg
                viewBox="0 0 24 24"
                className="size-4 shrink-0 stroke-current fill-none stroke-2 text-terracotta"
                aria-hidden="true"
              >
                <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                <circle cx="12" cy="10" r="3" />
              </svg>
              <span>{business.area}</span>
            </div>
          </div>

          {/* 2. Three Stat Cards */}
          <div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {/* Card 1: Profile views */}
              <div className="rounded-3xl border border-border/80 bg-card p-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Profile views
                  </span>
                  <div className="flex size-10 items-center justify-center rounded-2xl bg-terracotta/15 text-terracotta">
                    <svg
                      viewBox="0 0 24 24"
                      className="size-5 stroke-current fill-none stroke-2 stroke-linecap-round stroke-linejoin-round"
                      aria-hidden="true"
                    >
                      <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  </div>
                </div>
                <p className="mt-4 font-serif text-3xl font-bold text-teal-navy">
                  {MOCK_DASHBOARD_METRICS.profileViews}
                </p>
                <p className="mt-1 text-xs font-medium text-terracotta">
                  Last 7 days
                </p>
              </div>

              {/* Card 2: Added to trips */}
              <div className="rounded-3xl border border-border/80 bg-card p-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Added to trips
                  </span>
                  <div className="flex size-10 items-center justify-center rounded-2xl bg-amber/20 text-teal-navy">
                    <svg
                      viewBox="0 0 24 24"
                      className="size-5 stroke-current fill-none stroke-2 stroke-linecap-round stroke-linejoin-round"
                      aria-hidden="true"
                    >
                      <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                    </svg>
                  </div>
                </div>
                <p className="mt-4 font-serif text-3xl font-bold text-teal-navy">
                  {MOCK_DASHBOARD_METRICS.addedToTrips}
                </p>
                <p className="mt-1 text-xs font-medium text-muted-foreground">
                  Saved by travellers
                </p>
              </div>

              {/* Card 3: Interest matches */}
              <div className="rounded-3xl border border-border/80 bg-card p-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Interest matches
                  </span>
                  <div className="flex size-10 items-center justify-center rounded-2xl bg-teal-navy/10 text-teal-navy">
                    <svg
                      viewBox="0 0 24 24"
                      className="size-5 stroke-current fill-none stroke-2 stroke-linecap-round stroke-linejoin-round"
                      aria-hidden="true"
                    >
                      <path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 16.8l-6.2 4.5 2.4-7.4L2 9.4h7.6z" />
                    </svg>
                  </div>
                </div>
                <p className="mt-4 font-serif text-3xl font-bold text-teal-navy">
                  {MOCK_DASHBOARD_METRICS.interestMatches}
                </p>
                <p className="mt-1 text-xs font-medium text-muted-foreground">
                  Matched via tags
                </p>
              </div>
            </div>

            {/* 5. Demo Disclaimer Note under stats */}
            <p className="mt-2.5 px-1 text-xs text-muted-foreground">
              Sample data for demo - not live analytics.
            </p>
          </div>

          {/* 3. Trend Chart: Profile views - last 7 days */}
          <section className="rounded-3xl border border-border/80 bg-card p-6 shadow-sm sm:p-8">
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <div>
                <h2 className="font-serif text-xl font-semibold text-teal-navy">
                  Profile views - last 7 days
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Daily visits to your Avero business listing
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 self-start rounded-full bg-amber/20 px-3 py-1 text-xs font-semibold text-teal-navy sm:self-center">
                <span className="size-2 rounded-full bg-terracotta" />
                <span>Peak: {maxViews} views</span>
              </span>
            </div>

            <div className="mt-6 w-full overflow-hidden">
              <svg
                viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                className="h-auto w-full"
                role="img"
                aria-label="Line chart of profile views for the last 7 days"
              >
                <defs>
                  <linearGradient id="viewsAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#e07856" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="#e07856" stopOpacity="0.02" />
                  </linearGradient>
                </defs>

                {/* Horizontal gridlines and Y labels */}
                {gridValues.map((val) => {
                  const y = padTop + plotHeight - (val / yCeiling) * plotHeight;
                  return (
                    <g key={val}>
                      <line
                        x1={padLeft}
                        y1={y}
                        x2={chartWidth - padRight}
                        y2={y}
                        stroke="#e5dfd7"
                        strokeDasharray={val === 0 ? undefined : "4 4"}
                        strokeWidth="1"
                      />
                      <text
                        x={padLeft - 10}
                        y={y + 4}
                        textAnchor="end"
                        fill="#1b4b4a"
                        opacity="0.6"
                        fontSize="11"
                        fontFamily="var(--font-sans), sans-serif"
                      >
                        {val}
                      </text>
                    </g>
                  );
                })}

                {/* Area fill */}
                {areaPath && <path d={areaPath} fill="url(#viewsAreaGrad)" />}

                {/* Line path */}
                {linePath && (
                  <path
                    d={linePath}
                    fill="none"
                    stroke="#e07856"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}

                {/* 7 data points + value labels + day labels */}
                {points.map((pt) => {
                  const isPeak = pt.views === maxViews;
                  return (
                    <g key={pt.day}>
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isPeak ? 6 : 4.5}
                        fill={isPeak ? "#f2a93b" : "#faf6f1"}
                        stroke="#e07856"
                        strokeWidth="2.5"
                      />
                      <text
                        x={pt.x}
                        y={pt.y - 12}
                        textAnchor="middle"
                        fill="#1b4b4a"
                        fontSize="11"
                        fontWeight={isPeak ? "700" : "600"}
                        fontFamily="var(--font-sans), sans-serif"
                      >
                        {pt.views}
                      </text>
                      <text
                        x={pt.x}
                        y={chartHeight - 10}
                        textAnchor="middle"
                        fill="#1b4b4a"
                        opacity="0.75"
                        fontSize="12"
                        fontWeight="500"
                        fontFamily="var(--font-sans), sans-serif"
                      >
                        {pt.day}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </section>

          {/* 4. Listing Summary Card */}
          <section className="rounded-3xl border border-border/80 bg-card p-6 shadow-sm sm:p-8">
            <div className="flex flex-col justify-between gap-3 border-b border-border/60 pb-4 sm:flex-row sm:items-center">
              <div>
                <h2 className="font-serif text-xl font-semibold text-teal-navy">
                  Listing Summary
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Public profile details visible to Avero travellers
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 self-start rounded-full bg-teal-navy/10 px-3 py-1 text-xs font-semibold text-teal-navy sm:self-center">
                <svg
                  viewBox="0 0 24 24"
                  className="size-3.5 stroke-current fill-none stroke-[2.5]"
                  aria-hidden="true"
                >
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  <polyline points="9 12 11 14 15 10" />
                </svg>
                <span>Verified {verifiedDate}</span>
              </span>
            </div>

            <dl className="mt-5 grid grid-cols-1 gap-x-6 gap-y-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <dt className="text-muted-foreground">Business Name</dt>
                <dd className="mt-0.5 font-semibold text-teal-navy">
                  {business.name}
                </dd>
              </div>

              <div>
                <dt className="text-muted-foreground">Category</dt>
                <dd className="mt-0.5 font-medium text-foreground">
                  {categoryLabel}
                </dd>
              </div>

              <div>
                <dt className="text-muted-foreground">Area</dt>
                <dd className="mt-0.5 font-medium text-foreground">
                  {business.area}
                </dd>
              </div>

              <div>
                <dt className="text-muted-foreground">Price Range</dt>
                <dd className="mt-0.5 font-medium text-foreground">
                  {PRICE_RANGE_LABELS[business.priceRange] || business.priceRange}
                </dd>
              </div>

              <div>
                <dt className="text-muted-foreground">Verified Date</dt>
                <dd className="mt-0.5 font-medium text-foreground">
                  {verifiedDate}
                </dd>
              </div>

              <div className="sm:col-span-2 lg:col-span-3">
                <dt className="text-muted-foreground">Interest Tags</dt>
                <dd className="mt-1.5 flex flex-wrap gap-1.5">
                  {business.interestTags.map((tagId) => {
                    const interest = getInterestById(tagId);
                    return (
                      <span
                        key={tagId}
                        className="rounded-full bg-terracotta/15 px-3 py-1 text-[11px] font-semibold text-terracotta"
                      >
                        {interest ? interest.label : tagId}
                      </span>
                    );
                  })}
                </dd>
              </div>

              <div className="sm:col-span-2 lg:col-span-3">
                <dt className="text-muted-foreground">Short Description</dt>
                <dd className="mt-1 text-sm leading-relaxed text-foreground">
                  {business.description}
                </dd>
              </div>
            </dl>
          </section>
        </div>
      </main>
    </div>
  );
}
