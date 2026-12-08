"use client";

import { useId, useState } from "react";
import type { BusinessLocation } from "@/lib/businessTypes";
import {
  formatGoogleMapsUrl,
  isWithinIndiaBounds,
  reverseGeocodeCoords,
  type ReverseGeocodeResult,
} from "@/lib/locationUtils";
import { DESTINATIONS } from "@/lib/places-data";

const AREA_SUGGESTIONS = [
  "Fort Area, Belagavi",
  "Khade Bazar, Belagavi",
  "Camp, Belagavi",
  "Tilakwadi, Belagavi",
  "Khasbag, Belagavi",
  "Panaji",
  "Hampi",
  "Mysuru",
];

type LocationCardProps = {
  shopBuildingNo: string;
  floor: string;
  area: string;
  city: string;
  state: string;
  landmark: string;
  address: string;
  location?: BusinessLocation;
  errors: Record<string, string>;
  demoMode?: boolean;
  onChangeField: (
    field:
      | "shopBuildingNo"
      | "floor"
      | "area"
      | "city"
      | "state"
      | "landmark"
      | "address",
    value: string
  ) => void;
  onChangeLocation: (loc: BusinessLocation | undefined) => void;
};

export function LocationCard({
  shopBuildingNo,
  floor,
  area,
  city,
  state,
  landmark,
  address,
  location,
  errors,
  demoMode = false,
  onChangeField,
  onChangeLocation,
}: LocationCardProps) {
  const shopId = useId();
  const floorId = useId();
  const areaId = useId();
  const cityId = useId();
  const stateId = useId();
  const landmarkId = useId();
  const addressId = useId();
  const latId = useId();
  const lngId = useId();

  const [isLocating, setIsLocating] = useState(false);
  const [geoError, setGeoError] = useState("");
  const [detectedPlace, setDetectedPlace] =
    useState<ReverseGeocodeResult | null>(null);
  const [latDraft, setLatDraft] = useState(() =>
    location ? String(location.lat) : ""
  );
  const [lngDraft, setLngDraft] = useState(() =>
    location ? String(location.lng) : ""
  );

  // Keep draft inputs synced if parent resets/prefills location
  const displayLat = location ? String(location.lat) : latDraft;
  const displayLng = location ? String(location.lng) : lngDraft;

  const parsedLat = Number(displayLat);
  const parsedLng = Number(displayLng);
  const hasValidNumbers =
    displayLat.trim() !== "" &&
    displayLng.trim() !== "" &&
    Number.isFinite(parsedLat) &&
    Number.isFinite(parsedLng);

  const outsideIndia =
    hasValidNumbers && !isWithinIndiaBounds(parsedLat, parsedLng);

  function handleManualCoordChange(which: "lat" | "lng", raw: string) {
    const nextLatStr = which === "lat" ? raw : displayLat;
    const nextLngStr = which === "lng" ? raw : displayLng;
    if (which === "lat") setLatDraft(raw);
    else setLngDraft(raw);

    const nLat = Number(nextLatStr);
    const nLng = Number(nextLngStr);
    if (
      nextLatStr.trim() !== "" &&
      nextLngStr.trim() !== "" &&
      Number.isFinite(nLat) &&
      Number.isFinite(nLng) &&
      nLat >= -90 &&
      nLat <= 90 &&
      nLng >= -180 &&
      nLng <= 180
    ) {
      onChangeLocation({
        lat: Number(nLat.toFixed(6)),
        lng: Number(nLng.toFixed(6)),
        accuracy: location?.accuracy,
        capturedAt: new Date().toISOString(),
      });
    } else if (nextLatStr.trim() === "" && nextLngStr.trim() === "") {
      onChangeLocation(undefined);
    }
  }

  function handleGetLocation() {
    setGeoError("");
    setDetectedPlace(null);

    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoError(
        "Location access is not supported on this browser. Please type your coordinates manually below."
      );
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = Number(position.coords.latitude.toFixed(6));
        const lng = Number(position.coords.longitude.toFixed(6));
        const accuracy = Math.round(position.coords.accuracy);

        setLatDraft(String(lat));
        setLngDraft(String(lng));
        onChangeLocation({
          lat,
          lng,
          accuracy,
          capturedAt: new Date().toISOString(),
        });
        setIsLocating(false);

        // Silently attempt reverse geocode; skip gracefully on failure
        void reverseGeocodeCoords(lat, lng).then((res) => {
          if (res && (res.area || res.city || res.state)) {
            setDetectedPlace(res);
          }
        });
      },
      (err) => {
        setIsLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGeoError(
            "Location permission was denied. Enable browser location or enter latitude and longitude manually below."
          );
        } else if (err.code === err.TIMEOUT) {
          setGeoError(
            "Location request timed out (10s). Try again near a window or enter coordinates manually."
          );
        } else {
          setGeoError(
            "Could not detect your current GPS position right now. Enter latitude and longitude manually below."
          );
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10_000,
        maximumAge: 0,
      }
    );
  }

  function handleApplyDetectedPlace() {
    if (!detectedPlace) return;
    if (detectedPlace.area) {
      onChangeField("area", detectedPlace.area);
    }
    if (detectedPlace.city) {
      onChangeField("city", detectedPlace.city);
    }
    if (detectedPlace.state) {
      onChangeField("state", detectedPlace.state);
    }
    setDetectedPlace(null);
  }

  return (
    <section className="rounded-3xl border border-border/80 bg-card p-6 shadow-xs sm:p-7">
      <div className="flex items-start gap-3 border-b border-border/60 pb-4">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-teal-navy/10 text-teal-navy">
          <svg
            viewBox="0 0 24 24"
            className="size-5 stroke-current fill-none stroke-2 stroke-linecap-round stroke-linejoin-round"
            aria-hidden="true"
          >
            <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
            <circle cx="12" cy="10" r="3" />
          </svg>
        </div>
        <div>
          <h2 className="font-serif text-lg font-semibold text-teal-navy">
            Address &amp; Location
          </h2>
          <p className="text-xs text-muted-foreground">
            Provide physical shop address details and GPS coordinates for map verification.
          </p>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
        {/* Shop / Building No */}
        <div>
          <label
            htmlFor={shopId}
            className="block text-xs font-semibold uppercase tracking-wider text-teal-navy"
          >
            Shop / Building No. *
          </label>
          <input
            id={shopId}
            type="text"
            value={shopBuildingNo}
            onChange={(e) => onChangeField("shopBuildingNo", e.target.value)}
            placeholder="e.g. 142 / B-4"
            className={`mt-1.5 h-11 w-full rounded-2xl border bg-cream/60 px-4 text-sm text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-ring/20 ${
              errors.shopBuildingNo
                ? demoMode
                  ? "border-amber"
                  : "border-destructive"
                : "border-border"
            }`}
          />
          {errors.shopBuildingNo && (
            <p
              role={demoMode ? undefined : "alert"}
              className={`pt-1 text-xs ${
                demoMode ? "font-medium text-teal-navy/85" : "text-destructive"
              }`}
            >
              {demoMode ? `Required in live mode: ${errors.shopBuildingNo}` : errors.shopBuildingNo}
            </p>
          )}
        </div>

        {/* Floor (optional) */}
        <div>
          <label
            htmlFor={floorId}
            className="block text-xs font-semibold uppercase tracking-wider text-teal-navy"
          >
            Floor{" "}
            <span className="ml-1 text-[10px] font-medium normal-case tracking-normal text-muted-foreground">
              (optional)
            </span>
          </label>
          <input
            id={floorId}
            type="text"
            value={floor}
            onChange={(e) => onChangeField("floor", e.target.value)}
            placeholder="e.g. Ground Floor"
            className="mt-1.5 h-11 w-full rounded-2xl border border-border bg-cream/60 px-4 text-sm text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-ring/20"
          />
        </div>

        {/* Area / Locality */}
        <div>
          <label
            htmlFor={areaId}
            className="block text-xs font-semibold uppercase tracking-wider text-teal-navy"
          >
            Area / Locality *
          </label>
          <input
            id={areaId}
            list="avero-area-suggestions"
            type="text"
            value={area}
            onChange={(e) => onChangeField("area", e.target.value)}
            placeholder="e.g. Khade Bazar"
            className={`mt-1.5 h-11 w-full rounded-2xl border bg-cream/60 px-4 text-sm text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-ring/20 ${
              errors.area
                ? demoMode
                  ? "border-amber"
                  : "border-destructive"
                : "border-border"
            }`}
          />
          <datalist id="avero-area-suggestions">
            {AREA_SUGGESTIONS.map((item) => (
              <option key={item} value={item} />
            ))}
          </datalist>
          {errors.area && (
            <p
              role={demoMode ? undefined : "alert"}
              className={`pt-1 text-xs ${
                demoMode ? "font-medium text-teal-navy/85" : "text-destructive"
              }`}
            >
              {demoMode ? `Required in live mode: ${errors.area}` : errors.area}
            </p>
          )}
        </div>

        {/* City */}
        <div>
          <label
            htmlFor={cityId}
            className="block text-xs font-semibold uppercase tracking-wider text-teal-navy"
          >
            City / Town *
          </label>
          <input
            id={cityId}
            list="avero-city-suggestions"
            type="text"
            value={city}
            onChange={(e) => onChangeField("city", e.target.value)}
            placeholder="e.g. Belagavi"
            className={`mt-1.5 h-11 w-full rounded-2xl border bg-cream/60 px-4 text-sm text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-ring/20 ${
              errors.city
                ? demoMode
                  ? "border-amber"
                  : "border-destructive"
                : "border-border"
            }`}
          />
          <datalist id="avero-city-suggestions">
            {DESTINATIONS.map((dest) => (
              <option key={dest} value={dest} />
            ))}
          </datalist>
          {errors.city && (
            <p
              role={demoMode ? undefined : "alert"}
              className={`pt-1 text-xs ${
                demoMode ? "font-medium text-teal-navy/85" : "text-destructive"
              }`}
            >
              {demoMode ? `Required in live mode: ${errors.city}` : errors.city}
            </p>
          )}
        </div>

        {/* State */}
        <div>
          <label
            htmlFor={stateId}
            className="block text-xs font-semibold uppercase tracking-wider text-teal-navy"
          >
            State{" "}
            <span className="ml-1 text-[10px] font-medium normal-case tracking-normal text-muted-foreground">
              (for GST cross-check)
            </span>
          </label>
          <input
            id={stateId}
            type="text"
            value={state}
            onChange={(e) => onChangeField("state", e.target.value)}
            placeholder="e.g. Karnataka"
            className="mt-1.5 h-11 w-full rounded-2xl border border-border bg-cream/60 px-4 text-sm text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-ring/20"
          />
        </div>

        {/* Nearby Landmark (optional) */}
        <div>
          <label
            htmlFor={landmarkId}
            className="block text-xs font-semibold uppercase tracking-wider text-teal-navy"
          >
            Nearby Landmark{" "}
            <span className="ml-1 text-[10px] font-medium normal-case tracking-normal text-muted-foreground">
              (optional)
            </span>
          </label>
          <input
            id={landmarkId}
            type="text"
            value={landmark}
            onChange={(e) => onChangeField("landmark", e.target.value)}
            placeholder="e.g. Near Market Circle"
            className="mt-1.5 h-11 w-full rounded-2xl border border-border bg-cream/60 px-4 text-sm text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-ring/20"
          />
        </div>

        {/* Full Address */}
        <div className="sm:col-span-2">
          <label
            htmlFor={addressId}
            className="block text-xs font-semibold uppercase tracking-wider text-teal-navy"
          >
            Full Store Address *
          </label>
          <textarea
            id={addressId}
            rows={2}
            value={address}
            onChange={(e) => onChangeField("address", e.target.value)}
            placeholder="Complete street address, pincode"
            className={`mt-1.5 w-full resize-none rounded-2xl border bg-cream/60 p-3.5 text-sm text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-ring/20 ${
              errors.address
                ? demoMode
                  ? "border-amber"
                  : "border-destructive"
                : "border-border"
            }`}
          />
          {errors.address && (
            <p
              role={demoMode ? undefined : "alert"}
              className={`pt-1 text-xs ${
                demoMode ? "font-medium text-teal-navy/85" : "text-destructive"
              }`}
            >
              {demoMode ? `Required in live mode: ${errors.address}` : errors.address}
            </p>
          )}
        </div>
      </div>

      {/* GPS Location Sub-card */}
      <div className="mt-5 rounded-2xl border border-teal-navy/15 bg-cream/60 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-teal-navy">
              GPS Store Coordinates
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Capture high-accuracy GPS while at your shop, or enter coordinates manually.
            </p>
          </div>
          <button
            type="button"
            disabled={isLocating}
            onClick={handleGetLocation}
            className="inline-flex min-h-10 items-center gap-2 rounded-full border border-teal-navy/25 bg-card px-4 py-2 text-xs font-semibold text-teal-navy shadow-2xs transition-colors hover:bg-teal-navy hover:text-primary-foreground disabled:opacity-60 cursor-pointer"
          >
            {isLocating ? (
              <svg
                viewBox="0 0 24 24"
                className="size-4 stroke-current fill-none stroke-2 animate-spin"
                aria-hidden="true"
              >
                <path d="M21 12a9 9 0 1 1-6.219-8.56" />
              </svg>
            ) : (
              <svg
                viewBox="0 0 24 24"
                className="size-4 stroke-current fill-none stroke-2"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="3" />
                <path d="M12 2v3m0 14v3M2 12h3m14 0h3" />
                <circle cx="12" cy="12" r="7" />
              </svg>
            )}
            <span>{isLocating ? "Getting Location…" : "Get Location"}</span>
          </button>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor={latId}
              className="block text-[11px] font-medium text-muted-foreground"
            >
              Latitude
            </label>
            <input
              id={latId}
              type="text"
              inputMode="decimal"
              value={displayLat}
              onChange={(e) => handleManualCoordChange("lat", e.target.value)}
              placeholder="e.g. 15.849695"
              className="mt-1 h-10 w-full rounded-xl border border-border bg-card px-3 font-mono text-xs text-foreground outline-none focus:border-primary"
            />
          </div>
          <div>
            <label
              htmlFor={lngId}
              className="block text-[11px] font-medium text-muted-foreground"
            >
              Longitude
            </label>
            <input
              id={lngId}
              type="text"
              inputMode="decimal"
              value={displayLng}
              onChange={(e) => handleManualCoordChange("lng", e.target.value)}
              placeholder="e.g. 74.497674"
              className="mt-1 h-10 w-full rounded-xl border border-border bg-card px-3 font-mono text-xs text-foreground outline-none focus:border-primary"
            />
          </div>
        </div>

        {hasValidNumbers && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              {typeof location?.accuracy === "number" && (
                <span className="rounded-full bg-teal-navy/10 px-2.5 py-0.5 text-[11px] font-medium text-teal-navy">
                  Accuracy: ±{location.accuracy} m
                </span>
              )}
              {!outsideIndia && (
                <span className="rounded-full bg-teal-navy/10 px-2.5 py-0.5 text-[11px] font-semibold text-teal-navy">
                  Coordinates within India
                </span>
              )}
            </div>
            <a
              href={formatGoogleMapsUrl(parsedLat, parsedLng)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary underline underline-offset-2"
            >
              <span>Open in Maps</span>
              <svg
                viewBox="0 0 24 24"
                className="size-3.5 stroke-current fill-none stroke-2"
                aria-hidden="true"
              >
                <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                <polyline points="15 3 21 3 21 9" />
                <line x1="10" y1="14" x2="21" y2="3" />
              </svg>
            </a>
          </div>
        )}

        {outsideIndia && (
          <p
            role="alert"
            className="mt-2.5 rounded-xl border border-amber/60 bg-amber/15 px-3 py-2 text-xs font-medium text-teal-navy"
          >
            These coordinates fall outside India&apos;s expected range. Please double-check latitude and longitude.
          </p>
        )}

        {geoError && (
          <p
            role="alert"
            className="mt-2.5 rounded-xl border border-terracotta/40 bg-terracotta/10 px-3 py-2 text-xs font-medium text-teal-navy"
          >
            {geoError}
          </p>
        )}

        {detectedPlace && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal-navy/20 bg-card px-3.5 py-2.5 text-xs">
            <p className="text-teal-navy">
              Detected near{" "}
              <span className="font-semibold">
                {[detectedPlace.area, detectedPlace.city, detectedPlace.state]
                  .filter(Boolean)
                  .join(", ")}
              </span>
            </p>
            <button
              type="button"
              onClick={handleApplyDetectedPlace}
              className="rounded-full bg-teal-navy px-3 py-1 text-[11px] font-semibold text-primary-foreground transition-opacity hover:opacity-90 cursor-pointer"
            >
              Use detected area/city
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
