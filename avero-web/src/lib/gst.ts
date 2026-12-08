const GST_CHARSET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const GST_FORMAT_REGEX =
  /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

/** Complete map of 2-digit GSTIN state and Union Territory codes in India. */
export const INDIAN_GST_STATE_CODES: Record<string, string> = {
  "01": "Jammu and Kashmir",
  "02": "Himachal Pradesh",
  "03": "Punjab",
  "04": "Chandigarh",
  "05": "Uttarakhand",
  "06": "Haryana",
  "07": "Delhi",
  "08": "Rajasthan",
  "09": "Uttar Pradesh",
  "10": "Bihar",
  "11": "Sikkim",
  "12": "Arunachal Pradesh",
  "13": "Nagaland",
  "14": "Manipur",
  "15": "Mizoram",
  "16": "Tripura",
  "17": "Meghalaya",
  "18": "Assam",
  "19": "West Bengal",
  "20": "Jharkhand",
  "21": "Odisha",
  "22": "Chhattisgarh",
  "23": "Madhya Pradesh",
  "24": "Gujarat",
  "25": "Daman and Diu",
  "26": "Dadra and Nagar Haveli",
  "27": "Maharashtra",
  "28": "Andhra Pradesh (Old)",
  "29": "Karnataka",
  "30": "Goa",
  "31": "Lakshadweep",
  "32": "Kerala",
  "33": "Tamil Nadu",
  "34": "Puducherry",
  "35": "Andaman and Nicobar Islands",
  "36": "Telangana",
  "37": "Andhra Pradesh",
  "38": "Ladakh",
  "97": "Other Territory",
  "99": "Centre Jurisdiction",
};

/** 4th character of the embedded 10-char PAN (index 5 of the 15-char GSTIN). */
export const PAN_HOLDER_TYPES: Record<string, string> = {
  C: "Company",
  P: "Individual / Proprietor",
  H: "Hindu Undivided Family (HUF)",
  F: "Partnership Firm",
  A: "Association of Persons (AOP)",
  T: "Trust",
  B: "Body of Individuals (BOI)",
  L: "Local Authority",
  J: "Artificial Juridical Person",
  G: "Government",
};

const CITY_TO_STATE: Record<string, string> = {
  belagavi: "Karnataka",
  belgaum: "Karnataka",
  gokak: "Karnataka",
  hampi: "Karnataka",
  mysuru: "Karnataka",
  mysore: "Karnataka",
  coorg: "Karnataka",
  kodagu: "Karnataka",
  madikeri: "Karnataka",
  gokarna: "Karnataka",
  bengaluru: "Karnataka",
  bangalore: "Karnataka",
  udupi: "Karnataka",
  mangaluru: "Karnataka",
  mangalore: "Karnataka",
  hubballi: "Karnataka",
  dharwad: "Karnataka",
  goa: "Goa",
  panaji: "Goa",
  panjim: "Goa",
  margao: "Goa",
  jaipur: "Rajasthan",
  udaipur: "Rajasthan",
  jodhpur: "Rajasthan",
  munnar: "Kerala",
  kochi: "Kerala",
  alleppey: "Kerala",
  varanasi: "Uttar Pradesh",
  agra: "Uttar Pradesh",
  lucknow: "Uttar Pradesh",
  rishikesh: "Uttarakhand",
  dehradun: "Uttarakhand",
  manali: "Himachal Pradesh",
  shimla: "Himachal Pradesh",
  mumbai: "Maharashtra",
  pune: "Maharashtra",
  kolhapur: "Maharashtra",
  delhi: "Delhi",
  "new delhi": "Delhi",
  hyderabad: "Telangana",
  chennai: "Tamil Nadu",
  kolkata: "West Bengal",
};

export type DecodedGstin = {
  gstin: string;
  isValidFormat: boolean;
  isValidChecksum: boolean;
  isValid: boolean;
  errorReason?: string;
  stateCode: string;
  stateName: string;
  pan: string;
  panHolderTypeCode: string;
  panHolderType: string;
  entityNumber: string;
};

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
 * Decodes and validates a 15-character Indian GSTIN using regex, state code, PAN structure,
 * and Mod-36 checksum verification.
 */
export function decodeGstin(value: string): DecodedGstin {
  const clean = (value || "").trim().toUpperCase();
  const stateCode = clean.slice(0, 2);
  const stateName = INDIAN_GST_STATE_CODES[stateCode] ?? "";
  const pan = clean.slice(2, 12);
  const panHolderTypeCode = clean.slice(5, 6);
  const panHolderType =
    PAN_HOLDER_TYPES[panHolderTypeCode] ?? "Other Entity";
  const entityNumber = clean.slice(12, 13);

  if (clean.length !== 15) {
    return {
      gstin: clean,
      isValidFormat: false,
      isValidChecksum: false,
      isValid: false,
      errorReason: "GSTIN must be exactly 15 characters.",
      stateCode,
      stateName,
      pan,
      panHolderTypeCode,
      panHolderType,
      entityNumber,
    };
  }

  if (!GST_FORMAT_REGEX.test(clean)) {
    return {
      gstin: clean,
      isValidFormat: false,
      isValidChecksum: false,
      isValid: false,
      errorReason:
        "GSTIN format looks invalid (expected 2-digit state code, 10-char PAN, entity digit, 'Z', and check digit).",
      stateCode,
      stateName,
      pan,
      panHolderTypeCode,
      panHolderType,
      entityNumber,
    };
  }

  if (clean.startsWith("00") || !stateName) {
    return {
      gstin: clean,
      isValidFormat: false,
      isValidChecksum: false,
      isValid: false,
      errorReason: `Unknown Indian GST state code "${stateCode}".`,
      stateCode,
      stateName,
      pan,
      panHolderTypeCode,
      panHolderType,
      entityNumber,
    };
  }

  try {
    const expectedCheck = computeGstCheckChar(clean.slice(0, 14));
    const isValidChecksum = clean[14] === expectedCheck;
    return {
      gstin: clean,
      isValidFormat: true,
      isValidChecksum,
      isValid: isValidChecksum,
      errorReason: isValidChecksum
        ? undefined
        : "GSTIN checksum digit does not match. Please double-check the 15 characters.",
      stateCode,
      stateName,
      pan,
      panHolderTypeCode,
      panHolderType,
      entityNumber,
    };
  } catch {
    return {
      gstin: clean,
      isValidFormat: false,
      isValidChecksum: false,
      isValid: false,
      errorReason: "Could not verify the GSTIN checksum.",
      stateCode,
      stateName,
      pan,
      panHolderTypeCode,
      panHolderType,
      entityNumber,
    };
  }
}

/**
 * Validates an Indian GSTIN:
 * - Must be 15 alphanumeric characters matching the statutory structure
 * - Must map to a valid GST state code (cannot be "00")
 * - 15th character must match the Mod-36 checksum character
 */
export function isValidGstFormat(value: string): boolean {
  if (!value || typeof value !== "string") return false;
  return decodeGstin(value).isValid;
}

/**
 * Normalizes an Indian state/UT name for comparison.
 */
export function normalizeIndianStateName(
  rawState?: string | null
): string | null {
  if (!rawState) return null;
  const clean = rawState
    .trim()
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/\(old\)/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return null;

  if (clean === "pondicherry") return "puducherry";
  if (clean === "orissa") return "odisha";
  if (clean.includes("daman") || clean.includes("dadra")) {
    return "dadra and nagar haveli and daman and diu";
  }
  return clean;
}

/**
 * Infers the Indian state from an explicit state or known city/place name.
 */
export function resolveShopState(
  explicitState?: string,
  cityOrPlace?: string
): string | null {
  if (explicitState && explicitState.trim()) {
    return explicitState.trim();
  }
  const cleanCity = (cityOrPlace || "").split(",")[0].trim().toLowerCase();
  if (!cleanCity) return null;
  return CITY_TO_STATE[cleanCity] ?? null;
}

/**
 * Compares the GST registration state with the shop's detected/entered state.
 * Returns null when either state is unknown so callers only flag real mismatches.
 */
export function doesGstStateMatchShop(
  gstState?: string | null,
  shopState?: string | null
): boolean | null {
  const normGst = normalizeIndianStateName(gstState);
  const normShop = normalizeIndianStateName(shopState);
  if (!normGst || !normShop) return null;
  return normGst === normShop;
}
