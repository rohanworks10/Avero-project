import type {
  BusinessCategory,
  BusinessLocation,
  BusinessPriceRange,
  GstDetailsRecord,
} from "@/lib/businessTypes";
import { checkIsDemoMode } from "@/lib/demoMode";
import { decodeGstin } from "@/lib/gst";
import { MAX_SHOP_PHOTOS, MIN_SHOP_PHOTOS } from "@/lib/photoCompression";
import { isValidEmail, isValidPhone } from "@/lib/validators";

export type RegistrationFormValues = {
  name: string;
  category: BusinessCategory;
  priceRange: BusinessPriceRange;
  interestTags: string[];
  operatingHours: string;
  description: string;
  shopBuildingNo: string;
  floor: string;
  area: string;
  city: string;
  state: string;
  landmark: string;
  address: string;
  location?: BusinessLocation;
  ownerName: string;
  contactEmail: string;
  phone: string;
  websiteLink: string;
  gstNumber: string;
  noGstin: boolean;
  gstDetails?: GstDetailsRecord;
  gstConfirmed: boolean;
  photos: string[];
  confirmed: boolean;
};

export function isOptionalHttpUrl(value: string): boolean {
  const trimmed = (value || "").trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Computes field validation messages for a given step.
 * Always computes messages so demo mode can surface soft amber hints,
 * while strict mode uses them to block navigation/submission.
 */
export function getStepValidationMessages(
  step: number,
  form: RegistrationFormValues
): Record<string, string> {
  const nextErrors: Record<string, string> = {};

  if (step === 1) {
    if (!form.name.trim()) {
      nextErrors.name = "Please enter your business name.";
    }
    if (!form.category) {
      nextErrors.category = "Please select a category.";
    }
    if (!form.operatingHours.trim()) {
      nextErrors.operatingHours = "Please enter your operating hours.";
    }
    if (form.interestTags.length < 1) {
      nextErrors.interestTags = "Pick at least 1 interest tag.";
    }
    if (form.description.trim().length > 200) {
      nextErrors.description = "Description cannot exceed 200 characters.";
    }
    if (!form.shopBuildingNo.trim()) {
      nextErrors.shopBuildingNo = "Please enter shop or building number.";
    }
    if (!form.area.trim()) {
      nextErrors.area = "Please enter area or locality.";
    }
    if (!form.city.trim()) {
      nextErrors.city = "Please enter your city or town.";
    }
    if (!form.address.trim()) {
      nextErrors.address = "Please enter your full store address.";
    }
  } else if (step === 2) {
    if (!form.ownerName.trim()) {
      nextErrors.ownerName = "Please enter the owner's full name.";
    }
    if (!form.contactEmail.trim() || !isValidEmail(form.contactEmail)) {
      nextErrors.contactEmail = "Please enter a valid email address.";
    }
    if (!form.phone.trim()) {
      nextErrors.phone = "Please enter your contact phone number.";
    } else if (!isValidPhone(form.phone)) {
      nextErrors.phone = "Please enter a valid 10-digit Indian mobile number.";
    }
    if (form.websiteLink.trim() && !isOptionalHttpUrl(form.websiteLink)) {
      nextErrors.websiteLink =
        "Please enter a valid http:// or https:// website link.";
    }

    if (!form.noGstin) {
      const cleanGst = form.gstNumber.trim().toUpperCase();
      if (!cleanGst) {
        nextErrors.gstNumber =
          "Please enter your 15-digit GSTIN, or tick 'I don't have a GSTIN'.";
      } else {
        const decoded = decodeGstin(cleanGst);
        if (!decoded.isValid) {
          nextErrors.gstNumber =
            decoded.errorReason || "Please enter a valid 15-character GSTIN.";
        } else if (!form.gstConfirmed) {
          nextErrors.gstConfirmed =
            "Please tick 'Is this your business?' to confirm this GSTIN.";
        }
      }
    }
  } else if (step === 3) {
    if (form.photos.length < MIN_SHOP_PHOTOS) {
      nextErrors.photos = `Please upload at least ${MIN_SHOP_PHOTOS} photos of your shop (${form.photos.length} of ${MIN_SHOP_PHOTOS} added).`;
    } else if (form.photos.length > MAX_SHOP_PHOTOS) {
      nextErrors.photos = `Maximum ${MAX_SHOP_PHOTOS} photos allowed.`;
    }
  } else if (step === 4) {
    if (!form.confirmed) {
      nextErrors.confirmed = "Please confirm that your details are correct.";
    }
  }

  return nextErrors;
}

/**
 * Evaluates whether navigation/submission should proceed for the given step.
 * In demo mode (`NEXT_PUBLIC_DEMO_MODE=true`), never blocks navigation or submit.
 */
export function evaluateStepNavigation(
  step: number,
  form: RegistrationFormValues,
  demoMode = checkIsDemoMode()
): {
  canProceed: boolean;
  blockingErrors: Record<string, string>;
  advisoryMessages: Record<string, string>;
} {
  const messages = getStepValidationMessages(step, form);
  if (demoMode) {
    return {
      canProceed: true,
      blockingErrors: {},
      advisoryMessages: messages,
    };
  }

  return {
    canProceed: Object.keys(messages).length === 0,
    blockingErrors: messages,
    advisoryMessages: {},
  };
}
