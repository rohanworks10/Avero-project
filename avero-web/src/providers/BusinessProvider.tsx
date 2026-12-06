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
import {
  fetchAllVerifiedBusinesses,
  fetchBusinessById,
  fetchBusinessByOwnerEmail,
  getSavedMyBusinessId,
  insertBusinessRow,
  resetBusinessRow,
  setSavedMyBusinessId,
  updateBusinessRow,
} from "@/lib/supabaseBusinesses";
import { useAuth } from "@/providers/AuthProvider";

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
  submitBusiness: (data: BusinessSubmissionInput) => Promise<Business | null>;
  resubmitBusiness: (
    id: string,
    updatedData: BusinessSubmissionInput
  ) => Promise<Business | null>;
  updateBusinessVerification: (
    id: string,
    result: VerificationUpdateInput
  ) => Promise<void>;
  resetBusiness: (id: string) => Promise<void>;
  approveBusiness: (id: string) => Promise<void>;
  rejectBusiness: (id: string, reason: string) => Promise<void>;
  markBusinessPending: (id: string) => Promise<void>;
  getBusinessByOwner: (email: string) => Business | undefined;
  getAllBusinesses: () => Business[];
  getPendingBusinesses: () => Business[];
  getVerifiedBusinesses: () => Business[];
  refreshBusinesses: () => Promise<void>;
};

const BusinessContext = createContext<BusinessContextValue | null>(null);

function mergeBusinessLists(
  verifiedList: Business[],
  ownerBusiness: Business | null
): Business[] {
  const byId = new Map<string, Business>();
  for (const item of verifiedList) {
    byId.set(item.id, item);
  }
  if (ownerBusiness) {
    // Prefer the owner's full record when both exist
    byId.set(ownerBusiness.id, ownerBusiness);
  }
  return Array.from(byId.values());
}

export function BusinessProvider({ children }: { children: ReactNode }) {
  const { user, isLoading: authLoading } = useAuth();
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const upsertIntoState = useCallback((updatedRow: Business) => {
    setBusinesses((prev) => {
      const exists = prev.some((item) => item.id === updatedRow.id);
      const next = exists
        ? prev.map((item) => (item.id === updatedRow.id ? updatedRow : item))
        : [...prev, updatedRow];
      setBusinessSnapshot(next);
      return next;
    });
  }, []);

  const loadBusinessesSnapshot = useCallback(async (): Promise<Business[]> => {
    try {
      const verifiedPromise = fetchAllVerifiedBusinesses();

      let ownerBusiness: Business | null = null;
      const savedId = getSavedMyBusinessId();

      if (!authLoading && user?.role === "business" && user.email) {
        const normalizedEmail = user.email.trim().toLowerCase();
        if (savedId) {
          const byId = await fetchBusinessById(savedId);
          if (
            byId &&
            byId.ownerEmail.trim().toLowerCase() === normalizedEmail
          ) {
            ownerBusiness = byId;
          }
        }
        if (!ownerBusiness) {
          ownerBusiness = await fetchBusinessByOwnerEmail(normalizedEmail);
          setSavedMyBusinessId(ownerBusiness ? ownerBusiness.id : null);
        }
      } else if (!authLoading && savedId && !user) {
        ownerBusiness = await fetchBusinessById(savedId);
      }

      const verifiedList = await verifiedPromise;
      return mergeBusinessLists(verifiedList, ownerBusiness);
    } catch (err) {
      console.error("Failed to refresh businesses from Supabase:", err);
      return [];
    }
  }, [authLoading, user]);

  const refreshBusinesses = useCallback(async () => {
    setIsLoading(true);
    const merged = await loadBusinessesSnapshot();
    setBusinesses(merged);
    setBusinessSnapshot(merged);
    setIsLoading(false);
  }, [loadBusinessesSnapshot]);

  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;

    const load = async () => {
      const merged = await loadBusinessesSnapshot();
      if (cancelled) return;
      setBusinesses(merged);
      setBusinessSnapshot(merged);
      setIsLoading(false);
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [authLoading, loadBusinessesSnapshot]);

  const submitBusiness = useCallback(
    async (input: BusinessSubmissionInput): Promise<Business | null> => {
      const status = input.status ?? "pending";
      const created = await insertBusinessRow({
        ownerEmail: input.ownerEmail,
        ownerName: input.ownerName,
        name: input.name,
        phone: input.phone,
        category: input.category,
        area: input.area,
        place: input.place,
        address: input.address,
        priceRange: input.priceRange,
        interestTags: input.interestTags,
        description: input.description,
        socialLink: input.socialLink ?? null,
        websiteLink: input.websiteLink ?? null,
        licenseType: input.licenseType,
        licenseNumber: input.licenseNumber,
        gstNumber: input.gstNumber ?? null,
        licenseDocName: input.licenseDocName ?? null,
        status,
        submittedAt: new Date().toISOString(),
        reviewedAt: status === "verified" ? input.reviewedAt ?? new Date().toISOString() : null,
        trustScore: input.trustScore ?? null,
        trustReasons: input.trustReasons ?? null,
        onlineCheckFound: input.onlineCheckFound ?? null,
        verificationNote: input.verificationNote ?? null,
        verificationCheckedAt: input.verificationCheckedAt ?? null,
        verificationSource: input.verificationSource ?? "not_run",
        verificationSources: input.verificationSources ?? null,
      });

      if (!created) {
        return null;
      }

      setSavedMyBusinessId(created.id);
      upsertIntoState(created);
      return created;
    },
    [upsertIntoState]
  );

  const resubmitBusiness = useCallback(
    async (
      id: string,
      updatedData: BusinessSubmissionInput
    ): Promise<Business | null> => {
      const nextStatus = updatedData.status ?? "pending";
      const updated = await updateBusinessRow(id, {
        ownerEmail: updatedData.ownerEmail,
        ownerName: updatedData.ownerName,
        name: updatedData.name,
        phone: updatedData.phone,
        category: updatedData.category,
        area: updatedData.area,
        place: updatedData.place,
        address: updatedData.address,
        priceRange: updatedData.priceRange,
        interestTags: updatedData.interestTags,
        description: updatedData.description,
        socialLink: updatedData.socialLink ?? null,
        websiteLink: updatedData.websiteLink ?? null,
        licenseType: updatedData.licenseType,
        licenseNumber: updatedData.licenseNumber,
        gstNumber: updatedData.gstNumber ?? null,
        licenseDocName: updatedData.licenseDocName ?? null,
        status: nextStatus,
        rejectionReason: null,
        submittedAt: new Date().toISOString(),
        reviewedAt:
          nextStatus === "verified"
            ? updatedData.reviewedAt ?? new Date().toISOString()
            : null,
        trustScore: updatedData.trustScore ?? null,
        trustReasons: updatedData.trustReasons ?? null,
        onlineCheckFound: updatedData.onlineCheckFound ?? null,
        verificationNote: updatedData.verificationNote ?? null,
        verificationCheckedAt: updatedData.verificationCheckedAt ?? null,
        verificationSource: updatedData.verificationSource ?? "not_run",
        verificationSources: updatedData.verificationSources ?? null,
      });

      if (!updated) {
        return null;
      }

      setSavedMyBusinessId(updated.id);
      upsertIntoState(updated);
      return updated;
    },
    [upsertIntoState]
  );

  const approveBusiness = useCallback(
    async (id: string) => {
      const updated = await updateBusinessRow(id, {
        status: "verified",
        rejectionReason: null,
        reviewedAt: new Date().toISOString(),
      });
      if (updated) {
        upsertIntoState(updated);
      }
    },
    [upsertIntoState]
  );

  const rejectBusiness = useCallback(
    async (id: string, reason: string) => {
      const updated = await updateBusinessRow(id, {
        status: "rejected",
        rejectionReason: reason,
        reviewedAt: new Date().toISOString(),
      });
      if (updated) {
        upsertIntoState(updated);
      }
    },
    [upsertIntoState]
  );

  const markBusinessPending = useCallback(
    async (id: string) => {
      const updated = await updateBusinessRow(id, {
        status: "pending",
        reviewedAt: null,
        rejectionReason: null,
      });
      if (updated) {
        upsertIntoState(updated);
      }
    },
    [upsertIntoState]
  );

  const updateBusinessVerification = useCallback(
    async (id: string, result: VerificationUpdateInput) => {
      const updated = await updateBusinessRow(id, {
        status: result.status,
        reviewedAt:
          result.status === "verified"
            ? result.reviewedAt || new Date().toISOString()
            : null,
        rejectionReason: null,
        trustScore: result.trustScore,
        trustReasons: result.trustReasons,
        onlineCheckFound: result.onlineCheckFound ?? null,
        verificationNote: result.verificationNote ?? null,
        verificationCheckedAt: result.verificationCheckedAt,
        verificationSource: result.verificationSource,
        verificationSources: result.verificationSources,
      });
      if (updated) {
        upsertIntoState(updated);
      }
    },
    [upsertIntoState]
  );

  const resetBusiness = useCallback(
    async (id: string) => {
      const updated = await resetBusinessRow(id);
      if (updated) {
        upsertIntoState(updated);
      }
    },
    [upsertIntoState]
  );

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
      resetBusiness,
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
      resetBusiness,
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
