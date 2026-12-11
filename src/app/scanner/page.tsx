'use client';

import {
  ArrowRight,
  Check,
  Copy,
  Download,
  Printer,
  QrCode,
} from 'lucide-react';
import Link from 'next/link';
import QRCode from 'qrcode';
import { useEffect, useMemo, useState } from 'react';
import { BrandMark } from '@/components/BrandMark';
import { apiRequest } from '@/lib/api';
import type { PublicEventConfig } from '@/lib/types';

const DEFAULT_DOMAIN = 'https://ambassador.nexcoreinstitute.org';

export default function ScannerPage() {
  const [config, setConfig] = useState<PublicEventConfig | null>(null);
  const [campaign, setCampaign] = useState('campus_poster_2026');
  const [medium, setMedium] = useState('poster');
  const [svgMarkup, setSvgMarkup] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    apiRequest<PublicEventConfig>('/public/config')
      .then((cfg) => {
        setConfig(cfg);
        if (cfg.defaultQrCampaign) {
          setCampaign(cfg.defaultQrCampaign);
        }
      })
      .catch(() => null);
  }, []);

  const baseUrl = useMemo(() => {
    const raw =
      config?.publicAppUrl ||
      process.env.NEXT_PUBLIC_APP_URL ||
      DEFAULT_DOMAIN;
    return raw.replace(/\/+$/, '');
  }, [config]);

  const targetUrl = useMemo(() => {
    const safeCampaign =
      campaign.trim().replace(/[^a-zA-Z0-9_-]/g, '_') || 'campus_poster_2026';
    const safeMedium =
      medium.trim().replace(/[^a-zA-Z0-9_-]/g, '_') || 'poster';
    const url = new URL(`${baseUrl}/`);
    url.searchParams.set('source', 'qr');
    url.searchParams.set('utm_source', 'qr');
    url.searchParams.set('utm_medium', safeMedium);
    url.searchParams.set('utm_campaign', safeCampaign);
    return url.toString();
  }, [baseUrl, campaign, medium]);

  useEffect(() => {
    let active = true;
    QRCode.toString(targetUrl, {
      type: 'svg',
      errorCorrectionLevel: 'H',
      margin: 2,
      color: {
        dark: '#0f1f3d',
        light: '#ffffff',
      },
    })
      .then((svg) => {
        if (active) setSvgMarkup(svg);
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [targetUrl]);

  async function handleCopy() {
    await navigator.clipboard.writeText(targetUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleDownloadPng() {
    const dataUrl = await QRCode.toDataURL(targetUrl, {
      errorCorrectionLevel: 'H',
      width: 2048,
      margin: 3,
      color: {
        dark: '#0f1f3d',
        light: '#ffffff',
      },
    });
    const anchor = document.createElement('a');
    anchor.href = dataUrl;
    anchor.download = `ambassador-scanner-${campaign || 'qr'}.png`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  }

  async function handleDownloadSvg() {
    const svg = await QRCode.toString(targetUrl, {
      type: 'svg',
      errorCorrectionLevel: 'H',
      margin: 3,
      color: {
        dark: '#0f1f3d',
        light: '#ffffff',
      },
    });
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `ambassador-scanner-${campaign || 'qr'}.svg`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="min-h-screen overflow-x-clip bg-[var(--bg-page)] text-[var(--text-primary)]">
      <header className="border-b border-[var(--border-hairline)] bg-[var(--bg-page)] print:hidden">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-3 px-4 sm:px-6">
          <BrandMark eventName={config?.eventName || 'Nexcore Institute'} />
          <Link
            href="/"
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-1.5 text-[13px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
          >
            Open registration form
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
          {/* Printable QR Scanner Card */}
          <section className="rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 shadow-[0_8px_24px_rgba(15,39,86,0.06)] sm:p-8 lg:col-span-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-4">
              <div>
                <p className="font-mono text-[12px] text-[var(--text-muted)]">
                  Official QR Scanner
                </p>
                <h1 className="mt-1 font-serif text-[24px] font-normal text-[var(--text-primary)] sm:text-[28px]">
                  Scan to register
                </h1>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-[6px] bg-[var(--bg-raised)] px-2.5 py-1 font-mono text-[12px] text-[var(--text-secondary)]">
                <QrCode className="h-3.5 w-3.5" strokeWidth={1.5} />
                Campus intake
              </span>
            </div>

            <div className="mt-6 flex flex-col items-center">
              <div className="flex h-60 w-60 items-center justify-center rounded-[14px] border border-[var(--border-hairline)] bg-white p-4 sm:h-72 sm:w-72">
                {svgMarkup ? (
                  <div
                    className="h-full w-full [&>svg]:h-full [&>svg]:w-full"
                    dangerouslySetInnerHTML={{ __html: svgMarkup }}
                    aria-label="Campus Ambassador QR Scanner"
                  />
                ) : (
                  <span className="text-[13px] text-[var(--text-muted)]">
                    Generating QR scanner...
                  </span>
                )}
              </div>

              <p className="mt-5 text-center text-[14px] font-medium text-[var(--text-primary)]">
                {config?.eventName || 'Nexcore Institute'} — Campus Ambassador Registration
              </p>
              <p className="mt-1 text-center text-[13px] text-[var(--text-secondary)]">
                Point your phone camera at this QR code to open the registration form.
              </p>
            </div>

            <div className="mt-5 rounded-[8px] bg-[var(--bg-raised)] px-3.5 py-2.5">
              <p className="text-[11px] text-[var(--text-muted)]">Scan destination</p>
              <p className="mt-0.5 break-all font-mono text-[12px] text-[var(--text-secondary)]">
                {targetUrl}
              </p>
            </div>
          </section>

          {/* Controls */}
          <section className="space-y-5 rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 sm:p-6 lg:col-span-6 print:hidden">
            <div>
              <h2 className="text-[18px] font-medium text-[var(--text-primary)]">
                Scanner settings & exports
              </h2>
              <p className="mt-1 text-[14px] text-[var(--text-secondary)]">
                Customize the campaign and placement tag to track where each QR registration came from in the admin panel.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="scanner-campaign"
                  className="block text-[13px] font-medium text-[var(--text-secondary)]"
                >
                  Campaign tag
                </label>
                <input
                  id="scanner-campaign"
                  type="text"
                  value={campaign}
                  onChange={(e) => setCampaign(e.target.value)}
                  placeholder="campus_poster_2026"
                  className="mt-1.5 h-10 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 font-mono text-[13px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="scanner-medium"
                  className="block text-[13px] font-medium text-[var(--text-secondary)]"
                >
                  Placement medium
                </label>
                <select
                  id="scanner-medium"
                  value={medium}
                  onChange={(e) => setMedium(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                >
                  <option value="poster">Campus poster</option>
                  <option value="banner">Standee / banner</option>
                  <option value="flyer">Handout flyer</option>
                  <option value="desk_card">Orientation desk card</option>
                  <option value="screen">Display / projector</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <button
                type="button"
                onClick={handleDownloadPng}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-[8px] bg-[var(--accent)] px-4 text-[14px] font-medium text-[var(--bg-card)] hover:bg-[var(--accent-hover)] sm:w-auto"
              >
                <Download className="h-4 w-4" strokeWidth={1.5} />
                Download PNG (2048px)
              </button>
              <button
                type="button"
                onClick={handleDownloadSvg}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-card)] px-4 text-[14px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-raised)] sm:w-auto"
              >
                <Download className="h-4 w-4" strokeWidth={1.5} />
                Download SVG
              </button>
            </div>

            <div className="flex flex-col gap-3 border-t border-[var(--border-hairline)] pt-4 sm:flex-row">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 text-[13px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[var(--positive)]" strokeWidth={1.5} />
                    Copied link
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" strokeWidth={1.5} />
                    Copy scanner URL
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 text-[13px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
              >
                <Printer className="h-3.5 w-3.5" strokeWidth={1.5} />
                Print poster
              </button>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
