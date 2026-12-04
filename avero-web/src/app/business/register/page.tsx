"use client";

import {
  Suspense,
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/providers/AuthProvider";
import { useBusiness, type BusinessSubmissionInput } from "@/providers/BusinessProvider";
import {
  type BusinessCategory,
  type BusinessPriceRange,
  CATEGORY_REQUIREMENTS,
} from "@/lib/businessTypes";
import {
  isValidFssai,
  isValidPhone,
} from "@/lib/validators";
import { isValidGstFormat } from "@/lib/gst";
import { runBusinessVerificationCheck } from "@/lib/verifyBusinessClient";
import { interests } from "@/data/interests";
import { DESTINATIONS } from "@/lib/places-data";

function isOptionalHttpUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

const DRAFT_STORAGE_KEY = "avero_business_draft";

const AREA_SUGGESTIONS = [
  "Fort Area, Belagavi",
  "Khade Bazar, Belagavi",
  "Camp, Belagavi",
  "Tilakwadi, Belagavi",
  "Khasbag, Belagavi",
  "Belagavi",
  "Goa",
  "Hampi",
  "Mysuru",
  "Coorg",
  "Gokarna",
  "Jaipur",
  "Udaipur",
  "Munnar",
  "Varanasi",
  "Rishikesh",
  "Manali",
];

type FormState = {
  // Step 1: Basic details
  name: string;
  ownerName: string;
  phone: string;
  category: BusinessCategory;
  // Step 2: Location and offering
  area: string;
  place: string;
  address: string;
  priceRange: BusinessPriceRange;
  interestTags: string[];
  description: string;
  // Step 3: Verification details
  licenseType: string;
  licenseNumber: string;
  gstNumber: string;
  licenseDocName: string;
  licenseDocDataUrl: string;
  socialLink: string;
  // Step 4: Review and submit
  confirmed: boolean;
};

const DEFAULT_FORM: FormState = {
  name: "",
  ownerName: "",
  phone: "",
  category: "restaurant",
  area: "",
  place: "",
  address: "",
  priceRange: "mid",
  interestTags: [],
  description: "",
  licenseType: "FSSAI",
  licenseNumber: "",
  gstNumber: "",
  licenseDocName: "",
  licenseDocDataUrl: "",
  socialLink: "",
  confirmed: false,
};

function clearDraft() {
  try {
    sessionStorage.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    // Session storage can be unavailable in private mode or during SSR.
  }
}

function BusinessRegisterContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isEditMode = searchParams.get("edit") === "true";

  const { user, isLoading: authLoading } = useAuth();
  const {
    getBusinessByOwner,
    submitBusiness,
    resubmitBusiness,
    isLoading: businessLoading,
  } = useBusiness();

  const [currentStep, setCurrentStep] = useState<number>(1);
  const [form, setForm] = useState<FormState>(DEFAULT_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [fileError, setFileError] = useState<string>("");
  const [submitError, setSubmitError] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const formIdentity = useRef<{ user: typeof user; isEditMode: boolean } | null>(
    null
  );

  // Form field IDs for accessibility
  const businessNameId = useId();
  const ownerNameId = useId();
  const phoneId = useId();
  const areaId = useId();
  const placeId = useId();
  const addressId = useId();
  const descriptionId = useId();
  const licenseTypeId = useId();
  const licenseNumberId = useId();
  const gstNumberId = useId();
  const socialLinkId = useId();
  const licenseFileId = useId();
  const confirmedCheckboxId = useId();

  const isLoading = authLoading || businessLoading;

  // Protect route
  useEffect(() => {
    if (isLoading) return;
    if (!user || user.role !== "business") {
      router.replace("/login");
      return;
    }
    const existing = getBusinessByOwner(user.email);
    if (!isEditMode && existing) {
      router.replace("/business");
      return;
    }
    if (isEditMode) {
      // Edit mode is ONLY allowed if listing exists and status is 'rejected'
      if (!existing || existing.status !== "rejected") {
        router.replace("/business");
      }
    }
  }, [user, isLoading, isEditMode, getBusinessByOwner, router]);

  // Only rejected listings are prefilled; new registrations always start empty.
  useEffect(() => {
    if (isLoading) return;
    if (!user || user.role !== "business") {
      formIdentity.current = null;
      return;
    }

    if (
      formIdentity.current?.user === user &&
      formIdentity.current.isEditMode === isEditMode
    ) {
      return;
    }

    const nextIdentity = { user, isEditMode };
    formIdentity.current = nextIdentity;
    queueMicrotask(() => {
      if (formIdentity.current !== nextIdentity) return;
      setCurrentStep(1);
      setErrors({});
      setFileError("");
      setSubmitError("");
      setIsSubmitting(false);

      if (isEditMode) {
        const existing = getBusinessByOwner(user.email);
        if (existing && existing.status === "rejected") {
          setForm({
            name: existing.name,
            ownerName: existing.ownerName,
            phone: existing.phone,
            category: existing.category,
            area: existing.area,
            place: existing.place || "",
            address: existing.address,
            priceRange: existing.priceRange,
            interestTags: existing.interestTags,
            description: existing.description,
            licenseType: existing.licenseType,
            licenseNumber: existing.licenseNumber,
            gstNumber: existing.gstNumber || "",
            licenseDocName: existing.licenseDocName || "",
            licenseDocDataUrl: existing.licenseDocDataUrl || "",
            socialLink: existing.websiteLink || existing.socialLink || "",
            confirmed: false,
          });
        } else {
          setForm(DEFAULT_FORM);
        }
      } else {
        setForm(DEFAULT_FORM);
      }
    });
  }, [isEditMode, user, isLoading, getBusinessByOwner]);

  function updateForm<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => {
      return { ...prev, [key]: value };
    });
    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  }

  // Handle category change and auto-set license type
  function handleCategoryChange(cat: BusinessCategory) {
    const allowed = CATEGORY_REQUIREMENTS[cat].requiredLicense;
    const defaultLicense = allowed[0] || "";
    setForm((prev) => {
      return {
        ...prev,
        category: cat,
        licenseType: defaultLicense,
      };
    });
    if (errors.category) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next.category;
        return next;
      });
    }
  }

  // Handle document upload with 1 MB limit & type checking
  function handleFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileError("");
    setErrors((prev) => {
      const next = { ...prev };
      delete next.licenseDoc;
      return next;
    });

    const maxSizeBytes = 1024 * 1024; // 1 MB
    const allowedTypes = ["image/png", "image/jpeg", "image/jpg", "application/pdf"];

    if (file.size > maxSizeBytes) {
      setFileError("File is too large. Maximum allowed size is 1 MB.");
      return;
    }

    if (!allowedTypes.includes(file.type)) {
      setFileError("Invalid file type. Please upload a PNG, JPG, or PDF document.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      setForm((prev) => {
        return {
          ...prev,
          licenseDocName: file.name,
          licenseDocDataUrl: result,
        };
      });
    };
    reader.onerror = () => {
      setFileError("Failed to read the file. Please try again.");
    };
    reader.readAsDataURL(file);
  }

  function handleRemoveFile() {
    setFileError("");
    setForm((prev) => {
      return {
        ...prev,
        licenseDocName: "",
        licenseDocDataUrl: "",
      };
    });
  }

  // Toggle interest tags
  function toggleInterest(id: string) {
    const exists = form.interestTags.includes(id);
    const updated = exists
      ? form.interestTags.filter((i) => i !== id)
      : [...form.interestTags, id];
    updateForm("interestTags", updated);
  }

  // Validate current step
  function validateStep(step: number): boolean {
    const nextErrors: Record<string, string> = {};

    if (step === 1) {
      if (!form.name.trim()) {
        nextErrors.name = "Please enter your business name.";
      }
      if (!form.ownerName.trim()) {
        nextErrors.ownerName = "Please enter the owner's full name.";
      }
      if (!form.phone.trim()) {
        nextErrors.phone = "Please enter your phone number.";
      } else if (!isValidPhone(form.phone)) {
        nextErrors.phone = "Please enter a valid 10-digit Indian mobile number.";
      }
      if (!form.category) {
        nextErrors.category = "Please select a business category.";
      }
    } else if (step === 2) {
      if (!DESTINATIONS.includes(form.place as (typeof DESTINATIONS)[number])) {
        nextErrors.place = "Please select a town or place.";
      }
      if (!form.area.trim()) {
        nextErrors.area = "Please enter the neighborhood or city area.";
      }
      if (form.interestTags.length < 1) {
        nextErrors.interestTags = "Please pick at least 1 interest tag.";
      }
      if (form.description.trim().length > 200) {
        nextErrors.description = "Description cannot exceed 200 characters.";
      }
    } else if (step === 3) {
      if (form.licenseNumber.trim() && form.licenseType === "FSSAI") {
        if (!isValidFssai(form.licenseNumber)) {
          nextErrors.licenseNumber = "FSSAI number must be 14 digits";
        }
      } else if (form.licenseNumber.trim() && form.licenseNumber.trim().length < 5) {
        nextErrors.licenseNumber = "License number must be at least 5 characters.";
      }

      if (form.gstNumber.trim() && !isValidGstFormat(form.gstNumber)) {
        nextErrors.gstNumber = "Please enter a valid GST number.";
      }

      if (form.socialLink.trim() && !isOptionalHttpUrl(form.socialLink)) {
        nextErrors.socialLink = "Please enter a valid http:// or https:// link.";
      }
    } else if (step === 4) {
      if (!form.confirmed) {
        nextErrors.confirmed = "Please confirm that your details are correct.";
      }
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  function handleNext() {
    if (!validateStep(currentStep)) return;
    if (currentStep < 4) {
      setCurrentStep((prev) => prev + 1);
    }
  }

  function handleBack() {
    if (currentStep > 1) {
      setErrors({});
      setCurrentStep((prev) => prev - 1);
    }
  }

  async function handleFinalSubmit() {
    if (!validateStep(4)) return;
    if (!user) return;

    setIsSubmitting(true);
    setSubmitError("");

    try {
      const cleanName = form.name.trim();
      const cleanArea = form.area.trim();
      const cleanGst = form.gstNumber.trim()
        ? form.gstNumber.trim().toUpperCase()
        : undefined;
      const cleanLink = form.socialLink.trim() || undefined;

      const verificationOutcome = await runBusinessVerificationCheck({
        name: cleanName,
        ownerName: form.ownerName,
        phone: form.phone,
        category: form.category,
        area: cleanArea,
        address: form.address,
        priceRange: form.priceRange,
        interestTags: form.interestTags,
        description: form.description,
        licenseType: form.licenseType,
        licenseNumber: form.licenseNumber,
        licenseDocName: form.licenseDocName,
        gstNumber: cleanGst,
        link: cleanLink,
      });

      const input: BusinessSubmissionInput = {
        ownerEmail: user.email,
        name: cleanName,
        ownerName: form.ownerName.trim(),
        phone: form.phone.trim(),
        category: form.category,
        area: cleanArea,
        place: form.place,
        address: form.address.trim(),
        priceRange: form.priceRange,
        interestTags: form.interestTags,
        description: form.description.trim(),
        licenseType: form.licenseType,
        licenseNumber: form.licenseNumber.trim(),
        gstNumber: cleanGst,
        licenseDocName: form.licenseDocName,
        licenseDocDataUrl: form.licenseDocDataUrl,
        socialLink: cleanLink,
        websiteLink: cleanLink,
        status: verificationOutcome.status,
        reviewedAt: verificationOutcome.reviewedAt,
        trustScore: verificationOutcome.trustScore,
        trustReasons: verificationOutcome.trustReasons,
        onlineCheckFound: verificationOutcome.onlineCheckFound,
        verificationNote: verificationOutcome.verificationNote,
        verificationCheckedAt: verificationOutcome.verificationCheckedAt,
        verificationSource: verificationOutcome.verificationSource,
        verificationSources: verificationOutcome.verificationSources,
      };

      // Probe quota in localStorage before committing
      localStorage.setItem("__avero_test_quota__", JSON.stringify(input));
      localStorage.removeItem("__avero_test_quota__");

      if (isEditMode) {
        const existing = getBusinessByOwner(user.email);
        if (!existing || existing.status !== "rejected") {
          router.replace("/business");
          return;
        }
        resubmitBusiness(existing.id, input);
      } else {
        submitBusiness(input);
      }

      clearDraft();
      setForm(DEFAULT_FORM);
      setCurrentStep(1);
      setIsSubmitting(false);
      router.push("/business");
    } catch {
      setSubmitError("Could not save. Try a smaller document.");
      setIsSubmitting(false);
    }
  }

  if (isLoading || !user || user.role !== "business") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream text-teal-navy">
        <p className="font-serif text-lg">Checking business credentials…</p>
      </div>
    );
  }

  const categoryReq = CATEGORY_REQUIREMENTS[form.category];

  return (
    <div className="flex min-h-screen flex-col bg-cream text-foreground">
      {/* Top Header & Progress */}
      <header className="border-b border-border/50 bg-cream/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link
            href="/business"
            className="flex items-center gap-2.5 transition-opacity hover:opacity-90"
          >
            <div
              aria-hidden="true"
              className="flex size-8 items-center justify-center rounded-lg bg-teal-navy shadow-sm"
            >
              <svg viewBox="0 0 32 32" className="size-5" fill="none">
                <path
                  d="M5 10.2 27.5 5 10.2 16.3l4.7-1.1L5 27l5.8-9.2 8.5-5.3-9.1 1.8L5 10.2Z"
                  fill="#f2a93b"
                />
                <path
                  d="m5 10.2 14.3 2.3-9.1 5.3-5.2-7.6Z"
                  fill="#faf6f1"
                />
              </svg>
            </div>
            <span className="font-serif text-2xl font-semibold tracking-tight text-teal-navy">
              Avero
            </span>
          </Link>

          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-teal-navy/70">
              {isEditMode ? "Fix & Resubmit • " : ""}Step {currentStep} of 4
            </span>
            <div className="hidden h-2 w-28 overflow-hidden rounded-full bg-secondary sm:block">
              <div
                className="h-full rounded-full bg-primary transition-all duration-300"
                style={{ width: `${(currentStep / 4) * 100}%` }}
              />
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="avero-gradient flex-1 px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <div className="mx-auto max-w-3xl">
          {/* Mobile Progress Bar */}
          <div className="mb-6 h-1.5 w-full overflow-hidden rounded-full bg-secondary sm:hidden">
            <div
              className="h-full rounded-full bg-primary transition-all duration-300"
              style={{ width: `${(currentStep / 4) * 100}%` }}
            />
          </div>

          <section className="relative overflow-hidden rounded-3xl border border-border/80 bg-card p-6 shadow-md sm:p-10">
            {/* STEP 1: Basic Details */}
            {currentStep === 1 && (
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                  {isEditMode ? "Editing Rejected Listing • " : ""}Step 1 of 4
                </span>
                <h1 className="mt-1 font-serif text-2xl font-semibold tracking-tight text-teal-navy sm:text-3xl">
                  Basic business details
                </h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  Tell visitors and travelers who you are and what type of service you provide.
                </p>

                <div className="mt-6 space-y-5">
                  {/* Business Name */}
                  <div>
                    <label
                      htmlFor={businessNameId}
                      className="block text-xs font-semibold uppercase tracking-wider text-teal-navy"
                    >
                      Business Name *
                    </label>
                    <div
                      className={`mt-1.5 flex h-12 items-center gap-3 rounded-full border bg-cream/60 px-4 transition-colors focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/20 ${
                        errors.name ? "border-destructive" : "border-border"
                      }`}
                    >
                      <input
                        id={businessNameId}
                        type="text"
                        value={form.name}
                        onChange={(e) => updateForm("name", e.target.value)}
                        placeholder="e.g. Annapurna Traditional Thali & Kitchen"
                        className="h-full min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
                      />
                    </div>
                    {errors.name && (
                      <p role="alert" className="px-4 pt-1.5 text-xs text-destructive">
                        {errors.name}
                      </p>
                    )}
                  </div>

                  {/* Owner Name */}
                  <div>
                    <label
                      htmlFor={ownerNameId}
                      className="block text-xs font-semibold uppercase tracking-wider text-teal-navy"
                    >
                      Owner Full Name *
                    </label>
                    <div
                      className={`mt-1.5 flex h-12 items-center gap-3 rounded-full border bg-cream/60 px-4 transition-colors focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/20 ${
                        errors.ownerName ? "border-destructive" : "border-border"
                      }`}
                    >
                      <input
                        id={ownerNameId}
                        type="text"
                        value={form.ownerName}
                        onChange={(e) => updateForm("ownerName", e.target.value)}
                        placeholder="e.g. Ramesh Joshi"
                        className="h-full min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
                      />
                    </div>
                    {errors.ownerName && (
                      <p role="alert" className="px-4 pt-1.5 text-xs text-destructive">
                        {errors.ownerName}
                      </p>
                    )}
                  </div>

                  {/* Phone */}
                  <div>
                    <label
                      htmlFor={phoneId}
                      className="block text-xs font-semibold uppercase tracking-wider text-teal-navy"
                    >
                      Contact Phone Number *
                    </label>
                    <div
                      className={`mt-1.5 flex h-12 items-center gap-3 rounded-full border bg-cream/60 px-4 transition-colors focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/20 ${
                        errors.phone ? "border-destructive" : "border-border"
                      }`}
                    >
                      <input
                        id={phoneId}
                        type="tel"
                        value={form.phone}
                        onChange={(e) => updateForm("phone", e.target.value)}
                        placeholder="e.g. 9845012345 or +91 98450 12345"
                        className="h-full min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
                      />
                    </div>
                    {errors.phone && (
                      <p role="alert" className="px-4 pt-1.5 text-xs text-destructive">
                        {errors.phone}
                      </p>
                    )}
                  </div>

                  {/* Category Selection Cards */}
                  <div>
                    <span className="block text-xs font-semibold uppercase tracking-wider text-teal-navy">
                      Business Category *
                    </span>
                    <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {/* Restaurant */}
                      <button
                        type="button"
                        onClick={() => handleCategoryChange("restaurant")}
                        className={`flex items-start gap-3.5 rounded-2xl border-2 p-4 text-left transition-all ${
                          form.category === "restaurant"
                            ? "border-primary bg-primary/5 shadow-sm"
                            : "border-border/80 bg-card hover:border-primary/50"
                        }`}
                      >
                        <div
                          className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${
                            form.category === "restaurant"
                              ? "bg-primary text-primary-foreground"
                              : "bg-cream text-teal-navy"
                          }`}
                        >
                          <svg
                            viewBox="0 0 24 24"
                            className="size-5 stroke-current fill-none stroke-2 stroke-linecap-round stroke-linejoin-round"
                          >
                            <path d="M18 2v6a3 3 0 0 1-3 3 3 3 0 0 1-3-3V2" />
                            <path d="M15 2v18" />
                            <path d="M7 2v20" />
                            <path d="M3 7h8" />
                          </svg>
                        </div>
                        <div>
                          <p className="font-semibold text-teal-navy">Restaurant / Café</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            Eateries, cafes, regional food & bakeries
                          </p>
                        </div>
                      </button>

                      {/* Hotel */}
                      <button
                        type="button"
                        onClick={() => handleCategoryChange("hotel")}
                        className={`flex items-start gap-3.5 rounded-2xl border-2 p-4 text-left transition-all ${
                          form.category === "hotel"
                            ? "border-primary bg-primary/5 shadow-sm"
                            : "border-border/80 bg-card hover:border-primary/50"
                        }`}
                      >
                        <div
                          className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${
                            form.category === "hotel"
                              ? "bg-primary text-primary-foreground"
                              : "bg-cream text-teal-navy"
                          }`}
                        >
                          <svg
                            viewBox="0 0 24 24"
                            className="size-5 stroke-current fill-none stroke-2 stroke-linecap-round stroke-linejoin-round"
                          >
                            <path d="M2 4v16" />
                            <path d="M2 8h18a2 2 0 0 1 2 2v10" />
                            <path d="M2 17h20" />
                            <path d="M6 8v9" />
                          </svg>
                        </div>
                        <div>
                          <p className="font-semibold text-teal-navy">Hotel / Stay</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            Hotels, heritage stays, homestays, resorts
                          </p>
                        </div>
                      </button>

                      {/* Shop */}
                      <button
                        type="button"
                        onClick={() => handleCategoryChange("shop")}
                        className={`flex items-start gap-3.5 rounded-2xl border-2 p-4 text-left transition-all ${
                          form.category === "shop"
                            ? "border-primary bg-primary/5 shadow-sm"
                            : "border-border/80 bg-card hover:border-primary/50"
                        }`}
                      >
                        <div
                          className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${
                            form.category === "shop"
                              ? "bg-primary text-primary-foreground"
                              : "bg-cream text-teal-navy"
                          }`}
                        >
                          <svg
                            viewBox="0 0 24 24"
                            className="size-5 stroke-current fill-none stroke-2 stroke-linecap-round stroke-linejoin-round"
                          >
                            <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
                            <path d="M3 6h18" />
                            <path d="M16 10a4 4 0 0 1-8 0" />
                          </svg>
                        </div>
                        <div>
                          <p className="font-semibold text-teal-navy">Shop / Handicrafts</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            Artisans, silk, brassware, local souvenirs
                          </p>
                        </div>
                      </button>

                      {/* Guide */}
                      <button
                        type="button"
                        onClick={() => handleCategoryChange("guide")}
                        className={`flex items-start gap-3.5 rounded-2xl border-2 p-4 text-left transition-all ${
                          form.category === "guide"
                            ? "border-primary bg-primary/5 shadow-sm"
                            : "border-border/80 bg-card hover:border-primary/50"
                        }`}
                      >
                        <div
                          className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${
                            form.category === "guide"
                              ? "bg-primary text-primary-foreground"
                              : "bg-cream text-teal-navy"
                          }`}
                        >
                          <svg
                            viewBox="0 0 24 24"
                            className="size-5 stroke-current fill-none stroke-2 stroke-linecap-round stroke-linejoin-round"
                          >
                            <circle cx="12" cy="12" r="10" />
                            <polygon
                              points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"
                              className="fill-current/20"
                            />
                          </svg>
                        </div>
                        <div>
                          <p className="font-semibold text-teal-navy">Tour Guide / Activity</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            Guided heritage walks, trails, local experiences
                          </p>
                        </div>
                      </button>
                    </div>
                    {errors.category && (
                      <p role="alert" className="px-4 pt-1.5 text-xs text-destructive">
                        {errors.category}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2: Location and Offering */}
            {currentStep === 2 && (
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                  {isEditMode ? "Editing Rejected Listing • " : ""}Step 2 of 4
                </span>
                <h1 className="mt-1 font-serif text-2xl font-semibold tracking-tight text-teal-navy sm:text-3xl">
                  Location & offering
                </h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  Help travelers discover and match your business to their interests.
                </p>

                <div className="mt-6 space-y-5">
                  {/* Area */}
                  <div>
                    <label
                      htmlFor={placeId}
                      className="block text-xs font-semibold uppercase tracking-wider text-teal-navy"
                    >
                      Town / place *
                    </label>
                    <select
                      id={placeId}
                      required
                      value={form.place}
                      onChange={(e) => updateForm("place", e.target.value)}
                      className={`mt-1.5 h-12 w-full rounded-full border bg-cream/60 px-4 text-sm text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-ring/20 ${
                        errors.place ? "border-destructive" : "border-border"
                      }`}
                    >
                      <option value="">Select a town or place</option>
                      {DESTINATIONS.map((destination) => (
                        <option key={destination} value={destination}>
                          {destination}
                        </option>
                      ))}
                    </select>
                    {errors.place && (
                      <p role="alert" className="px-4 pt-1.5 text-xs text-destructive">
                        {errors.place}
                      </p>
                    )}
                  </div>

                  {/* Area */}
                  <div>
                    <label
                      htmlFor={areaId}
                      className="block text-xs font-semibold uppercase tracking-wider text-teal-navy"
                    >
                      Area / Neighborhood *
                    </label>
                    <div
                      className={`mt-1.5 flex h-12 items-center gap-3 rounded-full border bg-cream/60 px-4 transition-colors focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/20 ${
                        errors.area ? "border-destructive" : "border-border"
                      }`}
                    >
                      <input
                        id={areaId}
                        list="area-suggestions-list"
                        type="text"
                        value={form.area}
                        onChange={(e) => updateForm("area", e.target.value)}
                        placeholder="e.g. Fort Area, Belagavi"
                        className="h-full min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
                      />
                      <datalist id="area-suggestions-list">
                        {AREA_SUGGESTIONS.map((area) => (
                          <option key={area} value={area} />
                        ))}
                      </datalist>
                    </div>
                    {errors.area && (
                      <p role="alert" className="px-4 pt-1.5 text-xs text-destructive">
                        {errors.area}
                      </p>
                    )}
                  </div>

                  {/* Address */}
                  <div>
                    <label
                      htmlFor={addressId}
                      className="block text-xs font-semibold uppercase tracking-wider text-teal-navy"
                    >
                      Full Address{" "}
                      <span className="ml-1 text-[10px] font-medium normal-case tracking-normal text-muted-foreground">
                        (optional)
                      </span>
                    </label>
                    <div
                      className={`mt-1.5 flex items-start gap-3 rounded-2xl border bg-cream/60 p-3 transition-colors focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/20 ${
                        errors.address ? "border-destructive" : "border-border"
                      }`}
                    >
                      <textarea
                        id={addressId}
                        rows={2}
                        value={form.address}
                        onChange={(e) => updateForm("address", e.target.value)}
                        placeholder="Street, landmark, door number, pincode"
                        className="w-full resize-none bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
                      />
                    </div>
                    {errors.address && (
                      <p role="alert" className="px-4 pt-1.5 text-xs text-destructive">
                        {errors.address}
                      </p>
                    )}
                  </div>

                  {/* Price Range */}
                  <div>
                    <span className="block text-xs font-semibold uppercase tracking-wider text-teal-navy">
                      Price Range{" "}
                      <span className="ml-1 text-[10px] font-medium normal-case tracking-normal text-muted-foreground">
                        (optional)
                      </span>
                    </span>
                    <div className="mt-2 grid grid-cols-3 gap-3">
                      {(
                        [
                          { id: "budget", label: "Budget", symbol: "₹", desc: "Economical" },
                          { id: "mid", label: "Mid-range", symbol: "₹₹", desc: "Moderate" },
                          { id: "premium", label: "Premium", symbol: "₹₹₹", desc: "Luxury" },
                        ] as const
                      ).map((tier) => (
                        <button
                          key={tier.id}
                          type="button"
                          onClick={() => updateForm("priceRange", tier.id)}
                          className={`flex flex-col items-center justify-center rounded-2xl border-2 p-3 text-center transition-all ${
                            form.priceRange === tier.id
                              ? "border-primary bg-primary/5 shadow-sm"
                              : "border-border/80 bg-card hover:border-primary/50"
                          }`}
                        >
                          <span className="font-serif text-lg font-bold text-teal-navy">
                            {tier.symbol}
                          </span>
                          <span className="text-xs font-semibold text-foreground">
                            {tier.label}
                          </span>
                          <span className="text-[10px] text-muted-foreground">{tier.desc}</span>
                        </button>
                      ))}
                    </div>
                    {errors.priceRange && (
                      <p role="alert" className="px-4 pt-1.5 text-xs text-destructive">
                        {errors.priceRange}
                      </p>
                    )}
                  </div>

                  {/* Interest Tags */}
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="block text-xs font-semibold uppercase tracking-wider text-teal-navy">
                        Interest Tags * (pick at least 1)
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {form.interestTags.length} selected
                      </span>
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {interests.map((interest) => {
                        const isSelected = form.interestTags.includes(interest.id);
                        return (
                          <button
                            key={interest.id}
                            type="button"
                            onClick={() => toggleInterest(interest.id)}
                            className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all ${
                              isSelected
                                ? "bg-teal-navy text-primary-foreground shadow-sm ring-2 ring-primary"
                                : "border border-border/80 bg-card text-foreground hover:bg-secondary"
                            }`}
                          >
                            <span>{interest.label}</span>
                            {isSelected && (
                              <svg
                                viewBox="0 0 24 24"
                                className="size-3.5 stroke-current fill-none stroke-[2.5]"
                              >
                                <polyline points="20 6 9 17 4 12" />
                              </svg>
                            )}
                          </button>
                        );
                      })}
                    </div>
                    {errors.interestTags && (
                      <p role="alert" className="px-4 pt-1.5 text-xs text-destructive">
                        {errors.interestTags}
                      </p>
                    )}
                  </div>

                  {/* Short Description with live counter */}
                  <div>
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor={descriptionId}
                        className="block text-xs font-semibold uppercase tracking-wider text-teal-navy"
                      >
                        Short Description{" "}
                        <span className="ml-1 text-[10px] font-medium normal-case tracking-normal text-muted-foreground">
                          (optional)
                        </span>
                      </label>
                      <span
                        className={`text-xs ${
                          form.description.length > 200
                            ? "font-semibold text-destructive"
                            : "text-muted-foreground"
                        }`}
                      >
                        {form.description.length} / 200
                      </span>
                    </div>
                    <div
                      className={`mt-1.5 flex items-start gap-3 rounded-2xl border bg-cream/60 p-3 transition-colors focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/20 ${
                        errors.description ? "border-destructive" : "border-border"
                      }`}
                    >
                      <textarea
                        id={descriptionId}
                        rows={3}
                        maxLength={200}
                        value={form.description}
                        onChange={(e) => updateForm("description", e.target.value)}
                        placeholder="Tell visitors what makes your place special, special dishes, signature crafts, or experiences..."
                        className="w-full resize-none bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
                      />
                    </div>
                    {errors.description && (
                      <p role="alert" className="px-4 pt-1.5 text-xs text-destructive">
                        {errors.description}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* STEP 3: Verification Details */}
            {currentStep === 3 && (
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                  {isEditMode ? "Editing Rejected Listing • " : ""}Step 3 of 4
                </span>
                <h1 className="mt-1 font-serif text-2xl font-semibold tracking-tight text-teal-navy sm:text-3xl">
                  Verification details
                </h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  Provide licensing details and web presence for verification.
                </p>

                {/* Verification Notice */}
                <div className="mt-4 flex items-center gap-3 rounded-2xl border border-teal-navy/20 bg-teal-navy/5 p-3.5 text-teal-navy">
                  <svg
                    viewBox="0 0 24 24"
                    className="size-5 shrink-0 stroke-current fill-none stroke-2 stroke-linecap-round stroke-linejoin-round"
                  >
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                    <path d="m9 12 2 2 4-4" />
                  </svg>
                  <p className="text-xs font-medium leading-relaxed">
                    These details can help with automatic verification.
                  </p>
                </div>

                <div className="mt-6 space-y-5">
                  {/* License Type */}
                  <div>
                    <label
                      htmlFor={licenseTypeId}
                      className="block text-xs font-semibold uppercase tracking-wider text-teal-navy"
                    >
                      License Type{" "}
                      <span className="ml-1 text-[10px] font-medium normal-case tracking-normal text-muted-foreground">
                        (optional)
                      </span>
                    </label>
                    {categoryReq.requiredLicense.length === 1 ? (
                      <div className="mt-1.5 flex h-12 items-center rounded-full border border-border bg-muted/40 px-4 text-sm font-medium text-foreground">
                        {categoryReq.requiredLicense[0]}
                      </div>
                    ) : (
                      <select
                        id={licenseTypeId}
                        value={form.licenseType}
                        onChange={(e) => updateForm("licenseType", e.target.value)}
                        className="mt-1.5 flex h-12 w-full items-center rounded-full border border-border bg-cream/60 px-4 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/20"
                      >
                        {categoryReq.requiredLicense.map((lic) => (
                          <option key={lic} value={lic}>
                            {lic}
                          </option>
                        ))}
                      </select>
                    )}
                    {errors.licenseType && (
                      <p role="alert" className="px-4 pt-1.5 text-xs text-destructive">
                        {errors.licenseType}
                      </p>
                    )}
                  </div>

                  {/* License Number */}
                  <div>
                    <label
                      htmlFor={licenseNumberId}
                      className="block text-xs font-semibold uppercase tracking-wider text-teal-navy"
                    >
                      {form.licenseType} Number{" "}
                      <span className="ml-1 text-[10px] font-medium normal-case tracking-normal text-muted-foreground">
                        (optional)
                      </span>
                    </label>
                    <div
                      className={`mt-1.5 flex h-12 items-center gap-3 rounded-full border bg-cream/60 px-4 transition-colors focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/20 ${
                        errors.licenseNumber ? "border-destructive" : "border-border"
                      }`}
                    >
                      <input
                        id={licenseNumberId}
                        type="text"
                        value={form.licenseNumber}
                        onChange={(e) => updateForm("licenseNumber", e.target.value)}
                        placeholder={
                          form.licenseType === "FSSAI"
                            ? "14-digit FSSAI number (e.g. 11223344556677)"
                            : "Enter license / registration number"
                        }
                        className="h-full min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
                      />
                    </div>
                    {errors.licenseNumber && (
                      <p role="alert" className="px-4 pt-1.5 text-xs text-destructive">
                        {errors.licenseNumber}
                      </p>
                    )}
                  </div>

                  {/* GST Number (optional) */}
                  <div>
                    <label
                      htmlFor={gstNumberId}
                      className="block text-xs font-semibold uppercase tracking-wider text-teal-navy"
                    >
                      GST Number{" "}
                      <span className="ml-1 text-[10px] font-medium normal-case tracking-normal text-muted-foreground">
                        (optional)
                      </span>
                    </label>
                    <div
                      className={`mt-1.5 flex h-12 items-center gap-3 rounded-full border bg-cream/60 px-4 transition-colors focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/20 ${
                        errors.gstNumber ? "border-destructive" : "border-border"
                      }`}
                    >
                      <input
                        id={gstNumberId}
                        type="text"
                        value={form.gstNumber}
                        onChange={(e) => updateForm("gstNumber", e.target.value.toUpperCase())}
                        placeholder="e.g. 29ABCDE1234F1Z5"
                        className="h-full min-w-0 flex-1 bg-transparent text-sm uppercase text-foreground outline-none placeholder:text-muted-foreground"
                      />
                    </div>
                    {errors.gstNumber && (
                      <p role="alert" className="px-4 pt-1.5 text-xs text-destructive">
                        {errors.gstNumber}
                      </p>
                    )}
                  </div>

                  {/* Document Upload */}
                  <div>
                    <label
                      htmlFor={licenseFileId}
                      className="block text-xs font-semibold uppercase tracking-wider text-teal-navy"
                    >
                      Upload License Document{" "}
                      <span className="ml-1 text-[10px] font-medium normal-case tracking-normal text-muted-foreground">
                        (optional)
                      </span>{" "}
                      (PNG, JPG, or PDF, max 1 MB)
                    </label>

                    {form.licenseDocName ? (
                      <div className="mt-2 flex items-center justify-between rounded-2xl border border-border bg-card p-3.5 shadow-sm">
                        <div className="flex items-center gap-2.5 overflow-hidden">
                          <svg
                            viewBox="0 0 24 24"
                            className="size-5 shrink-0 text-primary stroke-current fill-none stroke-2"
                          >
                            <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
                            <polyline points="14 2 14 8 20 8" />
                          </svg>
                          <span className="truncate text-xs font-medium text-foreground">
                            {form.licenseDocName}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={handleRemoveFile}
                          className="ml-3 inline-flex shrink-0 items-center rounded-lg border border-destructive/30 px-2.5 py-1 text-xs font-medium text-destructive transition-colors hover:bg-destructive/10 cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    ) : (
                      <div className="mt-2">
                        <input
                          id={licenseFileId}
                          type="file"
                          accept=".png,.jpg,.jpeg,.pdf"
                          onChange={handleFileUpload}
                          className="block w-full text-xs text-muted-foreground file:mr-3 file:rounded-full file:border-0 file:bg-teal-navy file:px-4 file:py-2.5 file:text-xs file:font-semibold file:text-primary-foreground hover:file:opacity-90 cursor-pointer"
                        />
                      </div>
                    )}
                    {fileError && (
                      <p role="alert" className="px-4 pt-1.5 text-xs text-destructive">
                        {fileError}
                      </p>
                    )}
                    {errors.licenseDoc && (
                      <p role="alert" className="px-4 pt-1.5 text-xs text-destructive">
                        {errors.licenseDoc}
                      </p>
                    )}
                  </div>

                  {/* Website or Instagram Link (Optional) */}
                  <div>
                    <label
                      htmlFor={socialLinkId}
                      className="block text-xs font-semibold uppercase tracking-wider text-teal-navy"
                    >
                      Website or Instagram link{" "}
                      <span className="ml-1 text-[10px] font-medium normal-case tracking-normal text-muted-foreground">
                        (optional)
                      </span>
                    </label>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Your website, Instagram, Facebook, or Google Maps link
                    </p>
                    <div
                      className={`mt-1.5 flex h-12 items-center gap-3 rounded-full border bg-cream/60 px-4 transition-colors focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/20 ${
                        errors.socialLink ? "border-destructive" : "border-border"
                      }`}
                    >
                      <input
                        id={socialLinkId}
                        type="url"
                        value={form.socialLink}
                        onChange={(e) => updateForm("socialLink", e.target.value)}
                        placeholder="https://yourwebsite.com or https://instagram.com/mybusiness"
                        className="h-full min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
                      />
                    </div>
                    {errors.socialLink && (
                      <p role="alert" className="px-4 pt-1.5 text-xs text-destructive">
                        {errors.socialLink}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* STEP 4: Review and Submit */}
            {currentStep === 4 && (
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                  {isEditMode ? "Editing Rejected Listing • " : ""}Step 4 of 4
                </span>
                <h1 className="mt-1 font-serif text-2xl font-semibold tracking-tight text-teal-navy sm:text-3xl">
                  Review & {isEditMode ? "resubmit" : "submit"}
                </h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  Please review your details before submitting for verification.
                </p>

                <div className="mt-6 space-y-6">
                  {/* Section 1: Basic Details */}
                  <div className="rounded-2xl border border-border/80 bg-cream/30 p-5">
                    <div className="flex items-center justify-between border-b border-border/60 pb-3">
                      <h2 className="font-serif text-base font-semibold text-teal-navy">
                        1. Basic Details
                      </h2>
                      <button
                        type="button"
                        onClick={() => setCurrentStep(1)}
                        className="text-xs font-semibold text-primary underline-offset-2 hover:underline cursor-pointer"
                      >
                        Edit
                      </button>
                    </div>
                    <dl className="mt-3 grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2">
                      <div>
                        <dt className="text-muted-foreground">Business Name</dt>
                        <dd className="font-medium text-foreground">{form.name}</dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Owner Name</dt>
                        <dd className="font-medium text-foreground">{form.ownerName}</dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Contact Phone</dt>
                        <dd className="font-medium text-foreground">{form.phone}</dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Category</dt>
                        <dd className="font-medium capitalize text-foreground">
                          {form.category}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  {/* Section 2: Location and Offering */}
                  <div className="rounded-2xl border border-border/80 bg-cream/30 p-5">
                    <div className="flex items-center justify-between border-b border-border/60 pb-3">
                      <h2 className="font-serif text-base font-semibold text-teal-navy">
                        2. Location & Offering
                      </h2>
                      <button
                        type="button"
                        onClick={() => setCurrentStep(2)}
                        className="text-xs font-semibold text-primary underline-offset-2 hover:underline cursor-pointer"
                      >
                        Edit
                      </button>
                    </div>
                    <dl className="mt-3 space-y-2.5 text-xs">
                      <div>
                        <dt className="text-muted-foreground">Town / place</dt>
                        <dd className="font-medium text-foreground">{form.place}</dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Area</dt>
                        <dd className="font-medium text-foreground">{form.area}</dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Address</dt>
                        <dd className="font-medium text-foreground">
                          {form.address || "Not provided"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Price Range</dt>
                        <dd className="font-medium capitalize text-foreground">
                          {form.priceRange}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Interest Tags</dt>
                        <dd className="mt-1 flex flex-wrap gap-1.5">
                          {form.interestTags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded-full bg-teal-navy px-2.5 py-0.5 text-[11px] font-medium text-primary-foreground capitalize"
                            >
                              {tag}
                            </span>
                          ))}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Description</dt>
                        <dd className="mt-0.5 italic text-foreground">
                          {form.description || "Not provided"}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  {/* Section 3: Verification Details */}
                  <div className="rounded-2xl border border-border/80 bg-cream/30 p-5">
                    <div className="flex items-center justify-between border-b border-border/60 pb-3">
                      <h2 className="font-serif text-base font-semibold text-teal-navy">
                        3. Verification
                      </h2>
                      <button
                        type="button"
                        onClick={() => setCurrentStep(3)}
                        className="text-xs font-semibold text-primary underline-offset-2 hover:underline cursor-pointer"
                      >
                        Edit
                      </button>
                    </div>
                    <dl className="mt-3 space-y-2.5 text-xs">
                      <div>
                        <dt className="text-muted-foreground">License</dt>
                        <dd className="font-medium text-foreground">
                          {form.licenseNumber
                            ? `${form.licenseType}: ${form.licenseNumber}`
                            : "Not provided"}
                        </dd>
                      </div>
                      {form.gstNumber && (
                        <div>
                          <dt className="text-muted-foreground">GSTIN</dt>
                          <dd className="font-medium text-foreground">{form.gstNumber}</dd>
                        </div>
                      )}
                      <div>
                        <dt className="text-muted-foreground">Attached Document</dt>
                        <dd className="font-medium text-foreground">
                          {form.licenseDocName || "Not provided"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Website / Instagram link</dt>
                        <dd className="break-all font-medium text-foreground">
                          {form.socialLink.trim() ? (
                            <a
                              href={form.socialLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-primary underline"
                            >
                              {form.socialLink}
                            </a>
                          ) : (
                            <span className="text-muted-foreground">Not provided</span>
                          )}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  {/* Confirmation Checkbox */}
                  <div className="pt-2">
                    <label
                      htmlFor={confirmedCheckboxId}
                      className="flex items-start gap-3 rounded-2xl border border-border bg-card p-4 transition-colors hover:bg-cream/40 cursor-pointer"
                    >
                      <input
                        id={confirmedCheckboxId}
                        type="checkbox"
                        checked={form.confirmed}
                        onChange={(e) => updateForm("confirmed", e.target.checked)}
                        className="mt-0.5 size-4 rounded text-primary focus:ring-primary cursor-pointer"
                      />
                      <span className="text-xs font-medium text-foreground leading-normal">
                        I confirm these details are correct
                      </span>
                    </label>
                    {errors.confirmed && (
                      <p role="alert" className="px-4 pt-1.5 text-xs text-destructive">
                        {errors.confirmed}
                      </p>
                    )}
                  </div>

                  {/* Checking Listing Status */}
                  {isSubmitting && (
                    <div
                      role="status"
                      className="flex items-center gap-3 rounded-2xl border border-teal-navy/25 bg-teal-navy/5 p-4 text-xs font-semibold text-teal-navy"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        className="size-4 shrink-0 stroke-current fill-none stroke-2 animate-spin"
                        aria-hidden="true"
                      >
                        <path d="M21 12a9 9 0 1 1-6.219-8.56" />
                      </svg>
                      <div>
                        <p>Checking your listing...</p>
                        <p className="mt-0.5 font-normal text-teal-navy/80">
                          This can take up to 30 seconds.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Submission Error Alert */}
                  {submitError && (
                    <div
                      role="alert"
                      className="rounded-2xl border border-destructive/40 bg-destructive/10 p-4 text-xs font-semibold text-destructive"
                    >
                      {submitError}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Navigation Buttons */}
            <div className="mt-8 flex items-center justify-between border-t border-border/60 pt-6">
              {currentStep > 1 ? (
                <button
                  type="button"
                  onClick={handleBack}
                  className="flex items-center gap-1.5 rounded-full border border-border px-5 py-2.5 text-xs font-semibold text-teal-navy transition-colors hover:bg-secondary cursor-pointer"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="size-4 stroke-current fill-none stroke-[2] stroke-linecap-round stroke-linejoin-round"
                  >
                    <path d="m15 18-6-6 6-6" />
                  </svg>
                  <span>Back</span>
                </button>
              ) : (
                <div />
              )}

              {currentStep < 4 ? (
                <button
                  type="button"
                  onClick={handleNext}
                  className="flex items-center gap-1.5 rounded-full bg-primary px-6 py-2.5 text-xs font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 cursor-pointer"
                >
                  <span>Next</span>
                  <svg
                    viewBox="0 0 24 24"
                    className="size-4 stroke-current fill-none stroke-[2] stroke-linecap-round stroke-linejoin-round"
                  >
                    <path d="m9 18 6-6-6-6" />
                  </svg>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleFinalSubmit}
                  className="flex items-center gap-1.5 rounded-full bg-primary px-7 py-2.5 text-xs font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  <span>
                    {isSubmitting
                      ? "Checking your listing..."
                      : isEditMode
                      ? "Resubmit Listing"
                      : "Submit Listing"}
                  </span>
                  <svg
                    viewBox="0 0 24 24"
                    className="size-4 stroke-current fill-none stroke-[2] stroke-linecap-round stroke-linejoin-round"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                </button>
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

export default function BusinessRegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-cream text-teal-navy">
          <p className="font-serif text-lg">Loading registration…</p>
        </div>
      }
    >
      <BusinessRegisterContent />
    </Suspense>
  );
}
