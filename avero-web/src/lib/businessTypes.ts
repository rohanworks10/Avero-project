export type BusinessCategory = "restaurant" | "hotel" | "shop" | "guide";

export type VerificationStatus = "pending" | "verified" | "rejected";

export type BusinessPriceRange = "budget" | "mid" | "premium";

export type VerificationSource =
  | "olostep_live"
  | "service_unavailable"
  | "not_run";

export type TrustReason = {
  label: string;
  points: number;
};

export type Business = {
  id: string;
  ownerEmail: string;
  name: string;
  ownerName: string;
  phone: string;
  category: BusinessCategory;
  area: string;
  place?: string;
  address: string;
  priceRange: BusinessPriceRange;
  interestTags: string[];
  description: string;
  socialLink?: string;
  websiteLink?: string;
  licenseNumber: string;
  licenseType: string;
  gstNumber?: string;
  licenseDocName?: string;
  licenseDocDataUrl?: string;
  status: VerificationStatus;
  rejectionReason?: string;
  trustScore?: number;
  trustReasons?: TrustReason[];
  onlineCheckFound?: boolean;
  verificationNote?: string;
  verificationCheckedAt?: string;
  verificationSource?: VerificationSource;
  verificationSources?: string[];
  submittedAt: string;
  reviewedAt?: string;
};

export type CategoryRequirement = {
  label: string;
  requiredLicense: string[];
  gstOptional: boolean;
};

export const CATEGORY_REQUIREMENTS: Record<BusinessCategory, CategoryRequirement> = {
  restaurant: {
    label: "Restaurant / Eatery",
    requiredLicense: ["FSSAI"],
    gstOptional: true,
  },
  hotel: {
    label: "Hotel / Homestay",
    requiredLicense: ["Trade License", "Tourism Registration"],
    gstOptional: true,
  },
  shop: {
    label: "Local Shop / Artisan",
    requiredLicense: ["Trade License", "Shop & Establishment"],
    gstOptional: true,
  },
  guide: {
    label: "Local Guide / Expert",
    requiredLicense: ["Guide Certificate"],
    gstOptional: true,
  },
};
