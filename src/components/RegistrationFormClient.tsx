'use client';

import { motion } from 'framer-motion';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Mail,
  QrCode,
  UserCheck,
} from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { FormEvent, Suspense, useEffect, useMemo, useState } from 'react';
import { BrandMark } from '@/components/BrandMark';
import { ApiError, apiRequest } from '@/lib/api';
import {
  FormFieldConfig,
  PublicEventConfig,
  RegistrationResponse,
} from '@/lib/types';

const EASE = [0.22, 1, 0.36, 1] as const;

const BUILT_IN_KEYS = new Set([
  'fullName',
  'email',
  'phone',
  'city',
  'collegeName',
  'courseDegree',
  'yearOfStudy',
  'linkedinUrl',
  'approachedBy',
]);

const FULL_WIDTH_KEYS = new Set([
  'fullName',
  'city',
  'collegeName',
  'linkedinUrl',
  'approachedBy',
]);

function RegisterFormContent() {
  const searchParams = useSearchParams();
  const sourceParam = searchParams.get('source') || undefined;
  const utmSource = searchParams.get('utm_source') || undefined;
  const utmMedium = searchParams.get('utm_medium') || undefined;
  const utmCampaign = searchParams.get('utm_campaign') || undefined;
  const refParam = searchParams.get('ref')?.trim().toUpperCase() || undefined;

  const [config, setConfig] = useState<PublicEventConfig | null>(null);
  const [refValid, setRefValid] = useState<boolean>(false);
  const [loadingInit, setLoadingInit] = useState(true);
  const [initError, setInitError] = useState<string | null>(null);

  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [consentedToDataProcessing, setConsentedToDataProcessing] = useState(false);
  const [website, setWebsite] = useState(''); // Honeypot

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState<RegistrationResponse | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);

  async function loadConfig() {
    setLoadingInit(true);
    setInitError(null);
    try {
      const cfg = await apiRequest<PublicEventConfig>('/public/config');
      setConfig(cfg);

      if (refParam) {
        const refCheck = await apiRequest<{ valid: boolean }>(
          `/public/referral/${encodeURIComponent(refParam)}`
        ).catch(() => ({ valid: false }));
        setRefValid(refCheck.valid);
      }
    } catch (err) {
      setInitError(
        err instanceof Error
          ? err.message
          : 'Unable to load registration form right now'
      );
    } finally {
      setLoadingInit(false);
    }
  }

  useEffect(() => {
    loadConfig();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refParam]);

  const activeFields: FormFieldConfig[] = useMemo(() => {
    if (!config?.registrationFields) return [];
    return config.registrationFields.filter((f) => f.enabled);
  }, [config]);

  function validateClient(): Record<string, string> {
    const errors: Record<string, string> = {};

    for (const field of activeFields) {
      const val = (fieldValues[field.key] || '').trim();
      if (field.required && !val) {
        errors[field.key] = `${field.label} is required`;
        continue;
      }
      if (!val) continue;

      if (field.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
        errors[field.key] = 'Please enter a valid email address';
      } else if (field.type === 'tel') {
        const digits = val.replace(/\D/g, '');
        if (digits.length < 10 || digits.length > 15) {
          errors[field.key] = 'Enter a valid 10 to 15 digit phone or WhatsApp number';
        }
      } else if (field.type === 'url') {
        try {
          const url = new URL(val);
          if (!(url.protocol === 'https:' || url.protocol === 'http:')) {
            errors[field.key] = 'Enter a valid URL starting with https://';
          }
        } catch {
          errors[field.key] = 'Enter a valid URL starting with https://';
        }
      } else if (field.type === 'number' && Number.isNaN(Number(val))) {
        errors[field.key] = `${field.label} must be a valid number`;
      } else if (
        field.isBuiltIn &&
        ['fullName', 'city', 'collegeName', 'courseDegree'].includes(field.key) &&
        val.length < 2
      ) {
        errors[field.key] = `${field.label} must be at least 2 characters`;
      }
    }

    if (!agreedToTerms) {
      errors.agreedToTerms = 'Agreement to Terms and Conditions is required';
    }
    if (!consentedToDataProcessing) {
      errors.consentedToDataProcessing =
        'Consent to processing registration information is required';
    }

    return errors;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitError(null);
    const errors = validateClient();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    setSubmitting(true);
    try {
      const builtInPayload: Record<string, string> = {};
      const customFieldsPayload: Record<string, string> = {};

      for (const field of activeFields) {
        const val = (fieldValues[field.key] || '').trim();
        if (!val) continue;
        if (field.isBuiltIn || BUILT_IN_KEYS.has(field.key)) {
          builtInPayload[field.key] = val;
        } else {
          customFieldsPayload[field.key] = val;
        }
      }

      const payload = {
        ...builtInPayload,
        ...(Object.keys(customFieldsPayload).length > 0
          ? { customFields: customFieldsPayload }
          : {}),
        agreedToTerms,
        consentedToDataProcessing,
        ...(sourceParam === 'qr' || utmSource === 'qr' ? { source: 'qr' } : {}),
        ...(utmSource ? { utmSource } : {}),
        ...(utmMedium ? { utmMedium } : {}),
        ...(utmCampaign ? { utmCampaign } : {}),
        ...(refParam ? { ref: refParam } : {}),
        website,
      };

      const result = await apiRequest<RegistrationResponse>('/registrations', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      setConfirmation(result);
    } catch (err) {
      if (err instanceof ApiError) {
        setSubmitError(err.message);
        if (err.details) {
          const mapped: Record<string, string> = {};
          for (const [key, messages] of Object.entries(err.details)) {
            if (messages && messages.length > 0) {
              mapped[key] = messages[0];
            }
          }
          setFieldErrors(mapped);
        }
      } else {
        setSubmitError('Unable to submit registration right now. Please try again');
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function copyApplicationId() {
    if (!confirmation) return;
    await navigator.clipboard.writeText(confirmation.applicationId);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  }

  function resetForNewRegistration() {
    setConfirmation(null);
    setFieldValues({});
    setAgreedToTerms(false);
    setConsentedToDataProcessing(false);
    setWebsite('');
    setFieldErrors({});
    setSubmitError(null);
  }

  const isQrFlow = sourceParam === 'qr' || utmSource?.toLowerCase() === 'qr';

  return (
    <div className="min-h-screen overflow-x-clip bg-[var(--bg-page)] text-[var(--text-primary)]">
      <header className="border-b border-[var(--border-hairline)] bg-[var(--bg-page)]">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between gap-3 px-4 sm:px-6">
          <BrandMark eventName={config?.eventName || 'Nexcore Institute'} />
          <span className="hidden font-mono text-[12px] text-[var(--text-muted)] sm:inline">
            Campus Ambassador Registration
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-8 sm:px-6 sm:py-12">
        {loadingInit ? (
          <div className="space-y-4 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 sm:p-8">
            <div className="h-6 w-48 rounded-[6px] bg-[var(--bg-raised)]" />
            <div className="h-4 w-3/4 max-w-72 rounded-[6px] bg-[var(--bg-raised)]" />
            <div className="mt-6 space-y-3">
              <div className="h-11 w-full rounded-[8px] bg-[var(--bg-raised)]" />
              <div className="h-11 w-full rounded-[8px] bg-[var(--bg-raised)]" />
              <div className="h-11 w-full rounded-[8px] bg-[var(--bg-raised)]" />
            </div>
          </div>
        ) : initError || !config ? (
          <div className="rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 sm:p-8">
            <h1 className="text-[20px] font-medium sm:text-[22px]">
              Registration temporarily unavailable
            </h1>
            <p className="mt-2 text-[14px] text-[var(--text-secondary)] sm:text-[15px]">
              {initError || 'Could not retrieve program configuration.'}
            </p>
            <button
              type="button"
              onClick={loadConfig}
              className="mt-6 inline-flex h-10 w-full items-center justify-center rounded-[8px] bg-[var(--text-primary)] px-4 text-[14px] font-medium text-[var(--bg-card)] sm:w-auto"
            >
              Retry connection
            </button>
          </div>
        ) : confirmation ? (
          <motion.section
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: EASE }}
            className="rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 shadow-[0_8px_24px_rgba(31,27,22,0.05)] sm:p-8"
          >
            <div className="flex items-start gap-3 sm:items-center">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[var(--positive-soft)] text-[var(--positive)]">
                <CheckCircle2 className="h-5 w-5" strokeWidth={1.5} />
              </span>
              <div className="min-w-0">
                <p className="font-mono text-[12px] text-[var(--text-muted)]">
                  Registration confirmed
                </p>
                <h1 className="font-serif text-[24px] font-normal leading-tight text-[var(--text-primary)] break-words sm:text-[28px]">
                  Thank you, {confirmation.fullName}
                </h1>
              </div>
            </div>

            <div className="mt-6 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] p-4 sm:p-5">
              <p className="text-[12px] text-[var(--text-muted)]">Unique registration ID</p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <span className="font-mono text-[16px] font-medium text-[var(--text-primary)] tabular-nums sm:text-[18px]">
                  {confirmation.applicationId}
                </span>
                <button
                  type="button"
                  onClick={copyApplicationId}
                  className="inline-flex h-7 items-center gap-1 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2 text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  aria-label="Copy registration ID"
                >
                  {copiedId ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[var(--positive)]" strokeWidth={1.5} />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" strokeWidth={1.5} />
                      Copy
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="mt-5 flex items-start gap-3 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-4">
              <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" strokeWidth={1.5} />
              <p className="text-[14px] leading-[1.6] text-[var(--text-secondary)]">
                Your registration has been recorded in the portal. Please keep your Registration ID above for your records.
              </p>
            </div>

            <div className="mt-7 flex flex-col items-stretch justify-between gap-4 border-t border-[var(--border-hairline)] pt-5 sm:flex-row sm:items-center">
              <span className="text-[13px] text-[var(--text-muted)]">
                {config.eventName} · {config.eventDates}
              </span>
              <button
                type="button"
                onClick={resetForNewRegistration}
                className="inline-flex h-10 w-full items-center justify-center rounded-[8px] bg-[var(--text-primary)] px-4 text-[14px] font-medium text-[var(--bg-card)] transition-colors duration-150 hover:bg-[var(--accent)] sm:w-auto"
              >
                Submit another registration
              </button>
            </div>
          </motion.section>
        ) : !config.canAcceptRegistrations ? (
          <section className="rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 sm:p-8">
            <span className="inline-flex items-center gap-2 rounded-[6px] bg-[var(--negative-soft)] px-3 py-1 text-[13px] font-medium text-[var(--negative)]">
              Registrations closed
            </span>
            <h1 className="mt-4 font-serif text-[26px] font-normal leading-tight text-[var(--text-primary)] sm:text-[32px]">
              Registrations are no longer open
            </h1>
            <p className="mt-3 text-[15px] leading-[1.6] text-[var(--text-secondary)]">
              {config.closedMessage}
            </p>
            <div className="mt-6 border-t border-[var(--border-hairline)] pt-5 text-[14px] text-[var(--text-secondary)] break-words">
              Questions? Reach out to {config.contact.email}
            </div>
          </section>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: EASE }}
          >
            <div className="mb-6 sm:mb-8">
              <div className="flex flex-wrap items-center gap-2.5">
                {isQrFlow && (
                  <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1 text-[12px] text-[var(--text-secondary)]">
                    <QrCode className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.5} />
                    Campus QR registration
                  </span>
                )}
                {refParam && refValid && (
                  <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--positive)]/25 bg-[var(--positive-soft)] px-2.5 py-1 font-mono text-[12px] text-[var(--positive)]">
                    <UserCheck className="h-3.5 w-3.5" strokeWidth={1.5} />
                    Referral {refParam} applied
                  </span>
                )}
              </div>

              <h1 className="mt-3 font-serif text-[28px] font-normal leading-[1.12] tracking-[-0.02em] text-[var(--text-primary)] sm:text-[36px]">
                Campus Ambassador registration
              </h1>
              <p className="mt-2 text-[14px] leading-[1.6] text-[var(--text-secondary)] sm:text-[15px]">
                Complete your details below for {config.eventName}.
              </p>
            </div>

            {submitError && (
              <div
                role="alert"
                className="mb-6 flex items-start gap-3 rounded-[10px] border border-[var(--negative)]/30 bg-[var(--negative-soft)] p-4 text-[14px] text-[var(--negative)]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} />
                <span>{submitError}</span>
              </div>
            )}

            <form
              onSubmit={handleSubmit}
              noValidate
              className="space-y-6 rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4 sm:space-y-8 sm:p-8"
            >
              {/* Hidden honeypot field for bot mitigation */}
              <div className="hidden" aria-hidden="true">
                <label htmlFor="website">Website</label>
                <input
                  id="website"
                  name="website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                />
              </div>

              {/* Dynamic Registration Fields */}
              <fieldset className="space-y-4">
                <legend className="text-[16px] font-medium text-[var(--text-primary)]">
                  Registration details
                </legend>

                <div className="grid gap-4 sm:grid-cols-2">
                  {activeFields.map((field) => {
                    const value = fieldValues[field.key] || '';
                    const errorMsg = fieldErrors[field.key];
                    const spanFull =
                      field.type === 'textarea' || FULL_WIDTH_KEYS.has(field.key);

                    return (
                      <div
                        key={field.key}
                        className={spanFull ? 'sm:col-span-2' : ''}
                      >
                        <label
                          htmlFor={`field-${field.key}`}
                          className="block text-[13px] font-medium text-[var(--text-secondary)]"
                        >
                          {field.label}{' '}
                          {field.required ? (
                            <span className="text-[var(--accent)]">*</span>
                          ) : (
                            <span className="font-normal text-[var(--text-muted)]">
                              (Optional)
                            </span>
                          )}
                        </label>

                        {field.type === 'select' ? (
                          <select
                            id={`field-${field.key}`}
                            required={field.required}
                            value={value}
                            onChange={(e) =>
                              setFieldValues((prev) => ({
                                ...prev,
                                [field.key]: e.target.value,
                              }))
                            }
                            className="mt-1.5 h-11 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 text-[15px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)] focus:outline-none"
                          >
                            <option value="">
                              {field.placeholder || `Select ${field.label.toLowerCase()}`}
                            </option>
                            {(field.options || []).map((option) => (
                              <option key={option} value={option}>
                                {option}
                              </option>
                            ))}
                          </select>
                        ) : field.type === 'textarea' ? (
                          <textarea
                            id={`field-${field.key}`}
                            rows={3}
                            required={field.required}
                            value={value}
                            onChange={(e) =>
                              setFieldValues((prev) => ({
                                ...prev,
                                [field.key]: e.target.value,
                              }))
                            }
                            placeholder={field.placeholder || ''}
                            className="mt-1.5 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-3.5 text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)] focus:outline-none"
                          />
                        ) : (
                          <input
                            id={`field-${field.key}`}
                            type={field.type}
                            required={field.required}
                            value={value}
                            onChange={(e) =>
                              setFieldValues((prev) => ({
                                ...prev,
                                [field.key]: e.target.value,
                              }))
                            }
                            placeholder={field.placeholder || ''}
                            className="mt-1.5 h-11 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3.5 text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)] focus:outline-none"
                          />
                        )}

                        {errorMsg && (
                          <p className="mt-1 text-[12px] text-[var(--negative)]">
                            {errorMsg}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </fieldset>

              <hr className="border-[var(--border-hairline)]" />

              {/* Consent */}
              <fieldset className="space-y-3">
                <legend className="text-[16px] font-medium text-[var(--text-primary)]">
                  Consent
                </legend>

                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={agreedToTerms}
                    onChange={(e) => setAgreedToTerms(e.target.checked)}
                    className="mt-1 h-4 w-4 rounded-[4px] border-[var(--border-strong)] accent-[var(--accent)]"
                  />
                  <span className="text-[14px] leading-[1.5] text-[var(--text-secondary)]">
                    I agree to the{' '}
                    <button
                      type="button"
                      onClick={() => setShowTermsModal(true)}
                      className="underline decoration-[var(--border-strong)] underline-offset-2 hover:text-[var(--text-primary)]"
                    >
                      Terms and Conditions
                    </button>{' '}
                    of the Campus Ambassador Program.
                  </span>
                </label>
                {fieldErrors.agreedToTerms && (
                  <p className="text-[12px] text-[var(--negative)]">
                    {fieldErrors.agreedToTerms}
                  </p>
                )}

                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={consentedToDataProcessing}
                    onChange={(e) => setConsentedToDataProcessing(e.target.checked)}
                    className="mt-1 h-4 w-4 rounded-[4px] border-[var(--border-strong)] accent-[var(--accent)]"
                  />
                  <span className="text-[14px] leading-[1.5] text-[var(--text-secondary)]">
                    I consent to the processing of my registration information for program communication and attribution.
                  </span>
                </label>
                {fieldErrors.consentedToDataProcessing && (
                  <p className="text-[12px] text-[var(--negative)]">
                    {fieldErrors.consentedToDataProcessing}
                  </p>
                )}
              </fieldset>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex h-12 w-full items-center justify-center rounded-[8px] bg-[var(--accent)] px-6 text-[15px] font-medium text-[var(--bg-card)] transition-colors duration-150 hover:bg-[var(--accent-hover)] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting ? 'Submitting registration...' : 'Submit registration'}
                </button>
              </div>
            </form>
          </motion.div>
        )}
      </main>

      {showTermsModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="terms-title"
        >
          <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 shadow-xl sm:p-6">
            <h2 id="terms-title" className="text-[18px] font-medium text-[var(--text-primary)]">
              Campus Ambassador Terms and Conditions
            </h2>
            <div className="mt-3 space-y-2.5 text-[14px] leading-[1.6] text-[var(--text-secondary)]">
              <p>
                1. All details submitted must be accurate and belong to the registrant. Duplicate email or phone submissions are automatically declined.
              </p>
              <p>
                2. Registration records source attribution (QR scan or direct) and optional outreach attribution for program coordinators.
              </p>
              <p>
                3. Applicant personal data is restricted to authorized program administrators and is never published on public endpoints.
              </p>
            </div>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowTermsModal(false)}
                className="inline-flex h-9 items-center rounded-[8px] bg-[var(--text-primary)] px-4 text-[13px] font-medium text-[var(--bg-card)]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function RegistrationFormClient() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[var(--bg-page)] text-[14px] text-[var(--text-secondary)]">
          Loading registration form...
        </div>
      }
    >
      <RegisterFormContent />
    </Suspense>
  );
}
