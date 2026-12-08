import type {
  GstinRegistrationStatus,
  TrustReason,
} from "@/lib/businessTypes";
import {
  decodeGstin,
  doesGstStateMatchShop,
  isValidGstFormat,
  resolveShopState,
} from "@/lib/gst";

export type TrustScoreInput = {
  // Profile fields
  name: string;
  ownerName: string;
  phone: string;
  category: string;
  area: string;
  address: string;
  priceRange: string;
  interestTags: string[];
  description: string;
  licenseType: string;
  licenseNumber: string;
  licenseDocName?: string;
  // Optional GST
  gstNumber?: string;
  noGstin?: boolean;
  gstStatus?: GstinRegistrationStatus;
  gstLookupSource?: "live" | "offline" | "demo";
  // Location & photos
  city?: string;
  shopState?: string;
  operatingHours?: string;
  hasGps?: boolean;
  photoCount?: number;
  // Online verification results (null means service unavailable)
  onlineFound: boolean | null;
  linkMentionsBusiness?: boolean;
};

export type TrustScoreResult = {
  score: number;
  reasons: TrustReason[];
};

export const AUTO_VERIFY_THRESHOLD = 50;

export function calculateTrustScore(input: TrustScoreInput): TrustScoreResult {
  const reasons: TrustReason[] = [];
  let score = 0;

  // 1. Online existence check (Olostep)
  if (input.onlineFound === true) {
    score += 30;
    reasons.push({ label: "Found online", points: 30 });
  } else if (input.onlineFound === false) {
    score -= 15;
    reasons.push({ label: "Not found online", points: -15 });
  } else {
    reasons.push({ label: "Automatic check unavailable", points: 0 });
  }

  // 2. Link opens and mentions the business name
  if (input.linkMentionsBusiness === true) {
    score += 20;
    reasons.push({ label: "Link opens and mentions business name", points: 20 });
  }

  // 3. GSTIN checksum, live registration status, and state cross-check
  const trimmedGst = input.gstNumber?.trim().toUpperCase() || "";
  if (trimmedGst.length > 0) {
    if (isValidGstFormat(trimmedGst)) {
      score += 25;
      reasons.push({ label: "Valid GST number", points: 25 });

      if (input.gstStatus === "Cancelled" || input.gstStatus === "Suspended") {
        score -= 35;
        reasons.push({
          label: `GST status is ${input.gstStatus}`,
          points: -35,
        });
      } else if (
        input.gstStatus === "Active" &&
        input.gstLookupSource === "live"
      ) {
        score += 10;
        reasons.push({ label: "Live GST status Active", points: 10 });
      }

      const decoded = decodeGstin(trimmedGst);
      const shopState = resolveShopState(input.shopState, input.city || input.area);
      const stateMatch = doesGstStateMatchShop(decoded.stateName, shopState);
      if (stateMatch === true) {
        score += 5;
        reasons.push({ label: "GST state matches shop location", points: 5 });
      } else if (stateMatch === false) {
        score -= 10;
        reasons.push({
          label: "GST state does not match shop location",
          points: -10,
        });
      }
    } else {
      score -= 20;
      reasons.push({ label: "Invalid GST number", points: -20 });
    }
  } else {
    reasons.push({
      label: input.noGstin
        ? "Small home business (no GSTIN declared)"
        : "No GST number provided",
      points: 0,
    });
  }

  // 4. All required profile fields filled
  const safeName = (input.name ?? "").trim();
  const safeOwnerName = (input.ownerName ?? "").trim();
  const safePhone = (input.phone ?? "").trim();
  const safeCategory = (input.category ?? "").trim();
  const safeArea = (input.area ?? "").trim();
  const safeAddress = (input.address ?? "").trim();
  const safePriceRange = (input.priceRange ?? "").trim();
  const safeTags = Array.isArray(input.interestTags) ? input.interestTags : [];
  const safeDescription = (input.description ?? "").trim();
  const safeLicenseType = (input.licenseType ?? "").trim();
  const safeLicenseNumber = (input.licenseNumber ?? "").trim();

  const hasLegacyDocs = Boolean(
    safeLicenseType &&
      safeLicenseNumber &&
      input.licenseDocName?.trim()
  );
  const hasNewProfileFields = Boolean(
    input.operatingHours?.trim() &&
      input.city?.trim() &&
      (input.photoCount ?? 0) >= 3
  );

  const allProfileFilled = Boolean(
    safeName &&
      safeOwnerName &&
      safePhone &&
      safeCategory &&
      safeArea &&
      safeAddress &&
      safePriceRange &&
      safeTags.length > 0 &&
      (safeDescription || input.operatingHours?.trim()) &&
      (hasLegacyDocs || hasNewProfileFields)
  );

  if (allProfileFilled) {
    score += 10;
    reasons.push({ label: "All profile fields filled", points: 10 });
  }

  // 5. GPS coordinates captured
  if (input.hasGps === true) {
    score += 5;
    reasons.push({ label: "Shop GPS location captured", points: 5 });
  }

  // 6. Storefront / interior / product photos (3+)
  if ((input.photoCount ?? 0) >= 3) {
    score += 5;
    reasons.push({ label: "Shop photos uploaded (3+)", points: 5 });
  }

  return { score, reasons };
}
