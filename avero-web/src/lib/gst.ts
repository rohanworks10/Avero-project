const GST_CHARSET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const GST_FORMAT_REGEX =
  /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

/**
 * Computes the 15th Base-36 / Mod-36 checksum character for the first 14 characters of an Indian GSTIN.
 */
export function computeGstCheckChar(gst14: string): string {
  const upper = gst14.toUpperCase();
  if (upper.length !== 14) {
    throw new Error("GST prefix must be exactly 14 characters.");
  }

  let factor = 1;
  let totalSum = 0;

  for (const ch of upper) {
    const code = GST_CHARSET.indexOf(ch);
    if (code < 0) {
      throw new Error(`Invalid character '${ch}' in GSTIN.`);
    }
    const product = code * factor;
    const quotient = Math.floor(product / 36);
    const remainder = product % 36;
    totalSum += quotient + remainder;
    factor = factor === 1 ? 2 : 1;
  }

  const mod = totalSum % 36;
  const checkIndex = (36 - mod) % 36;
  return GST_CHARSET[checkIndex];
}

/**
 * Validates an Indian GSTIN:
 * - Must be 15 alphanumeric characters matching the statutory structure
 * - State code cannot be "00"
 * - 15th character must match the Mod-36 checksum character
 */
export function isValidGstFormat(value: string): boolean {
  if (!value || typeof value !== "string") return false;
  const clean = value.trim().toUpperCase();
  if (clean.length !== 15) return false;
  if (!GST_FORMAT_REGEX.test(clean)) return false;
  if (clean.startsWith("00")) return false;

  try {
    const expectedCheck = computeGstCheckChar(clean.slice(0, 14));
    return clean[14] === expectedCheck;
  } catch {
    return false;
  }
}
