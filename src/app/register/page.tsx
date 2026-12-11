'use client';

import { motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Mail,
  QrCode,
  UserCheck,
} from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { FormEvent, Suspense, useEffect, useState } from 'react';
import { BrandMark } from '@/components/BrandMark';
import { ApiError, apiRequest } from '@/lib/api';
import {
  PublicEventConfig,
  RegistrationResponse,
  YEAR_OF_STUDY_OPTIONS,
  YearOfStudy,
} from '@/lib/types';

const EASE = [0.22, 1, 0.36, 1] as const;

interface FormState {
  fullName: string;
  email: string;
  phone: string;
  city: string;
  collegeName: string;
  courseDegree: string;
  yearOfStudy: YearOfStudy | '';
  linkedinUrl: string;
  approachedBy: string;
  agreedToTerms: boolean;
  consentedToDataProcessing: boolean;
  website: string; // Honeypot
}

const INITIAL_FORM: FormState = {
  fullName: '',
  email: '',
  phone: '',
  city: '',
  collegeName: '',
  courseDegree: '',
  yearOfStudy: '',
  linkedinUrl: '',
  approachedBy: '',
  agreedToTerms: false,
  consentedToDataProcessing: false,
  website: '',
};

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

  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState<RegistrationResponse | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);

  useEffect(() => {
    async function load() {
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
    load();
  }, [refParam]);

  function validateClient(): Record<string, string> {
    const errors: Record<string, string> = {};

    if (form.fullName.trim().length < 2) {
      errors.fullName = 'Full name must be at least 2 characters';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      errors.email = 'Please enter a valid email address';
    }
    const phoneDigits = form.phone.replace(/\D/g, '');
    if (phoneDigits.length < 10 || phoneDigits.length > 15) {
      errors.phone = 'Enter a valid 10 to 15 digit phone or WhatsApp number';
    }
    if (form.city.trim().length < 2) {
      errors.city = 'City is required';
    }
    if (form.collegeName.trim().length < 2) {
      errors.collegeName = 'College or institute name is required';
    }
    if (form.courseDegree.trim().length < 2) {
      errors.courseDegree = 'Course or degree is required';
    }
    if (!form.yearOfStudy) {
      errors.yearOfStudy = 'Please select your current year of study';
    }
    if (form.linkedinUrl.trim()) {
      try {
        const url = new URL(form.linkedinUrl.trim());
        if (
          !(url.protocol === 'https:' || url.protocol === 'http:') ||
          !url.hostname.toLowerCase().includes('linkedin.com')
        ) {
          errors.linkedinUrl = 'Enter a valid LinkedIn URL (linkedin.com)';
        }
      } catch {
        errors.linkedinUrl = 'Enter a valid LinkedIn URL starting with https://';
      }
    }
    if (form.approachedBy.trim().length > 120) {
      errors.approachedBy = 'Approached by must be 120 characters or fewer';
    }
    if (!form.agreedToTerms) {
      errors.agreedToTerms = 'Agreement to Terms and Conditions is required';
    }
    if (!form.consentedToDataProcessing) {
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
      const payload = {
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        city: form.city.trim(),
        collegeName: form.collegeName.trim(),
        courseDegree: form.courseDegree.trim(),
        yearOfStudy: form.yearOfStudy,
        linkedinUrl: form.linkedinUrl.trim(),
        ...(form.approachedBy.trim()
          ? { approachedBy: form.approachedBy.trim() }
          : {}),
        agreedToTerms: form.agreedToTerms,
        consentedToDataProcessing: form.consentedToDataProcessing,
        ...(sourceParam === 'qr' || utmSource === 'qr' ? { source: 'qr' } : {}),
        ...(utmSource ? { utmSource } : {}),
        ...(utmMedium ? { utmMedium } : {}),
        ...(utmCampaign ? { utmCampaign } : {}),
        ...(refParam ? { ref: refParam } : {}),
        website: form.website,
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
        setSubmitError('Unable to submit application right now. Please try again');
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

  const isQrFlow = sourceParam === 'qr' || utmSource?.toLowerCase() === 'qr';

  return (
    <div className="min-h-screen overflow-x-clip bg-[var(--bg-page)] text-[var(--text-primary)]">
      <header className="border-b border-[var(--border-hairline)] bg-[var(--bg-page)]">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between gap-3 px-4 sm:px-6">
          <BrandMark eventName={config?.eventName || 'Meridian Summit 2026'} />
          <Link
            href="/"
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[13px] text-[var(--text-secondary)] transition-colors duration-150 hover:text-[var(--text-primary)] sm:text-[14px]"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
            Back to program
          </Link>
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
            <h1 className="text-[20px] font-medium sm:text-[22px]">Registration temporarily unavailable</h1>
            <p className="mt-2 text-[14px] text-[var(--text-secondary)] sm:text-[15px]">
              {initError || 'Could not retrieve program configuration.'}
            </p>
            <Link
              href="/"
              className="mt-6 inline-flex h-10 w-full items-center justify-center rounded-[8px] bg-[var(--text-primary)] px-4 text-[14px] font-medium text-[var(--bg-card)] sm:w-auto"
            >
              Return to home
            </Link>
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
                  Application submitted, {confirmation.fullName}
                </h1>
              </div>
            </div>

            <div className="mt-6 grid gap-4 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] p-4 sm:grid-cols-2 sm:p-5">
              <div>
                <p className="text-[12px] text-[var(--text-muted)]">Unique application ID</p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[16px] font-medium text-[var(--text-primary)] tabular-nums sm:text-[18px]">
                    {confirmation.applicationId}
                  </span>
                  <button
                    type="button"
                    onClick={copyApplicationId}
                    className="inline-flex h-7 items-center gap-1 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2 text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    aria-label="Copy application ID"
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

              <div>
                <p className="text-[12px] text-[var(--text-muted)]">Application status</p>
                <p className="mt-1.5 inline-flex items-center gap-2 text-[15px] font-medium text-[var(--warning)]">
                  <span className="h-2 w-2 rounded-full bg-[var(--warning)]" />
                  {confirmation.status}
                </p>
              </div>
            </div>

            <div className="mt-5 flex items-start gap-3 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-4">
              <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" strokeWidth={1.5} />
              <p className="text-[14px] leading-[1.6] text-[var(--text-secondary)]">
                {confirmation.confirmationEmailSent
                  ? 'A confirmation email with your Application ID has been sent to your registered email address.'
                  : 'Your application is saved in our database. Email delivery is currently queued or unavailable on this server, so please save your Application ID above for your records.'}
              </p>
            </div>

            <div className="mt-5 rounded-[10px] border border-[var(--accent)]/25 bg-[var(--accent-soft)] p-4">
              <p className="text-[14px] font-medium text-[var(--text-primary)]">
                Important selection notice
              </p>
              <p className="mt-1 text-[14px] leading-[1.6] text-[var(--text-secondary)]">
                Submitting this registration places your application in Pending Review and does not guarantee selection as a Campus Ambassador. Our organizing committee reviews applications and notifies approved ambassadors by email with their Ambassador ID and referral link.
              </p>
            </div>

            <div className="mt-7 flex flex-col items-stretch justify-between gap-4 border-t border-[var(--border-hairline)] pt-5 sm:flex-row sm:items-center">
              <span className="text-[13px] text-[var(--text-muted)]">
                {config.eventName} · {config.eventDates}
              </span>
              <Link
                href="/"
                className="inline-flex h-10 w-full items-center justify-center rounded-[8px] bg-[var(--text-primary)] px-4 text-[14px] font-medium text-[var(--bg-card)] transition-colors duration-150 hover:bg-[var(--accent)] sm:w-auto"
              >
                Return to program page
              </Link>
            </div>
          </motion.section>
        ) : !config.canAcceptRegistrations ? (
          <section className="rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 sm:p-8">
            <span className="inline-flex items-center gap-2 rounded-[6px] bg-[var(--negative-soft)] px-3 py-1 text-[13px] font-medium text-[var(--negative)]">
              Registrations closed
            </span>
            <h1 className="mt-4 font-serif text-[26px] font-normal leading-tight text-[var(--text-primary)] sm:text-[32px]">
              Applications are no longer open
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
                Campus Ambassador application
              </h1>
              <p className="mt-2 text-[14px] leading-[1.6] text-[var(--text-secondary)] sm:text-[15px]">
                Complete your personal and academic details below. Applications are reviewed by the {config.eventName} team.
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
                  value={form.website}
                  onChange={(e) => setForm({ ...form, website: e.target.value })}
                />
              </div>

              {/* Section 1: Personal Information */}
              <fieldset className="space-y-4">
                <legend className="text-[16px] font-medium text-[var(--text-primary)]">
                  Personal information
                </legend>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="fullName"
                      className="block text-[13px] font-medium text-[var(--text-secondary)]"
                    >
                      Full Name <span className="text-[var(--accent)]">*</span>
                    </label>
                    <input
                      id="fullName"
                      type="text"
                      required
                      value={form.fullName}
                      onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                      placeholder="Riya Kulkarni"
                      className="mt-1.5 h-11 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3.5 text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)] focus:outline-none"
                    />
                    {fieldErrors.fullName && (
                      <p className="mt-1 text-[12px] text-[var(--negative)]">
                        {fieldErrors.fullName}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="email"
                      className="block text-[13px] font-medium text-[var(--text-secondary)]"
                    >
                      Email Address <span className="text-[var(--accent)]">*</span>
                    </label>
                    <input
                      id="email"
                      type="email"
                      required
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      placeholder="riya@college.edu"
                      className="mt-1.5 h-11 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3.5 text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)] focus:outline-none"
                    />
                    {fieldErrors.email && (
                      <p className="mt-1 text-[12px] text-[var(--negative)]">
                        {fieldErrors.email}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="phone"
                      className="block text-[13px] font-medium text-[var(--text-secondary)]"
                    >
                      Phone / WhatsApp Number <span className="text-[var(--accent)]">*</span>
                    </label>
                    <input
                      id="phone"
                      type="tel"
                      required
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      placeholder="+91 98201 44510"
                      className="mt-1.5 h-11 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3.5 text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)] focus:outline-none"
                    />
                    {fieldErrors.phone && (
                      <p className="mt-1 text-[12px] text-[var(--negative)]">
                        {fieldErrors.phone}
                      </p>
                    )}
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="city"
                      className="block text-[13px] font-medium text-[var(--text-secondary)]"
                    >
                      City <span className="text-[var(--accent)]">*</span>
                    </label>
                    <input
                      id="city"
                      type="text"
                      required
                      value={form.city}
                      onChange={(e) => setForm({ ...form, city: e.target.value })}
                      placeholder="Mumbai"
                      className="mt-1.5 h-11 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3.5 text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)] focus:outline-none"
                    />
                    {fieldErrors.city && (
                      <p className="mt-1 text-[12px] text-[var(--negative)]">
                        {fieldErrors.city}
                      </p>
                    )}
                  </div>
                </div>
              </fieldset>

              <hr className="border-[var(--border-hairline)]" />

              {/* Section 2: Academic Information */}
              <fieldset className="space-y-4">
                <legend className="text-[16px] font-medium text-[var(--text-primary)]">
                  Academic information
                </legend>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="collegeName"
                      className="block text-[13px] font-medium text-[var(--text-secondary)]"
                    >
                      College / Institute Name <span className="text-[var(--accent)]">*</span>
                    </label>
                    <input
                      id="collegeName"
                      type="text"
                      required
                      value={form.collegeName}
                      onChange={(e) => setForm({ ...form, collegeName: e.target.value })}
                      placeholder="Indian Institute of Technology Bombay"
                      className="mt-1.5 h-11 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3.5 text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)] focus:outline-none"
                    />
                    {fieldErrors.collegeName && (
                      <p className="mt-1 text-[12px] text-[var(--negative)]">
                        {fieldErrors.collegeName}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="courseDegree"
                      className="block text-[13px] font-medium text-[var(--text-secondary)]"
                    >
                      Course / Degree <span className="text-[var(--accent)]">*</span>
                    </label>
                    <input
                      id="courseDegree"
                      type="text"
                      required
                      value={form.courseDegree}
                      onChange={(e) => setForm({ ...form, courseDegree: e.target.value })}
                      placeholder="B.Tech Computer Science"
                      className="mt-1.5 h-11 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3.5 text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)] focus:outline-none"
                    />
                    {fieldErrors.courseDegree && (
                      <p className="mt-1 text-[12px] text-[var(--negative)]">
                        {fieldErrors.courseDegree}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="yearOfStudy"
                      className="block text-[13px] font-medium text-[var(--text-secondary)]"
                    >
                      Current Year of Study <span className="text-[var(--accent)]">*</span>
                    </label>
                    <select
                      id="yearOfStudy"
                      required
                      value={form.yearOfStudy}
                      onChange={(e) =>
                        setForm({ ...form, yearOfStudy: e.target.value as YearOfStudy })
                      }
                      className="mt-1.5 h-11 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 text-[15px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)] focus:outline-none"
                    >
                      <option value="">Select year</option>
                      {YEAR_OF_STUDY_OPTIONS.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                    {fieldErrors.yearOfStudy && (
                      <p className="mt-1 text-[12px] text-[var(--negative)]">
                        {fieldErrors.yearOfStudy}
                      </p>
                    )}
                  </div>
                </div>
              </fieldset>

              <hr className="border-[var(--border-hairline)]" />

              {/* Section 3: Additional Information */}
              <fieldset className="space-y-4">
                <legend className="text-[16px] font-medium text-[var(--text-primary)]">
                  Additional information
                </legend>
                <div>
                  <label
                    htmlFor="linkedinUrl"
                    className="block text-[13px] font-medium text-[var(--text-secondary)]"
                  >
                    LinkedIn Profile URL{' '}
                    <span className="font-normal text-[var(--text-muted)]">(Optional)</span>
                  </label>
                  <input
                    id="linkedinUrl"
                    type="url"
                    value={form.linkedinUrl}
                    onChange={(e) => setForm({ ...form, linkedinUrl: e.target.value })}
                    placeholder="https://www.linkedin.com/in/your-profile"
                    className="mt-1.5 h-11 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3.5 text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)] focus:outline-none"
                  />
                  {fieldErrors.linkedinUrl && (
                    <p className="mt-1 text-[12px] text-[var(--negative)]">
                      {fieldErrors.linkedinUrl}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="approachedBy"
                    className="block text-[13px] font-medium text-[var(--text-secondary)]"
                  >
                    Approached By{' '}
                    <span className="font-normal text-[var(--text-muted)]">(Optional)</span>
                  </label>
                  <input
                    id="approachedBy"
                    type="text"
                    maxLength={120}
                    value={form.approachedBy}
                    onChange={(e) => setForm({ ...form, approachedBy: e.target.value })}
                    placeholder="Name of the person who approached you"
                    className="mt-1.5 h-11 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3.5 text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)] focus:outline-none"
                  />
                  {fieldErrors.approachedBy && (
                    <p className="mt-1 text-[12px] text-[var(--negative)]">
                      {fieldErrors.approachedBy}
                    </p>
                  )}
                </div>
              </fieldset>

              <hr className="border-[var(--border-hairline)]" />

              {/* Section 4: Consent */}
              <fieldset className="space-y-3">
                <legend className="text-[16px] font-medium text-[var(--text-primary)]">
                  Consent
                </legend>

                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.agreedToTerms}
                    onChange={(e) =>
                      setForm({ ...form, agreedToTerms: e.target.checked })
                    }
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
                    checked={form.consentedToDataProcessing}
                    onChange={(e) =>
                      setForm({ ...form, consentedToDataProcessing: e.target.checked })
                    }
                    className="mt-1 h-4 w-4 rounded-[4px] border-[var(--border-strong)] accent-[var(--accent)]"
                  />
                  <span className="text-[14px] leading-[1.5] text-[var(--text-secondary)]">
                    I consent to the processing of my registration information for applicant evaluation, program communication, and referral attribution.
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
                  {submitting ? 'Submitting application...' : 'Submit application'}
                </button>
                <p className="mt-3 text-center text-[12px] text-[var(--text-muted)]">
                  Applications are reviewed individually. Registration does not guarantee selection.
                </p>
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
                1. Submission of this registration form places your application in Pending Review and does not guarantee appointment as a Campus Ambassador.
              </p>
              <p>
                2. All details submitted must be accurate and belong to the applicant. Duplicate email or phone submissions are automatically declined.
              </p>
              <p>
                3. Approved ambassadors receive a unique Ambassador ID and referral link. Referral tracking strictly excludes self-referrals and duplicate registrations.
              </p>
              <p>
                4. Applicant personal data is restricted to authorized program administrators and is never published on public endpoints.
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

export default function RegisterPage() {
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
