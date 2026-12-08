import { NextResponse } from "next/server";

const NOMINATIM_TIMEOUT_MS = 6_000;

export async function POST(request: Request) {
  let lat = Number.NaN;
  let lng = Number.NaN;

  try {
    const body = (await request.json()) as { lat?: unknown; lng?: unknown };
    lat = typeof body?.lat === "number" ? body.lat : Number(body?.lat);
    lng = typeof body?.lng === "number" ? body.lng : Number(body?.lng);
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), NOMINATIM_TIMEOUT_MS);

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      String(lat)
    )}&lon=${encodeURIComponent(String(lng))}&addressdetails=1`;

    const res = await fetch(url, {
      headers: {
        "User-Agent": "AveroTourismPortal/1.0 (https://avero.local; support@avero.local)",
        "Accept-Language": "en",
      },
      signal: controller.signal,
    });

    if (!res.ok) {
      return NextResponse.json({ ok: false });
    }

    const data = (await res.json()) as {
      display_name?: string;
      address?: Record<string, string | undefined>;
    };
    const addr = data.address ?? {};

    const area =
      addr.suburb ||
      addr.neighbourhood ||
      addr.quarter ||
      addr.residential ||
      addr.road ||
      "";
    const city =
      addr.city ||
      addr.town ||
      addr.village ||
      addr.municipality ||
      addr.county ||
      addr.state_district ||
      "";
    const state = addr.state || "";

    return NextResponse.json({
      ok: true,
      area,
      city,
      state,
      displayName: data.display_name || "",
    });
  } catch {
    return NextResponse.json({ ok: false });
  } finally {
    clearTimeout(timer);
  }
}
