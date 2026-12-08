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

export type BusinessLocation = {
  lat: number;
  lng: number;
  accuracy?: number;
  capturedAt: string;
};

export type GstinRegistrationStatus =
  | "Active"
  | "Cancelled"
  | "Suspended"
  | "Not available";

export type GstDetailsRecord = {
  gstin: string;
  legalName: string;
  tradeName: string;
  status: GstinRegistrationStatus;
  taxpayerType: string;
  registeredAddress: string;
  registrationDate?: string;
  stateCode: string;
  stateName: string;
  pan: string;
  panHolderType: string;
  entityNumber: string;
  isTestRecord?: boolean;
  source: "live" | "offline";
  confirmedByOwner?: boolean;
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
  city?: string;
  state?: string;
  shopBuildingNo?: string;
  floor?: string;
  landmark?: string;
  operatingHours?: string;
  address: string;
  location?: BusinessLocation;
  priceRange: BusinessPriceRange;
  interestTags: string[];
  description: string;
  socialLink?: string;
  websiteLink?: string;
  licenseNumber: string;
  licenseType: string;
  gstNumber?: string;
  noGstin?: boolean;
  gstDetails?: GstDetailsRecord;
  licenseDocName?: string;
  licenseDocDataUrl?: string;
  // Data URLs in localStorage are for demo only; production should use cloud storage.
  photos?: string[];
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
