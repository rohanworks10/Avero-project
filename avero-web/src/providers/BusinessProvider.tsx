"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type {
  Business,
  TrustReason,
  VerificationSource,
} from "@/lib/businessTypes";
import { setBusinessSnapshot } from "@/lib/business-snapshot";

export type VerificationUpdateInput = {
  status: "pending" | "verified";
  reviewedAt?: string;
  trustScore: number;
  trustReasons: TrustReason[];
  onlineCheckFound?: boolean;
  verificationNote?: string;
  verificationCheckedAt: string;
  verificationSource: VerificationSource;
  verificationSources: string[];
};

export type BusinessSubmissionInput = Omit<
  Business,
  "id" | "status" | "submittedAt" | "reviewedAt" | "rejectionReason"
> & {
  id?: string;
  status?: "pending" | "verified";
  reviewedAt?: string;
};

export type BusinessContextValue = {
  businesses: Business[];
  isLoading: boolean;
  submitBusiness: (data: BusinessSubmissionInput) => Business;
  resubmitBusiness: (id: string, updatedData: BusinessSubmissionInput) => Business;
  updateBusinessVerification: (id: string, result: VerificationUpdateInput) => void;
  deleteBusiness: (id: string) => void;
  approveBusiness: (id: string) => void;
  rejectBusiness: (id: string, reason: string) => void;
  markBusinessPending: (id: string) => void;
  getBusinessByOwner: (email: string) => Business | undefined;
  getAllBusinesses: () => Business[];
  getPendingBusinesses: () => Business[];
  getVerifiedBusinesses: () => Business[];
  refreshBusinesses: () => void;
};

const STORAGE_KEY = "avero_businesses";

const INITIAL_SEED_BUSINESSES: Business[] = [
  {
    id: "seed-biz-1",
    ownerEmail: "seed@avero.com",
    name: "Annapurna Traditional Thali & Kitchen",
    ownerName: "Ramesh Joshi",
    phone: "9845012345",
    category: "restaurant",
    area: "Khade Bazar, Belagavi",
    address: "142 Khade Bazar, Near Market Circle, Belagavi",
    priceRange: "budget",
    interestTags: ["food"],
    description:
      "Authentic North Karnataka jolada rotti meals, fresh regional lunch specials, and seasonal organic village delicacies.",
    socialLink: "https://instagram.com/annapurnathali_belagavi",
    licenseNumber: "11223344556677",
    licenseType: "FSSAI",
    gstNumber: "29ABCDE1234F1Z5",
    status: "verified",
    submittedAt: "2026-11-01T10:00:00.000Z",
    reviewedAt: "2026-11-02T10:00:00.000Z",
  },
  {
    id: "seed-biz-2",
    ownerEmail: "seed@avero.com",
    name: "Hilltop Spice Garden Cafe",
    ownerName: "Ananya Patil",
    phone: "9886023456",
    category: "restaurant",
    area: "Camp, Belagavi",
    address: "45 Cantonment Road, Camp, Belagavi",
    priceRange: "mid",
    interestTags: ["food", "nature"],
    description:
      "Open-air rain-tree garden cafe serving estate coffee, cold brew infusions, and fresh herbal savory pastries.",
    socialLink: "https://facebook.com/hilltopspicegardencafe",
    licenseNumber: "21223344556678",
    licenseType: "FSSAI",
    gstNumber: "29BCDEF2345G1Z6",
    status: "verified",
    submittedAt: "2026-11-03T11:00:00.000Z",
    reviewedAt: "2026-11-04T09:30:00.000Z",
  },
  {
    id: "seed-biz-3",
    ownerEmail: "seed@avero.com",
    name: "Heritage Basti Courtyard Homestay",
    ownerName: "Mahesh Kulkarni",
    phone: "9741034567",
    category: "hotel",
    area: "Fort Area, Belagavi",
    address: "18 Fort Enclave, Near Kamal Basti, Belagavi",
    priceRange: "premium",
    interestTags: ["heritage", "wellness"],
    description:
      "Restored 90-year-old stone courtyard mansion with hand-carved pillars, peaceful garden library, and organic morning breakfasts.",
    socialLink: "https://maps.app.goo.gl/bastiCourtyardBelagavi",
    licenseNumber: "TL-BLG-2024-8891",
    licenseType: "Tourism Registration",
    gstNumber: "29CDEFG3456H1Z7",
    status: "verified",
    submittedAt: "2026-11-05T08:00:00.000Z",
    reviewedAt: "2026-11-05T16:00:00.000Z",
  },
  {
    id: "seed-biz-4",
    ownerEmail: "seed@avero.com",
    name: "Belagavi Brassware & Handloom Guild",
    ownerName: "Sunita Deshpande",
    phone: "9632045678",
    category: "shop",
    area: "Khasbag, Belagavi",
    address: "77 Weavers Lane, Khasbag, Belagavi",
    priceRange: "mid",
    interestTags: ["shopping", "art-culture"],
    description:
      "Fair-trade weaver collective showcasing traditional hand-beaten brass bells, bell-metal utensils, and handloom Shahpur sarees.",
    socialLink: "https://instagram.com/belagavi_artisan_guild",
    licenseNumber: "SE-2023-99882",
    licenseType: "Shop & Establishment",
    status: "verified",
    submittedAt: "2026-11-06T14:20:00.000Z",
    reviewedAt: "2026-11-07T11:00:00.000Z",
  },
  {
    id: "seed-biz-5",
    ownerEmail: "seed@avero.com",
    name: "Sahyadri Honey & Forest Organics",
    ownerName: "Venkatesh Hegde",
    phone: "9448056789",
    category: "shop",
    area: "Tilakwadi, Belagavi",
    address: "203 Congress Road, 2nd Gate, Tilakwadi, Belagavi",
    priceRange: "budget",
    interestTags: ["shopping", "wellness"],
    description:
      "Direct cooperative offering raw Western Ghats honey, cold-pressed oils, wild kokum butter, and forest wellness herbs.",
    socialLink: "https://google.com/maps?cid=9876543210987654321",
    licenseNumber: "TL-BLG-2025-4412",
    licenseType: "Trade License",
    status: "verified",
    submittedAt: "2026-11-08T09:15:00.000Z",
    reviewedAt: "2026-11-08T18:00:00.000Z",
  },
  {
    id: "seed-biz-6",
    ownerEmail: "seed@avero.com",
    name: "Western Ghats Nature & Trail Expeditions",
    ownerName: "Kiran Bandodkar",
    phone: "9164067890",
    category: "guide",
    area: "Gokak, Belagavi",
    address: "Base Camp Office, Ghataprabha River View, Gokak",
    priceRange: "mid",
    interestTags: ["adventure", "nature"],
    description:
      "Certified local naturalist guiding canyon trails, waterfall nature photography, and birding walks through Jamboti forests.",
    socialLink: "https://instagram.com/westernghats_trails",
    licenseNumber: "GC-KTDC-2022-771",
    licenseType: "Guide Certificate",
    status: "verified",
    submittedAt: "2026-11-09T10:00:00.000Z",
    reviewedAt: "2026-11-10T12:00:00.000Z",
  },
];

const BusinessContext = createContext<BusinessContextValue | null>(null);

function readStoredBusinesses(): Business[] | null {
  try {
    if (typeof window === "undefined" || typeof localStorage === "undefined") {
      return null;
    }
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (item): item is Business =>
          Boolean(item) && typeof item === "object"
      );
    }
    return null;
  } catch {
    return null;
  }
}

function writeStoredBusinesses(items: Business[]) {
  setBusinessSnapshot(items);
  if (typeof window === "undefined" || typeof localStorage === "undefined") {
    return;
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

export function BusinessProvider({ children }: { children: ReactNode }) {
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Initialize from localStorage or populate with 6 verified seed businesses
  useEffect(() => {
    const stored = readStoredBusinesses();
    queueMicrotask(() => {
      if (stored && stored.length > 0) {
        setBusinessSnapshot(stored);
        setBusinesses(stored);
      } else {
        setBusinessSnapshot(INITIAL_SEED_BUSINESSES);
        setBusinesses(INITIAL_SEED_BUSINESSES);
        try {
          writeStoredBusinesses(INITIAL_SEED_BUSINESSES);
        } catch {
          // Ignore initial seed storage errors
        }
      }
      setIsLoading(false);
    });
  }, []);

  // Sync state when tab regains focus or visibility changes
  useEffect(() => {
    const handleSync = () => {
      const stored = readStoredBusinesses();
      if (stored) {
        setBusinessSnapshot(stored);
        setBusinesses(stored);
      }
    };

    window.addEventListener("focus", handleSync);
    window.addEventListener("visibilitychange", handleSync);
    window.addEventListener("storage", handleSync);

    return () => {
      window.removeEventListener("focus", handleSync);
      window.removeEventListener("visibilitychange", handleSync);
      window.removeEventListener("storage", handleSync);
    };
  }, []);

  const refreshBusinesses = useCallback(() => {
    const stored = readStoredBusinesses();
    if (stored) {
      setBusinessSnapshot(stored);
      setBusinesses(stored);
    }
  }, []);

  const submitBusiness = useCallback(
    (input: BusinessSubmissionInput) => {
      const nextStatus = input.status === "verified" ? "verified" : "pending";
      const newBusiness: Business = {
        ...input,
        id:
          input.id ||
          `biz-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        status: nextStatus,
        submittedAt: new Date().toISOString(),
        reviewedAt:
          nextStatus === "verified"
            ? input.reviewedAt || new Date().toISOString()
            : undefined,
      };

      setBusinesses((prev) => {
        const existingIndex = prev.findIndex((b) => b.id === newBusiness.id);
        let updated: Business[];
        if (existingIndex >= 0) {
          updated = [...prev];
          updated[existingIndex] = newBusiness;
        } else {
          updated = [newBusiness, ...prev];
        }
        writeStoredBusinesses(updated);
        return updated;
      });

      return newBusiness;
    },
    []
  );

  const resubmitBusiness = useCallback(
    (id: string, updatedData: BusinessSubmissionInput) => {
      let updatedListing: Business | undefined;

      setBusinesses((prev) => {
        const target = prev.find((b) => b.id === id);
        // Must only work on a listing whose status is 'rejected'
        if (!target || target.status !== "rejected") {
          if (target) updatedListing = target;
          return prev;
        }

        const nextStatus =
          updatedData.status === "verified" ? "verified" : "pending";
        const resubmitted: Business = {
          ...target,
          ...updatedData,
          id: target.id,
          ownerEmail: target.ownerEmail,
          status: nextStatus,
          rejectionReason: undefined,
          reviewedAt:
            nextStatus === "verified"
              ? updatedData.reviewedAt || new Date().toISOString()
              : undefined,
          submittedAt: new Date().toISOString(),
        };

        updatedListing = resubmitted;
        const updatedList = prev.map((b) => (b.id === id ? resubmitted : b));
        writeStoredBusinesses(updatedList);
        return updatedList;
      });

      if (!updatedListing) {
        throw new Error("Listing not found or not eligible for resubmission");
      }
      return updatedListing;
    },
    []
  );

  const approveBusiness = useCallback((id: string) => {
    setBusinesses((prev) => {
      const updated = prev.map((b) =>
        b.id === id
          ? {
              ...b,
              status: "verified" as const,
              reviewedAt: new Date().toISOString(),
              rejectionReason: undefined,
            }
          : b
      );
      writeStoredBusinesses(updated);
      return updated;
    });
  }, []);

  const rejectBusiness = useCallback((id: string, reason: string) => {
    setBusinesses((prev) => {
      const updated = prev.map((b) =>
        b.id === id
          ? {
              ...b,
              status: "rejected" as const,
              rejectionReason: reason,
              reviewedAt: new Date().toISOString(),
            }
          : b
      );
      writeStoredBusinesses(updated);
      return updated;
    });
  }, []);

  const markBusinessPending = useCallback((id: string) => {
    setBusinesses((prev) => {
      const updated = prev.map((b) =>
        b.id === id
          ? {
              ...b,
              status: "pending" as const,
              reviewedAt: undefined,
              rejectionReason: undefined,
            }
          : b
      );
      writeStoredBusinesses(updated);
      return updated;
    });
  }, []);

  const updateBusinessVerification = useCallback(
    (id: string, result: VerificationUpdateInput) => {
      setBusinesses((prev) => {
        const updated = prev.map((b) =>
          b.id === id
            ? {
                ...b,
                status: result.status,
                reviewedAt:
                  result.status === "verified"
                    ? result.reviewedAt || new Date().toISOString()
                    : undefined,
                rejectionReason: undefined,
                trustScore: result.trustScore,
                trustReasons: result.trustReasons,
                onlineCheckFound: result.onlineCheckFound,
                verificationNote: result.verificationNote,
                verificationCheckedAt: result.verificationCheckedAt,
                verificationSource: result.verificationSource,
                verificationSources: result.verificationSources,
              }
            : b
        );
        writeStoredBusinesses(updated);
        return updated;
      });
    },
    []
  );

  const deleteBusiness = useCallback((id: string) => {
    setBusinesses((prev) => {
      const updated = prev.filter((b) => b.id !== id);
      writeStoredBusinesses(updated);
      return updated;
    });
  }, []);

  const getBusinessByOwner = useCallback(
    (email: string) => {
      if (!email) return undefined;
      const normalized = email.trim().toLowerCase();
      if (!normalized) return undefined;
      return businesses.find(
        (b) =>
          typeof b.ownerEmail === "string" &&
          b.ownerEmail.trim().toLowerCase() === normalized
      );
    },
    [businesses]
  );

  const getAllBusinesses = useCallback(() => businesses, [businesses]);

  const getPendingBusinesses = useCallback(
    () => businesses.filter((b) => b.status === "pending"),
    [businesses]
  );

  const getVerifiedBusinesses = useCallback(
    () => businesses.filter((b) => b.status === "verified"),
    [businesses]
  );

  const value = useMemo(
    () => ({
      businesses,
      isLoading,
      submitBusiness,
      resubmitBusiness,
      updateBusinessVerification,
      deleteBusiness,
      approveBusiness,
      rejectBusiness,
      markBusinessPending,
      getBusinessByOwner,
      getAllBusinesses,
      getPendingBusinesses,
      getVerifiedBusinesses,
      refreshBusinesses,
    }),
    [
      businesses,
      isLoading,
      submitBusiness,
      resubmitBusiness,
      updateBusinessVerification,
      deleteBusiness,
      approveBusiness,
      rejectBusiness,
      markBusinessPending,
      getBusinessByOwner,
      getAllBusinesses,
      getPendingBusinesses,
      getVerifiedBusinesses,
      refreshBusinesses,
    ]
  );

  return (
    <BusinessContext.Provider value={value}>
      {children}
    </BusinessContext.Provider>
  );
}

export function useBusiness() {
  const context = useContext(BusinessContext);
  if (!context) {
    throw new Error("useBusiness must be used within a BusinessProvider");
  }
  return context;
}
