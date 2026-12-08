import type {
  GstinRegistrationStatus,
  TrustReason,
  VerificationSource,
} from "@/lib/businessTypes";
import { AUTO_VERIFY_THRESHOLD, calculateTrustScore } from "@/lib/trustScore";

export type RunVerificationParams = {
  businessId?: string;
  name: string;
  ownerName: string;
  phone: string;
  category: string;
  area: string;
  city?: string;
  shopState?: string;
  operatingHours?: string;
  address: string;
  priceRange: string;
  interestTags: string[];
  description: string;
  licenseType: string;
  licenseNumber: string;
  licenseDocName?: string;
  gstNumber?: string;
  noGstin?: boolean;
  gstStatus?: GstinRegistrationStatus;
  gstLookupSource?: "live" | "offline" | "demo";
  hasGps?: boolean;
  photoCount?: number;
  link?: string;
};

export type VerificationOutcome = {
  status: "verified" | "pending";
  reviewedAt?: string;
  trustScore: number;
  trustReasons: TrustReason[];
  onlineCheckFound?: boolean;
  verificationNote?: string;
  verificationCheckedAt: string;
  verificationSource: VerificationSource;
  verificationSources: string[];
};

const CLIENT_VERIFY_TIMEOUT_MS = 35_000;

/**
 * Calls `/api/verify-business` with a 35s client safeguard, computes the trust score,
 * and returns the verification outcome following the auto-verify / pending rules.
 */
export async function runBusinessVerificationCheck(
  params: RunVerificationParams
): Promise<VerificationOutcome> {
  const cleanName = (params.name ?? "").trim();
  const cleanArea = (params.area ?? "").trim();
  const cleanCity = (params.city ?? "").trim();
  const effectiveLocation = cleanArea || cleanCity;
  const cleanGst = params.gstNumber?.trim()
    ? params.gstNumber.trim().toUpperCase()
    : undefined;
  const cleanLink = params.link?.trim() || undefined;

  let onlineFound: boolean | null = null;
  let linkMentionsBusiness = false;
  let verificationSources: string[] = [];
  let verificationSource: VerificationSource =
    !cleanName || !effectiveLocation ? "not_run" : "service_unavailable";
  let verificationNote: string | undefined =
    !cleanName || !effectiveLocation
      ? "Skipped automatic check (missing business name or location)"
      : "Automatic check unavailable";

  // Skip Olostep network call cleanly when required search inputs are empty (e.g. partial demo submit)
  if (cleanName && effectiveLocation) {
    const controller = new AbortController();
    const timeoutId = setTimeout(
      () => controller.abort(),
      CLIENT_VERIFY_TIMEOUT_MS
    );

    try {
      const requestPayload = {
        ...(params.businessId ? { businessId: params.businessId } : {}),
        name: cleanName,
        ownerName: (params.ownerName ?? "").trim(),
        phone: (params.phone ?? "").trim(),
        area: effectiveLocation,
        city: cleanCity,
        shopState: (params.shopState ?? "").trim(),
        operatingHours: (params.operatingHours ?? "").trim(),
        address: (params.address ?? "").trim(),
        category: params.category || "shop",
        priceRange: params.priceRange || "mid",
        interestTags: Array.isArray(params.interestTags)
          ? params.interestTags
          : [],
        description: (params.description ?? "").trim(),
        licenseType: (params.licenseType ?? "").trim(),
        licenseNumber: (params.licenseNumber ?? "").trim(),
        ...(params.licenseDocName
          ? { licenseDocName: params.licenseDocName }
          : {}),
        ...(cleanGst ? { gstNumber: cleanGst } : {}),
        noGstin: Boolean(params.noGstin),
        ...(params.gstStatus ? { gstStatus: params.gstStatus } : {}),
        ...(params.gstLookupSource
          ? { gstLookupSource: params.gstLookupSource }
          : {}),
        hasGps: Boolean(params.hasGps),
        photoCount: params.photoCount ?? 0,
        ...(cleanLink ? { link: cleanLink } : {}),
      };

      const res = await fetch("/api/verify-business", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestPayload),
        signal: controller.signal,
      });

      if (res.ok) {
        const json = (await res.json()) as {
          ok?: boolean;
          onlineFound?: boolean;
          linkMentionsBusiness?: boolean;
          sources?: string[];
        };

        if (json.ok) {
          onlineFound = Boolean(json.onlineFound);
          linkMentionsBusiness = Boolean(json.linkMentionsBusiness);
          verificationSources = Array.isArray(json.sources)
            ? json.sources.filter((s): s is string => typeof s === "string")
            : [];
          verificationSource = "olostep_live";
          verificationNote = undefined;
        }
      }
    } catch {
      // Keep service_unavailable fallback without crashing
    } finally {
      clearTimeout(timeoutId);
    }
  }

  const verificationCheckedAt = new Date().toISOString();

  const trustResult = calculateTrustScore({
    name: cleanName,
    ownerName: (params.ownerName ?? "").trim(),
    phone: (params.phone ?? "").trim(),
    category: params.category || "shop",
    area: cleanArea,
    city: cleanCity,
    shopState: (params.shopState ?? "").trim(),
    operatingHours: (params.operatingHours ?? "").trim(),
    address: (params.address ?? "").trim(),
    priceRange: params.priceRange || "mid",
    interestTags: Array.isArray(params.interestTags)
      ? params.interestTags
      : [],
    description: (params.description ?? "").trim(),
    licenseType: (params.licenseType ?? "").trim(),
    licenseNumber: (params.licenseNumber ?? "").trim(),
    licenseDocName: params.licenseDocName,
    gstNumber: cleanGst,
    noGstin: params.noGstin,
    gstStatus: params.gstStatus,
    gstLookupSource: params.gstLookupSource,
    hasGps: params.hasGps,
    photoCount: params.photoCount,
    onlineFound,
    linkMentionsBusiness,
  });

  const autoVerified =
    verificationSource === "olostep_live" &&
    trustResult.score >= AUTO_VERIFY_THRESHOLD;

  return {
    status: autoVerified ? "verified" : "pending",
    reviewedAt: autoVerified ? verificationCheckedAt : undefined,
    trustScore: trustResult.score,
    trustReasons: trustResult.reasons,
    onlineCheckFound: onlineFound === null ? undefined : onlineFound,
    verificationNote,
    verificationCheckedAt,
    verificationSource,
    verificationSources,
  };
}
