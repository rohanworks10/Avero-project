export const INDIA_BOUNDS = {
  minLat: 6.5,
  maxLat: 37.6,
  minLng: 68.0,
  maxLng: 97.5,
} as const;

export function isWithinIndiaBounds(lat: number, lng: number): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  return (
    lat >= INDIA_BOUNDS.minLat &&
    lat <= INDIA_BOUNDS.maxLat &&
    lng >= INDIA_BOUNDS.minLng &&
    lng <= INDIA_BOUNDS.maxLng
  );
}

export function formatGoogleMapsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps?q=${encodeURIComponent(
    `${lat},${lng}`
  )}`;
}

export type ReverseGeocodeResult = {
  area: string;
  city: string;
  state: string;
  displayName: string;
};

export async function reverseGeocodeCoords(
  lat: number,
  lng: number
): Promise<ReverseGeocodeResult | null> {
  try {
    const res = await fetch("/api/reverse-geocode", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lat, lng }),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      ok?: boolean;
      area?: string;
      city?: string;
      state?: string;
      displayName?: string;
    };
    if (!json.ok) return null;
    return {
      area: json.area || "",
      city: json.city || "",
      state: json.state || "",
      displayName: json.displayName || "",
    };
  } catch {
    return null;
  }
}
