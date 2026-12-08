"use client";

import {
  Suspense,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/providers/AuthProvider";
import {
  useBusiness,
  type BusinessSubmissionInput,
} from "@/providers/BusinessProvider";
import {
  type BusinessCategory,
  type BusinessLocation,
  type BusinessPriceRange,
  type GstDetailsRecord,
  CATEGORY_REQUIREMENTS,
} from "@/lib/businessTypes";
import { decodeGstin, isValidGstFormat, resolveShopState } from "@/lib/gst";
import { isDemoMode } from "@/lib/demoMode";
import {
  evaluateStepNavigation,
  getStepValidationMessages,
} from "@/lib/registrationValidation";
import { runBusinessVerificationCheck } from "@/lib/verifyBusinessClient";
import { resolveDestinationName } from "@/lib/listings";
import { interests } from "@/data/interests";
import { LocationCard } from "@/components/business/register/LocationCard";
import { GstinVerificationCard } from "@/components/business/register/GstinVerificationCard";
import { ShopPhotosStep } from "@/components/business/register/ShopPhotosStep";
import { VerificationChecklist } from "@/components/business/register/VerificationChecklist";

const DRAFT_STORAGE_KEY = "avero_business_draft";

const OPERATING_HOURS_PRESETS = [
  "9:00 AM - 9:00 PM",
  "10:00 AM - 8:00 PM",
  "10:00 AM - 6:00 PM",
  "8:00 AM - 10:00 PM",
  "24 Hours",
  "Custom",
] as const;

type FormState = {
  // Step 1: Business Info & Address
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
  // Step 2: Owner & Tax Verification
  ownerName: string;
  contactEmail: string;
  phone: string;
  websiteLink: string;
  gstNumber: string;
  noGstin: boolean;
  gstDetails?: GstDetailsRecord;
  gstConfirmed: boolean;
  // Step 3: Shop Photos
  photos: string[];
  // Step 4: Review & Submit
  confirmed: boolean;
};

const DEFAULT_FORM: FormState = {
  name: "",
  category: "restaurant",
  priceRange: "mid",
  interestTags: [],
  operatingHours: "10:00 AM - 8:00 PM",
  description: "",
  shopBuildingNo: "",
  floor: "",
  area: "",
  city: "",
  state: "",
  landmark: "",
  address: "",
  location: undefined,
  ownerName: "",
  contactEmail: "",
  phone: "",
  websiteLink: "",
  gstNumber: "",
  noGstin: false,
  gstDetails: undefined,
  gstConfirmed: false,
  photos: [],
  confirmed: false,
};

type StoredDraft = {
  ownerEmail: string;
  currentStep: number;
  form: FormState;
};

const STEPS = [
  {
    number: 1,
    title: "Business Info & Address",
    subtitle: "Name, hours, address & GPS",
  },
  {
    number: 2,
    title: "Owner & Tax Verification",
    subtitle: "Owner contact & GSTIN check",
  },
  {
    number: 3,
    title: "Shop Photos",
    subtitle: "Storefront, interior & products",
  },
  {
    number: 4,
    title: "Review & Submit",
    subtitle: "Checklist & final submission",
  },
] as const;

function MissingChip() {
  return (
    <span className="inline-flex items-center rounded-full border border-amber/60 bg-amber/20 px-2.5 py-0.5 text-[11px] font-semibold text-teal-navy">
      Not provided
    </span>
  );
}

function ReviewValue({
  value,
  mono = false,
}: {
  value?: string;
  mono?: boolean;
}) {
  if (value && value.trim()) {
    return <span className={mono ? "font-mono" : ""}>{value}</span>;
  }
  return <MissingChip />;
}

function clearDraft() {
  try {
    sessionStorage.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    // Session storage can be unavailable in private mode or SSR.
  }
}

function readDraftForOwner(ownerEmail: string): StoredDraft | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredDraft>;
    if (
      !parsed ||
      typeof parsed.ownerEmail !== "string" ||
      parsed.ownerEmail.trim().toLowerCase() !== ownerEmail.trim().toLowerCase() ||
      !parsed.form
    ) {
      return null;
    }
    const step =
      typeof parsed.currentStep === "number" &&
      parsed.currentStep >= 1 &&
      parsed.currentStep <= 4
        ? parsed.currentStep
        : 1;
    return {
      ownerEmail: parsed.ownerEmail,
      currentStep: step,
      form: { ...DEFAULT_FORM, ...parsed.form },
    };
  } catch {
    return null;
  }
}

function saveDraftForOwner(
  ownerEmail: string,
  currentStep: number,
  form: FormState
): boolean {
  try {
    const payload: StoredDraft = {
      ownerEmail,
      currentStep,
      form,
    };
    sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    // Fallback without photos if sessionStorage quota is tight
    try {
      const compact: StoredDraft = {
        ownerEmail,
        currentStep,
        form: { ...form, photos: [] },
      };
      sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // Ignore storage unavailable errors
    }
    return false;
  }
}

function StepIcon({ step }: { step: number }) {
  if (step === 1) {
    return (
      <svg viewBox="0 0 24 24" className="size-4 stroke-current fill-none stroke-2">
        <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
        <polyline points="9 22 9 12 15 12 15 22" />
      </svg>
    );
  }
  if (step === 2) {
    return (
      <svg viewBox="0 0 24 24" className="size-4 stroke-current fill-none stroke-2">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        <polyline points="9 12 11 14 15 10" />
      </svg>
    );
  }
  if (step === 3) {
    return (
      <svg viewBox="0 0 24 24" className="size-4 stroke-current fill-none stroke-2">
        <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
        <circle cx="12" cy="13" r="3" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="size-4 stroke-current fill-none stroke-2">
      <path d="M9 11l3 3L22 4" />
      <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
    </svg>
  );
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
    updateBusinessVerification,
    isLoading: businessLoading,
  } = useBusiness();

  const [currentStep, setCurrentStep] = useState<number>(1);
  const [form, setForm] = useState<FormState>(DEFAULT_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string>("");
  const [draftQuotaWarning, setDraftQuotaWarning] = useState<string>("");
  const [showTipsDrawer, setShowTipsDrawer] = useState(false);
  const [demoBannerDismissed, setDemoBannerDismissed] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const hydratedIdentity = useRef<string | null>(null);

  const businessNameId = useId();
  const hoursId = useId();
  const customHoursId = useId();
  const descriptionId = useId();
  const ownerNameId = useId();
  const emailId = useId();
  const phoneId = useId();
  const websiteId = useId();
  const confirmedCheckboxId = useId();

  const isLoading = authLoading || businessLoading;

  // Route protection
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
    if (isEditMode && (!existing || existing.status !== "rejected")) {
      router.replace("/business");
    }
  }, [user, isLoading, isEditMode, getBusinessByOwner, router]);

  // Initialize form from either rejected listing (edit mode) or saved draft for the logged-in user
  useEffect(() => {
    if (isLoading || !user || user.role !== "business") {
      hydratedIdentity.current = null;
      return;
    }

    const identityKey = `${user.email.toLowerCase()}::${isEditMode ? "edit" : "new"}`;
    if (hydratedIdentity.current === identityKey) return;
    hydratedIdentity.current = identityKey;

    queueMicrotask(() => {
      setErrors({});
      setSubmitError("");
      setDraftQuotaWarning("");
      setIsSubmitting(false);

      if (isEditMode) {
        const existing = getBusinessByOwner(user.email);
        if (existing && existing.status === "rejected") {
          setCurrentStep(1);
          setForm({
            name: existing.name || "",
            category: existing.category || "restaurant",
            priceRange: existing.priceRange || "mid",
            interestTags: existing.interestTags || [],
            operatingHours: existing.operatingHours || "10:00 AM - 8:00 PM",
            description: existing.description || "",
            shopBuildingNo: existing.shopBuildingNo || "",
            floor: existing.floor || "",
            area: existing.area || "",
            city: existing.city || existing.place || "",
            state: existing.state || "",
            landmark: existing.landmark || "",
            address: existing.address || "",
            location: existing.location,
            ownerName: existing.ownerName || user.name || "",
            contactEmail: existing.ownerEmail || user.email,
            phone: existing.phone || "",
            websiteLink: existing.websiteLink || existing.socialLink || "",
            gstNumber: existing.gstNumber || "",
            noGstin: Boolean(existing.noGstin && !existing.gstNumber),
            gstDetails: existing.gstDetails,
            gstConfirmed: Boolean(existing.gstDetails?.confirmedByOwner ?? existing.gstNumber),
            photos: existing.photos || [],
            confirmed: false,
          });
          return;
        }
      }

      const savedDraft = readDraftForOwner(user.email);
      if (savedDraft) {
        setCurrentStep(savedDraft.currentStep);
        setForm({
          ...savedDraft.form,
          contactEmail: savedDraft.form.contactEmail || user.email,
          ownerName: savedDraft.form.ownerName || user.name || "",
        });
      } else {
        setCurrentStep(1);
        setForm({
          ...DEFAULT_FORM,
          contactEmail: user.email,
          ownerName: user.name || "",
        });
      }
    });
  }, [isEditMode, user, isLoading, getBusinessByOwner]);

  // Auto-save draft across steps and browser refresh
  useEffect(() => {
    if (isLoading || !user || user.role !== "business" || isEditMode) return;
    if (!hydratedIdentity.current) return;
    const savedFully = saveDraftForOwner(user.email, currentStep, form);
    if (!savedFully && form.photos.length > 0) {
      queueMicrotask(() =>
        setDraftQuotaWarning(
          "Your browser storage is nearly full; photos are kept for this session, or use slightly smaller photos."
        )
      );
    }
  }, [form, currentStep, user, isLoading, isEditMode]);

  function clearFieldError(key: string) {
    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  }

  function updateForm<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    clearFieldError(String(key));
  }

  function toggleInterest(id: string) {
    const exists = form.interestTags.includes(id);
    const nextTags = exists
      ? form.interestTags.filter((item) => item !== id)
      : [...form.interestTags, id];
    updateForm("interestTags", nextTags);
  }

  const isPresetHour = OPERATING_HOURS_PRESETS.some(
    (preset) => preset !== "Custom" && preset === form.operatingHours
  );

  // In demo mode, show all step advisory notices cleanly in soft amber without blocking navigation.
  const fieldNotices = isDemoMode
    ? getStepValidationMessages(currentStep, form)
    : errors;

  function validateStep(step: number): boolean {
    const evaluation = evaluateStepNavigation(step, form, isDemoMode);
    setErrors(evaluation.blockingErrors);
    return evaluation.canProceed;
  }

  function handleNext() {
    if (!validateStep(currentStep)) return;
    if (currentStep < 4) {
      setCurrentStep((prev) => prev + 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function handlePrevious() {
    if (currentStep > 1) {
      setErrors({});
      setCurrentStep((prev) => prev - 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  async function handleFinalSubmit() {
    if (!validateStep(4) || !user) return;

    setIsSubmitting(true);
    setSubmitError("");

    try {
      const cleanName = form.name.trim();
      const cleanArea = form.area.trim();
      const cleanCity = form.city.trim();
      const resolvedPlace = cleanCity
        ? resolveDestinationName(cleanCity) ?? cleanCity
        : "";
      const inferredShopState =
        resolveShopState(form.state, cleanCity) ?? form.state.trim();
      const cleanGst =
        !form.noGstin && form.gstNumber.trim()
          ? form.gstNumber.trim().toUpperCase()
          : undefined;
      const cleanLink = form.websiteLink.trim() || undefined;
      const defaultLicenseType =
        CATEGORY_REQUIREMENTS[form.category]?.requiredLicense[0] ||
        "Local Trade License";

      const baseInput: BusinessSubmissionInput = {
        ownerEmail: user.email,
        name: cleanName,
        ownerName: form.ownerName.trim(),
        phone: form.phone.trim(),
        category: form.category,
        area: cleanArea,
        place: resolvedPlace || undefined,
        city: cleanCity || undefined,
        state: inferredShopState || undefined,
        shopBuildingNo: form.shopBuildingNo.trim() || undefined,
        floor: form.floor.trim() || undefined,
        landmark: form.landmark.trim() || undefined,
        operatingHours: form.operatingHours.trim() || undefined,
        address: form.address.trim(),
        location: form.location,
        priceRange: form.priceRange,
        interestTags: form.interestTags,
        description: form.description.trim(),
        licenseType: cleanGst ? "GST Registration" : defaultLicenseType,
        licenseNumber: cleanGst || (form.noGstin ? "HOME-BIZ" : ""),
        gstNumber: cleanGst,
        noGstin: form.noGstin,
        gstDetails:
          cleanGst && form.gstDetails
            ? { ...form.gstDetails, confirmedByOwner: form.gstConfirmed }
            : undefined,
        photos: form.photos,
        socialLink: cleanLink,
        websiteLink: cleanLink,
        status: "pending",
      };

      let savedBusiness = null;
      if (isEditMode) {
        const existing = getBusinessByOwner(user.email);
        if (!existing || existing.status !== "rejected") {
          setIsSubmitting(false);
          router.replace("/business");
          return;
        }
        savedBusiness = await resubmitBusiness(existing.id, baseInput);
      } else {
        savedBusiness = await submitBusiness(baseInput);
      }

      if (!savedBusiness) {
        setSubmitError(
          "Could not save your listing right now. Please try again."
        );
        setIsSubmitting(false);
        return;
      }

      const verificationOutcome = await runBusinessVerificationCheck({
        businessId: savedBusiness.id,
        name: cleanName,
        ownerName: form.ownerName,
        phone: form.phone,
        category: form.category,
        area: cleanArea,
        city: cleanCity,
        shopState: inferredShopState,
        operatingHours: form.operatingHours,
        address: form.address,
        priceRange: form.priceRange,
        interestTags: form.interestTags,
        description: form.description,
        licenseType: baseInput.licenseType,
        licenseNumber: baseInput.licenseNumber,
        gstNumber: cleanGst,
        noGstin: form.noGstin,
        gstStatus: form.gstDetails?.status,
        gstLookupSource: form.gstDetails?.source,
        hasGps: Boolean(form.location),
        photoCount: form.photos.length,
        link: cleanLink,
      });

      await updateBusinessVerification(savedBusiness.id, verificationOutcome);

      clearDraft();
      setForm(DEFAULT_FORM);
      setCurrentStep(1);
      setIsSubmitting(false);
      router.push("/business");
    } catch (err) {
      const msg =
        err instanceof Error && /quota/i.test(err.message)
          ? "Browser storage limit exceeded while saving your photos. Please remove a photo and try again."
          : "Could not save your listing. Please try checking your photos or details and try again.";
      setSubmitError(msg);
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

  const activeStepMeta = STEPS[currentStep - 1];
  const decodedGstForReview =
    !form.noGstin && form.gstNumber.trim()
      ? decodeGstin(form.gstNumber.trim().toUpperCase())
      : null;

  return (
    <div className="flex min-h-screen flex-col bg-cream text-foreground">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-border/60 bg-cream/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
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
              Avero Partner
            </span>
          </Link>

          <div className="flex items-center gap-3">
            {isEditMode && (
              <span className="hidden rounded-full bg-terracotta/15 px-3 py-1 text-[11px] font-semibold text-terracotta sm:inline-flex">
                Editing Rejected Listing
              </span>
            )}
            <Link
              href="/business"
              className="rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-semibold text-teal-navy transition-colors hover:bg-secondary"
            >
              Status Portal
            </Link>
          </div>
        </div>
      </header>

      <main className="avero-gradient flex-1 px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
        <div className="mx-auto max-w-6xl">
          {/* Dismissible Demo Mode Banner */}
          {isDemoMode && !demoBannerDismissed && (
            <div
              role="status"
              className="mb-5 flex items-center justify-between gap-3 rounded-2xl border border-amber/60 bg-amber/20 px-4 py-3 text-xs font-semibold text-teal-navy shadow-2xs"
            >
              <div className="flex items-center gap-2">
                <svg
                  viewBox="0 0 24 24"
                  className="size-4 shrink-0 stroke-current fill-none stroke-2"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="10" />
                  <path d="M12 16v-4" />
                  <path d="M12 8h.01" />
                </svg>
                <span>
                  Demo mode: fields are optional so you can preview the full flow.
                </span>
              </div>
              <button
                type="button"
                aria-label="Dismiss demo notice"
                onClick={() => setDemoBannerDismissed(true)}
                className="flex size-7 shrink-0 items-center justify-center rounded-full text-teal-navy transition-colors hover:bg-teal-navy/10 cursor-pointer"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="size-4 stroke-current fill-none stroke-2"
                  aria-hidden="true"
                >
                  <path d="m18 6-12 12M6 6l12 12" />
                </svg>
              </button>
            </div>
          )}

          {/* Mobile Compact Top Stepper (< lg) */}
          <div className="mb-5 rounded-2xl border border-border/80 bg-card p-4 shadow-2xs lg:hidden">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-primary">
                  Step {currentStep} of 4
                </p>
                <p className="font-serif text-base font-semibold text-teal-navy">
                  {activeStepMeta.title}
                </p>
              </div>
              <div className="flex items-center gap-1.5" aria-label="Step dots">
                {STEPS.map((s) => (
                  <button
                    key={s.number}
                    type="button"
                    disabled={!isDemoMode && s.number > currentStep}
                    onClick={() => {
                      if (isDemoMode || s.number < currentStep) {
                        setErrors({});
                        setCurrentStep(s.number);
                      }
                    }}
                    aria-label={`Go to step ${s.number}`}
                    className={`h-2 rounded-full transition-all ${
                      s.number === currentStep
                        ? "w-6 bg-primary"
                        : s.number < currentStep
                        ? "w-2 bg-teal-navy cursor-pointer"
                        : isDemoMode
                        ? "w-2 bg-border hover:bg-teal-navy/40 cursor-pointer"
                        : "w-2 bg-border"
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-8">
            {/* Desktop Left Sidebar Step Rail */}
            <aside className="hidden w-72 shrink-0 lg:block">
              <div className="sticky top-24 space-y-4">
                <nav
                  aria-label="Registration steps"
                  className="rounded-3xl border border-border/80 bg-card p-5 shadow-xs"
                >
                  <ol className="space-y-1">
                    {STEPS.map((step, index) => {
                      const isCompleted = step.number < currentStep;
                      const isCurrent = step.number === currentStep;
                      const isUpcoming = step.number > currentStep;
                      const canClickStep = isDemoMode || isCompleted;

                      return (
                        <li key={step.number}>
                          <button
                            type="button"
                            disabled={!canClickStep}
                            onClick={() => {
                              if (canClickStep) {
                                setErrors({});
                                setCurrentStep(step.number);
                              }
                            }}
                            className={`flex w-full items-start gap-3 rounded-2xl p-2 text-left transition-colors ${
                              canClickStep ? "hover:bg-cream cursor-pointer" : "cursor-default"
                            }`}
                          >
                            <div
                              className={`flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-all ${
                                isCompleted
                                  ? "bg-emerald-600 text-white shadow-2xs"
                                  : isCurrent
                                  ? "bg-teal-navy text-primary-foreground shadow-sm ring-4 ring-teal-navy/15"
                                  : "border border-border bg-cream text-muted-foreground"
                              }`}
                            >
                              {isCompleted ? (
                                <svg
                                  viewBox="0 0 24 24"
                                  className="size-4 stroke-current fill-none stroke-[2.5]"
                                  aria-hidden="true"
                                >
                                  <polyline points="20 6 9 17 4 12" />
                                </svg>
                              ) : (
                                <StepIcon step={step.number} />
                              )}
                            </div>

                            <div className="min-w-0 flex-1 pt-0.5">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`text-[10px] font-bold uppercase tracking-wider ${
                                    isCurrent
                                      ? "text-teal-navy"
                                      : isCompleted
                                      ? "text-emerald-700"
                                      : "text-muted-foreground"
                                  }`}
                                >
                                  Page {step.number} of 4
                                </span>
                                {isCompleted && (
                                  <span className="rounded-full bg-emerald-600/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                                    Completed
                                  </span>
                                )}
                              </div>
                              <p
                                className={`mt-0.5 text-sm font-semibold ${
                                  isUpcoming
                                    ? "text-muted-foreground"
                                    : "text-teal-navy"
                                }`}
                              >
                                {step.title}
                              </p>
                              <p className="text-[11px] text-muted-foreground">
                                {step.subtitle}
                              </p>
                            </div>
                          </button>

                          {index < STEPS.length - 1 && (
                            <div className="my-0.5 ml-6 h-4 w-0.5 rounded-full bg-border/80" />
                          )}
                        </li>
                      );
                    })}
                  </ol>
                </nav>

                {/* Verification Requirements Card (Screenshot-inspired helper) */}
                <button
                  type="button"
                  onClick={() => setShowTipsDrawer((prev) => !prev)}
                  className="flex w-full items-center justify-between rounded-2xl border border-teal-navy/25 bg-card px-4 py-3 text-left text-xs font-semibold text-teal-navy shadow-2xs transition-colors hover:bg-cream cursor-pointer"
                >
                  <span>Documents required for Verification</span>
                  <svg
                    viewBox="0 0 24 24"
                    className={`size-4 stroke-current fill-none stroke-2 transition-transform ${
                      showTipsDrawer ? "rotate-90" : ""
                    }`}
                    aria-hidden="true"
                  >
                    <path d="m9 18 6-6-6-6" />
                  </svg>
                </button>

                {showTipsDrawer && (
                  <div className="rounded-2xl border border-border/80 bg-card p-4 text-xs text-muted-foreground shadow-2xs space-y-2">
                    <p className="font-semibold text-teal-navy">
                      Keep these handy for fast verification:
                    </p>
                    <ul className="list-disc space-y-1 pl-4">
                      <li>15-digit GSTIN (or tick small home business)</li>
                      <li>Shop GPS coordinates (at your storefront)</li>
                      <li>3–6 clear photos (signboard, interior, products)</li>
                    </ul>
                  </div>
                )}
              </div>
            </aside>

            {/* Right Main Form Column */}
            <div className="min-w-0 flex-1 space-y-5">
              {/* Top Heading + Dot Pill Progress */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="font-serif text-2xl font-bold tracking-tight text-teal-navy sm:text-3xl">
                    {isEditMode ? "Fix & Resubmit Listing" : "Business Registration"}
                  </h1>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    {activeStepMeta.subtitle}
                  </p>
                </div>

                <div
                  aria-label={`Page ${currentStep} of 4`}
                  className="hidden items-center gap-2.5 rounded-full border border-border/80 bg-card px-3.5 py-2 shadow-2xs sm:inline-flex"
                >
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Page
                  </span>
                  <div className="flex items-center gap-1.5">
                    {STEPS.map((s) => (
                      <span
                        key={s.number}
                        className={`h-2 rounded-full transition-all ${
                          s.number === currentStep
                            ? "w-5 bg-primary"
                            : s.number < currentStep
                            ? "w-2 bg-emerald-600"
                            : "w-2 bg-border"
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {draftQuotaWarning && (
                <div
                  role="status"
                  className="rounded-2xl border border-amber/60 bg-amber/15 px-4 py-3 text-xs font-medium text-teal-navy"
                >
                  {draftQuotaWarning}
                </div>
              )}

              {/* STEP 1: Business Info & Address */}
              {currentStep === 1 && (
                <div className="space-y-5">
                  <section className="rounded-3xl border border-border/80 bg-card p-6 shadow-xs sm:p-7">
                    <div className="flex items-start gap-3 border-b border-border/60 pb-4">
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                        <svg
                          viewBox="0 0 24 24"
                          className="size-5 stroke-current fill-none stroke-2"
                          aria-hidden="true"
                        >
                          <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                          <polyline points="9 22 9 12 15 12 15 22" />
                        </svg>
                      </div>
                      <div>
                        <h2 className="font-serif text-lg font-semibold text-teal-navy">
                          Business Information
                        </h2>
                        <p className="text-xs text-muted-foreground">
                          Customers and travellers will see your store name, hours, and interests.
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 space-y-5">
                      {/* Business Name */}
                      <div>
                        <label
                          htmlFor={businessNameId}
                          className="block text-xs font-semibold uppercase tracking-wider text-teal-navy"
                        >
                          Business Name *
                        </label>
                        <input
                          id={businessNameId}
                          type="text"
                          value={form.name}
                          onChange={(e) => updateForm("name", e.target.value)}
                          placeholder="e.g. Annapurna Traditional Thali & Kitchen"
                          className={`mt-1.5 h-11 w-full rounded-2xl border bg-cream/60 px-4 text-sm text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-ring/20 ${
                            fieldNotices.name
                              ? isDemoMode
                                ? "border-amber"
                                : "border-destructive"
                              : "border-border"
                          }`}
                        />
                        {fieldNotices.name && (
                          <p
                            role={isDemoMode ? undefined : "alert"}
                            className={`pt-1 text-xs ${
                              isDemoMode ? "font-medium text-teal-navy/85" : "text-destructive"
                            }`}
                          >
                            {isDemoMode ? `Required in live mode: ${fieldNotices.name}` : fieldNotices.name}
                          </p>
                        )}
                      </div>

                      {/* Category */}
                      <div>
                        <span className="block text-xs font-semibold uppercase tracking-wider text-teal-navy">
                          Business Category *
                        </span>
                        <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
                          {(
                            [
                              {
                                id: "restaurant",
                                title: "Restaurant / Café",
                                desc: "Eateries, cafes & regional food",
                              },
                              {
                                id: "hotel",
                                title: "Hotel / Homestay",
                                desc: "Hotels, heritage stays & resorts",
                              },
                              {
                                id: "shop",
                                title: "Shop / Artisan",
                                desc: "Artisans, handlooms & local stores",
                              },
                              {
                                id: "guide",
                                title: "Tour Guide / Activity",
                                desc: "Guided walks & local experiences",
                              },
                            ] as const
                          ).map((cat) => {
                            const selected = form.category === cat.id;
                            return (
                              <button
                                key={cat.id}
                                type="button"
                                onClick={() => updateForm("category", cat.id)}
                                className={`flex items-start gap-3 rounded-2xl border-2 p-3.5 text-left transition-all cursor-pointer ${
                                  selected
                                    ? "border-primary bg-primary/5 shadow-2xs"
                                    : "border-border/80 bg-cream/40 hover:border-primary/50"
                                }`}
                              >
                                <span
                                  className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                                    selected
                                      ? "bg-primary text-primary-foreground"
                                      : "bg-card text-teal-navy border border-border"
                                  }`}
                                >
                                  {selected ? "✓" : cat.title[0]}
                                </span>
                                <div>
                                  <p className="text-sm font-semibold text-teal-navy">
                                    {cat.title}
                                  </p>
                                  <p className="text-[11px] text-muted-foreground">
                                    {cat.desc}
                                  </p>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Price Range + Operating Hours */}
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <span className="block text-xs font-semibold uppercase tracking-wider text-teal-navy">
                            Price Range
                          </span>
                          <div className="mt-1.5 grid grid-cols-3 gap-2">
                            {(
                              [
                                { id: "budget", symbol: "₹", label: "Budget" },
                                { id: "mid", symbol: "₹₹", label: "Mid" },
                                { id: "premium", symbol: "₹₹₹", label: "Premium" },
                              ] as const
                            ).map((tier) => (
                              <button
                                key={tier.id}
                                type="button"
                                onClick={() => updateForm("priceRange", tier.id)}
                                className={`flex flex-col items-center rounded-2xl border-2 py-2 text-center transition-all cursor-pointer ${
                                  form.priceRange === tier.id
                                    ? "border-primary bg-primary/5"
                                    : "border-border/80 bg-cream/40 hover:border-primary/40"
                                }`}
                              >
                                <span className="font-serif text-sm font-bold text-teal-navy">
                                  {tier.symbol}
                                </span>
                                <span className="text-[10px] font-medium text-muted-foreground">
                                  {tier.label}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor={hoursId}
                            className="block text-xs font-semibold uppercase tracking-wider text-teal-navy"
                          >
                            Operating Hours *
                          </label>
                          <select
                            id={hoursId}
                            value={isPresetHour ? form.operatingHours : "Custom"}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === "Custom") {
                                updateForm(
                                  "operatingHours",
                                  isPresetHour ? "" : form.operatingHours
                                );
                              } else {
                                updateForm("operatingHours", val);
                              }
                            }}
                            className="mt-1.5 h-11 w-full rounded-2xl border border-border bg-cream/60 px-3.5 text-sm text-foreground outline-none focus:border-primary"
                          >
                            {OPERATING_HOURS_PRESETS.map((preset) => (
                              <option key={preset} value={preset}>
                                {preset}
                              </option>
                            ))}
                          </select>
                          {!isPresetHour && (
                            <input
                              id={customHoursId}
                              type="text"
                              value={form.operatingHours}
                              onChange={(e) =>
                                updateForm("operatingHours", e.target.value)
                              }
                              placeholder="e.g. 9:30 AM - 9:30 PM (Closed Mon)"
                              className="mt-2 h-10 w-full rounded-xl border border-border bg-cream/60 px-3 text-xs text-foreground outline-none focus:border-primary"
                            />
                          )}
                          {fieldNotices.operatingHours && (
                            <p
                              role={isDemoMode ? undefined : "alert"}
                              className={`pt-1 text-xs ${
                                isDemoMode ? "font-medium text-teal-navy/85" : "text-destructive"
                              }`}
                            >
                              {isDemoMode
                                ? `Required in live mode: ${fieldNotices.operatingHours}`
                                : fieldNotices.operatingHours}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Shared Interest Tags */}
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="block text-xs font-semibold uppercase tracking-wider text-teal-navy">
                            Interest Tags * (pick at least 1)
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {form.interestTags.length} selected
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {interests.map((interest) => {
                            const selected = form.interestTags.includes(interest.id);
                            return (
                              <button
                                key={interest.id}
                                type="button"
                                onClick={() => toggleInterest(interest.id)}
                                className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                                  selected
                                    ? "bg-teal-navy text-primary-foreground shadow-2xs ring-2 ring-primary"
                                    : "border border-border/80 bg-cream/50 text-foreground hover:bg-secondary"
                                }`}
                              >
                                <span>{interest.label}</span>
                              </button>
                            );
                          })}
                        </div>
                        {fieldNotices.interestTags && (
                          <p
                            role={isDemoMode ? undefined : "alert"}
                            className={`pt-1.5 text-xs ${
                              isDemoMode ? "font-medium text-teal-navy/85" : "text-destructive"
                            }`}
                          >
                            {isDemoMode
                              ? `Required in live mode: ${fieldNotices.interestTags}`
                              : fieldNotices.interestTags}
                          </p>
                        )}
                      </div>

                      {/* Short Description (optional) */}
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
                          <span className="text-xs text-muted-foreground">
                            {form.description.length} / 200
                          </span>
                        </div>
                        <textarea
                          id={descriptionId}
                          rows={2}
                          maxLength={200}
                          value={form.description}
                          onChange={(e) =>
                            updateForm("description", e.target.value)
                          }
                          placeholder="What makes your shop, dishes, crafts, or stay special?"
                          className="mt-1.5 w-full resize-none rounded-2xl border border-border bg-cream/60 p-3 text-sm text-foreground outline-none focus:border-primary"
                        />
                      </div>
                    </div>
                  </section>

                  <LocationCard
                    shopBuildingNo={form.shopBuildingNo}
                    floor={form.floor}
                    area={form.area}
                    city={form.city}
                    state={form.state}
                    landmark={form.landmark}
                    address={form.address}
                    location={form.location}
                    errors={fieldNotices}
                    demoMode={isDemoMode}
                    onChangeField={(field, val) => updateForm(field, val)}
                    onChangeLocation={(loc) => updateForm("location", loc)}
                  />
                </div>
              )}

              {/* STEP 2: Owner & Tax Verification */}
              {currentStep === 2 && (
                <div className="space-y-5">
                  <section className="rounded-3xl border border-border/80 bg-card p-6 shadow-xs sm:p-7">
                    <div className="flex items-start gap-3 border-b border-border/60 pb-4">
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-teal-navy/10 text-teal-navy">
                        <svg
                          viewBox="0 0 24 24"
                          className="size-5 stroke-current fill-none stroke-2"
                          aria-hidden="true"
                        >
                          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                          <circle cx="12" cy="7" r="4" />
                        </svg>
                      </div>
                      <div>
                        <h2 className="font-serif text-lg font-semibold text-teal-navy">
                          Owner &amp; Contact
                        </h2>
                        <p className="text-xs text-muted-foreground">
                          Avero uses this information for official verification and traveller inquiries.
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor={ownerNameId}
                          className="block text-xs font-semibold uppercase tracking-wider text-teal-navy"
                        >
                          Owner Name *
                        </label>
                        <input
                          id={ownerNameId}
                          type="text"
                          value={form.ownerName}
                          onChange={(e) =>
                            updateForm("ownerName", e.target.value)
                          }
                          placeholder="Full name"
                          className={`mt-1.5 h-11 w-full rounded-2xl border bg-cream/60 px-4 text-sm text-foreground outline-none focus:border-primary ${
                            fieldNotices.ownerName
                              ? isDemoMode
                                ? "border-amber"
                                : "border-destructive"
                              : "border-border"
                          }`}
                        />
                        {fieldNotices.ownerName && (
                          <p
                            role={isDemoMode ? undefined : "alert"}
                            className={`pt-1 text-xs ${
                              isDemoMode ? "font-medium text-teal-navy/85" : "text-destructive"
                            }`}
                          >
                            {isDemoMode ? `Required in live mode: ${fieldNotices.ownerName}` : fieldNotices.ownerName}
                          </p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor={emailId}
                          className="block text-xs font-semibold uppercase tracking-wider text-teal-navy"
                        >
                          Email ID *
                        </label>
                        <input
                          id={emailId}
                          type="email"
                          value={form.contactEmail}
                          onChange={(e) =>
                            updateForm("contactEmail", e.target.value)
                          }
                          placeholder="owner@business.com"
                          className={`mt-1.5 h-11 w-full rounded-2xl border bg-cream/60 px-4 text-sm text-foreground outline-none focus:border-primary ${
                            fieldNotices.contactEmail
                              ? isDemoMode
                                ? "border-amber"
                                : "border-destructive"
                              : "border-border"
                          }`}
                        />
                        {fieldNotices.contactEmail && (
                          <p
                            role={isDemoMode ? undefined : "alert"}
                            className={`pt-1 text-xs ${
                              isDemoMode ? "font-medium text-teal-navy/85" : "text-destructive"
                            }`}
                          >
                            {isDemoMode ? `Required in live mode: ${fieldNotices.contactEmail}` : fieldNotices.contactEmail}
                          </p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor={phoneId}
                          className="block text-xs font-semibold uppercase tracking-wider text-teal-navy"
                        >
                          Phone Number *
                        </label>
                        <input
                          id={phoneId}
                          type="tel"
                          value={form.phone}
                          onChange={(e) => updateForm("phone", e.target.value)}
                          placeholder="e.g. 9845012345"
                          className={`mt-1.5 h-11 w-full rounded-2xl border bg-cream/60 px-4 text-sm text-foreground outline-none focus:border-primary ${
                            fieldNotices.phone
                              ? isDemoMode
                                ? "border-amber"
                                : "border-destructive"
                              : "border-border"
                          }`}
                        />
                        {fieldNotices.phone && (
                          <p
                            role={isDemoMode ? undefined : "alert"}
                            className={`pt-1 text-xs ${
                              isDemoMode ? "font-medium text-teal-navy/85" : "text-destructive"
                            }`}
                          >
                            {isDemoMode ? `Required in live mode: ${fieldNotices.phone}` : fieldNotices.phone}
                          </p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor={websiteId}
                          className="block text-xs font-semibold uppercase tracking-wider text-teal-navy"
                        >
                          Website / Social Link{" "}
                          <span className="ml-1 text-[10px] font-medium normal-case tracking-normal text-muted-foreground">
                            (optional)
                          </span>
                        </label>
                        <input
                          id={websiteId}
                          type="url"
                          value={form.websiteLink}
                          onChange={(e) =>
                            updateForm("websiteLink", e.target.value)
                          }
                          placeholder="https://yourwebsite.com"
                          className={`mt-1.5 h-11 w-full rounded-2xl border bg-cream/60 px-4 text-sm text-foreground outline-none focus:border-primary ${
                            fieldNotices.websiteLink
                              ? isDemoMode
                                ? "border-amber"
                                : "border-destructive"
                              : "border-border"
                          }`}
                        />
                        {fieldNotices.websiteLink && (
                          <p
                            role={isDemoMode ? undefined : "alert"}
                            className={`pt-1 text-xs ${
                              isDemoMode ? "font-medium text-teal-navy/85" : "text-destructive"
                            }`}
                          >
                            {isDemoMode ? `Required in live mode: ${fieldNotices.websiteLink}` : fieldNotices.websiteLink}
                          </p>
                        )}
                      </div>
                    </div>
                  </section>

                  <GstinVerificationCard
                    gstNumber={form.gstNumber}
                    noGstin={form.noGstin}
                    gstDetails={form.gstDetails}
                    gstConfirmed={form.gstConfirmed}
                    shopCity={form.city}
                    shopState={form.state}
                    error={fieldNotices.gstNumber}
                    confirmError={fieldNotices.gstConfirmed}
                    demoMode={isDemoMode}
                    onChangeGstNumber={(val) => {
                      updateForm("gstNumber", val);
                      updateForm("gstConfirmed", false);
                    }}
                    onToggleNoGstin={(checked) => {
                      setForm((prev) => ({
                        ...prev,
                        noGstin: checked,
                        gstNumber: checked ? "" : prev.gstNumber,
                        gstDetails: checked ? undefined : prev.gstDetails,
                        gstConfirmed: false,
                      }));
                      clearFieldError("gstNumber");
                      clearFieldError("gstConfirmed");
                    }}
                    onChangeGstDetails={(details) =>
                      updateForm("gstDetails", details)
                    }
                    onToggleConfirm={(checked) =>
                      updateForm("gstConfirmed", checked)
                    }
                  />
                </div>
              )}

              {/* STEP 3: Shop Photos */}
              {currentStep === 3 && (
                <ShopPhotosStep
                  photos={form.photos}
                  error={fieldNotices.photos}
                  demoMode={isDemoMode}
                  onChangePhotos={(nextPhotos) =>
                    updateForm("photos", nextPhotos)
                  }
                />
              )}

              {/* STEP 4: Review & Submit */}
              {currentStep === 4 && (
                <div className="space-y-5">
                  <VerificationChecklist
                    gstNumber={form.gstNumber}
                    noGstin={form.noGstin}
                    gstDetails={form.gstDetails}
                    city={form.city}
                    area={form.area}
                    state={form.state}
                    location={form.location}
                    photosCount={form.photos.length}
                    mode="preview"
                  />

                  {/* Summary Cards */}
                  <section className="rounded-3xl border border-border/80 bg-card p-6 shadow-xs sm:p-7 space-y-5">
                    <div className="flex items-center justify-between border-b border-border/60 pb-3">
                      <h2 className="font-serif text-lg font-semibold text-teal-navy">
                        1. Business Info &amp; Address
                      </h2>
                      <button
                        type="button"
                        onClick={() => setCurrentStep(1)}
                        className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                      >
                        Edit
                      </button>
                    </div>
                    <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                      <div>
                        <dt className="text-muted-foreground">Business Name</dt>
                        <dd className="mt-0.5 font-semibold text-teal-navy">
                          <ReviewValue value={form.name} />
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Category &amp; Price</dt>
                        <dd className="mt-0.5 font-medium capitalize text-foreground">
                          {form.category} • {form.priceRange}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Operating Hours</dt>
                        <dd className="mt-0.5 font-medium text-foreground">
                          <ReviewValue value={form.operatingHours} />
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Shop / Area / City</dt>
                        <dd className="mt-0.5 font-medium text-foreground">
                          <ReviewValue
                            value={[
                              form.shopBuildingNo,
                              form.floor,
                              form.area,
                              form.city,
                              form.state,
                            ]
                              .filter(Boolean)
                              .join(", ")}
                          />
                        </dd>
                      </div>
                      <div className="sm:col-span-2">
                        <dt className="text-muted-foreground">Interest Tags</dt>
                        <dd className="mt-1 flex flex-wrap gap-1.5">
                          {form.interestTags.length > 0 ? (
                            form.interestTags.map((tag) => (
                              <span
                                key={tag}
                                className="rounded-full bg-teal-navy px-2.5 py-0.5 text-[11px] font-medium capitalize text-primary-foreground"
                              >
                                {tag}
                              </span>
                            ))
                          ) : (
                            <MissingChip />
                          )}
                        </dd>
                      </div>
                      <div className="sm:col-span-2">
                        <dt className="text-muted-foreground">Full Address</dt>
                        <dd className="mt-0.5 font-medium text-foreground">
                          <ReviewValue value={form.address} />
                        </dd>
                      </div>
                      <div className="sm:col-span-2">
                        <dt className="text-muted-foreground">GPS Coordinates</dt>
                        <dd className="mt-0.5 font-mono text-foreground">
                          {form.location ? (
                            `${form.location.lat}, ${form.location.lng}${
                              form.location.accuracy
                                ? ` (±${form.location.accuracy} m)`
                                : ""
                            }`
                          ) : (
                            <MissingChip />
                          )}
                        </dd>
                      </div>
                    </dl>
                  </section>

                  <section className="rounded-3xl border border-border/80 bg-card p-6 shadow-xs sm:p-7 space-y-4">
                    <div className="flex items-center justify-between border-b border-border/60 pb-3">
                      <h2 className="font-serif text-lg font-semibold text-teal-navy">
                        2. Owner &amp; Tax Verification
                      </h2>
                      <button
                        type="button"
                        onClick={() => setCurrentStep(2)}
                        className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                      >
                        Edit
                      </button>
                    </div>
                    <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                      <div>
                        <dt className="text-muted-foreground">Owner</dt>
                        <dd className="mt-0.5 font-semibold text-foreground">
                          <ReviewValue value={form.ownerName} />
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Phone Number</dt>
                        <dd className="mt-0.5 font-medium text-foreground">
                          <ReviewValue value={form.phone} />
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Email ID</dt>
                        <dd className="mt-0.5 font-medium text-foreground">
                          <ReviewValue value={form.contactEmail} />
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Website / Social Link</dt>
                        <dd className="mt-0.5 break-all font-medium text-foreground">
                          <ReviewValue value={form.websiteLink} />
                        </dd>
                      </div>
                      <div className="sm:col-span-2">
                        <dt className="text-muted-foreground">GSTIN Status</dt>
                        <dd className="mt-0.5 font-medium text-foreground">
                          {form.noGstin ? (
                            "Small home business (No GSTIN)"
                          ) : isValidGstFormat(form.gstNumber) ? (
                            `${form.gstNumber} • ${decodedGstForReview?.stateName} (${
                              form.gstDetails?.isTestRecord
                                ? "Test record"
                                : form.gstDetails?.source === "live"
                                ? "Verified with GST records"
                                : "Format verified"
                            })`
                          ) : form.gstNumber ? (
                            form.gstNumber
                          ) : (
                            <MissingChip />
                          )}
                        </dd>
                      </div>
                    </dl>
                  </section>

                  <section className="rounded-3xl border border-border/80 bg-card p-6 shadow-xs sm:p-7 space-y-4">
                    <div className="flex items-center justify-between border-b border-border/60 pb-3">
                      <h2 className="font-serif text-lg font-semibold text-teal-navy">
                        3. Shop Photos ({form.photos.length})
                      </h2>
                      <button
                        type="button"
                        onClick={() => setCurrentStep(3)}
                        className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                      >
                        Edit
                      </button>
                    </div>
                    {form.photos.length > 0 ? (
                      <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
                        {form.photos.map((src, idx) => (
                          <div
                            key={`rev-${idx}`}
                            className="aspect-square overflow-hidden rounded-xl border border-border/70 bg-cream"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={src}
                              alt={`Shop preview ${idx + 1}`}
                              className="h-full w-full object-cover"
                            />
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="flex items-center justify-between rounded-2xl border border-dashed border-amber/60 bg-amber/10 px-4 py-3 text-xs text-teal-navy">
                        <span>No shop photos uploaded yet.</span>
                        <MissingChip />
                      </div>
                    )}
                  </section>

                  {/* Final confirmation checkbox */}
                  <div className="rounded-3xl border border-border/80 bg-card p-5 shadow-xs">
                    <label
                      htmlFor={confirmedCheckboxId}
                      className="flex items-start gap-3 cursor-pointer"
                    >
                      <input
                        id={confirmedCheckboxId}
                        type="checkbox"
                        checked={form.confirmed}
                        onChange={(e) =>
                          updateForm("confirmed", e.target.checked)
                        }
                        className="mt-0.5 size-4 rounded text-primary focus:ring-primary cursor-pointer"
                      />
                      <span className="text-xs font-semibold text-teal-navy">
                        I confirm these details and photos belong to my business and are accurate.
                      </span>
                    </label>
                    {fieldNotices.confirmed && (
                      <p
                        role={isDemoMode ? undefined : "alert"}
                        className={`pt-2 text-xs ${
                          isDemoMode ? "font-medium text-teal-navy/85" : "text-destructive"
                        }`}
                      >
                        {isDemoMode
                          ? `Required in live mode: ${fieldNotices.confirmed}`
                          : fieldNotices.confirmed}
                      </p>
                    )}

                    {isSubmitting && (
                      <div
                        role="status"
                        className="mt-4 flex items-center gap-3 rounded-2xl border border-teal-navy/25 bg-teal-navy/5 p-3.5 text-xs font-semibold text-teal-navy"
                      >
                        <svg
                          viewBox="0 0 24 24"
                          className="size-4 shrink-0 stroke-current fill-none stroke-2 animate-spin"
                          aria-hidden="true"
                        >
                          <path d="M21 12a9 9 0 1 1-6.219-8.56" />
                        </svg>
                        <span>
                          Checking your listing and computing trust score… (up to 30 seconds)
                        </span>
                      </div>
                    )}

                    {submitError && (
                      <div
                        role="alert"
                        className="mt-4 rounded-2xl border border-destructive/40 bg-destructive/10 p-3.5 text-xs font-semibold text-destructive"
                      >
                        {submitError}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Bottom Navigation Bar (Screenshot-inspired: Previous, centered dots + Page X of 4, Next/Submit) */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-border/80 bg-card px-5 py-4 shadow-xs">
                <button
                  type="button"
                  disabled={currentStep === 1}
                  onClick={handlePrevious}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border border-border px-5 text-xs font-semibold transition-colors ${
                    currentStep === 1
                      ? "opacity-40 cursor-not-allowed text-muted-foreground"
                      : "text-teal-navy hover:bg-secondary cursor-pointer"
                  }`}
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="size-4 stroke-current fill-none stroke-2"
                    aria-hidden="true"
                  >
                    <path d="m15 18-6-6 6-6" />
                  </svg>
                  <span>Previous</span>
                </button>

                <div className="flex flex-col items-center gap-1">
                  <div className="flex items-center gap-1.5">
                    {STEPS.map((s) => (
                      <span
                        key={s.number}
                        className={`h-2 rounded-full transition-all ${
                          s.number === currentStep
                            ? "w-5 bg-primary"
                            : s.number < currentStep
                            ? "w-2 bg-emerald-600"
                            : "w-2 bg-border"
                        }`}
                      />
                    ))}
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Page {currentStep} of 4
                  </span>
                </div>

                {currentStep < 4 ? (
                  <button
                    type="button"
                    onClick={handleNext}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-teal-navy px-6 text-xs font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 cursor-pointer"
                  >
                    <span>Next</span>
                    <svg
                      viewBox="0 0 24 24"
                      className="size-4 stroke-current fill-none stroke-2"
                      aria-hidden="true"
                    >
                      <path d="m9 18 6-6-6-6" />
                    </svg>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => void handleFinalSubmit()}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-primary px-6 text-xs font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    <span>
                      {isSubmitting
                        ? "Checking…"
                        : isEditMode
                        ? "Resubmit Listing"
                        : "Submit Listing"}
                    </span>
                    <svg
                      viewBox="0 0 24 24"
                      className="size-4 stroke-current fill-none stroke-2"
                      aria-hidden="true"
                    >
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </button>
                )}
              </div>
            </div>
          </div>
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
