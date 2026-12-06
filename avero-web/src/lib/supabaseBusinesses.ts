import { supabase } from "@/lib/supabase";
import type {
  Business,
  BusinessCategory,
  BusinessPriceRange,
  TrustReason,
  VerificationSource,
  VerificationStatus,
} from "@/lib/businessTypes";

export const MY_BUSINESS_ID_STORAGE_KEY = "avero_my_business_id";

/**
 * Exact public-safe columns allowed on traveller-facing pages (Discover, itinerary, journey).
 * Never use select("*") on the traveller side and never read/store license_doc_data_url.
 */
export const TRAVELLER_BUSINESS_COLUMNS =
  "id, name, category, area, place, price_range, interest_tags, description, website_link, social_link, status" as const;

/**
 * Explicit columns used by the business owner portal (/business, /business/register, /api/verify-business).
 * Excludes license_doc_data_url completely — the license file stays only in client memory.
 */
export const OWNER_BUSINESS_COLUMNS =
  "id, name, category, area, place, price_range, interest_tags, status, created_at, owner_email, owner_name, phone, address, description, social_link, website_link, license_type, license_number, gst_number, license_doc_name, rejection_reason, trust_score, trust_reasons, online_check_found, verification_note, verification_checked_at, verification_source, verification_sources, submitted_at, reviewed_at" as const;

const VALID_CATEGORIES: readonly BusinessCategory[] = [
  "restaurant",
  "hotel",
  "shop",
  "guide",
];
const VALID_PRICE_RANGES: readonly BusinessPriceRange[] = [
  "budget",
  "mid",
  "premium",
];
const VALID_STATUSES: readonly VerificationStatus[] = [
  "pending",
  "verified",
  "rejected",
];
const VALID_VERIFICATION_SOURCES: readonly VerificationSource[] = [
  "olostep_live",
  "service_unavailable",
  "not_run",
];

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asOptionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0
    ? value
    : undefined;
}

function normalizeCategory(value: unknown): BusinessCategory {
  return VALID_CATEGORIES.includes(value as BusinessCategory)
    ? (value as BusinessCategory)
    : "shop";
}

function normalizePriceRange(value: unknown): BusinessPriceRange {
  return VALID_PRICE_RANGES.includes(value as BusinessPriceRange)
    ? (value as BusinessPriceRange)
    : "mid";
}

function normalizeStatus(value: unknown): VerificationStatus {
  return VALID_STATUSES.includes(value as VerificationStatus)
    ? (value as VerificationStatus)
    : "pending";
}

function normalizeVerificationSource(value: unknown): VerificationSource {
  return VALID_VERIFICATION_SOURCES.includes(value as VerificationSource)
    ? (value as VerificationSource)
    : "not_run";
}

function normalizeTrustReasons(value: unknown): TrustReason[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const parsed = value.filter((item): item is TrustReason => {
    if (!item || typeof item !== "object") return false;
    const record = item as Record<string, unknown>;
    return (
      typeof record.label === "string" &&
      typeof record.points === "number" &&
      typeof record.met === "boolean"
    );
  });
  return parsed.length > 0 ? parsed : undefined;
}

function normalizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

/**
 * Normalizes a place/destination string for partial, case-insensitive matching.
 */
export function normalizePlaceTerm(value: string): string {
  return value.split(",")[0].trim().toLowerCase();
}

/**
 * Matches a business's `place` against a trip destination (case-insensitive, partial match allowed).
 */
export function doesBusinessPlaceMatchDestination(
  businessPlace: string | undefined,
  destination: string
): boolean {
  const normPlace = normalizePlaceTerm(businessPlace ?? "");
  const normDest = normalizePlaceTerm(destination);
  if (!normPlace || !normDest) return false;
  return normPlace.includes(normDest) || normDest.includes(normPlace);
}

/**
 * Maps a Supabase `businesses` row into the app's `Business` type.
 */
export function mapSupabaseRowToBusiness(
  row: Record<string, unknown>
): Business {
  const verificationSources = normalizeStringArray(row.verification_sources);
  const interestTags = normalizeStringArray(row.interest_tags);

  return {
    id: asString(row.id),
    ownerEmail: asString(row.owner_email),
    ownerName: asString(row.owner_name),
    name: asString(row.name),
    phone: asString(row.phone),
    category: normalizeCategory(row.category),
    area: asString(row.area),
    place: asOptionalString(row.place),
    address: asString(row.address),
    priceRange: normalizePriceRange(row.price_range),
    interestTags,
    description: asString(row.description),
    socialLink: asOptionalString(row.social_link),
    websiteLink: asOptionalString(row.website_link),
    licenseType: asString(row.license_type, "Local Trade License"),
    licenseNumber: asString(row.license_number),
    gstNumber: asOptionalString(row.gst_number),
    licenseDocName: asOptionalString(row.license_doc_name),
    // Never read or store license_doc_data_url in Supabase.
    licenseDocDataUrl: undefined,
    status: normalizeStatus(row.status),
    rejectionReason: asOptionalString(row.rejection_reason),
    trustScore:
      typeof row.trust_score === "number" ? row.trust_score : undefined,
    trustReasons: normalizeTrustReasons(row.trust_reasons),
    onlineCheckFound:
      typeof row.online_check_found === "boolean"
        ? row.online_check_found
        : undefined,
    verificationNote: asOptionalString(row.verification_note),
    verificationCheckedAt: asOptionalString(row.verification_checked_at),
    verificationSource: normalizeVerificationSource(row.verification_source),
    verificationSources:
      verificationSources.length > 0 ? verificationSources : undefined,
    submittedAt:
      asOptionalString(row.submitted_at) ??
      asOptionalString(row.created_at) ??
      new Date().toISOString(),
    reviewedAt: asOptionalString(row.reviewed_at),
  };
}

export type SupabaseBusinessWriteInput = {
  ownerEmail?: string;
  ownerName?: string;
  name?: string;
  phone?: string;
  category?: BusinessCategory;
  area?: string;
  place?: string;
  address?: string;
  priceRange?: BusinessPriceRange;
  interestTags?: string[];
  description?: string;
  socialLink?: string | null;
  websiteLink?: string | null;
  licenseType?: string;
  licenseNumber?: string;
  gstNumber?: string | null;
  licenseDocName?: string | null;
  status?: VerificationStatus;
  rejectionReason?: string | null;
  trustScore?: number | null;
  trustReasons?: TrustReason[] | null;
  onlineCheckFound?: boolean | null;
  verificationNote?: string | null;
  verificationCheckedAt?: string | null;
  verificationSource?: VerificationSource | null;
  verificationSources?: string[] | null;
  submittedAt?: string;
  reviewedAt?: string | null;
};

/**
 * Builds a Supabase insert/update payload without `license_doc_data_url`.
 */
export function buildSupabaseBusinessPayload(
  input: SupabaseBusinessWriteInput
): Record<string, unknown> {
  const payload: Record<string, unknown> = {};

  if (input.ownerEmail !== undefined) {
    payload.owner_email = input.ownerEmail.trim().toLowerCase();
  }
  if (input.ownerName !== undefined) payload.owner_name = input.ownerName;
  if (input.name !== undefined) payload.name = input.name;
  if (input.phone !== undefined) payload.phone = input.phone;
  if (input.category !== undefined) payload.category = input.category;
  if (input.area !== undefined) payload.area = input.area;
  if (input.place !== undefined) {
    payload.place = input.place.trim() || null;
  }
  if (input.address !== undefined) payload.address = input.address;
  if (input.priceRange !== undefined) payload.price_range = input.priceRange;
  if (input.interestTags !== undefined) {
    payload.interest_tags = input.interestTags;
  }
  if (input.description !== undefined) payload.description = input.description;
  if (input.socialLink !== undefined) {
    payload.social_link = input.socialLink?.trim() || null;
  }
  if (input.websiteLink !== undefined) {
    payload.website_link = input.websiteLink?.trim() || null;
  }
  if (input.licenseType !== undefined) {
    payload.license_type = input.licenseType;
  }
  if (input.licenseNumber !== undefined) {
    payload.license_number = input.licenseNumber;
  }
  if (input.gstNumber !== undefined) {
    payload.gst_number = input.gstNumber?.trim() || null;
  }
  if (input.licenseDocName !== undefined) {
    payload.license_doc_name = input.licenseDocName?.trim() || null;
  }
  if (input.status !== undefined) payload.status = input.status;
  if (input.rejectionReason !== undefined) {
    payload.rejection_reason = input.rejectionReason;
  }
  if (input.trustScore !== undefined) payload.trust_score = input.trustScore;
  if (input.trustReasons !== undefined) {
    payload.trust_reasons = input.trustReasons;
  }
  if (input.onlineCheckFound !== undefined) {
    payload.online_check_found = input.onlineCheckFound;
  }
  if (input.verificationNote !== undefined) {
    payload.verification_note = input.verificationNote;
  }
  if (input.verificationCheckedAt !== undefined) {
    payload.verification_checked_at = input.verificationCheckedAt;
  }
  if (input.verificationSource !== undefined) {
    payload.verification_source = input.verificationSource;
  }
  if (input.verificationSources !== undefined) {
    payload.verification_sources = input.verificationSources;
  }
  if (input.submittedAt !== undefined) {
    payload.submitted_at = input.submittedAt;
  }
  if (input.reviewedAt !== undefined) payload.reviewed_at = input.reviewedAt;

  return payload;
}

/**
 * Fetches one business row by UUID for owner management (/business).
 */
export async function fetchBusinessById(id: string): Promise<Business | null> {
  if (!id.trim()) return null;
  try {
    const { data, error } = await supabase
      .from("businesses")
      .select(OWNER_BUSINESS_COLUMNS)
      .eq("id", id)
      .maybeSingle();

    if (error) {
      console.error("Supabase fetchBusinessById failed:", error);
      return null;
    }
    return data
      ? mapSupabaseRowToBusiness(data as unknown as Record<string, unknown>)
      : null;
  } catch (err) {
    console.error("Supabase fetchBusinessById unexpected error:", err);
    return null;
  }
}

/**
 * Fetches the latest business row for an owner email.
 */
export async function fetchBusinessByOwnerEmail(
  ownerEmail: string
): Promise<Business | null> {
  const normalized = ownerEmail.trim().toLowerCase();
  if (!normalized) return null;
  try {
    const { data, error } = await supabase
      .from("businesses")
      .select(OWNER_BUSINESS_COLUMNS)
      .eq("owner_email", normalized)
      .order("submitted_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      console.error("Supabase fetchBusinessByOwnerEmail failed:", error);
      return null;
    }
    return data
      ? mapSupabaseRowToBusiness(data as unknown as Record<string, unknown>)
      : null;
  } catch (err) {
    console.error("Supabase fetchBusinessByOwnerEmail unexpected error:", err);
    return null;
  }
}

/**
 * Inserts a new business row into Supabase and returns the created Business.
 */
export async function insertBusinessRow(
  input: SupabaseBusinessWriteInput
): Promise<Business | null> {
  try {
    const payload = buildSupabaseBusinessPayload({
      ...input,
      status: input.status ?? "pending",
      submittedAt: input.submittedAt ?? new Date().toISOString(),
    });

    const { data, error } = await supabase
      .from("businesses")
      .insert(payload)
      .select(OWNER_BUSINESS_COLUMNS)
      .single();

    if (error) {
      console.error("Supabase insertBusinessRow failed:", error);
      return null;
    }
    return data
      ? mapSupabaseRowToBusiness(data as unknown as Record<string, unknown>)
      : null;
  } catch (err) {
    console.error("Supabase insertBusinessRow unexpected error:", err);
    return null;
  }
}

/**
 * Updates an existing business row in Supabase by UUID and returns the updated row.
 */
export async function updateBusinessRow(
  id: string,
  input: SupabaseBusinessWriteInput
): Promise<Business | null> {
  if (!id.trim()) return null;
  try {
    const payload = buildSupabaseBusinessPayload(input);
    const { data, error } = await supabase
      .from("businesses")
      .update(payload)
      .eq("id", id)
      .select(OWNER_BUSINESS_COLUMNS)
      .single();

    if (error) {
      console.error("Supabase updateBusinessRow failed:", error);
      return null;
    }
    return data
      ? mapSupabaseRowToBusiness(data as unknown as Record<string, unknown>)
      : null;
  } catch (err) {
    console.error("Supabase updateBusinessRow unexpected error:", err);
    return null;
  }
}

/**
 * Resets a business row back to pending and clears review/trust fields (no DELETE used).
 */
export async function resetBusinessRow(id: string): Promise<Business | null> {
  if (!id.trim()) return null;
  return updateBusinessRow(id, {
    status: "pending",
    rejectionReason: null,
    reviewedAt: null,
    trustScore: null,
    trustReasons: null,
    onlineCheckFound: null,
    verificationNote: null,
    verificationCheckedAt: null,
    verificationSource: "not_run",
    verificationSources: null,
  });
}

/**
 * Fetches verified business listings for traveller views using ONLY traveller-safe columns.
 * Falls back to [] on any error so mock listings continue working seamlessly.
 */
export async function fetchAllVerifiedBusinesses(): Promise<Business[]> {
  try {
    const { data, error } = await supabase
      .from("businesses")
      .select(TRAVELLER_BUSINESS_COLUMNS)
      .eq("status", "verified");

    if (error) {
      console.error("Supabase fetchAllVerifiedBusinesses failed:", error);
      return [];
    }
    if (!Array.isArray(data)) return [];
    return data.map((row) =>
      mapSupabaseRowToBusiness(row as unknown as Record<string, unknown>)
    );
  } catch (err) {
    console.error("Supabase fetchAllVerifiedBusinesses unexpected error:", err);
    return [];
  }
}

/**
 * Fetches verified business listings matching one or more trip destinations on `place`
 * (case-insensitive, partial match allowed), selecting only traveller-safe columns.
 */
export async function fetchVerifiedBusinessesForDestinations(
  destinations: string[]
): Promise<Business[]> {
  const cleanDestinations = destinations
    .map((d) => d.trim())
    .filter((d) => d.length > 0);
  if (cleanDestinations.length === 0) return [];

  const allVerified = await fetchAllVerifiedBusinesses();
  return allVerified.filter((biz) =>
    cleanDestinations.some((dest) =>
      doesBusinessPlaceMatchDestination(biz.place, dest)
    )
  );
}

/**
 * Reads saved owner business UUID from localStorage safely.
 */
export function getSavedMyBusinessId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const id = window.localStorage.getItem(MY_BUSINESS_ID_STORAGE_KEY);
    return id && id.trim().length > 0 ? id.trim() : null;
  } catch {
    return null;
  }
}

/**
 * Saves or clears the owner business UUID in localStorage safely.
 */
export function setSavedMyBusinessId(id: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (id && id.trim().length > 0) {
      window.localStorage.setItem(MY_BUSINESS_ID_STORAGE_KEY, id.trim());
    } else {
      window.localStorage.removeItem(MY_BUSINESS_ID_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}
