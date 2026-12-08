import {
  addListing,
  updateStatus,
  getAllListings as getStoreAllListings,
  type Listing,
  type ListingStatus,
  type PriceRange,
  type NewListingInput,
} from "./listings-store";
import type { Business } from "@/lib/businessTypes";
import { getBusinessSnapshot } from "@/lib/business-snapshot";
import { getInterestById } from "@/data/interests";
import {
  DESTINATIONS,
  PLACES_DATA,
  type Place,
} from "@/lib/places-data";

import {
  doesBusinessPlaceMatchDestination,
  normalizePlaceTerm,
} from "@/lib/supabaseBusinesses";

export type { Listing, ListingStatus, PriceRange, NewListingInput };
export { addListing, updateStatus };

/** Bonus score applied to verified local partner businesses that pass all trip filters. */
export const PROMOTION_BOOST = 20;

/** Maximum number of promoted partner stops allowed in any single itinerary day. */
export const MAX_PROMOTED_PER_DAY = 2;

export type ScoredListing = Listing & {
  score: number;
};

export type DaySlotName = "morning" | "afternoon" | "evening";

export type DayPlan = {
  day: number;
  dayNumber: number;
  morning: Listing | null;
  afternoon: Listing | null;
  evening: Listing | null;
  slots: {
    morning: Listing[];
    afternoon: Listing[];
    evening: Listing[];
  };
  stops: Listing[];
};

export type NearbyLocalPreferences = {
  budget: number;
  interests: string[];
};

export type NearbyLocal = Listing & {
  shortDescription: string;
  walkMinutes: number;
  matchPercent: number;
  reason: string;
};

export type PlaceMatchPlan = {
  destination: string;
  days: DayPlan[];
  fewMatches: boolean;
  matchedCount: number;
};

function placeToListing(place: Place): Listing {
  const priceRange: PriceRange =
    place.priceLevel === 1 ? "₹" : place.priceLevel === 2 ? "₹₹" : "₹₹₹";
  return {
    id: place.id,
    name: place.name,
    category: place.category,
    area: place.area,
    place: place.destination,
    priceRange,
    interestTags: [...place.interests],
    status: place.verified ? "verified" : "pending",
    description: place.shortDescription,
    avgCost: place.avgCost,
    shortDescription: place.shortDescription,
    walkMinutes: 10,
  };
}

const BUSINESS_CATEGORIES = ["restaurant", "hotel", "shop", "guide"] as const;
const BUSINESS_PRICE_RANGES = ["budget", "mid", "premium"] as const;

function isTravellerBusiness(value: unknown): value is Business {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === "string" &&
    record.id.trim().length > 0 &&
    typeof record.name === "string" &&
    record.name.trim().length > 0 &&
    BUSINESS_CATEGORIES.includes(
      record.category as (typeof BUSINESS_CATEGORIES)[number]
    ) &&
    typeof record.area === "string" &&
    record.area.trim().length > 0 &&
    Array.isArray(record.interestTags) &&
    record.interestTags.length > 0 &&
    record.interestTags.every((tag) => typeof tag === "string") &&
    record.status === "verified"
  );
}

function resolveBusinessPlace(business: Business): string | undefined {
  if (typeof business.place === "string" && business.place.trim()) {
    return resolveDestinationName(business.place) ?? business.place.trim();
  }
  return undefined;
}

function businessToListing(business: Business, id = `biz-${business.id}`): Listing {
  const priceRange: PriceRange =
    business.priceRange === "mid"
      ? "₹₹"
      : business.priceRange === "premium"
        ? "₹₹₹"
        : "₹";
  const category: Record<Business["category"], string> = {
    restaurant: "Restaurant",
    hotel: "Hotel",
    shop: "Shopping",
    guide: "Guide",
  };
  const averageCost: Record<(typeof BUSINESS_PRICE_RANGES)[number], number> = {
    budget: 500,
    mid: 1500,
    premium: 3500,
  };
  const description =
    typeof business.description === "string" && business.description.trim()
      ? business.description.trim()
      : "A verified local business.";

  return {
    id,
    name: business.name.trim(),
    category: category[business.category],
    area: business.area.trim(),
    place: resolveBusinessPlace(business),
    isBusinessListing: true,
    coverPhoto: business.photos?.[0],
    operatingHours: business.operatingHours,
    priceRange,
    interestTags: business.interestTags.filter(Boolean),
    status: "verified",
    description,
    avgCost:
      BUSINESS_PRICE_RANGES.includes(
        business.priceRange as (typeof BUSINESS_PRICE_RANGES)[number]
      )
        ? averageCost[business.priceRange as (typeof BUSINESS_PRICE_RANGES)[number]]
        : 500,
    shortDescription: description,
    walkMinutes: 10,
  };
}

/**
 * Resolves user-entered place text (e.g. "belagavi" or "Belagavi, Karnataka")
 * to its canonical known destination name in DESTINATIONS, or null if unknown.
 */
export function resolveDestinationName(input: string): string | null {
  const norm = (input || "").split(",")[0].trim().toLowerCase();
  if (!norm) return null;
  const match = DESTINATIONS.find((d) => d.toLowerCase() === norm);
  return match ?? null;
}

/**
 * Checks whether a listing belongs to a given trip destination name.
 */
export function doesListingMatchPlace(
  listing: Pick<Listing, "id" | "area"> &
    Partial<Pick<Listing, "place" | "isBusinessListing">>,
  placeName: string
): boolean {
  const normPlace = normalizePlaceTerm(placeName || "");
  if (!normPlace) return false;

  const placeEntry = PLACES_DATA.find((p) => p.id === listing.id);
  if (placeEntry) {
    return doesBusinessPlaceMatchDestination(placeEntry.destination, normPlace);
  }

  if (listing.place) {
    return doesBusinessPlaceMatchDestination(listing.place, normPlace);
  }
  if (listing.isBusinessListing) return false;

  // Match comma-separated area tokens (e.g. "Fort Area, Belagavi" -> ["fort area", "belagavi"])
  const areaTokens = listing.area
    .split(",")
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean);

  if (areaTokens.includes(normPlace)) return true;

  // Match whole word inside area if formatted without comma
  const escaped = normPlace.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\b${escaped}\\b`, "i").test(listing.area);
}

/**
 * Returns stored and curated listings plus structurally valid verified businesses.
 */
export function getAllListings(
  businesses: readonly unknown[] = getBusinessSnapshot()
): Listing[] {
  const storeListings = getStoreAllListings();
  const seen = new Set(storeListings.map((l) => l.id));
  const combined: Listing[] = [...storeListings];

  for (const place of PLACES_DATA) {
    if (!seen.has(place.id)) {
      seen.add(place.id);
      combined.push(placeToListing(place));
    }
  }
  for (const value of businesses) {
    if (!isTravellerBusiness(value)) continue;
    let listingId = `biz-${value.id}`;
    while (seen.has(listingId)) listingId = `${listingId}-business`;
    const listing = businessToListing(value, listingId);
    seen.add(listing.id);
    combined.push(listing);
  }
  return combined;
}

/**
 * Returns traveller-visible stored, curated, and verified business listings.
 */
export function getLiveListings(
  businesses: readonly unknown[] = getBusinessSnapshot()
): Listing[] {
  const curatedIds = new Set(PLACES_DATA.map((place) => place.id));
  return getAllListings(businesses).filter((listing) =>
    listing.isBusinessListing
      ? listing.status === "verified"
      : listing.status === "live" ||
        (curatedIds.has(listing.id) && listing.status === "verified")
  );
}

/**
 * Retrieves a single listing by ID from the merged traveller listing source.
 */
export function getListingById(
  id: string,
  businesses: readonly unknown[] = getBusinessSnapshot()
): Listing | null {
  return getAllListings(businesses).find((listing) => listing.id === id) ?? null;
}

/**
 * Checks if a listing's price range fits within the user's budget.
 */
function isPriceWithinBudget(priceRange: PriceRange, budget: number): boolean {
  if (!budget || budget <= 0) return true;

  if (budget >= 50000 || (budget < 10000 && budget >= 2000)) {
    return true;
  }

  if (budget >= 20000 || (budget < 10000 && budget >= 500)) {
    return priceRange === "₹" || priceRange === "₹₹";
  }

  return priceRange === "₹";
}

/**
 * Ranks verified businesses near an itinerary stop by interests, area, and budget.
 */
export function getNearbyLocals(
  stop: Pick<Listing, "id" | "area"> & Partial<Pick<Listing, "place">>,
  preferences: NearbyLocalPreferences,
  listings: Listing[],
  limit = 3
): NearbyLocal[] {
  const resultLimit = Math.max(0, Math.floor(limit));
  if (resultLimit === 0) return [];

  const interests = new Set(
    preferences.interests.map((interest) => interest.toLowerCase().trim())
  );
  const maxScore = interests.size * 2 + 2.5;

  const stopPlace =
    PLACES_DATA.find((p) => p.id === stop.id)?.destination ??
    stop.place ??
    (stop.area.split(",").pop()?.trim() || stop.area);

  const sameCityListings = listings.filter(
    (listing) =>
      listing.id !== stop.id &&
      listing.status !== "pending" &&
      doesListingMatchPlace(listing, stopPlace)
  );
  const pool =
    sameCityListings.length > 0
      ? sameCityListings
      : listings.filter(
          (listing) =>
            listing.id !== stop.id &&
            listing.status !== "pending" &&
            (!listing.isBusinessListing ||
              doesListingMatchPlace(listing, stopPlace))
        );

  return pool
    .filter((listing) =>
      isPriceWithinBudget(listing.priceRange, preferences.budget)
    )
    .map((listing) => {
      const overlappingTags = listing.interestTags.filter((tag) =>
        interests.has(tag.toLowerCase().trim())
      );
      const sameArea =
        listing.area.trim().toLowerCase() === stop.area.trim().toLowerCase();
      const score =
        overlappingTags.length * 2 + (sameArea ? 2 : 0) + 0.5;
      const labels = overlappingTags.map(
        (tag) => getInterestById(tag)?.label.toLowerCase() ?? tag
      );
      const reason =
        labels.length > 0
          ? `Matches your ${labels.join(" + ")} interests${
              sameArea ? ` and is nearby in ${listing.area.split(",")[0]}` : ""
            }`
          : sameArea
            ? `Close by in ${listing.area.split(",")[0]}`
            : "A verified local pick for your itinerary";

      return {
        listing: {
          ...listing,
          shortDescription: listing.shortDescription ?? listing.description,
          walkMinutes: listing.walkMinutes ?? 10,
          matchPercent: Math.min(100, Math.round((score / maxScore) * 100)),
          reason,
        },
        score,
      };
    })
    .sort(
      (a, b) => b.score - a.score || a.listing.name.localeCompare(b.listing.name)
    )
    .slice(0, resultLimit)
    .map(({ listing }) => listing);
}

/**
 * Scores and orders listings for a specific destination (or all if omitted).
 */
export function matchListings(
  interests: string[],
  budget: number,
  pace: string = "balanced",
  destinationFilter?: string,
  listings?: Listing[]
): ScoredListing[] {
  void pace;
  const curatedIds = new Set(PLACES_DATA.map((place) => place.id));
  const allLive = listings
    ? listings.filter((listing) =>
        listing.isBusinessListing
          ? listing.status === "verified"
          : listing.status === "live" ||
            (curatedIds.has(listing.id) && listing.status === "verified")
      )
    : getLiveListings();
  const inPlace = destinationFilter
    ? allLive.filter((item) => doesListingMatchPlace(item, destinationFilter))
    : allLive;

  if (destinationFilter && inPlace.length === 0) {
    return [];
  }

  let candidates = inPlace.filter((item) =>
    isPriceWithinBudget(item.priceRange, budget)
  );

  // If budget filtering removes all items in this place, fall back to affordable or all in this place
  if (candidates.length === 0) {
    candidates = inPlace.filter((item) => item.priceRange === "₹");
    if (candidates.length === 0) {
      candidates = inPlace;
    }
  }

  const normalizedInterests = new Set(
    (interests || [])
      .map((item) => item.toLowerCase().trim())
      .filter(Boolean)
  );

  const scored: ScoredListing[] = candidates.map((listing) => {
    const interestMatches = listing.interestTags.reduce((acc, tag) => {
      return normalizedInterests.has(tag.toLowerCase().trim()) ? acc + 1 : acc;
    }, 0);

    const passedPlace =
      !destinationFilter || doesListingMatchPlace(listing, destinationFilter);
    const passedBudget = isPriceWithinBudget(listing.priceRange, budget);
    const passedInterests =
      normalizedInterests.size === 0 || interestMatches > 0;
    const eligibleForPromotion = Boolean(
      listing.isBusinessListing && passedPlace && passedBudget && passedInterests
    );

    const score =
      interestMatches + (eligibleForPromotion ? PROMOTION_BOOST : 0);

    return {
      ...listing,
      score,
    };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored;
}

function getStopsPerDay(pace: string): number {
  const normalizedPace = (pace || "").toLowerCase().trim();
  if (normalizedPace === "relaxed") return 2;
  if (normalizedPace === "packed") return 4;
  return 3;
}

function buildDaySlotsFromList(
  dayStops: Listing[],
  dayNum: number,
  stopsPerDay: number
): DayPlan {
  const morningListings: Listing[] = [];
  const afternoonListings: Listing[] = [];
  const eveningListings: Listing[] = [];

  if (stopsPerDay === 2) {
    if (dayStops[0]) morningListings.push(dayStops[0]);
    if (dayStops[1]) afternoonListings.push(dayStops[1]);
  } else if (stopsPerDay === 4) {
    if (dayStops[0]) morningListings.push(dayStops[0]);
    if (dayStops[1]) afternoonListings.push(dayStops[1]);
    if (dayStops[2]) afternoonListings.push(dayStops[2]);
    if (dayStops[3]) eveningListings.push(dayStops[3]);
  } else {
    if (dayStops[0]) morningListings.push(dayStops[0]);
    if (dayStops[1]) afternoonListings.push(dayStops[1]);
    if (dayStops[2]) eveningListings.push(dayStops[2]);
  }

  return {
    day: dayNum,
    dayNumber: dayNum,
    morning: morningListings[0] ?? null,
    afternoon: afternoonListings[0] ?? null,
    evening: eveningListings[0] ?? null,
    slots: {
      morning: morningListings,
      afternoon: afternoonListings,
      evening: eveningListings,
    },
    stops: dayStops,
  };
}

/**
 * Splits matched listings into day-wise morning, afternoon and evening slots.
 */
export function groupIntoDays(
  listings: Listing[],
  days: number,
  pace: string = "balanced",
  allowCycle = true
): DayPlan[] {
  const totalDays = Math.max(1, Math.round(days || 1));
  const stopsPerDay = getStopsPerDay(pace);
  const result: DayPlan[] = [];
  const remaining = [...listings];

  for (let d = 0; d < totalDays; d++) {
    const dayStops: Listing[] = [];
    let promotedToday = 0;
    let cycleOffset = 0;

    for (let s = 0; s < stopsPerDay; s++) {
      let chosenIndex = -1;

      for (let i = 0; i < remaining.length; i++) {
        const candidate = remaining[i];
        if (
          candidate.isBusinessListing &&
          promotedToday >= MAX_PROMOTED_PER_DAY
        ) {
          continue;
        }
        chosenIndex = i;
        break;
      }

      if (chosenIndex >= 0) {
        const [picked] = remaining.splice(chosenIndex, 1);
        if (picked.isBusinessListing) promotedToday += 1;
        dayStops.push(picked);
      } else if (allowCycle && listings.length > 0) {
        const nonPromoted = listings.filter((item) => !item.isBusinessListing);
        const fallbackPool =
          promotedToday >= MAX_PROMOTED_PER_DAY && nonPromoted.length > 0
            ? nonPromoted
            : listings;
        const picked = fallbackPool[cycleOffset % fallbackPool.length];
        cycleOffset += 1;
        if (picked.isBusinessListing) promotedToday += 1;
        dayStops.push(picked);
      }
    }

    result.push(buildDaySlotsFromList(dayStops, d + 1, stopsPerDay));
  }

  return result;
}

/**
 * Builds an itinerary plan for a single place within a single- or multi-place trip.
 * Uses only listings in that place's area/destination without repeating across days.
 */
export function buildPlaceItinerary(
  destinationName: string,
  daysCount: number,
  interests: string[],
  budgetShare: number,
  pace: string = "balanced",
  listings?: Listing[]
): PlaceMatchPlan {
  const totalDays = Math.max(1, Math.round(daysCount || 1));
  const stopsPerDay = getStopsPerDay(pace);
  const scored = matchListings(
    interests,
    budgetShare,
    pace,
    destinationName,
    listings
  );

  const normalizedInterests = new Set(
    (interests || [])
      .map((item) => item.toLowerCase().trim())
      .filter(Boolean)
  );
  const interestMatchedCount = scored.filter((item) =>
    item.interestTags.some((tag) =>
      normalizedInterests.has(tag.toLowerCase().trim())
    )
  ).length;
  const neededStops = totalDays * stopsPerDay;
  const hasInterests = interests.length > 0;
  const fewMatches =
    scored.length === 0 ||
    scored.length < neededStops ||
    (hasInterests && interestMatchedCount < totalDays);

  // Use unique listings for this place; distribute evenly if fewer than needed
  const dayPlans = groupIntoDays(scored, totalDays, pace, false);

  return {
    destination: destinationName,
    days: dayPlans,
    fewMatches,
    matchedCount: interestMatchedCount,
  };
}
