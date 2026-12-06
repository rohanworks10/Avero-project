"use client";

import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  ChevronLeft,
  Coffee,
  Compass,
  Landmark,
  MapPin,
  Minus,
  Palette,
  Plus,
  Rocket,
  ShoppingBag,
  Sparkles,
  Trees,
  Users,
  Utensils,
  Wallet,
  Wine,
} from "lucide-react";
import { interests } from "@/data/interests";
import { EmergencyHelp } from "@/components/emergency/EmergencyHelp";
import {
  type DestinationStop,
  type TravelPace,
  useWizard,
} from "@/providers/WizardProvider";
import { DESTINATIONS, isValidDestination } from "@/lib/places-data";
import { getAllListings, resolveDestinationName } from "@/lib/listings";
import { fetchVerifiedBusinessesForDestinations } from "@/lib/supabaseBusinesses";
import { getBusinessSnapshot } from "@/lib/business-snapshot";
import { createTripFromWizard } from "@/lib/trips-store";

const interestIcons: Record<string, React.ComponentType<{ className?: string }>> = {
  Utensils,
  Landmark,
  Trees,
  Compass,
  ShoppingBag,
  Wine,
  Sparkles,
  Palette,
};

const budgetPresets = [
  {
    label: "Budget",
    amount: 15000,
    tag: "Essential stays & street eats",
  },
  {
    label: "Comfortable",
    amount: 40000,
    tag: "Boutique stays & guided tours",
  },
  {
    label: "Premium",
    amount: 85000,
    tag: "Luxury retreats & private craft tours",
  },
];

const paceOptions: {
  id: TravelPace;
  label: string;
  stops: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: "relaxed",
    label: "Relaxed",
    stops: "2 stops / day",
    description: "Take it slow with plenty of downtime to soak in the local rhythm.",
    icon: Coffee,
  },
  {
    id: "balanced",
    label: "Balanced",
    stops: "3 stops / day",
    description: "The ideal balance of morning heritage, afternoon cafe, and evening unwind.",
    icon: Compass,
  },
  {
    id: "packed",
    label: "Packed",
    stops: "4 stops / day",
    description: "High-energy adventure maximizing every single hour of your journey.",
    icon: Rocket,
  },
];

const loadingPhrases = [
  "Matching local businesses...",
  "Balancing your budget...",
  "Building your days...",
  "Finalizing your personalized itinerary...",
];

const PLACE_COUNTS = [1, 2, 3, 4, 5] as const;

function formatDateDisplay(dateStr: string): string {
  if (!dateStr) return "";
  const parts = dateStr.split("-").map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return dateStr;
  const [year, month, day] = parts;
  const d = new Date(year, month - 1, day);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function calculateDays(startDate: string, endDate: string): number {
  if (!startDate || !endDate) return 0;
  const [sy, sm, sd] = startDate.split("-").map(Number);
  const [ey, em, ed] = endDate.split("-").map(Number);
  if ([sy, sm, sd, ey, em, ed].some(isNaN)) return 0;
  const start = new Date(sy, sm - 1, sd).getTime();
  const end = new Date(ey, em - 1, ed).getTime();
  if (end < start) return 0;
  return Math.round((end - start) / (1000 * 60 * 60 * 24)) + 1;
}

/**
 * Splits total trip days evenly across N places, giving any remainder
 * days to the earlier places in the route. Minimum 1 day per place.
 */
function splitDaysEvenly(totalDays: number, count: number): number[] {
  const safeCount = Math.max(1, count);
  if (totalDays <= 0) {
    return Array.from({ length: safeCount }, () => 1);
  }
  const base = Math.floor(totalDays / safeCount);
  const remainder = totalDays % safeCount;
  return Array.from({ length: safeCount }, (_, idx) => {
    const val = base + (idx < remainder ? 1 : 0);
    return Math.max(1, val);
  });
}

export default function TripSetupWizardPage() {
  const router = useRouter();
  const {
    data,
    setDestinations,
    setStartDate,
    setEndDate,
    setTravellers,
    setBudget,
    setPace,
    setInterests,
  } = useWizard();

  const [currentStep, setCurrentStep] = useState<number>(1);
  const [errors, setErrors] = useState<{
    placeErrors?: Record<number, string>;
    totalDays?: string;
    startDate?: string;
    endDate?: string;
    interests?: string;
  }>({});
  const [focusedPlaceIdx, setFocusedPlaceIdx] = useState<number | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [loadingPhraseIndex, setLoadingPhraseIndex] = useState(0);

  const destinationInputId = useId();
  const startDateInputId = useId();
  const endDateInputId = useId();

  const placeList: DestinationStop[] =
    Array.isArray(data.destinations) && data.destinations.length > 0
      ? data.destinations
      : [{ name: data.destination || "", days: 1 }];

  const placeCount = placeList.length;
  const tripDays = calculateDays(data.startDate, data.endDate);
  const plannedDays = placeList.reduce(
    (sum, p) => sum + Math.max(1, p.days || 1),
    0
  );

  // Rotating phrases during generating transition
  useEffect(() => {
    if (!isGenerating) return;
    const interval = setInterval(() => {
      setLoadingPhraseIndex((prev) => (prev + 1) % loadingPhrases.length);
    }, 650);
    return () => clearInterval(interval);
  }, [isGenerating]);

  function handlePlaceCountChange(nextCount: number) {
    const clamped = Math.min(5, Math.max(1, nextCount));
    const splits = splitDaysEvenly(tripDays, clamped);
    const updated: DestinationStop[] = Array.from(
      { length: clamped },
      (_, idx) => ({
        name: placeList[idx]?.name ?? "",
        days: splits[idx] ?? 1,
      })
    );
    setDestinations(updated);
    setErrors((prev) => ({
      ...prev,
      placeErrors: undefined,
      totalDays: undefined,
    }));
  }

  function handlePlaceNameChange(index: number, value: string) {
    const updated = placeList.map((item, idx) =>
      idx === index ? { ...item, name: value } : item
    );
    setDestinations(updated);
    if (errors.placeErrors?.[index]) {
      setErrors((prev) => {
        const nextPlaceErrors = { ...(prev.placeErrors ?? {}) };
        delete nextPlaceErrors[index];
        return { ...prev, placeErrors: nextPlaceErrors };
      });
    }
  }

  function handlePlaceDaysChange(index: number, rawValue: string) {
    const parsed = Number.parseInt(rawValue, 10);
    const days = Number.isNaN(parsed) ? 1 : Math.max(1, parsed);
    const updated = placeList.map((item, idx) =>
      idx === index ? { ...item, days } : item
    );
    setDestinations(updated);
    if (errors.totalDays) {
      setErrors((prev) => ({ ...prev, totalDays: undefined }));
    }
  }

  function movePlace(index: number, direction: -1 | 1) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= placeList.length) return;
    const updated = [...placeList];
    const temp = updated[index];
    updated[index] = updated[targetIndex];
    updated[targetIndex] = temp;
    setDestinations(updated);
    setErrors((prev) => ({ ...prev, placeErrors: undefined }));
  }

  function handleDateChange(kind: "start" | "end", value: string) {
    const nextStart = kind === "start" ? value : data.startDate;
    const nextEnd = kind === "end" ? value : data.endDate;

    if (kind === "start") {
      setStartDate(value);
    } else {
      setEndDate(value);
    }

    const newTripDays = calculateDays(nextStart, nextEnd);
    if (newTripDays > 0) {
      const splits = splitDaysEvenly(newTripDays, placeList.length);
      const updated = placeList.map((item, idx) => ({
        ...item,
        days: splits[idx] ?? 1,
      }));
      setDestinations(updated);
    }

    setErrors((prev) => ({
      ...prev,
      startDate: kind === "start" ? undefined : prev.startDate,
      endDate: kind === "end" ? undefined : prev.endDate,
      totalDays: undefined,
    }));
  }

  // Validation per step
  function validateStep(step: number): boolean {
    const nextErrors: typeof errors = {};

    if (step === 1) {
      const placeErrors: Record<number, string> = {};
      const seen = new Map<string, number>();

      placeList.forEach((item, idx) => {
        const trimmed = item.name.trim();
        if (!trimmed) {
          placeErrors[idx] = "Please enter a destination.";
          return;
        }
        if (!isValidDestination(trimmed)) {
          placeErrors[idx] =
            "Unknown destination. Please pick a place from the suggestions (e.g. Belagavi, Goa, Hampi).";
          return;
        }
        const canonical = resolveDestinationName(trimmed) ?? trimmed;
        const normKey = canonical.toLowerCase();
        if (seen.has(normKey)) {
          placeErrors[idx] = `${canonical} is already in your route. Choose a different place.`;
        } else {
          seen.set(normKey, idx);
        }
      });

      if (Object.keys(placeErrors).length > 0) {
        nextErrors.placeErrors = placeErrors;
      }

      if (!data.startDate) {
        nextErrors.startDate = "Please select a start date.";
      }
      if (!data.endDate) {
        nextErrors.endDate = "Please select an end date.";
      } else if (data.startDate && data.endDate < data.startDate) {
        nextErrors.endDate = "End date must be on or after start date.";
      }

      const calculatedTripDays = calculateDays(data.startDate, data.endDate);
      if (calculatedTripDays > 0 && placeList.length > 1) {
        const currentPlanned = placeList.reduce(
          (sum, p) => sum + Math.max(1, p.days || 1),
          0
        );
        if (currentPlanned !== calculatedTripDays) {
          nextErrors.totalDays = `Total planned days (${currentPlanned}) must equal your ${calculatedTripDays}-day trip.`;
        }
      }
    } else if (step === 4) {
      if (data.interests.length < 2) {
        nextErrors.interests =
          "Please pick at least 2 interests to personalize your itinerary.";
      }
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  function handleNext() {
    if (!validateStep(currentStep)) return;
    if (currentStep === 1) {
      // Canonicalize destination names and ensure 1-place uses exact tripDays
      const normalizedStops: DestinationStop[] = placeList.map((item, idx) => ({
        name: resolveDestinationName(item.name) ?? item.name.trim(),
        days:
          placeList.length === 1 && idx === 0 && tripDays > 0
            ? tripDays
            : Math.max(1, item.days || 1),
      }));
      setDestinations(normalizedStops);
    }

    if (currentStep < 4) {
      setCurrentStep((prev) => prev + 1);
    } else {
      void handleFinalSubmit();
    }
  }

  function handleBack() {
    if (currentStep > 1) {
      setErrors({});
      setCurrentStep((prev) => prev - 1);
    }
  }

  async function handleFinalSubmit() {
    if (!validateStep(4)) return;
    setIsGenerating(true);

    const destNames =
      data.destinations && data.destinations.length > 0
        ? data.destinations.map((d) => d.name)
        : [data.destination];

    const minDelay = new Promise((resolve) => setTimeout(resolve, 2500));
    const verifiedBusinesses =
      await fetchVerifiedBusinessesForDestinations(destNames);
    const travellerListings = getAllListings(
      verifiedBusinesses.length > 0 ? verifiedBusinesses : getBusinessSnapshot()
    );

    const newTrip = createTripFromWizard(data, travellerListings);
    console.log(
      "[avero] trip-setup: created and replaced current trip with",
      newTrip.destination,
      newTrip.days.length,
      "days"
    );

    await minDelay;
    router.push("/trip/itinerary");
  }

  function toggleInterest(id: string) {
    const exists = data.interests.includes(id);
    const updated = exists
      ? data.interests.filter((i) => i !== id)
      : [...data.interests, id];
    setInterests(updated);
    if (updated.length >= 2 && errors.interests) {
      setErrors((prev) => ({ ...prev, interests: undefined }));
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-cream pb-24 text-foreground sm:pb-0">
      {/* Top Wizard Header */}
      <header className="border-b border-border/50 bg-cream/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link
            href="/"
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
            <EmergencyHelp />
            <span className="text-xs font-semibold uppercase tracking-wider text-teal-navy/70">
              Step {currentStep} of 4
            </span>
            <div className="hidden h-2 w-28 overflow-hidden rounded-full bg-secondary sm:block">
              <div
                className="h-full rounded-full bg-primary transition-all duration-300"
                style={{ width: `${(currentStep / 4) * 100}%` }}
              />
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="avero-gradient flex-1 px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <div className="mx-auto max-w-5xl">
          {/* Mobile Progress Bar */}
          <div className="mb-6 h-1.5 w-full overflow-hidden rounded-full bg-secondary sm:hidden">
            <div
              className="h-full rounded-full bg-primary transition-all duration-300"
              style={{ width: `${(currentStep / 4) * 100}%` }}
            />
          </div>

          {/* Two-Column Grid on Desktop */}
          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
            {/* Left Column: Active Step Card */}
            <div className="lg:col-span-7 xl:col-span-8">
              <section className="relative overflow-hidden rounded-3xl border border-border/80 bg-card p-6 shadow-md sm:p-10">
                {/* Generation Transition Overlay */}
                <AnimatePresence>
                  {isGenerating && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-card/95 p-6 text-center backdrop-blur-md"
                    >
                      <motion.div
                        animate={{
                          scale: [1, 1.15, 1],
                          rotate: [0, 180, 360],
                        }}
                        transition={{
                          duration: 2.2,
                          repeat: Infinity,
                          ease: "easeInOut",
                        }}
                        className="flex size-20 items-center justify-center rounded-3xl bg-teal-navy text-primary-foreground shadow-lg"
                      >
                        <Sparkles className="size-10 text-amber" />
                      </motion.div>

                      <h2 className="mt-6 font-serif text-2xl font-semibold text-teal-navy sm:text-3xl">
                        Generating your trip...
                      </h2>

                      <div className="mt-3 h-8">
                        <AnimatePresence mode="wait">
                          <motion.p
                            key={loadingPhraseIndex}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -10 }}
                            transition={{ duration: 0.3 }}
                            className="text-sm font-medium text-muted-foreground"
                          >
                            {loadingPhrases[loadingPhraseIndex]}
                          </motion.p>
                        </AnimatePresence>
                      </div>

                      <div className="mt-6 flex items-center gap-1.5">
                        <span className="size-2 animate-bounce rounded-full bg-primary [animation-delay:-0.3s]" />
                        <span className="size-2 animate-bounce rounded-full bg-primary [animation-delay:-0.15s]" />
                        <span className="size-2 animate-bounce rounded-full bg-primary" />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Step 1: Where and when */}
                {currentStep === 1 && (
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                      Step 1 of 4
                    </span>
                    <h1 className="mt-1 font-serif text-2xl font-semibold tracking-tight text-teal-navy sm:text-3xl">
                      Where to?
                    </h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Tell us your destination, dates, and who is travelling.
                    </p>

                    <div className="mt-6 space-y-5">
                      {/* Number of places selector */}
                      <div>
                        <span className="block text-xs font-semibold uppercase tracking-wider text-teal-navy">
                          How many places do you want to visit?
                        </span>
                        <div
                          role="group"
                          aria-label="How many places do you want to visit?"
                          className="mt-2 inline-flex flex-wrap gap-2"
                        >
                          {PLACE_COUNTS.map((count) => {
                            const active = placeCount === count;
                            return (
                              <button
                                key={count}
                                type="button"
                                aria-pressed={active}
                                onClick={() => handlePlaceCountChange(count)}
                                className={`flex h-10 min-w-11 items-center justify-center rounded-full border px-4 text-sm font-semibold transition-all cursor-pointer ${
                                  active
                                    ? "border-primary bg-primary text-primary-foreground shadow-xs"
                                    : "border-border bg-cream/60 text-teal-navy hover:border-primary/40 hover:bg-secondary"
                                }`}
                              >
                                {count}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <datalist id="avero-known-destinations">
                        {DESTINATIONS.map((dest) => (
                          <option key={dest} value={dest} />
                        ))}
                      </datalist>

                      {/* Place Fields */}
                      <div className="space-y-3">
                        {placeList.map((stop, idx) => {
                          const rowError = errors.placeErrors?.[idx];
                          const inputId =
                            idx === 0
                              ? destinationInputId
                              : `${destinationInputId}-${idx}`;
                          const query = stop.name.trim().toLowerCase();
                          const suggestions =
                            focusedPlaceIdx === idx
                              ? DESTINATIONS.filter(
                                  (d) =>
                                    !query ||
                                    d.toLowerCase().includes(query)
                                )
                              : [];

                          return (
                            <div
                              key={idx}
                              className={
                                placeCount > 1
                                  ? "rounded-2xl border border-border/80 bg-cream/35 p-3.5"
                                  : ""
                              }
                            >
                              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end">
                                <div className="relative flex-1">
                                  <label
                                    htmlFor={inputId}
                                    className="block text-xs font-semibold uppercase tracking-wider text-teal-navy"
                                  >
                                    {placeCount === 1
                                      ? "Destination"
                                      : `Place ${idx + 1}`}
                                  </label>
                                  <div
                                    className={`mt-1.5 flex h-12 items-center gap-3 rounded-full border bg-cream/60 px-4 transition-colors focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/20 ${
                                      rowError
                                        ? "border-destructive"
                                        : "border-border"
                                    }`}
                                  >
                                    <MapPin
                                      aria-hidden="true"
                                      className="size-4 shrink-0 text-teal-navy"
                                    />
                                    <input
                                      id={inputId}
                                      list="avero-known-destinations"
                                      type="text"
                                      value={stop.name}
                                      onFocus={() => setFocusedPlaceIdx(idx)}
                                      onBlur={() => {
                                        setTimeout(() => {
                                          setFocusedPlaceIdx((cur) =>
                                            cur === idx ? null : cur
                                          );
                                        }, 150);
                                      }}
                                      onChange={(e) =>
                                        handlePlaceNameChange(idx, e.target.value)
                                      }
                                      placeholder={
                                        placeCount === 1
                                          ? "e.g. Belagavi, Goa, Hampi"
                                          : `Choose Place ${idx + 1} (e.g. ${
                                              DESTINATIONS[idx % DESTINATIONS.length]
                                            })`
                                      }
                                      className="h-full min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
                                    />
                                  </div>

                                  {/* Quick suggestions dropdown when typing */}
                                  {focusedPlaceIdx === idx &&
                                    suggestions.length > 0 &&
                                    !suggestions.some(
                                      (s) =>
                                        s.toLowerCase() ===
                                        stop.name.trim().toLowerCase()
                                    ) && (
                                      <div
                                        role="listbox"
                                        aria-label={`Suggested destinations for Place ${idx + 1}`}
                                        className="absolute left-0 right-0 top-full z-20 mt-1 max-h-44 overflow-y-auto rounded-2xl border border-border bg-card p-1.5 shadow-md"
                                      >
                                        {suggestions.map((dest) => (
                                          <button
                                            key={dest}
                                            type="button"
                                            onMouseDown={(e) => {
                                              e.preventDefault();
                                              handlePlaceNameChange(idx, dest);
                                              setFocusedPlaceIdx(null);
                                            }}
                                            className="flex w-full items-center justify-between rounded-xl px-3 py-1.5 text-left text-xs font-medium text-teal-navy transition-colors hover:bg-secondary cursor-pointer"
                                          >
                                            <span>{dest}</span>
                                          </button>
                                        ))}
                                      </div>
                                    )}
                                </div>

                                {/* Days & Up/Down controls when >1 place */}
                                {placeCount > 1 && (
                                  <div className="flex items-end gap-2">
                                    <div>
                                      <label
                                        htmlFor={`place-days-${idx}`}
                                        className="block text-[11px] font-semibold uppercase tracking-wider text-teal-navy/80"
                                      >
                                        Days in this place
                                      </label>
                                      <input
                                        id={`place-days-${idx}`}
                                        type="number"
                                        min={1}
                                        max={30}
                                        value={stop.days}
                                        onChange={(e) =>
                                          handlePlaceDaysChange(
                                            idx,
                                            e.target.value
                                          )
                                        }
                                        className="mt-1.5 h-12 w-24 rounded-full border border-border bg-cream/60 px-4 text-center text-sm font-semibold text-teal-navy outline-none focus:border-primary focus:ring-2 focus:ring-ring/20"
                                      />
                                    </div>

                                    <div className="flex h-12 items-center gap-1">
                                      <button
                                        type="button"
                                        aria-label={`Move Place ${idx + 1} up`}
                                        disabled={idx === 0}
                                        onClick={() => movePlace(idx, -1)}
                                        className="flex size-10 items-center justify-center rounded-full border border-border bg-card text-teal-navy transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer"
                                      >
                                        <svg
                                          viewBox="0 0 24 24"
                                          className="size-4 stroke-current fill-none stroke-2 stroke-linecap-round stroke-linejoin-round"
                                          aria-hidden="true"
                                        >
                                          <path d="m18 15-6-6-6 6" />
                                        </svg>
                                      </button>
                                      <button
                                        type="button"
                                        aria-label={`Move Place ${idx + 1} down`}
                                        disabled={idx === placeList.length - 1}
                                        onClick={() => movePlace(idx, 1)}
                                        className="flex size-10 items-center justify-center rounded-full border border-border bg-card text-teal-navy transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer"
                                      >
                                        <svg
                                          viewBox="0 0 24 24"
                                          className="size-4 stroke-current fill-none stroke-2 stroke-linecap-round stroke-linejoin-round"
                                          aria-hidden="true"
                                        >
                                          <path d="m6 9 6 6 6-6" />
                                        </svg>
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </div>

                              {rowError && (
                                <p
                                  role="alert"
                                  className="px-4 pt-1.5 text-xs text-destructive"
                                >
                                  {rowError}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Live Total Days Counter for multi-place */}
                      {placeCount > 1 && (
                        <div className="rounded-2xl border border-border/70 bg-secondary/40 px-4 py-2.5">
                          <p
                            className={`text-xs font-semibold ${
                              tripDays > 0 && plannedDays !== tripDays
                                ? "text-destructive"
                                : "text-teal-navy"
                            }`}
                          >
                            Total: {plannedDays} of{" "}
                            {tripDays > 0 ? tripDays : "?"} days planned
                          </p>
                          {errors.totalDays && (
                            <p
                              role="alert"
                              className="mt-1 text-xs font-medium text-destructive"
                            >
                              {errors.totalDays}
                            </p>
                          )}
                        </div>
                      )}

                      {/* Dates Grid */}
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        {/* Start Date */}
                        <div>
                          <label
                            htmlFor={startDateInputId}
                            className="block text-xs font-semibold uppercase tracking-wider text-teal-navy"
                          >
                            Start Date
                          </label>
                          <div
                            className={`mt-1.5 flex h-12 items-center gap-3 rounded-full border bg-cream/60 px-4 transition-colors focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/20 ${
                              errors.startDate
                                ? "border-destructive"
                                : "border-border"
                            }`}
                          >
                            <Calendar
                              aria-hidden="true"
                              className="size-4 shrink-0 text-teal-navy"
                            />
                            <input
                              id={startDateInputId}
                              type="date"
                              value={data.startDate}
                              onChange={(e) =>
                                handleDateChange("start", e.target.value)
                              }
                              className="h-full min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none"
                            />
                          </div>
                          {errors.startDate && (
                            <p
                              role="alert"
                              className="px-4 pt-1.5 text-xs text-destructive"
                            >
                              {errors.startDate}
                            </p>
                          )}
                        </div>

                        {/* End Date */}
                        <div>
                          <label
                            htmlFor={endDateInputId}
                            className="block text-xs font-semibold uppercase tracking-wider text-teal-navy"
                          >
                            End Date
                          </label>
                          <div
                            className={`mt-1.5 flex h-12 items-center gap-3 rounded-full border bg-cream/60 px-4 transition-colors focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/20 ${
                              errors.endDate
                                ? "border-destructive"
                                : "border-border"
                            }`}
                          >
                            <Calendar
                              aria-hidden="true"
                              className="size-4 shrink-0 text-teal-navy"
                            />
                            <input
                              id={endDateInputId}
                              type="date"
                              value={data.endDate}
                              min={data.startDate || undefined}
                              onChange={(e) =>
                                handleDateChange("end", e.target.value)
                              }
                              className="h-full min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none"
                            />
                          </div>
                          {errors.endDate && (
                            <p
                              role="alert"
                              className="px-4 pt-1.5 text-xs text-destructive"
                            >
                              {errors.endDate}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Number of Travellers Stepper */}
                      <div>
                        <label className="block text-xs font-semibold uppercase tracking-wider text-teal-navy">
                          Number of travellers
                        </label>
                        <div className="mt-1.5 flex h-14 items-center justify-between rounded-full border border-border bg-cream/60 px-5">
                          <div className="flex items-center gap-3">
                            <Users
                              aria-hidden="true"
                              className="size-5 text-teal-navy"
                            />
                            <span className="text-sm font-medium text-foreground">
                              {data.travellers}{" "}
                              {data.travellers === 1
                                ? "Traveller"
                                : "Travellers"}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              aria-label="Decrease travellers"
                              disabled={data.travellers <= 1}
                              onClick={() =>
                                setTravellers(Math.max(1, data.travellers - 1))
                              }
                              className="flex size-9 items-center justify-center rounded-full border border-border bg-card text-teal-navy transition-colors hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <Minus className="size-4" />
                            </button>
                            <span className="w-6 text-center font-serif text-lg font-semibold text-teal-navy">
                              {data.travellers}
                            </span>
                            <button
                              type="button"
                              aria-label="Increase travellers"
                              disabled={data.travellers >= 10}
                              onClick={() =>
                                setTravellers(Math.min(10, data.travellers + 1))
                              }
                              className="flex size-9 items-center justify-center rounded-full border border-border bg-card text-teal-navy transition-colors hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <Plus className="size-4" />
                            </button>
                          </div>
                        </div>
                        <p className="mt-1 px-4 text-xs text-muted-foreground">
                          Choose between 1 and 10 travellers.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Step 2: Budget */}
                {currentStep === 2 && (
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                      Step 2 of 4
                    </span>
                    <h1 className="mt-1 font-serif text-2xl font-semibold tracking-tight text-teal-navy sm:text-3xl">
                      What is your budget?
                    </h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                      We will customize activities and spots that fit your spend.
                    </p>

                    <div className="mt-8 text-center">
                      <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                        Target Budget
                      </span>
                      <p className="mt-1 font-serif text-4xl font-bold tracking-tight text-teal-navy sm:text-5xl">
                        ₹{data.budget.toLocaleString("en-IN")}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Estimated total for {data.travellers}{" "}
                        {data.travellers === 1 ? "traveller" : "travellers"}
                        {tripDays > 0 ? `, ${tripDays} days` : ""}
                      </p>
                    </div>

                    {/* Slider */}
                    <div className="mt-8 px-2">
                      <input
                        type="range"
                        min="5000"
                        max="100000"
                        step="1000"
                        value={data.budget}
                        onChange={(e) => setBudget(Number(e.target.value))}
                        aria-label="Trip budget slider"
                        className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-secondary accent-primary"
                      />
                      <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                        <span>₹5,000</span>
                        <span>₹50,000</span>
                        <span>₹1,00,000</span>
                      </div>
                    </div>

                    {/* Quick Presets */}
                    <div className="mt-8">
                      <p className="text-xs font-semibold uppercase tracking-wider text-teal-navy">
                        Quick presets
                      </p>
                      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                        {budgetPresets.map((preset) => {
                          const isSelected = data.budget === preset.amount;
                          return (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() => setBudget(preset.amount)}
                              className={`flex flex-col items-start rounded-2xl border p-4 text-left transition-all ${
                                isSelected
                                  ? "border-primary bg-primary/5 shadow-xs"
                                  : "border-border bg-card hover:border-primary/40 hover:bg-secondary/40"
                              }`}
                            >
                              <div className="flex w-full items-center justify-between">
                                <span className="text-sm font-semibold text-foreground">
                                  {preset.label}
                                </span>
                                {isSelected && (
                                  <span className="flex size-4 items-center justify-center rounded-full bg-primary text-primary-foreground">
                                    <Check className="size-2.5" />
                                  </span>
                                )}
                              </div>
                              <span className="mt-1 font-serif text-lg font-bold text-teal-navy">
                                ₹{preset.amount.toLocaleString("en-IN")}
                              </span>
                              <span className="mt-1 text-[11px] leading-tight text-muted-foreground">
                                {preset.tag}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* Step 3: Pace */}
                {currentStep === 3 && (
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                      Step 3 of 4
                    </span>
                    <h1 className="mt-1 font-serif text-2xl font-semibold tracking-tight text-teal-navy sm:text-3xl">
                      Select your travel pace
                    </h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                      How many experiences would you like sequenced into each day?
                    </p>

                    <div className="mt-6 space-y-3.5">
                      {paceOptions.map((option) => {
                        const Icon = option.icon;
                        const isSelected = data.pace === option.id;
                        return (
                          <button
                            key={option.id}
                            type="button"
                            onClick={() => setPace(option.id)}
                            className={`flex w-full items-center justify-between rounded-2xl border p-4 text-left transition-all sm:p-5 ${
                              isSelected
                                ? "border-primary bg-primary/5 shadow-xs ring-1 ring-primary/40"
                                : "border-border bg-card hover:border-primary/40 hover:bg-secondary/40"
                            }`}
                          >
                            <div className="flex items-center gap-4">
                              <div
                                className={`flex size-12 shrink-0 items-center justify-center rounded-2xl transition-colors ${
                                  isSelected
                                    ? "bg-primary text-primary-foreground"
                                    : "bg-secondary text-teal-navy"
                                }`}
                              >
                                <Icon className="size-6" />
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <h2 className="font-serif text-lg font-semibold text-foreground">
                                    {option.label}
                                  </h2>
                                  <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-teal-navy">
                                    {option.stops}
                                  </span>
                                </div>
                                <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
                                  {option.description}
                                </p>
                              </div>
                            </div>

                            <div
                              className={`flex size-6 shrink-0 items-center justify-center rounded-full border transition-colors ${
                                isSelected
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "border-border bg-card"
                              }`}
                            >
                              {isSelected && <Check className="size-3.5" />}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Step 4: Interests */}
                {currentStep === 4 && (
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                      Step 4 of 4
                    </span>
                    <h1 className="mt-1 font-serif text-2xl font-semibold tracking-tight text-teal-navy sm:text-3xl">
                      What excites you?
                    </h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Pick at least 2 interests to unlock tailored local recommendations.
                    </p>

                    <div className="mt-6">
                      <p className="mb-3 text-xs font-medium text-teal-navy/80">
                        Pick what excites you (minimum 2):
                      </p>

                      <div className="flex flex-wrap gap-2.5">
                        {interests.map((interest) => {
                          const Icon = interestIcons[interest.icon] || Compass;
                          const isSelected = data.interests.includes(
                            interest.id
                          );
                          return (
                            <button
                              key={interest.id}
                              type="button"
                              onClick={() => toggleInterest(interest.id)}
                              className={`inline-flex items-center gap-2 rounded-full border px-4 py-2.5 text-sm font-medium transition-all ${
                                isSelected
                                  ? "border-primary bg-primary text-primary-foreground shadow-xs"
                                  : "border-border bg-card text-foreground hover:border-primary/40 hover:bg-secondary"
                              }`}
                            >
                              <Icon className="size-4 shrink-0" />
                              <span>{interest.label}</span>
                              {isSelected && (
                                <Check className="size-3.5 shrink-0" />
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {errors.interests && (
                        <p
                          role="alert"
                          className="pt-3 text-xs font-medium text-destructive"
                        >
                          {errors.interests}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {/* Step Action Buttons */}
                <div className="mt-10 flex items-center justify-between border-t border-border/60 pt-6">
                  {currentStep > 1 ? (
                    <button
                      type="button"
                      onClick={handleBack}
                      className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-5 py-2.5 text-sm font-medium text-teal-navy transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      <ChevronLeft className="size-4" />
                      <span>Back</span>
                    </button>
                  ) : (
                    <Link
                      href="/"
                      className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
                    >
                      <ArrowLeft className="size-4" />
                      <span>Exit</span>
                    </Link>
                  )}

                  <button
                    type="button"
                    onClick={handleNext}
                    className="inline-flex items-center gap-2 rounded-full bg-primary px-7 py-3 text-sm font-semibold text-primary-foreground shadow-sm transition-all hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <span>
                      {currentStep === 4 ? "Create my trip" : "Next"}
                    </span>
                    {currentStep === 4 ? (
                      <Sparkles className="size-4" />
                    ) : (
                      <ArrowRight className="size-4" />
                    )}
                  </button>
                </div>
              </section>
            </div>

            {/* Right Column: Live "Your trip so far" Summary (Desktop) */}
            <aside className="lg:col-span-5 xl:col-span-4">
              <div className="sticky top-24 rounded-3xl border border-border/80 bg-card p-6 shadow-sm">
                <div className="flex items-center justify-between border-b border-border/60 pb-3.5">
                  <h2 className="font-serif text-lg font-semibold text-teal-navy">
                    Your trip so far
                  </h2>
                  <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
                    Live Draft
                  </span>
                </div>

                <div className="mt-5 space-y-4 text-sm">
                  {/* Destination(s) */}
                  <div className="flex items-start gap-3">
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-teal-navy/10 text-teal-navy">
                      <MapPin className="size-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        {placeCount > 1 ? "Route" : "Destination"}
                      </span>
                      {placeCount > 1 ? (
                        <p className="font-medium text-foreground">
                          {placeList.some((p) => p.name.trim()) ? (
                            placeList
                              .map((p, i) =>
                                p.name.trim()
                                  ? `${p.name.trim()} (${p.days}d)`
                                  : `Place ${i + 1}`
                              )
                              .join(" → ")
                          ) : (
                            <span className="italic text-muted-foreground">
                              Enter destinations
                            </span>
                          )}
                        </p>
                      ) : (
                        <p className="truncate font-medium text-foreground">
                          {placeList[0]?.name || (
                            <span className="italic text-muted-foreground">
                              Enter destination
                            </span>
                          )}
                        </p>
                      )}
                    </div>
                    {currentStep !== 1 && (
                      <button
                        type="button"
                        onClick={() => setCurrentStep(1)}
                        className="text-xs font-medium text-primary hover:underline"
                      >
                        Edit
                      </button>
                    )}
                  </div>

                  {/* Dates */}
                  <div className="flex items-start gap-3">
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-teal-navy/10 text-teal-navy">
                      <Calendar className="size-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Dates & Duration
                      </span>
                      <p className="font-medium text-foreground">
                        {data.startDate && data.endDate
                          ? `${formatDateDisplay(data.startDate)} – ${formatDateDisplay(data.endDate)} (${tripDays} ${tripDays === 1 ? "Day" : "Days"})`
                          : "Dates not set yet"}
                      </p>
                    </div>
                    {currentStep !== 1 && (
                      <button
                        type="button"
                        onClick={() => setCurrentStep(1)}
                        className="text-xs font-medium text-primary hover:underline"
                      >
                        Edit
                      </button>
                    )}
                  </div>

                  {/* Travellers */}
                  <div className="flex items-start gap-3">
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-teal-navy/10 text-teal-navy">
                      <Users className="size-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Group size
                      </span>
                      <p className="font-medium text-foreground">
                        {data.travellers}{" "}
                        {data.travellers === 1 ? "Adult" : "Adults"}
                      </p>
                    </div>
                    {currentStep !== 1 && (
                      <button
                        type="button"
                        onClick={() => setCurrentStep(1)}
                        className="text-xs font-medium text-primary hover:underline"
                      >
                        Edit
                      </button>
                    )}
                  </div>

                  {/* Budget */}
                  <div className="flex items-start gap-3">
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-teal-navy/10 text-teal-navy">
                      <Wallet className="size-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Budget Target
                      </span>
                      <p className="font-serif text-base font-semibold text-teal-navy">
                        ₹{data.budget.toLocaleString("en-IN")}
                      </p>
                    </div>
                    {currentStep !== 2 && (
                      <button
                        type="button"
                        onClick={() => setCurrentStep(2)}
                        className="text-xs font-medium text-primary hover:underline"
                      >
                        Edit
                      </button>
                    )}
                  </div>

                  {/* Pace */}
                  <div className="flex items-start gap-3">
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-teal-navy/10 text-teal-navy">
                      <Compass className="size-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Travel Pace
                      </span>
                      <p className="font-medium text-foreground">
                        {data.pace.charAt(0).toUpperCase() + data.pace.slice(1)}{" "}
                        <span className="text-xs text-muted-foreground">
                          (
                          {data.pace === "relaxed"
                            ? "2 stops/day"
                            : data.pace === "packed"
                            ? "4 stops/day"
                            : "3 stops/day"}
                          )
                        </span>
                      </p>
                    </div>
                    {currentStep !== 3 && (
                      <button
                        type="button"
                        onClick={() => setCurrentStep(3)}
                        className="text-xs font-medium text-primary hover:underline"
                      >
                        Edit
                      </button>
                    )}
                  </div>

                  {/* Selected Interests */}
                  <div className="border-t border-border/60 pt-3">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Selected Interests ({data.interests.length})
                    </span>
                    {data.interests.length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {data.interests.map((id) => {
                          const interestObj = interests.find(
                            (i) => i.id === id
                          );
                          return (
                            <span
                              key={id}
                              className="rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-teal-navy"
                            >
                              {interestObj ? interestObj.label : id}
                            </span>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="mt-1 text-xs italic text-muted-foreground">
                        Pick at least 2 interests in Step 4.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </main>
    </div>
  );
}
