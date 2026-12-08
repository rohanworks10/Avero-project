"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { GstDetailsRecord } from "@/lib/businessTypes";
import {
  decodeGstin,
  doesGstStateMatchShop,
  resolveShopState,
} from "@/lib/gst";
import {
  lookupGstin,
  type GstLookupErrorType,
} from "@/lib/gstLookup";

function formatGstinErrorMessage(
  errorType: GstLookupErrorType | undefined,
  rawMessage: string
): string {
  const detail = rawMessage ? ` (${rawMessage})` : "";
  switch (errorType) {
    case "invalid_key":
      return `Invalid API key — please check GST_API_KEY on the server${detail}. Offline format and checksum checks passed.`;
    case "out_of_credits":
      return `Out of GST verification credits${detail}. Offline format and checksum checks passed.`;
    case "not_found":
      return `Not found in GST records${detail}. Please double-check your 15-character GSTIN.`;
    case "network_error":
      return `Network error while contacting GST records${detail}. Offline format and checksum checks passed.`;
    case "not_configured":
      return `Live GST verification is not configured on the server. Offline format and checksum checks passed.`;
    default:
      return `${rawMessage || "Could not look up GSTIN right now."} Offline format and checksum checks passed.`;
  }
}

type GstinVerificationCardProps = {
  gstNumber: string;
  noGstin: boolean;
  gstDetails?: GstDetailsRecord;
  gstConfirmed: boolean;
  shopCity: string;
  shopState: string;
  error?: string;
  confirmError?: string;
  demoMode?: boolean;
  onChangeGstNumber: (value: string) => void;
  onToggleNoGstin: (checked: boolean) => void;
  onChangeGstDetails: (details: GstDetailsRecord | undefined) => void;
  onToggleConfirm: (checked: boolean) => void;
};

export function GstinVerificationCard({
  gstNumber,
  noGstin,
  gstDetails,
  gstConfirmed,
  shopCity,
  shopState,
  error,
  confirmError,
  demoMode = false,
  onChangeGstNumber,
  onToggleNoGstin,
  onChangeGstDetails,
  onToggleConfirm,
}: GstinVerificationCardProps) {
  const gstInputId = useId();
  const noGstinId = useId();
  const confirmId = useId();

  const [isLookingUp, setIsLookingUp] = useState(false);
  const [lookupWarning, setLookupWarning] = useState("");
  const lastFetchedRef = useRef<string>("");

  const cleanGstin = gstNumber.trim().toUpperCase();
  const decoded = decodeGstin(cleanGstin);
  const isCompleteLength = cleanGstin.length === 15;
  const showInvalid = isCompleteLength && !decoded.isValid;
  const showValid = isCompleteLength && decoded.isValid;

  useEffect(() => {
    if (noGstin || !showValid) {
      lastFetchedRef.current = "";
      return;
    }

    if (
      gstDetails?.gstin === decoded.gstin &&
      lastFetchedRef.current === decoded.gstin
    ) {
      return;
    }

    if (lastFetchedRef.current === decoded.gstin) {
      return;
    }

    lastFetchedRef.current = decoded.gstin;
    let cancelled = false;

    const debounceTimer = setTimeout(() => {
      const runLookup = async () => {
        setIsLookingUp(true);
        setLookupWarning("");
        try {
          const res = await lookupGstin(decoded.gstin);
          if (cancelled) return;
          onChangeGstDetails({
            gstin: decoded.gstin,
            legalName: res.legalName || "Not available",
            tradeName: res.tradeName || "Not available",
            status: res.status || "Not available",
            taxpayerType: res.taxpayerType || "Not available",
            registeredAddress: res.registeredAddress || "Not available",
            registrationDate: res.registrationDate || "Not available",
            stateCode: decoded.stateCode,
            stateName: decoded.stateName,
            pan: decoded.pan,
            panHolderType: decoded.panHolderType,
            entityNumber: decoded.entityNumber,
            isTestRecord: res.isTestRecord,
            source: "live",
            confirmedByOwner: gstConfirmed,
          });
        } catch (err) {
          if (cancelled) return;
          const typedErr = err as { errorType?: GstLookupErrorType; message?: string };
          setLookupWarning(
            formatGstinErrorMessage(
              typedErr?.errorType,
              typeof typedErr?.message === "string" ? typedErr.message : ""
            )
          );
          onChangeGstDetails({
            gstin: decoded.gstin,
            legalName: "Not available",
            tradeName: "Not available",
            status: "Not available",
            taxpayerType: "Not available",
            registeredAddress: "Not available",
            registrationDate: "Not available",
            stateCode: decoded.stateCode,
            stateName: decoded.stateName,
            pan: decoded.pan,
            panHolderType: decoded.panHolderType,
            entityNumber: decoded.entityNumber,
            isTestRecord: false,
            source: "offline",
            confirmedByOwner: gstConfirmed,
          });
        } finally {
          if (!cancelled) {
            setIsLookingUp(false);
          }
        }
      };

      void runLookup();
    }, 500);

    return () => {
      cancelled = true;
      clearTimeout(debounceTimer);
    };
  }, [
    decoded.entityNumber,
    decoded.gstin,
    decoded.pan,
    decoded.panHolderType,
    decoded.stateCode,
    decoded.stateName,
    gstConfirmed,
    gstDetails?.gstin,
    noGstin,
    onChangeGstDetails,
    showValid,
  ]);

  const effectiveShopState = resolveShopState(shopState, shopCity);
  const stateMatches =
    showValid && effectiveShopState
      ? doesGstStateMatchShop(decoded.stateName, effectiveShopState)
      : null;

  const isTestRecord = Boolean(gstDetails?.isTestRecord);
  const isLiveVerified = gstDetails?.source === "live" && !isTestRecord;

  return (
    <section className="rounded-3xl border border-border/80 bg-card p-6 shadow-xs sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/60 pb-4">
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-terracotta/15 text-terracotta">
            <svg
              viewBox="0 0 24 24"
              className="size-5 stroke-current fill-none stroke-2 stroke-linecap-round stroke-linejoin-round"
              aria-hidden="true"
            >
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              <polyline points="9 12 11 14 15 10" />
            </svg>
          </div>
          <div>
            <h2 className="font-serif text-lg font-semibold text-teal-navy">
              Tax &amp; Verification {!noGstin && "*"}
            </h2>
            <p className="text-xs text-muted-foreground">
              GSTIN verification and official business tax registration check.
            </p>
          </div>
        </div>

        {!noGstin && showValid && (
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
              isLiveVerified
                ? "bg-teal-navy text-primary-foreground"
                : "border border-teal-navy/30 bg-teal-navy/10 text-teal-navy"
            }`}
          >
            <svg
              viewBox="0 0 24 24"
              className="size-3.5 stroke-current fill-none stroke-[2.5]"
              aria-hidden="true"
            >
              <polyline points="20 6 9 17 4 12" />
            </svg>
            {isLiveVerified ? "Verified with GST records" : "Format verified"}
          </span>
        )}
      </div>

      {/* Home business opt-out toggle */}
      <label
        htmlFor={noGstinId}
        className="mt-4 flex items-start gap-3 rounded-2xl border border-border/80 bg-cream/60 p-3.5 cursor-pointer hover:bg-cream"
      >
        <input
          id={noGstinId}
          type="checkbox"
          checked={noGstin}
          onChange={(e) => {
            onToggleNoGstin(e.target.checked);
            if (e.target.checked) {
              setLookupWarning("");
            }
          }}
          className="mt-0.5 size-4 rounded text-primary focus:ring-primary cursor-pointer"
        />
        <div>
          <span className="text-xs font-semibold text-teal-navy">
            I don&apos;t have a GSTIN
          </span>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Tick this if you operate a small home business, homestay, or independent guide without GST registration.
          </p>
        </div>
      </label>

      {!noGstin && (
        <div className="mt-4 space-y-4">
          {/* Input + live counter */}
          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor={gstInputId}
                className="block text-xs font-semibold uppercase tracking-wider text-teal-navy"
              >
                GST Number (GSTIN) *
              </label>
              <span className="font-mono text-[11px] font-medium text-muted-foreground">
                {cleanGstin.length} / 15 GSTIN
              </span>
            </div>

            <div
              className={`mt-1.5 flex h-12 items-center justify-between gap-3 rounded-2xl border px-4 transition-colors ${
                error || showInvalid
                  ? demoMode
                    ? "border-amber bg-amber/10"
                    : "border-destructive bg-destructive/5"
                  : showValid
                  ? "border-emerald-600 bg-emerald-50/60"
                  : "border-border bg-cream/60 focus-within:border-primary"
              }`}
            >
              <input
                id={gstInputId}
                type="text"
                maxLength={15}
                value={cleanGstin}
                onChange={(e) => {
                  const nextVal = e.target.value
                    .toUpperCase()
                    .replace(/[^0-9A-Z]/g, "")
                    .slice(0, 15);
                  onChangeGstNumber(nextVal);
                  if (nextVal.length < 15) {
                    onChangeGstDetails(undefined);
                    setLookupWarning("");
                  }
                }}
                placeholder="e.g. 29AAACB1534F3Z0"
                className="h-full min-w-0 flex-1 bg-transparent font-mono text-sm uppercase tracking-wider text-foreground outline-none placeholder:text-muted-foreground"
              />

              {isLookingUp ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-navy">
                  <svg
                    viewBox="0 0 24 24"
                    className="size-3.5 stroke-current fill-none stroke-2 animate-spin"
                    aria-hidden="true"
                  >
                    <path d="M21 12a9 9 0 1 1-6.219-8.56" />
                  </svg>
                  Checking…
                </span>
              ) : showValid ? (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-600/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                  <svg
                    viewBox="0 0 24 24"
                    className="size-3 stroke-current fill-none stroke-[2.5]"
                    aria-hidden="true"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                  {isLiveVerified ? "Verified with GST records" : "Format verified"}
                </span>
              ) : null}
            </div>

            {(error || showInvalid) && (
              <p
                role={demoMode ? undefined : "alert"}
                className={`pt-1.5 text-xs font-medium ${
                  demoMode ? "text-teal-navy/85" : "text-destructive"
                }`}
              >
                {showInvalid
                  ? decoded.errorReason
                  : demoMode
                  ? `Required in live mode: ${error}`
                  : error}
              </p>
            )}
          </div>

          {lookupWarning && (
            <div className="rounded-2xl border border-amber/50 bg-amber/15 px-4 py-2.5 text-xs font-medium text-teal-navy">
              {lookupWarning}
            </div>
          )}

          {/* Details Card after valid GSTIN */}
          {showValid && gstDetails && (
            <div className="rounded-2xl border border-emerald-600/30 bg-emerald-50/40 p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-emerald-700/15 pb-3.5">
                <div className="flex items-start gap-3">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-teal-navy text-primary-foreground">
                    <svg
                      viewBox="0 0 24 24"
                      className="size-5 stroke-current fill-none stroke-2"
                      aria-hidden="true"
                    >
                      <path d="M3 21h18" />
                      <path d="M5 21V7l8-4v18" />
                      <path d="M19 21V11l-6-4" />
                    </svg>
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-teal-navy">
                        {gstDetails.legalName || "Not available"}
                      </p>
                      {isTestRecord && (
                        <span className="rounded-full border border-amber/60 bg-amber/20 px-2 py-0.5 text-[10px] font-semibold text-teal-navy">
                          Test record
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Trade Name:{" "}
                      <span className="font-semibold text-foreground">
                        {gstDetails.tradeName || "Not available"}
                      </span>
                    </p>
                  </div>
                </div>

                {gstDetails.status === "Active" ||
                gstDetails.status === "Cancelled" ||
                gstDetails.status === "Suspended" ? (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold uppercase ${
                      gstDetails.status === "Active"
                        ? "bg-emerald-600/15 text-emerald-800"
                        : "bg-terracotta/20 text-terracotta"
                    }`}
                  >
                    {gstDetails.status}
                  </span>
                ) : (
                  <span className="inline-flex items-center rounded-full border border-border bg-card px-3 py-1 text-[11px] font-semibold text-muted-foreground">
                    Status: Not available
                  </span>
                )}
              </div>

              {/* Grid of Decoded + Lookup Tiles */}
              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div className="rounded-xl border border-border/70 bg-card p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    GSTIN Number
                  </p>
                  <p className="mt-1 font-mono text-xs font-bold text-teal-navy">
                    {decoded.gstin}
                  </p>
                </div>

                <div className="rounded-xl border border-border/70 bg-card p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    PAN Number
                  </p>
                  <p className="mt-1 font-mono text-xs font-bold text-teal-navy">
                    {decoded.pan}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    {decoded.panHolderType}
                  </p>
                </div>

                <div className="rounded-xl border border-border/70 bg-card p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    State (Code)
                  </p>
                  <p className="mt-1 text-xs font-bold text-teal-navy">
                    {decoded.stateName} ({decoded.stateCode})
                  </p>
                </div>

                <div className="rounded-xl border border-border/70 bg-card p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Taxpayer Type
                  </p>
                  <p className="mt-1 text-xs font-bold text-teal-navy">
                    {gstDetails.taxpayerType || "Not available"}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    Entity #{decoded.entityNumber}
                  </p>
                </div>

                <div className="rounded-xl border border-border/70 bg-card p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Validity &amp; Reg. Date
                  </p>
                  <p className="mt-1 text-xs font-bold text-emerald-800">
                    {isLiveVerified
                      ? "Verified with GST records"
                      : isTestRecord
                      ? "Test record (checksum valid)"
                      : "Format & checksum verified"}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    Reg: {gstDetails.registrationDate || "Not available"}
                  </p>
                </div>

                <div className="rounded-xl border border-border/70 bg-card p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Registration Status
                  </p>
                  <p
                    className={`mt-1 text-xs font-bold ${
                      gstDetails.status === "Active"
                        ? "text-emerald-800"
                        : gstDetails.status === "Cancelled" ||
                          gstDetails.status === "Suspended"
                        ? "text-terracotta"
                        : "text-muted-foreground"
                    }`}
                  >
                    {gstDetails.status || "Not available"}
                  </p>
                </div>
              </div>

              {/* Full-width Registered Business Address */}
              <div className="mt-2.5 rounded-xl border border-border/70 bg-card p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Registered Business Address
                </p>
                <p className="mt-1 text-xs font-medium text-foreground">
                  {gstDetails.registeredAddress || "Not available"}
                </p>
              </div>

              {/* Soft State Cross-Check Warning */}
              {stateMatches === false && (
                <div
                  role="alert"
                  className="mt-3 flex items-start gap-2 rounded-xl border border-amber/60 bg-amber/20 p-3 text-xs font-medium text-teal-navy"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="size-4 shrink-0 stroke-current fill-none stroke-2"
                    aria-hidden="true"
                  >
                    <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
                    <line x1="12" y1="9" x2="12" y2="13" />
                    <line x1="12" y1="17" x2="12.01" y2="17" />
                  </svg>
                  <span>
                    Notice: GST registration state is{" "}
                    <strong>{decoded.stateName}</strong>, which differs from your shop location state (
                    <strong>{effectiveShopState}</strong>). You can still continue, and our trust review will note this difference.
                  </span>
                </div>
              )}

              {/* Required Owner Confirmation Checkbox */}
              <div className="mt-3 pt-1">
                <label
                  htmlFor={confirmId}
                  className="flex items-start gap-2.5 rounded-xl border border-border/80 bg-card p-3 cursor-pointer"
                >
                  <input
                    id={confirmId}
                    type="checkbox"
                    checked={gstConfirmed}
                    onChange={(e) => onToggleConfirm(e.target.checked)}
                    className="mt-0.5 size-4 rounded text-primary focus:ring-primary cursor-pointer"
                  />
                  <span className="text-xs font-semibold text-teal-navy">
                    Is this your business? Yes, this GSTIN belongs to my store.
                  </span>
                </label>
                {confirmError && (
                  <p
                    role={demoMode ? undefined : "alert"}
                    className={`pt-1.5 text-xs font-medium ${
                      demoMode ? "text-teal-navy/85" : "text-destructive"
                    }`}
                  >
                    {demoMode ? `Required in live mode: ${confirmError}` : confirmError}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
