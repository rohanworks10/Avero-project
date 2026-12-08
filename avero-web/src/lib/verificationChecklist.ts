import type {
  BusinessLocation,
  GstDetailsRecord,
  VerificationSource,
} from "@/lib/businessTypes";
import {
  decodeGstin,
  doesGstStateMatchShop,
  isValidGstFormat,
  resolveShopState,
} from "@/lib/gst";
import { isWithinIndiaBounds } from "@/lib/locationUtils";
import { MIN_SHOP_PHOTOS } from "@/lib/photoCompression";

export type ChecklistTone = "pass" | "warn" | "missing";

export type VerificationChecklistItem = {
  id: string;
  label: string;
  detail: string;
  tone: ChecklistTone;
};

export type VerificationChecklistInput = {
  gstNumber?: string;
  noGstin?: boolean;
  gstDetails?: GstDetailsRecord;
  city?: string;
  place?: string;
  area?: string;
  state?: string;
  location?: BusinessLocation;
  photosCount: number;
  onlineCheckFound?: boolean;
  verificationSource?: VerificationSource;
  mode: "preview" | "submitted";
};

export function buildVerificationChecklist(
  input: VerificationChecklistInput
): VerificationChecklistItem[] {
  const cleanGst = (input.gstNumber || "").trim().toUpperCase();
  const decodedGst = cleanGst ? decodeGstin(cleanGst) : null;
  const shopState = resolveShopState(
    input.state,
    input.city || input.place || input.area
  );

  // 1. GSTIN valid
  let gstItem: VerificationChecklistItem;
  if (input.noGstin && !cleanGst) {
    gstItem = {
      id: "gstin",
      label: "GSTIN verification",
      detail: "Declared small home business (no GSTIN)",
      tone: "warn",
    };
  } else if (!cleanGst) {
    gstItem = {
      id: "gstin",
      label: "GSTIN verification",
      detail: "No GSTIN provided yet",
      tone: "missing",
    };
  } else if (!isValidGstFormat(cleanGst)) {
    gstItem = {
      id: "gstin",
      label: "GSTIN verification",
      detail: decodedGst?.errorReason || "Invalid GSTIN format or checksum",
      tone: "warn",
    };
  } else if (
    input.gstDetails?.status === "Cancelled" ||
    input.gstDetails?.status === "Suspended"
  ) {
    gstItem = {
      id: "gstin",
      label: "GSTIN verification",
      detail: `GST registration status is ${input.gstDetails.status}`,
      tone: "warn",
    };
  } else {
    gstItem = {
      id: "gstin",
      label: "GSTIN verification",
      detail: input.gstDetails?.isTestRecord
        ? "Format verified (provider returned test record)"
        : input.gstDetails?.source === "live"
          ? `Verified with GST records (${input.gstDetails.status})`
          : "Format & Mod-36 checksum verified",
      tone: "pass",
    };
  }

  // 2. GST state matches shop location
  let stateItem: VerificationChecklistItem;
  if (!cleanGst || !decodedGst?.stateName) {
    stateItem = {
      id: "gst-state",
      label: "GST state matches shop location",
      detail: input.noGstin
        ? "Skipped (no GSTIN)"
        : "Provide a valid GSTIN to cross-check state",
      tone: "missing",
    };
  } else if (!shopState) {
    stateItem = {
      id: "gst-state",
      label: "GST state matches shop location",
      detail: `GST is registered in ${decodedGst.stateName}; enter shop city/state to cross-check`,
      tone: "warn",
    };
  } else {
    const matches = doesGstStateMatchShop(decodedGst.stateName, shopState);
    if (matches === true) {
      stateItem = {
        id: "gst-state",
        label: "GST state matches shop location",
        detail: `${decodedGst.stateName} matches shop location (${shopState})`,
        tone: "pass",
      };
    } else {
      stateItem = {
        id: "gst-state",
        label: "GST state matches shop location",
        detail: `GST state (${decodedGst.stateName}) differs from shop state (${shopState})`,
        tone: "warn",
      };
    }
  }

  // 3. GPS captured
  let gpsItem: VerificationChecklistItem;
  if (!input.location) {
    gpsItem = {
      id: "gps",
      label: "Store GPS coordinates",
      detail: "GPS coordinates not captured",
      tone: "missing",
    };
  } else if (!isWithinIndiaBounds(input.location.lat, input.location.lng)) {
    gpsItem = {
      id: "gps",
      label: "Store GPS coordinates",
      detail: "Coordinates captured, outside India bounding box",
      tone: "warn",
    };
  } else {
    gpsItem = {
      id: "gps",
      label: "Store GPS coordinates",
      detail: `Captured (${input.location.lat.toFixed(4)}, ${input.location.lng.toFixed(4)})`,
      tone: "pass",
    };
  }

  // 4. Photos uploaded
  let photosItem: VerificationChecklistItem;
  if (input.photosCount >= MIN_SHOP_PHOTOS) {
    photosItem = {
      id: "photos",
      label: "Shop photos uploaded",
      detail: `${input.photosCount} clear photo${input.photosCount === 1 ? "" : "s"} attached`,
      tone: "pass",
    };
  } else if (input.photosCount > 0) {
    photosItem = {
      id: "photos",
      label: "Shop photos uploaded",
      detail: `${input.photosCount} of ${MIN_SHOP_PHOTOS} minimum photos uploaded`,
      tone: "warn",
    };
  } else {
    photosItem = {
      id: "photos",
      label: "Shop photos uploaded",
      detail: `Upload at least ${MIN_SHOP_PHOTOS} shop photos`,
      tone: "missing",
    };
  }

  // 5. Olostep web-presence check
  let olostepItem: VerificationChecklistItem;
  if (input.mode === "preview") {
    olostepItem = {
      id: "olostep",
      label: "Automatic web-presence check",
      detail: "Runs automatically when you click Submit",
      tone: "warn",
    };
  } else if (input.onlineCheckFound === true) {
    olostepItem = {
      id: "olostep",
      label: "Automatic web-presence check",
      detail: "Business presence found online",
      tone: "pass",
    };
  } else if (input.verificationSource === "service_unavailable") {
    olostepItem = {
      id: "olostep",
      label: "Automatic web-presence check",
      detail: "Check was unavailable — queued for manual review",
      tone: "warn",
    };
  } else if (input.onlineCheckFound === false) {
    olostepItem = {
      id: "olostep",
      label: "Automatic web-presence check",
      detail: "Not confirmed online yet — reviewer will check",
      tone: "warn",
    };
  } else {
    olostepItem = {
      id: "olostep",
      label: "Automatic web-presence check",
      detail: "Not run",
      tone: "missing",
    };
  }

  return [gstItem, stateItem, gpsItem, photosItem, olostepItem];
}
