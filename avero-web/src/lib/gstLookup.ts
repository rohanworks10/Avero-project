import type { GstinRegistrationStatus } from "@/lib/businessTypes";
import { isValidGstFormat } from "@/lib/gst";

export type GstLookupErrorType =
  | "invalid_key"
  | "out_of_credits"
  | "not_found"
  | "network_error"
  | "not_configured"
  | "provider_error";

export type GstLookupResult = {
  legalName: string;
  tradeName: string;
  status: GstinRegistrationStatus;
  taxpayerType: string;
  registeredAddress: string;
  registrationDate: string;
  isTestRecord: boolean;
  source: "live";
  error?: never;
};

type CachedGstinEntry =
  | { ok: true; data: GstLookupResult }
  | { ok: false; errorType: GstLookupErrorType; message: string; fix?: string };

const GSTIN_SESSION_CACHE_KEY = "avero_gstin_session_cache";
const sessionMemoryCache = new Map<string, CachedGstinEntry>();
const inFlightLookups = new Map<string, Promise<GstLookupResult>>();

class GstLookupFailure extends Error {
  errorType: GstLookupErrorType;
  fix?: string;

  constructor(
    errorType: GstLookupErrorType,
    message: string,
    fix?: string
  ) {
    super(message);
    this.name = "GstLookupFailure";
    this.errorType = errorType;
    this.fix = fix;
  }
}

function readSessionCache(gstin: string): CachedGstinEntry | null {
  const mem = sessionMemoryCache.get(gstin);
  if (mem) return mem;

  if (typeof window === "undefined" || typeof sessionStorage === "undefined") {
    return null;
  }
  try {
    const raw = sessionStorage.getItem(GSTIN_SESSION_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, CachedGstinEntry>;
    const entry = parsed?.[gstin];
    if (entry) {
      sessionMemoryCache.set(gstin, entry);
      return entry;
    }
    return null;
  } catch {
    return null;
  }
}

function writeSessionCache(gstin: string, entry: CachedGstinEntry): void {
  sessionMemoryCache.set(gstin, entry);
  if (typeof window === "undefined" || typeof sessionStorage === "undefined") {
    return;
  }
  try {
    const raw = sessionStorage.getItem(GSTIN_SESSION_CACHE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, CachedGstinEntry>) : {};
    const next = parsed && typeof parsed === "object" ? parsed : {};
    next[gstin] = entry;
    sessionStorage.setItem(GSTIN_SESSION_CACHE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage unavailable errors
  }
}

function entryToResult(entry: CachedGstinEntry): GstLookupResult {
  if (entry.ok) {
    return entry.data;
  }
  throw new GstLookupFailure(entry.errorType, entry.message, entry.fix);
}

/**
 * Looks up a checksum-valid 15-character GSTIN through `/api/verify-gstin`.
 * Strictly enforces: offline checksum first, sessionStorage caching, and
 * a hard cap of max 1 API call per GSTIN per session.
 */
export async function lookupGstin(gstin: string): Promise<GstLookupResult> {
  const clean = (gstin || "").trim().toUpperCase();

  // Never call the provider unless offline checksum passes.
  if (!isValidGstFormat(clean)) {
    throw new GstLookupFailure(
      "provider_error",
      "Invalid GSTIN format or checksum."
    );
  }

  // Hard cap: max 1 API call per GSTIN per session (cache hits & errors alike).
  const cached = readSessionCache(clean);
  if (cached) {
    return entryToResult(cached);
  }

  const existingInFlight = inFlightLookups.get(clean);
  if (existingInFlight) {
    return existingInFlight;
  }

  const lookupPromise = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9_000);

    try {
      const res = await fetch("/api/verify-gstin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gstin: clean }),
        signal: controller.signal,
      });

      let json: {
        ok?: boolean;
        error?: string;
        errorType?: GstLookupErrorType;
        fix?: string;
        data?: GstLookupResult;
      } = {};
      try {
        json = (await res.json()) as typeof json;
      } catch {
        json = {};
      }

      if (!res.ok || !json.ok || !json.data) {
        const errType: GstLookupErrorType =
          json.errorType || "network_error";
        const errMsg =
          json.error || "Could not verify GSTIN with live GST records.";
        const failEntry: CachedGstinEntry = {
          ok: false,
          errorType: errType,
          message: errMsg,
          fix: json.fix,
        };
        writeSessionCache(clean, failEntry);
        throw new GstLookupFailure(errType, errMsg, json.fix);
      }

      const successEntry: CachedGstinEntry = {
        ok: true,
        data: json.data,
      };
      writeSessionCache(clean, successEntry);
      return json.data;
    } catch (err) {
      if (err instanceof GstLookupFailure) {
        throw err;
      }
      const netMsg =
        "Network error while contacting GST verification service.";
      writeSessionCache(clean, {
        ok: false,
        errorType: "network_error",
        message: netMsg,
      });
      throw new GstLookupFailure("network_error", netMsg);
    } finally {
      clearTimeout(timer);
      inFlightLookups.delete(clean);
    }
  })();

  inFlightLookups.set(clean, lookupPromise);
  return lookupPromise;
}
