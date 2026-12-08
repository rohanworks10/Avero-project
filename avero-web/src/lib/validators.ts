/**
 * Validation utilities for business registration and verification.
 */

/**
 * Validates a standard email address.
 */
export function isValidEmail(value: string): boolean {
  if (!value || typeof value !== "string") return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

/**
 * Validates an FSSAI Food Safety license number.
 * Must be exactly 14 numeric digits.
 */
export function isValidFssai(value: string): boolean {
  if (!value || typeof value !== "string") return false;
  return /^\d{14}$/.test(value.trim());
}

/**
 * Validates an Indian Goods and Services Tax Identification Number (GSTIN).
 * Must match standard 15-character statutory format:
 * 2 state digits, 5 PAN letters, 4 PAN digits, 1 PAN letter, 1 entity code, 'Z', 1 checksum.
 */
export function isValidGstin(value: string): boolean {
  if (!value || typeof value !== "string") return false;
  const pattern = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
  return pattern.test(value.trim().toUpperCase());
}

/**
 * Validates a 10-digit Indian mobile number (optionally with +91 or 0 prefix).
 * Standard Indian mobile numbers start with 6, 7, 8, or 9.
 */
export function isValidPhone(value: string): boolean {
  if (!value || typeof value !== "string") return false;
  const digits = value
    .trim()
    .replace(/[\s\-\(\)]/g, "")
    .replace(/^(\+91|91|0)/, "");
  return /^[6-9]\d{9}$/.test(digits);
}

/**
 * Validates a business social or map URL.
 * Must be a valid HTTP or HTTPS URL containing instagram.com, facebook.com,
 * google.com/maps, or maps.app.goo.gl.
 */
export function isValidSocialLink(value: string): boolean {
  if (!value || typeof value !== "string") return false;
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    const pathname = parsed.pathname.toLowerCase();

    const isInstagram = host === "instagram.com" || host.endsWith(".instagram.com");
    const isFacebook = host === "facebook.com" || host.endsWith(".facebook.com");
    const isGoogleMaps =
      (host === "google.com" || host.endsWith(".google.com")) &&
      (pathname.includes("/maps") || parsed.search.toLowerCase().includes("cid="));
    const isShortMaps =
      host === "maps.app.goo.gl" || host.endsWith(".maps.app.goo.gl");

    return isInstagram || isFacebook || isGoogleMaps || isShortMaps;
  } catch {
    return false;
  }
}
