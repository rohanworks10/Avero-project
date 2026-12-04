"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "@/providers/AuthProvider";
import { clearCurrentTrip } from "@/lib/trips-store";

export type TravelPace = "relaxed" | "balanced" | "packed";

export type DestinationStop = {
  name: string;
  days: number;
};

export type WizardData = {
  destination: string;
  destinations: DestinationStop[];
  startDate: string;
  endDate: string;
  travellers: number;
  budget: number;
  pace: TravelPace;
  interests: string[];
};

export type WizardContextValue = {
  data: WizardData;
  updateWizard: (updates: Partial<WizardData>) => void;
  resetWizard: () => void;
  setDestination: (destination: string) => void;
  setDestinations: (destinations: DestinationStop[]) => void;
  setStartDate: (startDate: string) => void;
  setEndDate: (endDate: string) => void;
  setTravellers: (travellers: number) => void;
  setBudget: (budget: number) => void;
  setPace: (pace: TravelPace) => void;
  setInterests: (interests: string[]) => void;
};

const STORAGE_KEY = "avero_wizard_data";

export const DEFAULT_WIZARD_DATA: WizardData = {
  destination: "",
  destinations: [{ name: "", days: 1 }],
  startDate: "",
  endDate: "",
  travellers: 2,
  budget: 35000,
  pace: "balanced",
  interests: [],
};

const WizardContext = createContext<WizardContextValue | null>(null);

function isWizardData(value: unknown): value is Partial<WizardData> {
  return typeof value === "object" && value !== null;
}

function normalizeDestinationsFromStored(
  stored: Partial<WizardData>
): DestinationStop[] {
  if (Array.isArray(stored.destinations) && stored.destinations.length > 0) {
    const valid = stored.destinations
      .filter(
        (d): d is DestinationStop =>
          Boolean(d) &&
          typeof d === "object" &&
          typeof d.name === "string"
      )
      .slice(0, 5)
      .map((d) => ({
        name: d.name,
        days:
          typeof d.days === "number" && Number.isFinite(d.days) && d.days >= 1
            ? Math.round(d.days)
            : 1,
      }));
    if (valid.length > 0) return valid;
  }

  if (typeof stored.destination === "string" && stored.destination.trim()) {
    return [{ name: stored.destination, days: 1 }];
  }

  return [{ name: "", days: 1 }];
}

function formatDestinationString(destinations: DestinationStop[]): string {
  const names = destinations.map((d) => d.name.trim()).filter(Boolean);
  if (names.length === 0) return "";
  if (names.length === 1) return names[0];
  return names.join(" → ");
}

function readStoredData(): Partial<WizardData> | null {
  try {
    if (typeof window === "undefined" || typeof localStorage === "undefined") {
      return null;
    }
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return null;
    const parsed: unknown = JSON.parse(stored);
    return isWizardData(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function writeStoredData(data: WizardData): void {
  try {
    if (typeof window !== "undefined" && typeof localStorage !== "undefined") {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    }
  } catch {
    // Ignore quota or private browsing storage errors
  }
}

export function WizardProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [data, setData] = useState<WizardData>(DEFAULT_WIZARD_DATA);
  const userRef = useRef<string | undefined>(user?.email);

  useEffect(() => {
    const stored = readStoredData();
    if (stored) {
      queueMicrotask(() => {
        setData((prev) => {
          const normalizedDestinations = normalizeDestinationsFromStored(stored);
          const formattedDest =
            formatDestinationString(normalizedDestinations) ||
            (typeof stored.destination === "string"
              ? stored.destination
              : prev.destination);

          return {
            ...prev,
            ...stored,
            destination: formattedDest,
            destinations: normalizedDestinations,
            travellers:
              typeof stored.travellers === "number" &&
              stored.travellers >= 1 &&
              stored.travellers <= 10
                ? stored.travellers
                : prev.travellers,
            budget:
              typeof stored.budget === "number" &&
              stored.budget >= 5000 &&
              stored.budget <= 100000
                ? stored.budget
                : prev.budget,
            pace:
              stored.pace === "relaxed" ||
              stored.pace === "balanced" ||
              stored.pace === "packed"
                ? stored.pace
                : prev.pace,
            interests: Array.isArray(stored.interests)
              ? stored.interests
              : prev.interests,
          };
        });
      });
    }
  }, []);

  const updateWizard = useCallback((updates: Partial<WizardData>) => {
    setData((prev) => {
      const next = { ...prev, ...updates };
      console.log(
        "[avero] updateWizard → writing avero_wizard_data",
        Object.keys(updates)
      );
      writeStoredData(next);
      return next;
    });
  }, []);

  const resetWizard = useCallback(() => {
    console.log(
      "[avero] resetWizard called — clearing avero_wizard_data and resetting state"
    );
    setData(DEFAULT_WIZARD_DATA);
    try {
      if (typeof window !== "undefined" && typeof localStorage !== "undefined") {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // ignore
    }
  }, []);

  // When user identity changes (login, logout, switch account), clear wizard state and current trip
  useEffect(() => {
    if (userRef.current !== user?.email) {
      console.log(
        "[avero] user changed from",
        userRef.current,
        "to",
        user?.email,
        "-> resetting wizard & clearing current trip"
      );
      userRef.current = user?.email;
      resetWizard();
      clearCurrentTrip();
    }
  }, [user?.email, resetWizard]);

  const setDestination = useCallback(
    (destination: string) =>
      updateWizard({
        destination,
        destinations: [{ name: destination, days: 1 }],
      }),
    [updateWizard]
  );

  const setDestinations = useCallback(
    (destinations: DestinationStop[]) =>
      updateWizard({
        destinations,
        destination: formatDestinationString(destinations),
      }),
    [updateWizard]
  );

  const setStartDate = useCallback(
    (startDate: string) => updateWizard({ startDate }),
    [updateWizard]
  );
  const setEndDate = useCallback(
    (endDate: string) => updateWizard({ endDate }),
    [updateWizard]
  );
  const setTravellers = useCallback(
    (travellers: number) => updateWizard({ travellers }),
    [updateWizard]
  );
  const setBudget = useCallback(
    (budget: number) => updateWizard({ budget }),
    [updateWizard]
  );
  const setPace = useCallback(
    (pace: TravelPace) => updateWizard({ pace }),
    [updateWizard]
  );
  const setInterests = useCallback(
    (interests: string[]) => updateWizard({ interests }),
    [updateWizard]
  );

  const value = useMemo(
    () => ({
      data,
      updateWizard,
      resetWizard,
      setDestination,
      setDestinations,
      setStartDate,
      setEndDate,
      setTravellers,
      setBudget,
      setPace,
      setInterests,
    }),
    [
      data,
      updateWizard,
      resetWizard,
      setDestination,
      setDestinations,
      setStartDate,
      setEndDate,
      setTravellers,
      setBudget,
      setPace,
      setInterests,
    ]
  );

  return (
    <WizardContext.Provider value={value}>{children}</WizardContext.Provider>
  );
}

export function useWizard(): WizardContextValue {
  const context = useContext(WizardContext);
  if (!context) {
    throw new Error("useWizard must be used within WizardProvider");
  }
  return context;
}
