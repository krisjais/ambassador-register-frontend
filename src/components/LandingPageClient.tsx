'use client';

import { motion } from 'framer-motion';
import {
  ArrowRight,
  Calendar,
  ChevronDown,
  Clock,
  Mail,
  MapPin,
  Menu,
  Phone,
  QrCode,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { apiRequest } from '@/lib/api';
import type { PublicEventConfig } from '@/lib/types';
import { BrandMark } from './BrandMark';

const EASE = [0.22, 1, 0.36, 1] as const;

function formatDeadline(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'TBA';
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

export function LandingPageClient() {
  const [config, setConfig] = useState<PublicEventConfig | null>(null);
  const [qrSvg, setQrSvg] = useState<string>('');
  const [qrTargetUrl, setQrTargetUrl] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  async function loadProgramData() {
    setLoading(true);
    setError(null);
    try {
      const [cfg, qr] = await Promise.all([
        apiRequest<PublicEventConfig>('/public/config'),
        apiRequest<{ targetUrl: string; svg: string }>('/public/qr-specimen').catch(
          () => ({ targetUrl: '', svg: '' })
        ),
      ]);
      setConfig(cfg);
      setQrSvg(qr.svg);
      setQrTargetUrl(qr.targetUrl);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load program details right now'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadProgramData();
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--bg-page)]">
        <div className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 sm:py-8">
          <div className="h-10 w-48 rounded-[8px] bg-[var(--bg-raised)] sm:w-56" />
          <div className="mt-12 grid gap-8 sm:mt-20 sm:gap-12 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              <div className="h-5 w-48 rounded-[6px] bg-[var(--bg-raised)]" />
              <div className="h-24 w-full rounded-[10px] bg-[var(--bg-raised)]" />
              <div className="h-16 w-4/5 rounded-[8px] bg-[var(--bg-raised)]" />
              <div className="h-12 w-40 rounded-[8px] bg-[var(--bg-raised)]" />
            </div>
            <div className="h-[320px] rounded-[16px] bg-[var(--bg-raised)] sm:h-[380px] lg:col-span-5" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !config) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-page)] px-4 sm:px-6">
        <div className="w-full max-w-md rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 sm:p-6">
          <h1 className="text-[20px] font-medium text-[var(--text-primary)]">
            Program details unavailable
          </h1>
          <p className="mt-2 text-[14px] leading-relaxed text-[var(--text-secondary)]">
            {error || 'Could not reach the Campus Ambassador service.'}
          </p>
          <button
            type="button"
            onClick={loadProgramData}
            className="mt-5 inline-flex h-10 items-center rounded-[8px] bg-[var(--text-primary)] px-4 text-[14px] font-medium text-[var(--bg-card)] transition-colors duration-150 hover:bg-[var(--accent)]"
          >
            Retry connection
          </button>
        </div>
      </div>
    );
  }

  const navLinks = [
    { label: 'Program', href: '#program' },
    { label: 'Benefits', href: '#benefits' },
    { label: 'Eligibility', href: '#eligibility' },
    { label: 'FAQ', href: '#faq' },
    { label: 'Contact', href: '#contact' },
  ];

  return (
    <div className="min-h-screen overflow-x-clip bg-[var(--bg-page)] text-[var(--text-primary)]">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--bg-page)]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-3 px-4 sm:px-6">
          <BrandMark eventName={config.eventName} />

          <nav className="hidden items-center gap-7 md:flex" aria-label="Primary">
            {navLinks.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="text-[14px] font-normal text-[var(--text-secondary)] transition-colors duration-150 hover:text-[var(--text-primary)]"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="hidden items-center gap-5 md:flex">
            <Link
              href="/admin"
              className="text-[14px] font-normal text-[var(--text-muted)] transition-colors duration-150 hover:text-[var(--text-primary)]"
            >
              Admin
            </Link>
            <Link
              href="/register"
              className="inline-flex h-9 items-center gap-2 rounded-[8px] bg-[var(--accent)] px-4 text-[14px] font-medium text-[var(--bg-card)] transition-colors duration-150 hover:bg-[var(--accent-hover)] active:scale-[0.98]"
            >
              {config.canAcceptRegistrations ? 'Apply now' : 'Registration status'}
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-primary)] md:hidden"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {mobileMenuOpen ? (
              <X className="h-4 w-4" strokeWidth={1.5} />
            ) : (
              <Menu className="h-4 w-4" strokeWidth={1.5} />
            )}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-[var(--border-hairline)] bg-[var(--bg-card)] px-4 py-4 sm:px-6 md:hidden">
            <div className="flex flex-col gap-1.5">
              {navLinks.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-[8px] px-2 py-2 text-[15px] text-[var(--text-secondary)] hover:bg-[var(--bg-page)] hover:text-[var(--text-primary)]"
                >
                  {item.label}
                </a>
              ))}
              <div className="mt-2 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-3">
                <Link
                  href="/admin"
                  onClick={() => setMobileMenuOpen(false)}
                  className="text-[14px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  Admin portal
                </Link>
                <Link
                  href="/register"
                  onClick={() => setMobileMenuOpen(false)}
                  className="inline-flex h-9 items-center rounded-[8px] bg-[var(--accent)] px-4 text-[14px] font-medium text-[var(--bg-card)]"
                >
                  {config.canAcceptRegistrations ? 'Apply now' : 'Registration status'}
                </Link>
              </div>
            </div>
          </div>
        )}
      </header>

      <main>
        {/* Asymmetric Hero */}
        <section className="mx-auto max-w-[1200px] px-4 pb-14 pt-8 sm:px-6 md:pb-24 md:pt-20">
          <div className="grid items-center gap-8 md:gap-12 lg:grid-cols-12">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: EASE }}
              className="min-w-0 lg:col-span-7"
            >
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-2">
                  <Calendar className="h-4 w-4 shrink-0 text-[var(--text-muted)]" strokeWidth={1.5} />
                  <span>{config.eventDates}</span>
                </span>
                <span className="inline-flex items-center gap-2">
                  <MapPin className="h-4 w-4 shrink-0 text-[var(--text-muted)]" strokeWidth={1.5} />
                  <span>{config.eventLocation}</span>
                </span>
              </div>

              <h1 className="mt-4 font-serif text-[32px] font-normal leading-[1.08] tracking-[-0.025em] text-[var(--text-primary)] sm:mt-5 sm:text-[48px] lg:text-[62px]">
                Lead {config.eventName} across your campus
              </h1>

              <p className="mt-4 max-w-[36rem] text-[16px] leading-[1.6] text-[var(--text-secondary)] sm:mt-5 sm:text-[18px]">
                {config.eventSubtitle}. Represent the organizing team at your university, coordinate student delegations, and track referrals with your official ambassador credential.
              </p>

              {/* Status & Deadline Row */}
              <div className="mt-6 flex w-full flex-wrap items-center gap-x-3 gap-y-1.5 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-4 py-2.5 text-[13px] sm:mt-7 sm:inline-flex sm:w-auto">
                <span className="inline-flex items-center gap-2 font-medium text-[var(--text-primary)]">
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      config.canAcceptRegistrations
                        ? 'bg-[var(--positive)]'
                        : 'bg-[var(--negative)]'
                    }`}
                  />
                  {config.canAcceptRegistrations
                    ? 'Applications open'
                    : 'Applications closed'}
                </span>
                <span className="hidden text-[var(--border-strong)] sm:inline">|</span>
                <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)] tabular-nums">
                  <Clock className="h-4 w-4 shrink-0 text-[var(--text-muted)]" strokeWidth={1.5} />
                  Deadline: {formatDeadline(config.registrationDeadline)}
                </span>
              </div>

              {/* Actions */}
              <div className="mt-7 flex flex-col items-stretch gap-3 sm:mt-8 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
                <Link
                  href="/register"
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-[8px] bg-[var(--accent)] px-6 text-[15px] font-medium text-[var(--bg-card)] transition-colors duration-150 hover:bg-[var(--accent-hover)] active:scale-[0.98]"
                >
                  {config.canAcceptRegistrations ? 'Apply now' : 'Check registration notice'}
                  <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
                </Link>
                <a
                  href="#program"
                  className="inline-flex h-12 items-center justify-center rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-5 text-[15px] font-medium text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--border-strong)]"
                >
                  Program overview
                </a>
              </div>
            </motion.div>

            {/* Crafted Moment: Printed Campus Pass & QR Specimen */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.08, ease: EASE }}
              className="min-w-0 lg:col-span-5"
            >
              <div className="rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4 shadow-[0_8px_24px_rgba(15,39,86,0.07)] sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
                  <div className="min-w-0">
                    <p className="font-mono text-[12px] text-[var(--text-muted)]">
                      Pass 01 · Campus intake
                    </p>
                    <p className="mt-1 text-[16px] font-medium text-[var(--text-primary)]">
                      QR registration card
                    </p>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-[6px] bg-[var(--bg-raised)] px-2.5 py-1 font-mono text-[12px] text-[var(--text-secondary)]">
                    <QrCode className="h-3.5 w-3.5" strokeWidth={1.5} />
                    Scan to apply
                  </span>
                </div>

                <div className="mt-5 grid grid-cols-1 items-center gap-5 sm:grid-cols-12">
                  <div className="flex items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-white p-3 sm:col-span-5">
                    {qrSvg ? (
                      <div
                        className="h-36 w-36 [&>svg]:h-full [&>svg]:w-full"
                        dangerouslySetInnerHTML={{ __html: qrSvg }}
                        aria-label="Campus Ambassador registration QR code"
                      />
                    ) : (
                      <div className="flex h-36 w-36 items-center justify-center bg-[var(--bg-raised)]">
                        <QrCode className="h-10 w-10 text-[var(--text-muted)]" strokeWidth={1.5} />
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 space-y-3 sm:col-span-7">
                    <div>
                      <p className="text-[12px] text-[var(--text-muted)]">
                        Sample application ID
                      </p>
                      <p className="mt-0.5 font-mono text-[14px] font-medium text-[var(--text-primary)] tabular-nums">
                        APP-2026-0418
                      </p>
                    </div>
                    <div>
                      <p className="text-[12px] text-[var(--text-muted)]">
                        Initial review state
                      </p>
                      <p className="mt-0.5 inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--warning)]">
                        <span className="h-1.5 w-1.5 rounded-full bg-[var(--warning)]" />
                        Pending Review
                      </p>
                    </div>
                    <div>
                      <p className="text-[12px] text-[var(--text-muted)]">
                        On approval
                      </p>
                      <p className="mt-0.5 font-mono text-[13px] text-[var(--text-secondary)]">
                        AMB-2026-XXXX · Referral link
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-5 rounded-[8px] bg-[var(--bg-raised)] px-3.5 py-2.5">
                  <p className="text-[12px] text-[var(--text-muted)]">
                    Production scan destination
                  </p>
                  <p className="mt-0.5 truncate font-mono text-[12px] text-[var(--text-secondary)]">
                    {qrTargetUrl || `${config.publicAppUrl}/register?source=qr`}
                  </p>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* Program Introduction */}
        <section
          id="program"
          className="border-t border-[var(--border-hairline)] bg-[var(--bg-card)] py-14 md:py-20"
        >
          <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
            <div className="grid gap-8 lg:grid-cols-12 lg:gap-12">
              <div className="lg:col-span-5">
                <p className="font-mono text-[12px] text-[var(--text-muted)]">
                  01 · Program overview
                </p>
                <h2 className="mt-2 text-[24px] font-medium leading-[1.15] tracking-[-0.015em] text-[var(--text-primary)] sm:text-[32px]">
                  A direct student bridge to the summit
                </h2>
              </div>
              <div className="lg:col-span-7">
                <p className="text-[15px] leading-[1.7] text-[var(--text-secondary)] sm:text-[16px]">
                  {config.programIntroduction}
                </p>
                <div className="mt-6 grid grid-cols-1 gap-5 border-t border-[var(--border-hairline)] pt-6 sm:grid-cols-3 sm:gap-4">
                  <div>
                    <p className="text-[12px] text-[var(--text-muted)]">Application time</p>
                    <p className="mt-1 text-[15px] font-medium text-[var(--text-primary)]">
                      Under 2 minutes
                    </p>
                  </div>
                  <div>
                    <p className="text-[12px] text-[var(--text-muted)]">Selection process</p>
                    <p className="mt-1 text-[15px] font-medium text-[var(--text-primary)]">
                      Committee review
                    </p>
                  </div>
                  <div>
                    <p className="text-[12px] text-[var(--text-muted)]">Registration deadline</p>
                    <p className="mt-1 text-[15px] font-medium text-[var(--text-primary)] tabular-nums">
                      {formatDeadline(config.registrationDeadline)}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Benefits */}
        <section id="benefits" className="border-t border-[var(--border-hairline)] py-14 md:py-20">
          <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
            <div className="max-w-xl">
              <p className="font-mono text-[12px] text-[var(--text-muted)]">
                02 · Ambassador benefits
              </p>
              <h2 className="mt-2 text-[24px] font-medium leading-[1.15] tracking-[-0.015em] text-[var(--text-primary)] sm:text-[32px]">
                What selected ambassadors receive
              </h2>
            </div>

            <div className="mt-8 grid gap-4 sm:mt-10 sm:gap-6 md:grid-cols-2">
              {config.benefits.map((benefit, index) => (
                <div
                  key={`${benefit.title}-${index}`}
                  className="rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 sm:p-6"
                >
                  <span className="font-mono text-[12px] text-[var(--accent)]">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <h3 className="mt-3 text-[17px] font-medium text-[var(--text-primary)] sm:text-[18px]">
                    {benefit.title}
                  </h3>
                  <p className="mt-2 text-[14px] leading-[1.6] text-[var(--text-secondary)] sm:text-[15px]">
                    {benefit.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Responsibilities & Eligibility Ledger */}
        <section
          id="eligibility"
          className="border-t border-[var(--border-hairline)] bg-[var(--bg-card)] py-14 md:py-20"
        >
          <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
            <div className="grid gap-10 lg:grid-cols-2 lg:gap-12">
              <div>
                <p className="font-mono text-[12px] text-[var(--text-muted)]">
                  03 · Responsibilities
                </p>
                <h2 className="mt-2 text-[24px] font-medium leading-[1.2] text-[var(--text-primary)] sm:text-[26px]">
                  Role expectations on campus
                </h2>
                <ul className="mt-5 divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)] sm:mt-6">
                  {config.responsibilities.map((item, idx) => (
                    <li key={idx} className="flex gap-3 py-3.5 sm:gap-4 sm:py-4">
                      <span className="w-6 shrink-0 font-mono text-[12px] leading-6 text-[var(--text-muted)]">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="text-[14px] leading-[1.6] text-[var(--text-secondary)] sm:text-[15px]">
                        {item}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <p className="font-mono text-[12px] text-[var(--text-muted)]">
                  04 · Eligibility criteria
                </p>
                <h2 className="mt-2 text-[24px] font-medium leading-[1.2] text-[var(--text-primary)] sm:text-[26px]">
                  Who can apply
                </h2>
                <ul className="mt-5 divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)] sm:mt-6">
                  {config.eligibilityCriteria.map((item, idx) => (
                    <li key={idx} className="flex gap-3 py-3.5 sm:gap-4 sm:py-4">
                      <span className="w-6 shrink-0 font-mono text-[12px] leading-6 text-[var(--accent)]">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="text-[14px] leading-[1.6] text-[var(--text-secondary)] sm:text-[15px]">
                        {item}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="border-t border-[var(--border-hairline)] py-14 md:py-20">
          <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
            <div className="grid gap-8 lg:grid-cols-12 lg:gap-12">
              <div className="lg:col-span-4">
                <p className="font-mono text-[12px] text-[var(--text-muted)]">
                  05 · Frequently asked questions
                </p>
                <h2 className="mt-2 text-[24px] font-medium leading-[1.15] text-[var(--text-primary)] sm:text-[28px]">
                  Common questions
                </h2>
                <p className="mt-3 text-[15px] leading-[1.6] text-[var(--text-secondary)]">
                  Details on review timelines, referral verification, and campus selection.
                </p>
              </div>

              <div className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)] lg:col-span-8">
                {config.faqs.map((faq, idx) => {
                  const isOpen = openFaq === idx;
                  return (
                    <div key={idx} className="py-4">
                      <button
                        type="button"
                        onClick={() => setOpenFaq(isOpen ? null : idx)}
                        aria-expanded={isOpen}
                        className="flex w-full items-center justify-between gap-4 py-1 text-left"
                      >
                        <span className="text-[15px] font-medium text-[var(--text-primary)] sm:text-[16px]">
                          {faq.question}
                        </span>
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform duration-150 ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                          strokeWidth={1.5}
                        />
                      </button>
                      {isOpen && (
                        <p className="mt-2.5 pr-2 text-[14px] leading-[1.6] text-[var(--text-secondary)] sm:pr-8 sm:text-[15px]">
                          {faq.answer}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Final CTA Band */}
        <section className="border-t border-[var(--border-hairline)] bg-[var(--bg-card)] py-12 md:py-16">
          <div className="mx-auto flex max-w-[1200px] flex-col items-stretch justify-between gap-6 px-4 sm:px-6 md:flex-row md:items-center">
            <div>
              <h2 className="font-serif text-[26px] font-normal text-[var(--text-primary)] sm:text-[34px]">
                Ready to represent your campus
              </h2>
              <p className="mt-2 text-[14px] text-[var(--text-secondary)] sm:text-[15px]">
                Deadline: {formatDeadline(config.registrationDeadline)}. Submission does not guarantee selection.
              </p>
            </div>
            <Link
              href="/register"
              className="inline-flex h-12 w-full shrink-0 items-center justify-center gap-2 rounded-[8px] bg-[var(--accent)] px-6 text-[15px] font-medium text-[var(--bg-card)] transition-colors duration-150 hover:bg-[var(--accent-hover)] active:scale-[0.98] sm:w-auto"
            >
              {config.canAcceptRegistrations ? 'Apply now' : 'View application status'}
              <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
            </Link>
          </div>
        </section>
      </main>

      {/* Contact & Footer */}
      <footer
        id="contact"
        className="border-t border-[var(--border-hairline)] bg-[var(--bg-page)] py-12 md:py-14"
      >
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
          <div className="grid gap-8 md:grid-cols-12 md:gap-10">
            <div className="md:col-span-5">
              <BrandMark eventName={config.eventName} />
              <p className="mt-3 max-w-sm text-[14px] leading-[1.6] text-[var(--text-secondary)]">
                {config.eventSubtitle}
              </p>
              <p className="mt-4 text-[13px] text-[var(--text-muted)]">
                Coordinator: {config.contact.coordinatorName}
              </p>
            </div>

            <div className="min-w-0 space-y-2.5 md:col-span-4">
              <p className="text-[13px] font-medium text-[var(--text-primary)]">
                Contact information
              </p>
              <div className="flex items-center gap-2.5 text-[14px] text-[var(--text-secondary)]">
                <Mail className="h-4 w-4 shrink-0 text-[var(--text-muted)]" strokeWidth={1.5} />
                <a
                  href={`mailto:${config.contact.email}`}
                  className="min-w-0 break-all hover:text-[var(--text-primary)]"
                >
                  {config.contact.email}
                </a>
              </div>
              <div className="flex items-center gap-2.5 text-[14px] text-[var(--text-secondary)]">
                <Phone className="h-4 w-4 shrink-0 text-[var(--text-muted)]" strokeWidth={1.5} />
                <span>{config.contact.phone}</span>
              </div>
              <div className="flex items-center gap-2.5 text-[14px] text-[var(--text-secondary)]">
                <Clock className="h-4 w-4 shrink-0 text-[var(--text-muted)]" strokeWidth={1.5} />
                <span>{config.contact.officeHours}</span>
              </div>
            </div>

            <div className="space-y-2.5 md:col-span-3">
              <p className="text-[13px] font-medium text-[var(--text-primary)]">
                Quick access
              </p>
              <div className="flex flex-col gap-2 text-[14px] text-[var(--text-secondary)]">
                <Link href="/register" className="hover:text-[var(--text-primary)]">
                  Registration form
                </Link>
                <Link href="/admin/login" className="hover:text-[var(--text-primary)]">
                  Administrator sign in
                </Link>
              </div>
            </div>
          </div>

          <div className="mt-10 border-t border-[var(--border-hairline)] pt-6 text-[13px] text-[var(--text-muted)]">
            {config.eventName} · Campus Ambassador Portal
          </div>
        </div>
      </footer>
    </div>
  );
}
