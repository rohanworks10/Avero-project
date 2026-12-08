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

const STORAGE_KEY = "avero_businesses";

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

function normalizeBusinessRecord(raw: unknown): Business | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Partial<Business>;
  if (typeof record.id !== "string" || !record.id.trim()) return null;

  return {
    ...record,
    id: record.id,
    ownerEmail: typeof record.ownerEmail === "string" ? record.ownerEmail : "",
    name: typeof record.name === "string" ? record.name : "",
    ownerName: typeof record.ownerName === "string" ? record.ownerName : "",
    phone: typeof record.phone === "string" ? record.phone : "",
    category: record.category || "shop",
    area: typeof record.area === "string" ? record.area : "",
    address: typeof record.address === "string" ? record.address : "",
    priceRange: record.priceRange || "mid",
    interestTags: Array.isArray(record.interestTags)
      ? record.interestTags.filter((t): t is string => typeof t === "string")
      : [],
    description: typeof record.description === "string" ? record.description : "",
    licenseNumber:
      typeof record.licenseNumber === "string" ? record.licenseNumber : "",
    licenseType:
      typeof record.licenseType === "string"
        ? record.licenseType
        : "Local Trade License",
    photos: Array.isArray(record.photos)
      ? record.photos.filter((p): p is string => typeof p === "string")
      : undefined,
    status: record.status || "pending",
    submittedAt:
      typeof record.submittedAt === "string" && record.submittedAt
        ? record.submittedAt
        : new Date().toISOString(),
  };
}

function readLocalBusinesses(): Business[] {
  if (typeof window === "undefined" || typeof localStorage === "undefined") {
    return [];
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(normalizeBusinessRecord)
      .filter((item): item is Business => item !== null);
  } catch {
    return [];
  }
}

function writeLocalBusinesses(items: Business[]): void {
  if (typeof window === "undefined" || typeof localStorage === "undefined") {
    return;
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

function mergeWithLocalExtras(
  remote: Business,
  localMatch?: Business
): Business {
  if (!localMatch) return remote;
  return {
    ...localMatch,
    ...remote,
    city: remote.city ?? localMatch.city,
    state: remote.state ?? localMatch.state,
    shopBuildingNo: remote.shopBuildingNo ?? localMatch.shopBuildingNo,
    floor: remote.floor ?? localMatch.floor,
    landmark: remote.landmark ?? localMatch.landmark,
    operatingHours: remote.operatingHours ?? localMatch.operatingHours,
    location: remote.location ?? localMatch.location,
    noGstin: remote.noGstin ?? localMatch.noGstin,
    gstDetails: remote.gstDetails ?? localMatch.gstDetails,
    // Data URLs in localStorage are for demo only; production should use cloud storage.
    photos:
      remote.photos && remote.photos.length > 0
        ? remote.photos
        : localMatch.photos,
  };
}

function mergeBusinessLists(
  verifiedList: Business[],
  ownerBusiness: Business | null,
  localList: Business[],
  currentOwnerEmail?: string
): Business[] {
  const localById = new Map<string, Business>();
  for (const item of localList) {
    if (item && typeof item.id === "string") {
      localById.set(item.id, item);
    }
  }

  const byId = new Map<string, Business>();

  // Include local verified businesses and current owner's local record (supports offline/demo parity)
  for (const item of localList) {
    const isCurrentOwner =
      Boolean(currentOwnerEmail) &&
      item.ownerEmail?.trim().toLowerCase() ===
        currentOwnerEmail?.trim().toLowerCase();
    if (item.status === "verified" || isCurrentOwner) {
      byId.set(item.id, item);
    }
  }

  for (const item of verifiedList) {
    byId.set(item.id, mergeWithLocalExtras(item, localById.get(item.id)));
  }

  if (ownerBusiness) {
    const localOwner =
      localById.get(ownerBusiness.id) ??
      localList.find(
        (l) =>
          l.ownerEmail?.trim().toLowerCase() ===
          ownerBusiness.ownerEmail?.trim().toLowerCase()
      );
    byId.set(ownerBusiness.id, mergeWithLocalExtras(ownerBusiness, localOwner));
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

      // Persist full records (including demo photos/location/GST details) under "avero_businesses"
      const stored = readLocalBusinesses();
      const storedExists = stored.some((item) => item.id === updatedRow.id);
      const nextStored = storedExists
        ? stored.map((item) => (item.id === updatedRow.id ? updatedRow : item))
        : [...stored, updatedRow];
      writeLocalBusinesses(nextStored);
      setBusinessSnapshot(next);
      return next;
    });
  }, []);

  const loadBusinessesSnapshot = useCallback(async (): Promise<Business[]> => {
    const localList = readLocalBusinesses();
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
          if (ownerBusiness) {
            setSavedMyBusinessId(ownerBusiness.id);
          }
        }
      } else if (!authLoading && savedId && !user) {
        ownerBusiness = await fetchBusinessById(savedId);
      }

      const verifiedList = await verifiedPromise;
      return mergeBusinessLists(
        verifiedList,
        ownerBusiness,
        localList,
        user?.role === "business" ? user.email : undefined
      );
    } catch (err) {
      console.error("Failed to refresh businesses from Supabase:", err);
      return localList;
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
      const submittedAt = new Date().toISOString();
      const reviewedAt =
        status === "verified" ? input.reviewedAt ?? submittedAt : undefined;

      // Test localStorage quota up front before remote write so huge photo payloads fail cleanly
      const localPreviewId =
        input.id ??
        (typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `local-${Date.now()}`);

      const draftRecord: Business = {
        ...input,
        id: localPreviewId,
        status,
        submittedAt,
        reviewedAt,
      };

      // Probe quota on localStorage["avero_businesses"]
      const existingLocal = readLocalBusinesses();
      writeLocalBusinesses([
        ...existingLocal.filter((b) => b.id !== draftRecord.id),
        draftRecord,
      ]);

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
        submittedAt,
        reviewedAt: reviewedAt ?? null,
        trustScore: input.trustScore ?? null,
        trustReasons: input.trustReasons ?? null,
        onlineCheckFound: input.onlineCheckFound ?? null,
        verificationNote: input.verificationNote ?? null,
        verificationCheckedAt: input.verificationCheckedAt ?? null,
        verificationSource: input.verificationSource ?? "not_run",
        verificationSources: input.verificationSources ?? null,
      });

      const finalRecord: Business = created
        ? {
            ...draftRecord,
            ...created,
            city: input.city,
            state: input.state,
            shopBuildingNo: input.shopBuildingNo,
            floor: input.floor,
            landmark: input.landmark,
            operatingHours: input.operatingHours,
            location: input.location,
            noGstin: input.noGstin,
            gstDetails: input.gstDetails,
            photos: input.photos,
          }
        : draftRecord;

      // Remove temporary id entry if Supabase generated its own UUID
      if (created && created.id !== localPreviewId) {
        const cleaned = readLocalBusinesses().filter(
          (b) => b.id !== localPreviewId
        );
        writeLocalBusinesses(cleaned);
      }

      setSavedMyBusinessId(finalRecord.id);
      upsertIntoState(finalRecord);
      return finalRecord;
    },
    [upsertIntoState]
  );

  const resubmitBusiness = useCallback(
    async (
      id: string,
      updatedData: BusinessSubmissionInput
    ): Promise<Business | null> => {
      const nextStatus = updatedData.status ?? "pending";
      const submittedAt = new Date().toISOString();
      const reviewedAt =
        nextStatus === "verified"
          ? updatedData.reviewedAt ?? submittedAt
          : undefined;

      const updatedLocal: Business = {
        ...updatedData,
        id,
        status: nextStatus,
        rejectionReason: undefined,
        submittedAt,
        reviewedAt,
      };

      const existingLocal = readLocalBusinesses();
      writeLocalBusinesses(
        existingLocal.some((b) => b.id === id)
          ? existingLocal.map((b) => (b.id === id ? updatedLocal : b))
          : [...existingLocal, updatedLocal]
      );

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
        submittedAt,
        reviewedAt: reviewedAt ?? null,
        trustScore: updatedData.trustScore ?? null,
        trustReasons: updatedData.trustReasons ?? null,
        onlineCheckFound: updatedData.onlineCheckFound ?? null,
        verificationNote: updatedData.verificationNote ?? null,
        verificationCheckedAt: updatedData.verificationCheckedAt ?? null,
        verificationSource: updatedData.verificationSource ?? "not_run",
        verificationSources: updatedData.verificationSources ?? null,
      });

      const finalRecord: Business = updated
        ? {
            ...updatedLocal,
            ...updated,
            city: updatedData.city,
            state: updatedData.state,
            shopBuildingNo: updatedData.shopBuildingNo,
            floor: updatedData.floor,
            landmark: updatedData.landmark,
            operatingHours: updatedData.operatingHours,
            location: updatedData.location,
            noGstin: updatedData.noGstin,
            gstDetails: updatedData.gstDetails,
            photos: updatedData.photos,
          }
        : updatedLocal;

      setSavedMyBusinessId(finalRecord.id);
      upsertIntoState(finalRecord);
      return finalRecord;
    },
    [upsertIntoState]
  );

  const approveBusiness = useCallback(
    async (id: string) => {
      const reviewedAt = new Date().toISOString();
      const updated = await updateBusinessRow(id, {
        status: "verified",
        rejectionReason: null,
        reviewedAt,
      });
      const base =
        businesses.find((b) => b.id === id) ??
        readLocalBusinesses().find((b) => b.id === id);
      if (updated && base) {
        upsertIntoState(mergeWithLocalExtras(updated, base));
      } else if (updated) {
        upsertIntoState(updated);
      } else if (base) {
        upsertIntoState({
          ...base,
          status: "verified",
          rejectionReason: undefined,
          reviewedAt,
        });
      }
    },
    [businesses, upsertIntoState]
  );

  const rejectBusiness = useCallback(
    async (id: string, reason: string) => {
      const reviewedAt = new Date().toISOString();
      const updated = await updateBusinessRow(id, {
        status: "rejected",
        rejectionReason: reason,
        reviewedAt,
      });
      const base =
        businesses.find((b) => b.id === id) ??
        readLocalBusinesses().find((b) => b.id === id);
      if (updated && base) {
        upsertIntoState(mergeWithLocalExtras(updated, base));
      } else if (updated) {
        upsertIntoState(updated);
      } else if (base) {
        upsertIntoState({
          ...base,
          status: "rejected",
          rejectionReason: reason,
          reviewedAt,
        });
      }
    },
    [businesses, upsertIntoState]
  );

  const markBusinessPending = useCallback(
    async (id: string) => {
      const updated = await updateBusinessRow(id, {
        status: "pending",
        reviewedAt: null,
        rejectionReason: null,
      });
      const base =
        businesses.find((b) => b.id === id) ??
        readLocalBusinesses().find((b) => b.id === id);
      if (updated && base) {
        upsertIntoState(mergeWithLocalExtras(updated, base));
      } else if (updated) {
        upsertIntoState(updated);
      } else if (base) {
        upsertIntoState({
          ...base,
          status: "pending",
          reviewedAt: undefined,
          rejectionReason: undefined,
        });
      }
    },
    [businesses, upsertIntoState]
  );

  const updateBusinessVerification = useCallback(
    async (id: string, result: VerificationUpdateInput) => {
      const reviewedAt =
        result.status === "verified"
          ? result.reviewedAt || new Date().toISOString()
          : undefined;
      const updated = await updateBusinessRow(id, {
        status: result.status,
        reviewedAt: reviewedAt ?? null,
        rejectionReason: null,
        trustScore: result.trustScore,
        trustReasons: result.trustReasons,
        onlineCheckFound: result.onlineCheckFound ?? null,
        verificationNote: result.verificationNote ?? null,
        verificationCheckedAt: result.verificationCheckedAt,
        verificationSource: result.verificationSource,
        verificationSources: result.verificationSources,
      });
      const base =
        businesses.find((b) => b.id === id) ??
        readLocalBusinesses().find((b) => b.id === id);
      const localUpdatedFields: Partial<Business> = {
        status: result.status,
        reviewedAt,
        rejectionReason: undefined,
        trustScore: result.trustScore,
        trustReasons: result.trustReasons,
        onlineCheckFound: result.onlineCheckFound,
        verificationNote: result.verificationNote,
        verificationCheckedAt: result.verificationCheckedAt,
        verificationSource: result.verificationSource,
        verificationSources: result.verificationSources,
      };
      if (updated && base) {
        upsertIntoState(
          mergeWithLocalExtras(updated, { ...base, ...localUpdatedFields })
        );
      } else if (updated) {
        upsertIntoState(updated);
      } else if (base) {
        upsertIntoState({ ...base, ...localUpdatedFields });
      }
    },
    [businesses, upsertIntoState]
  );

  const resetBusiness = useCallback(
    async (id: string) => {
      const updated = await resetBusinessRow(id);
      const base =
        businesses.find((b) => b.id === id) ??
        readLocalBusinesses().find((b) => b.id === id);
      const resetFields: Partial<Business> = {
        status: "pending",
        rejectionReason: undefined,
        reviewedAt: undefined,
        trustScore: undefined,
        trustReasons: undefined,
        onlineCheckFound: undefined,
        verificationNote: undefined,
        verificationCheckedAt: undefined,
        verificationSource: "not_run",
        verificationSources: undefined,
      };
      if (updated && base) {
        upsertIntoState(mergeWithLocalExtras(updated, { ...base, ...resetFields }));
      } else if (updated) {
        upsertIntoState(updated);
      } else if (base) {
        upsertIntoState({ ...base, ...resetFields });
      }
    },
    [businesses, upsertIntoState]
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
