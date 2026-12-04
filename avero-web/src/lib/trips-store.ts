import {
  getAllListings,
  getListingById,
  buildPlaceItinerary,
  doesListingMatchPlace,
  resolveDestinationName,
} from "./listings";
import type { Listing } from "./listings";
import type { DestinationStop, WizardData } from "@/providers/WizardProvider";

export type TripSlot = "morning" | "afternoon" | "evening";

export type TripPlaceSummary = {
  name: string;
  days: number;
  startDay: number;
  endDay: number;
  budgetShare: number;
  fewMatches?: boolean;
};

export type TripDay = {
  dayNumber: number;
  date: string;
  destination?: string;
  morning: string | null;
  afternoon: string | null;
  evening: string | null;
  addedStores?: {
    morning?: string[];
    afternoon?: string[];
    evening?: string[];
  };
};

export type Trip = {
  id: string;
  createdAt: string;
  destination: string;
  destinations?: DestinationStop[];
  placeSummaries?: TripPlaceSummary[];
  startDate: string;
  endDate: string;
  travellers: number;
  budget: number;
  pace: string;
  interests: string[];
  localListingIds?: string[];
  days: TripDay[];
};

const CURRENT_TRIP_KEY = "avero_current_trip";
const SAVED_TRIPS_KEY = "avero_saved_trips";

let inMemoryCurrentTrip: Trip | null = null;
let inMemorySavedTrips: Trip[] | null = null;

function calculateDaysCount(startDate: string, endDate: string): number {
  if (!startDate || !endDate) return 1;
  // Parse as local dates by splitting the YYYY-MM-DD string directly,
  // avoiding UTC-midnight shifts that new Date("YYYY-MM-DD") introduces.
  const [sy, sm, sd] = startDate.split("-").map(Number);
  const [ey, em, ed] = endDate.split("-").map(Number);
  if ([sy, sm, sd, ey, em, ed].some(isNaN)) return 1;
  const start = new Date(sy, sm - 1, sd).getTime();
  const end = new Date(ey, em - 1, ed).getTime();
  if (end < start) return 1;
  return Math.round((end - start) / (1000 * 60 * 60 * 24)) + 1;
}

function addDaysToDate(baseDateStr: string, daysToAdd: number): string {
  if (!baseDateStr) return "";
  const parts = baseDateStr.split("-").map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return baseDateStr;
  const [year, month, day] = parts;
  const d = new Date(year, month - 1, day + daysToAdd);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

export function allocateBudgetShares(
  destinations: DestinationStop[],
  totalBudget: number
): number[] {
  const safeBudget = Math.max(0, Math.round(totalBudget || 0));
  const totalDays = destinations.reduce(
    (sum, d) => sum + Math.max(1, d.days || 1),
    0
  );
  if (destinations.length === 0 || totalDays <= 0) return [];

  const shares: number[] = [];
  let allocated = 0;
  for (let i = 0; i < destinations.length; i++) {
    if (i === destinations.length - 1) {
      shares.push(Math.max(0, safeBudget - allocated));
    } else {
      const dDays = Math.max(1, destinations[i].days || 1);
      const share = Math.round((dDays / totalDays) * safeBudget);
      shares.push(share);
      allocated += share;
    }
  }
  return shares;
}

/**
 * Normalizes legacy trips (stored with a single destination string)
 * and multi-place trips on read so old saved trips open cleanly.
 */
export function normalizeTrip(trip: Trip): Trip {
  const daysLength = Math.max(1, trip.days.length);
  const fallbackPlaceName =
    trip.destination.split("→")[0].split(",")[0].trim() ||
    trip.destination ||
    "Belagavi";

  let destinations: DestinationStop[];
  if (Array.isArray(trip.destinations) && trip.destinations.length > 0) {
    destinations = trip.destinations.map((d) => ({
      name: d.name.trim() || fallbackPlaceName,
      days: Math.max(1, Math.round(d.days || 1)),
    }));
  } else {
    destinations = [{ name: fallbackPlaceName, days: daysLength }];
  }

  let placeSummaries: TripPlaceSummary[];
  if (
    Array.isArray(trip.placeSummaries) &&
    trip.placeSummaries.length === destinations.length
  ) {
    placeSummaries = trip.placeSummaries;
  } else {
    const shares = allocateBudgetShares(destinations, trip.budget);
    let cursor = 1;
    placeSummaries = destinations.map((stop, idx) => {
      const startDay = cursor;
      const endDay = Math.min(daysLength, cursor + stop.days - 1);
      cursor = endDay + 1;
      return {
        name: stop.name,
        days: stop.days,
        startDay,
        endDay: Math.max(startDay, endDay),
        budgetShare: shares[idx] ?? 0,
      };
    });
  }

  const normalizedDays: TripDay[] = trip.days.map((day, idx) => {
    if (day.destination && day.destination.trim()) return day;
    const matchedSection = placeSummaries.find(
      (sec) => day.dayNumber >= sec.startDay && day.dayNumber <= sec.endDay
    );
    const fallbackByIdx =
      placeSummaries[Math.min(placeSummaries.length - 1, idx)]?.name ??
      fallbackPlaceName;
    return {
      ...day,
      destination: matchedSection?.name ?? fallbackByIdx,
    };
  });

  return {
    ...trip,
    destinations,
    placeSummaries,
    days: normalizedDays,
  };
}

export function getTripDestinations(trip: Trip): DestinationStop[] {
  const normalized = normalizeTrip(trip);
  return normalized.destinations ?? [];
}

export function formatTripRoute(trip: Trip): string {
  const dests = getTripDestinations(trip);
  if (dests.length > 1) {
    return dests.map((d) => d.name).join(" → ");
  }
  return dests[0]?.name || trip.destination;
}

function isTrip(value: unknown): value is Trip {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === "string" &&
    typeof record.destination === "string" &&
    typeof record.startDate === "string" &&
    typeof record.endDate === "string" &&
    typeof record.travellers === "number" &&
    typeof record.budget === "number" &&
    Array.isArray(record.days) &&
    (record.localListingIds === undefined ||
      (Array.isArray(record.localListingIds) &&
        record.localListingIds.every((id) => typeof id === "string")))
  );
}

function persistCurrentTrip(trip: Trip | null): void {
  inMemoryCurrentTrip = trip ? normalizeTrip(trip) : null;
  if (typeof window === "undefined") return;
  try {
    if (inMemoryCurrentTrip) {
      localStorage.setItem(
        CURRENT_TRIP_KEY,
        JSON.stringify(inMemoryCurrentTrip)
      );
    } else {
      localStorage.removeItem(CURRENT_TRIP_KEY);
    }
  } catch {
    // Ignore quota or disabled storage errors
  }
}

function persistSavedTrips(trips: Trip[]): void {
  const normalized = trips.map(normalizeTrip);
  inMemorySavedTrips = normalized;
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(SAVED_TRIPS_KEY, JSON.stringify(normalized));
  } catch {
    // Ignore quota or disabled storage errors
  }
}

/**
 * Clears the current in-progress trip from memory and localStorage.
 * Call this on login and logout so the next session starts fresh.
 */
export function clearCurrentTrip(): void {
  console.log(
    "[avero] clearCurrentTrip — wiping inMemory + avero_current_trip"
  );
  inMemoryCurrentTrip = null;
  if (typeof window !== "undefined") {
    try {
      localStorage.removeItem(CURRENT_TRIP_KEY);
    } catch {
      /* ignore */
    }
  }
}

export function getCurrentTrip(): Trip | null {
  if (inMemoryCurrentTrip) return normalizeTrip(inMemoryCurrentTrip);
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(CURRENT_TRIP_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (isTrip(parsed)) {
      const normalized = normalizeTrip(parsed);
      inMemoryCurrentTrip = normalized;
      return normalized;
    }
  } catch {
    // Ignore
  }
  return null;
}

export function setCurrentTrip(trip: Trip): void {
  persistCurrentTrip(trip);
}

export function getSavedTrips(): Trip[] {
  if (inMemorySavedTrips) return inMemorySavedTrips.map(normalizeTrip);
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(SAVED_TRIPS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const validated = parsed.filter(isTrip).map(normalizeTrip);
      inMemorySavedTrips = validated;
      return validated;
    }
  } catch {
    // Ignore
  }
  return [];
}

export function createTripFromWizard(
  wizardState: WizardData,
  listings: Listing[] = getAllListings()
): Trip {
  const totalDayCount = calculateDaysCount(
    wizardState.startDate,
    wizardState.endDate
  );

  // Resolve ordered destinations list (supports both multi-place and legacy single-destination)
  let rawDestinations: DestinationStop[] = [];
  if (
    Array.isArray(wizardState.destinations) &&
    wizardState.destinations.length > 0 &&
    wizardState.destinations.some((d) => d.name.trim())
  ) {
    rawDestinations = wizardState.destinations
      .filter((d) => d.name.trim())
      .map((d) => ({
        name: resolveDestinationName(d.name) ?? d.name.split(",")[0].trim(),
        days: Math.max(1, Math.round(d.days || 1)),
      }));
  } else {
    const single =
      resolveDestinationName(wizardState.destination) ||
      wizardState.destination.split(",")[0].trim() ||
      "Belagavi";
    rawDestinations = [{ name: single, days: totalDayCount }];
  }

  // Ensure single-destination always uses exact totalDayCount
  if (rawDestinations.length === 1) {
    rawDestinations[0] = { ...rawDestinations[0], days: totalDayCount };
  }

  const totalBudget = wizardState.budget || 35000;
  const pace = wizardState.pace || "balanced";
  const budgetShares = allocateBudgetShares(rawDestinations, totalBudget);

  const days: TripDay[] = [];
  const placeSummaries: TripPlaceSummary[] = [];
  let runningDayNumber = 1;

  for (let i = 0; i < rawDestinations.length; i++) {
    const stop = rawDestinations[i];
    const budgetShare = budgetShares[i] ?? totalBudget;
    const plan = buildPlaceItinerary(
      stop.name,
      stop.days,
      wizardState.interests,
      budgetShare,
      pace,
      listings
    );

    const startDay = runningDayNumber;
    for (let d = 0; d < plan.days.length; d++) {
      const dayPlan = plan.days[d];
      const dateStr = addDaysToDate(
        wizardState.startDate,
        runningDayNumber - 1
      );
      days.push({
        dayNumber: runningDayNumber,
        date: dateStr,
        destination: stop.name,
        morning: dayPlan?.morning?.id ?? null,
        afternoon: dayPlan?.afternoon?.id ?? null,
        evening: dayPlan?.evening?.id ?? null,
      });
      runningDayNumber++;
    }
    const endDay = runningDayNumber - 1;

    placeSummaries.push({
      name: stop.name,
      days: stop.days,
      startDay,
      endDay,
      budgetShare,
      fewMatches: plan.fewMatches,
    });
  }

  const destinationLabel =
    rawDestinations.length > 1
      ? rawDestinations.map((d) => d.name).join(" → ")
      : rawDestinations[0]?.name || "Belagavi";

  const trip: Trip = {
    id: `trip-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    createdAt: new Date().toISOString(),
    destination: destinationLabel,
    destinations: rawDestinations,
    placeSummaries,
    startDate: wizardState.startDate,
    endDate: wizardState.endDate,
    travellers: wizardState.travellers || 2,
    budget: totalBudget,
    pace,
    interests: [...wizardState.interests],
    localListingIds: [],
    days,
  };

  console.log(
    "[avero] createTripFromWizard -> brand new trip created:",
    trip.destination,
    trip.days.length,
    "days"
  );
  setCurrentTrip(trip);
  return trip;
}

export function saveCurrentTrip(): Trip | null {
  const current = getCurrentTrip();
  if (!current) return null;

  const saved = getSavedTrips();
  const existingIndex = saved.findIndex((t) => t.id === current.id);
  let updatedSaved: Trip[];
  if (existingIndex >= 0) {
    updatedSaved = [...saved];
    updatedSaved[existingIndex] = { ...current };
  } else {
    updatedSaved = [current, ...saved];
  }

  persistSavedTrips(updatedSaved);
  return current;
}

export function deleteSavedTrip(tripId: string): void {
  const saved = getSavedTrips();
  persistSavedTrips(saved.filter((trip) => trip.id !== tripId));
}

export function getTripById(id: string): Trip | null {
  const current = getCurrentTrip();
  if (current?.id === id) return current;

  const saved = getSavedTrips();
  return saved.find((t) => t.id === id) || null;
}

function countDayStops(day: TripDay): number {
  const mainCount = [day.morning, day.afternoon, day.evening].filter(
    Boolean
  ).length;
  const addedCount = day.addedStores
    ? Object.values(day.addedStores).reduce(
        (acc, arr) => acc + (Array.isArray(arr) ? arr.length : 0),
        0
      )
    : 0;
  return mainCount + addedCount;
}

export type AddListingResult = {
  trip: Trip | null;
  error?: string;
  addedDayNumber?: number;
  matchedPlace?: string;
};

/**
 * Adds a listing to the current trip in the matching place's section,
 * choosing the day with the fewest stops. Returns an error message if
 * the listing does not match any place in the trip.
 */
export function addListingToTripWithResult(
  listingId: string,
  dayNumber?: number,
  slot?: TripSlot,
  listings?: Listing[]
): AddListingResult {
  const current = getCurrentTrip();
  if (!current) {
    return {
      trip: null,
      error: "No active trip found. Please create a trip first.",
    };
  }

  const normalized = normalizeTrip(current);
  const updatedDays: TripDay[] = normalized.days.map((d) => ({
    ...d,
    addedStores: d.addedStores
      ? {
          morning: d.addedStores.morning ? [...d.addedStores.morning] : undefined,
          afternoon: d.addedStores.afternoon
            ? [...d.addedStores.afternoon]
            : undefined,
          evening: d.addedStores.evening ? [...d.addedStores.evening] : undefined,
        }
      : undefined,
  }));

  let addedDayNumber: number | undefined;
  let matchedPlace: string | undefined;
  const listing =
    listings?.find((item) => item.id === listingId) ??
    getListingById(listingId);
  if (!listing) {
    return {
      trip: null,
      error: "Could not find this place listing.",
    };
  }

  if (typeof dayNumber === "number" && slot) {
    const targetDay = updatedDays.find((d) => d.dayNumber === dayNumber);
    if (targetDay) {
      if (
        targetDay.destination &&
        !doesListingMatchPlace(listing, targetDay.destination)
      ) {
        return {
          trip: null,
          error: `"${listing.name}" does not match ${targetDay.destination}.`,
        };
      }
      targetDay[slot] = listingId;
      addedDayNumber = targetDay.dayNumber;
      matchedPlace = targetDay.destination;
    }
  } else {
    // Match the listing to the place section in the trip
    const matchingDays = updatedDays.filter(
      (day) =>
        day.destination && doesListingMatchPlace(listing, day.destination)
    );

    if (matchingDays.length === 0) {
      const routePlaces = getTripDestinations(normalized)
        .map((d) => d.name)
        .join(", ");
      return {
        trip: null,
        error: `"${listing.name}" (${listing.area}) doesn't match any place in your trip (${routePlaces}).`,
      };
    }

    // Pick the day within the matching place section that has the fewest stops
    let bestDay = matchingDays[0];
    let minStops = countDayStops(bestDay);
    for (let i = 1; i < matchingDays.length; i++) {
      const candidateCount = countDayStops(matchingDays[i]);
      if (candidateCount < minStops) {
        minStops = candidateCount;
        bestDay = matchingDays[i];
      }
    }

    if (bestDay.morning === null) {
      bestDay.morning = listingId;
    } else if (bestDay.afternoon === null) {
      bestDay.afternoon = listingId;
    } else if (bestDay.evening === null) {
      bestDay.evening = listingId;
    } else {
      const dayAdded = bestDay.addedStores ? { ...bestDay.addedStores } : {};
      const afternoonList = dayAdded.afternoon ? [...dayAdded.afternoon] : [];
      if (!afternoonList.includes(listingId)) {
        afternoonList.push(listingId);
      }
      dayAdded.afternoon = afternoonList;
      bestDay.addedStores = dayAdded;
    }

    addedDayNumber = bestDay.dayNumber;
    matchedPlace = bestDay.destination;
  }

  const updatedTrip: Trip = {
    ...normalized,
    days: updatedDays,
  };

  setCurrentTrip(updatedTrip);

  const saved = getSavedTrips();
  const idx = saved.findIndex((t) => t.id === updatedTrip.id);
  if (idx >= 0) {
    const nextSaved = [...saved];
    nextSaved[idx] = updatedTrip;
    persistSavedTrips(nextSaved);
  }

  return { trip: updatedTrip, addedDayNumber, matchedPlace };
}

export function addListingToTrip(
  listingId: string,
  dayNumber?: number,
  slot?: TripSlot,
  listings?: Listing[]
): Trip | null {
  return addListingToTripWithResult(listingId, dayNumber, slot, listings).trip;
}

export function addLocalListingToTrip(listingId: string): Trip | null {
  const current = getCurrentTrip();
  if (!current) return null;

  const localListingIds = current.localListingIds ?? [];
  if (localListingIds.includes(listingId)) return current;

  const updatedTrip: Trip = {
    ...current,
    localListingIds: [...localListingIds, listingId],
  };
  setCurrentTrip(updatedTrip);

  const saved = getSavedTrips();
  const index = saved.findIndex((trip) => trip.id === updatedTrip.id);
  if (index >= 0) {
    const nextSaved = [...saved];
    nextSaved[index] = updatedTrip;
    persistSavedTrips(nextSaved);
  }

  return updatedTrip;
}

export function removeListingFromTrip(listingId: string): Trip | null {
  const current = getCurrentTrip();
  if (!current) return null;

  const updatedDays: TripDay[] = current.days.map((d) => {
    const cleanedAdded = d.addedStores
      ? {
          morning: d.addedStores.morning?.filter((id) => id !== listingId),
          afternoon: d.addedStores.afternoon?.filter((id) => id !== listingId),
          evening: d.addedStores.evening?.filter((id) => id !== listingId),
        }
      : undefined;
    return {
      ...d,
      morning: d.morning === listingId ? null : d.morning,
      afternoon: d.afternoon === listingId ? null : d.afternoon,
      evening: d.evening === listingId ? null : d.evening,
      addedStores: cleanedAdded,
    };
  });

  const updatedTrip: Trip = {
    ...current,
    localListingIds: (current.localListingIds ?? []).filter(
      (id) => id !== listingId
    ),
    days: updatedDays,
  };

  setCurrentTrip(updatedTrip);

  const saved = getSavedTrips();
  const idx = saved.findIndex((t) => t.id === updatedTrip.id);
  if (idx >= 0) {
    const nextSaved = [...saved];
    nextSaved[idx] = updatedTrip;
    persistSavedTrips(nextSaved);
  }

  return updatedTrip;
}

export function addStoreToStop(
  dayNumber: number,
  slot: TripSlot,
  storeId: string
): Trip | null {
  const current = getCurrentTrip();
  if (!current) return null;

  const updatedDays: TripDay[] = current.days.map((day) => {
    if (day.dayNumber !== dayNumber) return day;

    const dayAddedStores = day.addedStores ? { ...day.addedStores } : {};
    const slotStores = dayAddedStores[slot]
      ? [...(dayAddedStores[slot] ?? [])]
      : [];

    // Ensure no duplicates per day
    const alreadyInDay = Object.values(dayAddedStores).some((arr) =>
      arr?.includes(storeId)
    );
    if (alreadyInDay || slotStores.includes(storeId)) return day;

    dayAddedStores[slot] = [...slotStores, storeId];
    return {
      ...day,
      addedStores: dayAddedStores,
    };
  });

  const currentLocalIds = current.localListingIds ?? [];
  const updatedTrip: Trip = {
    ...current,
    days: updatedDays,
    localListingIds: currentLocalIds.includes(storeId)
      ? currentLocalIds
      : [...currentLocalIds, storeId],
  };

  setCurrentTrip(updatedTrip);

  const saved = getSavedTrips();
  const idx = saved.findIndex((t) => t.id === updatedTrip.id);
  if (idx >= 0) {
    const nextSaved = [...saved];
    nextSaved[idx] = updatedTrip;
    persistSavedTrips(nextSaved);
  }

  return updatedTrip;
}

export function removeStoreFromStop(
  dayNumber: number,
  slot: TripSlot,
  storeId: string
): Trip | null {
  const current = getCurrentTrip();
  if (!current) return null;

  const updatedDays: TripDay[] = current.days.map((day) => {
    if (day.dayNumber !== dayNumber) return day;
    if (!day.addedStores) return day;

    const dayAddedStores = { ...day.addedStores };
    if (dayAddedStores[slot]) {
      dayAddedStores[slot] = (dayAddedStores[slot] ?? []).filter(
        (id) => id !== storeId
      );
    }
    return {
      ...day,
      addedStores: dayAddedStores,
    };
  });

  const stillInAnyDay = updatedDays.some((d) =>
    Object.values(d.addedStores ?? {}).some((arr) => arr?.includes(storeId))
  );

  const updatedTrip: Trip = {
    ...current,
    days: updatedDays,
    localListingIds: stillInAnyDay
      ? current.localListingIds
      : (current.localListingIds ?? []).filter((id) => id !== storeId),
  };

  setCurrentTrip(updatedTrip);

  const saved = getSavedTrips();
  const idx = saved.findIndex((t) => t.id === updatedTrip.id);
  if (idx >= 0) {
    const nextSaved = [...saved];
    nextSaved[idx] = updatedTrip;
    persistSavedTrips(nextSaved);
  }

  return updatedTrip;
}

export function estimateTripCost(trip: Trip, listings?: Listing[]): number {
  if (!trip || !Array.isArray(trip.days)) return 0;
  const findListing = (id: string) =>
    listings
      ? listings.find((listing) => listing.id === id) ?? null
      : getListingById(id);
  const travellers = Math.max(1, trip.travellers || 1);
  let total = 0;

  for (const day of trip.days) {
    const slots = [day.morning, day.afternoon, day.evening];
    for (const listingId of slots) {
      if (listingId) {
        const listing = findListing(listingId);
        if (listing) {
          total += listing.avgCost * travellers;
        }
      }
    }
    if (day.addedStores) {
      for (const slotStores of Object.values(day.addedStores)) {
        if (Array.isArray(slotStores)) {
          for (const storeId of slotStores) {
            const listing = findListing(storeId);
            if (listing) {
              total += listing.avgCost * travellers;
            }
          }
        }
      }
    }
  }

  // Include any extra localListingIds not already in addedStores
  if (Array.isArray(trip.localListingIds)) {
    const countedInDays = new Set<string>();
    for (const day of trip.days) {
      if (day.addedStores) {
        for (const slotStores of Object.values(day.addedStores)) {
          if (Array.isArray(slotStores)) {
            for (const storeId of slotStores) {
              countedInDays.add(storeId);
            }
          }
        }
      }
    }
    for (const localId of trip.localListingIds) {
      if (!countedInDays.has(localId)) {
        const listing = findListing(localId);
        if (listing) {
          total += listing.avgCost * travellers;
        }
      }
    }
  }

  return total;
}
