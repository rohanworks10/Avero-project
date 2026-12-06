"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DayTabs, type ItineraryView } from "@/components/itinerary/DayTabs";
import { StopCard } from "@/components/itinerary/StopCard";
import { Footer } from "@/components/ui/footer";
import { JourneyPath } from "@/components/ui/journey-path";
import { Navbar } from "@/components/ui/navbar";
import { getInterestById } from "@/data/interests";
import {
  getAllListings,
  getNearbyLocals,
  type Listing,
  type NearbyLocal,
} from "@/lib/listings";
import {
  addListingToTrip,
  addStoreToStop,
  removeStoreFromStop,
  createTripFromWizard,
  formatTripRoute,
  getCurrentTrip,
  normalizeTrip,
  removeListingFromTrip,
  estimateTripCost,
  type Trip,
  type TripDay,
  type TripSlot,
} from "@/lib/trips-store";
import { useWizard } from "@/providers/WizardProvider";
import { useBusiness } from "@/providers/BusinessProvider";
import type { Business } from "@/lib/businessTypes";
import { fetchVerifiedBusinessesForDestinations } from "@/lib/supabaseBusinesses";

const slotDetails: {
  slot: TripSlot;
  title: string;
  time: string;
  duration: string;
}[] = [
  { slot: "morning", title: "Morning", time: "09:00 AM", duration: "3.5 hrs" },
  { slot: "afternoon", title: "Afternoon", time: "01:00 PM", duration: "4 hrs" },
  { slot: "evening", title: "Evening", time: "06:00 PM", duration: "3.5 hrs" },
];

function formatDayDateShort(date: string): string {
  if (!date) return "";
  const parsed = new Date(`${date}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export default function ItineraryPage() {
  const router = useRouter();
  const { data: wizardData } = useWizard();
  const { businesses, isLoading: businessesLoading } = useBusiness();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [listings, setListings] = useState<Listing[]>([]);
  const [isReady, setIsReady] = useState(false);
  const [selectedDayIndex, setSelectedDayIndex] = useState(0);
  const [view, setView] = useState<ItineraryView>("list");
  const [activeListing, setActiveListing] = useState<Listing | null>(null);

  useEffect(() => {
    if (businessesLoading) return;
    let cancelled = false;

    async function loadItineraryData() {
      const existing = getCurrentTrip();
      const destNames = existing
        ? existing.destinations && existing.destinations.length > 0
          ? existing.destinations.map((d) => d.name)
          : [existing.destination]
        : wizardData.destinations && wizardData.destinations.length > 0
          ? wizardData.destinations.map((d) => d.name)
          : [wizardData.destination];

      const remoteVerified =
        await fetchVerifiedBusinessesForDestinations(destNames);
      if (cancelled) return;

      const byId = new Map<string, Business>();
      for (const item of businesses) {
        byId.set(item.id, item);
      }
      for (const item of remoteVerified) {
        byId.set(item.id, item);
      }

      const travellerListings = getAllListings(Array.from(byId.values()));
      setListings(travellerListings);

      if (existing) {
        console.log(
          "[avero] itinerary loaded current trip:",
          existing.destination,
          existing.days.length,
          "days"
        );
        setTrip(existing);
        setIsReady(true);
        return;
      }

      const hasDates = Boolean(wizardData.startDate && wizardData.endDate);
      const hasInterests = wizardData.interests.length > 0;
      if (!hasDates || !hasInterests) {
        router.replace("/onboarding/trip-setup");
        return;
      }

      const created = createTripFromWizard(wizardData, travellerListings);
      console.log(
        "[avero] itinerary created trip from wizardData:",
        created.destination,
        created.days.length,
        "days"
      );
      setTrip(created);
      setIsReady(true);
    }

    void loadItineraryData();
    return () => {
      cancelled = true;
    };
  }, [businesses, businessesLoading, router, wizardData]);

  function handleRemoveListing(listingId: string) {
    const updated = removeListingFromTrip(listingId);
    if (updated) setTrip(updated);
  }

  function handleAddLocal(local: NearbyLocal) {
    const updated = addListingToTrip(local.id, undefined, undefined, listings);
    if (updated) setTrip(updated);
  }

  function handleAddJourneyStore(
    storeId: string,
    dayNumber: number,
    slot: TripSlot
  ) {
    const updated = addStoreToStop(dayNumber, slot, storeId);
    if (updated) setTrip(updated);
  }

  function handleRemoveJourneyStore(
    storeId: string,
    dayNumber: number,
    slot: TripSlot
  ) {
    const updated = removeStoreFromStop(dayNumber, slot, storeId);
    if (updated) setTrip(updated);
  }

  function handleAddJourneyListing(
    listingId: string,
    dayNumber: number,
    slot: TripSlot
  ) {
    const updated = addListingToTrip(listingId, dayNumber, slot, listings);
    if (updated) setTrip(updated);
  }

  const normalizedTrip = useMemo(() => (trip ? normalizeTrip(trip) : null), [trip]);
  const placeSections = normalizedTrip?.placeSummaries ?? [];
  const isMultiPlace = placeSections.length > 1;

  const currentDay =
    normalizedTrip?.days[selectedDayIndex] ?? normalizedTrip?.days[0] ?? null;

  const slotsData = useMemo(
    () =>
      currentDay
        ? slotDetails.map((details) => {
            const listingId = currentDay[details.slot];
            return {
              ...details,
              listingId,
              listing: listingId
                ? listings.find((listing) => listing.id === listingId) ?? null
                : null,
            };
          })
        : [],
    [currentDay, listings]
  );

  const addedLocalIds = useMemo(
    () =>
      new Set(
        (normalizedTrip?.days ?? [])
          .flatMap((day) => [day.morning, day.afternoon, day.evening])
          .filter((id): id is string => Boolean(id))
          .concat(normalizedTrip?.localListingIds ?? [])
      ),
    [normalizedTrip]
  );

  const numberedSlots = useMemo(() => {
    let stopNumber = 0;
    return slotsData.map((slot) => ({
      ...slot,
      stopNumber: slot.listing ? ++stopNumber : null,
    }));
  }, [slotsData]);

  function renderDayStops(day: TripDay, placeBudget: number) {
    let stopNumber = 0;
    const daySlots = slotDetails.map((details) => {
      const listingId = day[details.slot];
      const listing = listingId
        ? listings.find((l) => l.id === listingId) ?? null
        : null;
      const addedIdsForSlot = day.addedStores?.[details.slot] ?? [];
      const extraAddedListings = addedIdsForSlot
        .map((id) => listings.find((l) => l.id === id) ?? null)
        .filter((l): l is Listing => l !== null);

      return {
        ...details,
        listingId,
        listing,
        extraAddedListings,
        stopNumber: listing ? ++stopNumber : null,
      };
    });

    const dayHasStops = daySlots.some(
      (s) => s.listing !== null || s.extraAddedListings.length > 0
    );

    if (!dayHasStops) {
      return (
        <section className="my-4 rounded-3xl border border-teal-navy/10 bg-white px-6 py-8 text-center">
          <p className="font-serif text-lg font-semibold text-teal-navy">
            A day with room to wander
          </p>
          <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-muted-foreground">
            There are no stops on Day {day.dayNumber} yet. Add a local place from
            Discover to fill this day.
          </p>
          <Link
            href="/discover"
            className="mt-4 inline-flex rounded-full bg-terracotta px-4 py-2 text-xs font-semibold text-white"
          >
            Discover local places
          </Link>
        </section>
      );
    }

    return (
      <div className="relative space-y-6 pb-2">
        <div
          aria-hidden="true"
          className="absolute bottom-8 left-[17px] top-10 w-px bg-terracotta/30 sm:left-[19px]"
        />
        {daySlots.map((item) => {
          const allForSlot = [
            ...(item.listing ? [item.listing] : []),
            ...item.extraAddedListings,
          ];

          if (allForSlot.length === 0) {
            return (
              <section key={item.slot}>
                <h4 className="mb-2.5 pl-[3.25rem] font-serif text-base font-semibold text-teal-navy">
                  {item.title}
                </h4>
                <div className="ml-[3.25rem] rounded-2xl border border-dashed border-teal-navy/15 bg-white/70 px-4 py-3">
                  <p className="text-xs font-medium text-teal-navy">
                    An open stretch of the day
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Keep this time flexible for an unplanned local find.
                  </p>
                </div>
              </section>
            );
          }

          return (
            <section key={item.slot} className="space-y-4">
              <h4 className="mb-2.5 pl-[3.25rem] font-serif text-base font-semibold text-teal-navy">
                {item.title}
              </h4>
              {allForSlot.map((listing, extraIdx) => {
                const nearbyLocals = getNearbyLocals(
                  listing,
                  {
                    budget: placeBudget,
                    interests: normalizedTrip?.interests ?? [],
                  },
                  listings,
                  3
                );
                const matchingInterests = listing.interestTags
                  .filter((tag) => normalizedTrip?.interests.includes(tag))
                  .map((tag) => getInterestById(tag)?.label.toLowerCase() ?? tag);
                const why =
                  matchingInterests.length > 0
                    ? `Chosen for your ${matchingInterests.join(" + ")} interests`
                    : `A local highlight for your ${normalizedTrip?.pace ?? "balanced"} pace`;

                return (
                  <StopCard
                    key={`${item.slot}-${listing.id}-${extraIdx}`}
                    number={(item.stopNumber ?? stopNumber) + extraIdx}
                    listing={listing}
                    time={item.time}
                    duration={item.duration}
                    why={why}
                    nearbyLocals={nearbyLocals}
                    addedLocalIds={addedLocalIds}
                    onAddLocal={handleAddLocal}
                    onRemove={handleRemoveListing}
                    onSelect={setActiveListing}
                  />
                );
              })}
            </section>
          );
        })}
      </div>
    );
  }

  if (!isReady || !normalizedTrip) {
    return (
      <div className="flex min-h-screen flex-col bg-cream pb-24 text-teal-navy sm:pb-0">
        <Navbar showEmergency />
        <main className="flex flex-1 items-center justify-center p-8">
          <p className="font-serif text-xl font-medium">
            Putting your local itinerary together...
          </p>
        </main>
        <Footer />
      </div>
    );
  }

  const singlePlaceName =
    placeSections[0]?.name ||
    normalizedTrip.destination.split(",")[0] ||
    normalizedTrip.destination;
  const routeLabel = formatTripRoute(normalizedTrip);
  const selectedInterests = normalizedTrip.interests
    .slice(0, 3)
    .map((interest) => getInterestById(interest)?.label ?? interest);
  const hasStops = numberedSlots.some((slot) => slot.listing !== null);
  const estimatedCost = estimateTripCost(normalizedTrip, listings);

  return (
    <div className="flex min-h-screen flex-col bg-cream pb-24 text-teal-navy sm:pb-0">
      <Navbar showEmergency />

      <main className="flex-1">
        <header className="avero-gradient">
          <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-11 lg:px-8">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-navy/70">
              {isMultiPlace
                ? routeLabel
                : "Your trip, shaped around local life"}
            </p>
            <h1 className="mt-2 font-serif text-3xl font-semibold tracking-tight text-teal-navy sm:text-4xl lg:text-5xl">
              {isMultiPlace
                ? `Your ${normalizedTrip.days.length} ${
                    normalizedTrip.days.length === 1 ? "day" : "days"
                  } across ${placeSections.length} places`
                : `Your ${normalizedTrip.days.length} ${
                    normalizedTrip.days.length === 1 ? "day" : "days"
                  } in ${singlePlaceName}`}
            </h1>

            <div className="mt-5 flex flex-wrap gap-2">
              <span className="rounded-full border border-white/70 bg-white/75 px-3.5 py-1.5 text-xs font-medium text-teal-navy">
                Budget · ₹{normalizedTrip.budget.toLocaleString("en-IN")}
              </span>
              {estimatedCost > 0 && (
                <span className="rounded-full border border-white/70 bg-white/75 px-3.5 py-1.5 text-xs font-medium text-teal-navy">
                  Total Cost · ₹{estimatedCost.toLocaleString("en-IN")}
                </span>
              )}
              <span className="rounded-full border border-white/70 bg-white/75 px-3.5 py-1.5 text-xs font-medium capitalize text-teal-navy">
                Pace · {normalizedTrip.pace}
              </span>
              <span className="rounded-full border border-white/70 bg-white/75 px-3.5 py-1.5 text-xs font-medium text-teal-navy">
                Interests ·{" "}
                {selectedInterests.length > 0
                  ? selectedInterests.join(" · ")
                  : "Not selected"}
              </span>
            </div>

            {/* Budget Summary Breakdown for Multi-Place Trips */}
            {isMultiPlace && (
              <div className="mt-6 rounded-2xl border border-teal-navy/10 bg-white/80 p-4 sm:p-5">
                <div className="flex items-center justify-between border-b border-teal-navy/10 pb-2.5 text-xs font-semibold uppercase tracking-wider text-teal-navy/75">
                  <span>Budget summary</span>
                  <span>
                    Total · ₹{normalizedTrip.budget.toLocaleString("en-IN")}
                  </span>
                </div>
                <div className="mt-3 divide-y divide-teal-navy/8 text-xs sm:text-sm">
                  {placeSections.map((sec) => (
                    <div
                      key={sec.name}
                      className="flex items-center justify-between py-1.5"
                    >
                      <span className="font-medium text-teal-navy">
                        {sec.name}{" "}
                        <span className="text-xs text-muted-foreground">
                          ({sec.days} {sec.days === 1 ? "day" : "days"})
                        </span>
                      </span>
                      <span className="font-semibold text-teal-navy">
                        ₹{sec.budgetShare.toLocaleString("en-IN")}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </header>

        {/* Sticky "Your route" Bar (only shown for multi-place trips) */}
        {isMultiPlace && (
          <div className="sticky top-16 z-30 border-y border-teal-navy/10 bg-cream/95 backdrop-blur">
            <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
              <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                <span className="shrink-0 text-[11px] font-semibold uppercase tracking-wider text-teal-navy/65">
                  Your route
                </span>
                <div className="flex items-center gap-1.5">
                  {placeSections.map((sec, idx) => (
                    <div key={sec.name} className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (view !== "list") {
                            setView("list");
                            setTimeout(() => {
                              document
                                .getElementById(`place-section-${idx}`)
                                ?.scrollIntoView({
                                  behavior: "smooth",
                                  block: "start",
                                });
                            }, 50);
                          } else {
                            document
                              .getElementById(`place-section-${idx}`)
                              ?.scrollIntoView({
                                behavior: "smooth",
                                block: "start",
                              });
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full border border-teal-navy/15 bg-white px-3.5 py-1.5 text-xs font-semibold text-teal-navy transition-colors hover:border-terracotta hover:text-terracotta cursor-pointer"
                      >
                        <span>
                          {sec.name} ({sec.days}{" "}
                          {sec.days === 1 ? "day" : "days"})
                        </span>
                      </button>
                      {idx < placeSections.length - 1 && (
                        <svg
                          aria-hidden="true"
                          viewBox="0 0 16 16"
                          fill="none"
                          className="size-3.5 shrink-0 text-terracotta"
                        >
                          <path
                            d="M3 8h10m0 0-3.5-3.5M13 8l-3.5 3.5"
                            stroke="currentColor"
                            strokeWidth="1.7"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div
                role="group"
                aria-label="Itinerary view"
                className="inline-flex self-start rounded-full border border-teal-navy/10 bg-white p-1 sm:self-auto"
              >
                <button
                  type="button"
                  onClick={() => setView("list")}
                  aria-pressed={view === "list"}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                    view === "list"
                      ? "bg-terracotta text-white"
                      : "text-teal-navy"
                  }`}
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 16 16"
                    fill="none"
                    className="size-3.5"
                  >
                    <path
                      d="M5 4h8M5 8h8M5 12h8M2.5 4h.01M2.5 8h.01M2.5 12h.01"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />
                  </svg>
                  List
                </button>
                <button
                  type="button"
                  onClick={() => setView("journey")}
                  aria-pressed={view === "journey"}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                    view === "journey"
                      ? "bg-terracotta text-white"
                      : "text-teal-navy"
                  }`}
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 16 16"
                    fill="none"
                    className="size-3.5"
                  >
                    <path
                      d="M3 13c0-3 3-3 5-5s2-5 5-5"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />
                    <circle cx="3" cy="13" r="1.5" fill="currentColor" />
                    <circle cx="13" cy="3" r="1.5" fill="currentColor" />
                  </svg>
                  Journey
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          {/* Show DayTabs for single-place trips OR when viewing multi-place Journey mode */}
          {(!isMultiPlace || view === "journey") && (
            <DayTabs
              days={normalizedTrip.days}
              selectedIndex={selectedDayIndex}
              onSelectDay={setSelectedDayIndex}
              view={view}
              onChangeView={setView}
            />
          )}

          {normalizedTrip.days.length === 0 ? (
            <section className="my-10 rounded-3xl border border-teal-navy/10 bg-white px-6 py-12 text-center">
              <h2 className="font-serif text-2xl font-semibold text-teal-navy">
                No days in this trip yet
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
                Go back to Trip Setup to choose your dates and build an itinerary.
              </p>
              <Link
                href="/onboarding/trip-setup"
                className="mt-5 inline-flex rounded-full bg-terracotta px-5 py-2.5 text-sm font-semibold text-white"
              >
                Return to Trip Setup
              </Link>
            </section>
          ) : view === "journey" && currentDay ? (
            <div className="py-7 sm:py-9">
              {isMultiPlace && currentDay.destination && (
                <div className="mb-5 flex items-center gap-2">
                  <span className="rounded-full bg-teal-navy px-3 py-1 text-xs font-semibold text-cream">
                    Day {currentDay.dayNumber} · {currentDay.destination}
                  </span>
                </div>
              )}
              <JourneyPath
                dayNumber={currentDay.dayNumber}
                date={currentDay.date}
                slots={slotsData.map(
                  ({ slot, title, time, listingId, listing }) => ({
                    slot,
                    title,
                    timeLabel: time,
                    listingId,
                    stop: listing,
                    addedStores: currentDay.addedStores?.[slot] ?? [],
                  })
                )}
                trip={normalizedTrip}
                listings={listings}
                onSelectListing={setActiveListing}
                onAddListing={handleAddJourneyListing}
                onAddStore={handleAddJourneyStore}
                onRemoveStore={handleRemoveJourneyStore}
              />
            </div>
          ) : isMultiPlace ? (
            /* Multi-Place Calm Vertical Layout */
            <div className="space-y-10 py-8 sm:py-10">
              {placeSections.map((sec, secIdx) => {
                const sectionDays = normalizedTrip.days.filter(
                  (d) =>
                    d.dayNumber >= sec.startDay && d.dayNumber <= sec.endDay
                );
                const dayRangeLabel =
                  sec.startDay === sec.endDay
                    ? `Day ${sec.startDay}`
                    : `Days ${sec.startDay}–${sec.endDay}`;
                const nextSection = placeSections[secIdx + 1];

                return (
                  <div key={`${sec.name}-${secIdx}`}>
                    <section
                      id={`place-section-${secIdx}`}
                      className="scroll-mt-36 space-y-6"
                    >
                      {/* Place Header */}
                      <div className="rounded-3xl border border-teal-navy/12 bg-white p-6 shadow-2xs sm:p-7">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <span className="text-xs font-semibold uppercase tracking-wider text-terracotta">
                              Stop {secIdx + 1} · {dayRangeLabel}
                            </span>
                            <h2 className="mt-1 font-serif text-2xl font-semibold text-teal-navy sm:text-3xl">
                              {sec.name}
                            </h2>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-full bg-secondary px-3.5 py-1.5 text-xs font-semibold text-teal-navy">
                              {dayRangeLabel}
                            </span>
                            <span className="rounded-full bg-amber/20 px-3.5 py-1.5 text-xs font-semibold text-teal-navy">
                              Budget share · ₹
                              {sec.budgetShare.toLocaleString("en-IN")}
                            </span>
                          </div>
                        </div>

                        {sec.fewMatches && (
                          <p className="mt-4 inline-flex items-center gap-2 rounded-2xl border border-amber/40 bg-amber/10 px-3.5 py-2 text-xs font-medium text-teal-navy">
                            <svg
                              aria-hidden="true"
                              viewBox="0 0 16 16"
                              fill="none"
                              className="size-3.5 shrink-0"
                            >
                              <circle
                                cx="8"
                                cy="8"
                                r="6.5"
                                stroke="currentColor"
                                strokeWidth="1.4"
                              />
                              <path
                                d="M8 5v3.5M8 11h.01"
                                stroke="currentColor"
                                strokeWidth="1.5"
                                strokeLinecap="round"
                              />
                            </svg>
                            <span>Few matches here for your interests</span>
                          </p>
                        )}
                      </div>

                      {/* Day Cards in Order */}
                      <div className="space-y-8">
                        {sectionDays.map((day) => (
                          <div
                            key={day.dayNumber}
                            className="rounded-3xl border border-teal-navy/10 bg-white/75 p-5 sm:p-7"
                          >
                            <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2 border-b border-teal-navy/10 pb-3">
                              <h3 className="font-serif text-xl font-semibold text-teal-navy">
                                Day {day.dayNumber}
                              </h3>
                              {formatDayDateShort(day.date) && (
                                <span className="text-xs font-medium text-muted-foreground">
                                  {formatDayDateShort(day.date)}
                                </span>
                              )}
                            </div>
                            {renderDayStops(day, sec.budgetShare)}
                          </div>
                        ))}
                      </div>
                    </section>

                    {/* Travel Day Divider */}
                    {nextSection && (
                      <div
                        aria-label={`Travel from ${sec.name} to ${nextSection.name}`}
                        className="my-10 flex items-center gap-4"
                      >
                        <div className="h-px flex-1 bg-teal-navy/15" />
                        <div className="inline-flex items-center gap-2 rounded-full border border-terracotta/30 bg-white px-4 py-2 text-xs font-semibold text-teal-navy shadow-2xs">
                          <span className="rounded-full bg-terracotta/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-terracotta">
                            Travel day
                          </span>
                          <span>
                            Travel from {sec.name} to {nextSection.name}
                          </span>
                        </div>
                        <div className="h-px flex-1 bg-teal-navy/15" />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : !currentDay || !hasStops ? (
            <section className="my-8 rounded-3xl border border-teal-navy/10 bg-white px-6 py-12 text-center sm:my-10">
              <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-amber/25 text-teal-navy">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  className="size-6"
                >
                  <path
                    d="M12 3v2m0 14v2M3 12h2m14 0h2M5.64 5.64l1.42 1.42m9.88 9.88 1.42 1.42m0-12.72-1.42 1.42m-9.88 9.88-1.42 1.42M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
              <h2 className="mt-4 font-serif text-2xl font-semibold text-teal-navy">
                A day with room to wander
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
                There are no stops on Day {currentDay?.dayNumber ?? 1} yet. Add a
                local place from Discover or revisit Trip Setup to shape this
                day.
              </p>
              <Link
                href="/discover"
                className="mt-5 inline-flex rounded-full bg-terracotta px-5 py-2.5 text-sm font-semibold text-white"
              >
                Discover local places
              </Link>
            </section>
          ) : (
            /* Single-Place List View (clean, unchanged layout) */
            <div className="py-7 sm:py-9">
              {placeSections[0]?.fewMatches && (
                <p className="mb-5 inline-flex items-center gap-2 rounded-2xl border border-amber/40 bg-amber/10 px-3.5 py-2 text-xs font-medium text-teal-navy">
                  Few matches here for your interests
                </p>
              )}

              <div className="mb-6">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-terracotta">
                  Day {currentDay.dayNumber}
                </p>
                <h2 className="mt-1 font-serif text-2xl font-semibold text-teal-navy sm:text-3xl">
                  Places to make the day yours
                </h2>
              </div>

              {renderDayStops(currentDay, normalizedTrip.budget)}
            </div>
          )}
        </div>
      </main>

      {activeListing && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="listing-details-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <button
            type="button"
            aria-label="Close listing details"
            onClick={() => setActiveListing(null)}
            className="absolute inset-0 bg-teal-navy/45"
          />
          <section className="relative z-10 w-full max-w-lg rounded-3xl border border-teal-navy/10 bg-white p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-terracotta">
                  {activeListing.category} · {activeListing.priceRange}
                </p>
                <h2
                  id="listing-details-title"
                  className="mt-2 font-serif text-2xl font-semibold text-teal-navy"
                >
                  {activeListing.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveListing(null)}
                aria-label="Close listing details"
                className="flex size-8 shrink-0 items-center justify-center rounded-full bg-cream text-teal-navy"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 16 16"
                  fill="none"
                  className="size-4"
                >
                  <path
                    d="m4 4 8 8m0-8-8 8"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {activeListing.area}
            </p>
            <p className="mt-4 text-sm leading-relaxed text-teal-navy/80">
              {activeListing.description}
            </p>
            <p className="mt-4 border-t border-teal-navy/10 pt-3 text-sm font-semibold text-teal-navy">
              ₹{activeListing.avgCost.toLocaleString("en-IN")} average per person
            </p>
          </section>
        </div>
      )}

      <Footer />
    </div>
  );
}
