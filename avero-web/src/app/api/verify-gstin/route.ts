import { NextResponse } from "next/server";
import { decodeGstin } from "@/lib/gst";
import type { GstinRegistrationStatus } from "@/lib/businessTypes";

const GST_PROVIDER_TIMEOUT_MS = 8_000;

export type GstLookupErrorType =
  | "invalid_key"
  | "out_of_credits"
  | "not_found"
  | "network_error"
  | "not_configured"
  | "provider_error";

function cleanString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : null;
}

function normalizeStatus(value: unknown): GstinRegistrationStatus {
  const clean = cleanString(value);
  if (!clean) return "Not available";
  const lower = clean.toLowerCase();
  if (lower.includes("cancel")) return "Cancelled";
  if (lower.includes("suspend")) return "Suspended";
  if (lower.includes("active")) return "Active";
  return "Not available";
}

function classifyProviderError(
  httpStatus: number,
  rawError: string
): { errorType: GstLookupErrorType; plainMessage: string } {
  const lower = rawError.toLowerCase();

  if (
    httpStatus === 401 ||
    httpStatus === 403 ||
    lower.includes("api key") ||
    lower.includes("unauthorized") ||
    lower.includes("forbidden")
  ) {
    return {
      errorType: "invalid_key",
      plainMessage: rawError || "Invalid or missing GST API key.",
    };
  }

  if (
    httpStatus === 402 ||
    httpStatus === 429 ||
    lower.includes("credit") ||
    lower.includes("quota") ||
    lower.includes("balance") ||
    lower.includes("limit")
  ) {
    return {
      errorType: "out_of_credits",
      plainMessage: rawError || "Out of GST verification credits.",
    };
  }

  if (
    httpStatus === 404 ||
    lower.includes("not found") ||
    lower.includes("does not exist") ||
    lower.includes("no record") ||
    lower.includes("invalid gstin")
  ) {
    return {
      errorType: "not_found",
      plainMessage: rawError || "GSTIN not found in GST records.",
    };
  }

  return {
    errorType: "provider_error",
    plainMessage: rawError || "GST verification provider returned an error.",
  };
}

function formatRegisteredAddress(payload: Record<string, unknown>): string {
  const address = cleanString(payload.address);
  const city = cleanString(payload.city);
  const pincode = cleanString(payload.pincode);

  if (address) {
    const parts = [address];
    if (city && !address.toLowerCase().includes(city.toLowerCase())) {
      parts.push(city);
    }
    if (pincode && !address.includes(pincode)) {
      parts.push(pincode);
    }
    return parts.join(", ");
  }

  const fallbackParts = [city, pincode].filter((p): p is string => Boolean(p));
  return fallbackParts.length > 0 ? fallbackParts.join(", ") : "Not available";
}

export async function POST(request: Request) {
  let rawGstin = "";
  try {
    const body = (await request.json()) as { gstin?: unknown };
    rawGstin =
      typeof body?.gstin === "string" ? body.gstin.trim().toUpperCase() : "";
  } catch {
    return NextResponse.json(
      { ok: false, errorType: "provider_error", error: "Invalid request payload." },
      { status: 400 }
    );
  }

  const decoded = decodeGstin(rawGstin);
  if (!decoded.isValid) {
    return NextResponse.json(
      {
        ok: false,
        errorType: "provider_error",
        error: decoded.errorReason || "Invalid GSTIN.",
      },
      { status: 400 }
    );
  }

  const apiKey = process.env.GST_API_KEY?.trim();
  const apiUrl = process.env.GST_API_URL?.trim();

  if (!apiKey || !apiUrl) {
    return NextResponse.json(
      {
        ok: false,
        errorType: "not_configured",
        error: "Live GST lookup is not configured (missing GST_API_KEY or GST_API_URL).",
      },
      { status: 200 }
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GST_PROVIDER_TIMEOUT_MS);

  try {
    const baseUrl = apiUrl.replace(/\/+$/, "");
    const targetUrl = `${baseUrl}/${encodeURIComponent(decoded.gstin)}`;

    const res = await fetch(targetUrl, {
      method: "GET",
      headers: {
        "x-api-key": apiKey,
        Accept: "application/json",
      },
      signal: controller.signal,
    });

    let json: Record<string, unknown> | null = null;
    try {
      json = (await res.json()) as Record<string, unknown>;
    } catch {
      json = null;
    }

    const rawProviderError =
      cleanString(json?.error) ??
      cleanString(json?.message) ??
      "";

    // Never retry in a loop on errors, and check success flag even on HTTP 200.
    if (!res.ok || !json || json.success !== true) {
      const effectiveError =
        rawProviderError ||
        (!res.ok ? `HTTP ${res.status} error from GST provider.` : "GSTIN record not found.");
      const classified = classifyProviderError(res.status, effectiveError);
      return NextResponse.json(
        {
          ok: false,
          errorType: classified.errorType,
          error: classified.plainMessage,
          fix: cleanString(json?.fix) ?? undefined,
        },
        { status: res.ok ? 422 : 502 }
      );
    }

    const payload =
      (json.data as Record<string, unknown> | undefined) ?? {};

    return NextResponse.json({
      ok: true,
      data: {
        legalName: cleanString(payload.legal_name) ?? "Not available",
        tradeName: cleanString(payload.trade_name) ?? "Not available",
        status: normalizeStatus(payload.status),
        taxpayerType:
          cleanString(payload.taxpayer_type) ??
          cleanString(payload.business_constitution) ??
          "Not available",
        registeredAddress: formatRegisteredAddress(payload),
        registrationDate:
          cleanString(payload.registration_date) ?? "Not available",
        isTestRecord: Boolean(json.test === true),
        source: "live" as const,
      },
    });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        errorType: "network_error",
        error: "Network error or timeout while reaching the GST verification service.",
      },
      { status: 504 }
    );
  } finally {
    clearTimeout(timer);
  }
}
