import type { TrustReason } from "@/lib/businessTypes";
import { isValidGstFormat } from "@/lib/gst";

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

  // 1. Online existence check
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

  // 3. GST format validation
  const trimmedGst = input.gstNumber?.trim() || "";
  if (trimmedGst.length > 0) {
    if (isValidGstFormat(trimmedGst)) {
      score += 25;
      reasons.push({ label: "Valid GST number", points: 25 });
    } else {
      score -= 20;
      reasons.push({ label: "Invalid GST number", points: -20 });
    }
  } else {
    reasons.push({ label: "No GST number provided", points: 0 });
  }

  // 4. All profile fields filled
  const allProfileFilled = Boolean(
    input.name.trim() &&
      input.ownerName.trim() &&
      input.phone.trim() &&
      input.category.trim() &&
      input.area.trim() &&
      input.address.trim() &&
      input.priceRange.trim() &&
      input.interestTags.length > 0 &&
      input.description.trim() &&
      input.licenseType.trim() &&
      input.licenseNumber.trim() &&
      input.licenseDocName?.trim()
  );

  if (allProfileFilled) {
    score += 10;
    reasons.push({ label: "All profile fields filled", points: 10 });
  }

  return { score, reasons };
}
