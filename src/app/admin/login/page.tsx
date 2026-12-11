'use client';

import { AlertCircle, ArrowLeft, Lock } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { BrandMark } from '@/components/BrandMark';
import { ApiError, apiRequest, setStoredAdminToken } from '@/lib/api';
import type { AdminUser } from '@/lib/types';

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const result = await apiRequest<{ token: string; admin: AdminUser }>(
        '/auth/login',
        {
          method: 'POST',
          body: JSON.stringify({ email: email.trim(), password }),
        }
      );
      setStoredAdminToken(result.token);
      router.push('/admin');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Unable to sign in right now. Please try again');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-[var(--bg-page)] text-[var(--text-primary)]">
      <header className="border-b border-[var(--border-hairline)]">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <BrandMark />
          <Link
            href="/"
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[13px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] sm:text-[14px]"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
            Registration form
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-8 sm:px-6 sm:py-12">
        <div className="w-full max-w-md rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 shadow-[0_8px_24px_rgba(31,27,22,0.05)] sm:p-8">
          <div className="flex items-center gap-2.5 text-[var(--text-muted)]">
            <Lock className="h-4 w-4" strokeWidth={1.5} />
            <span className="font-mono text-[12px]">Administrator access</span>
          </div>

          <h1 className="mt-3 font-serif text-[24px] font-normal text-[var(--text-primary)] sm:text-[28px]">
            Sign in to console
          </h1>
          <p className="mt-1.5 text-[14px] text-[var(--text-secondary)]">
            Review applications, issue Ambassador IDs, and manage registration QR codes.
          </p>

          {error && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-[8px] border border-[var(--negative)]/30 bg-[var(--negative-soft)] p-3 text-[13px] text-[var(--negative)]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="admin-email"
                className="block text-[13px] font-medium text-[var(--text-secondary)]"
              >
                Email address
              </label>
              <input
                id="admin-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@meridiansummit.org"
                className="mt-1.5 h-11 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3.5 text-[15px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="admin-password"
                className="block text-[13px] font-medium text-[var(--text-secondary)]"
              >
                Password
              </label>
              <input
                id="admin-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="mt-1.5 h-11 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3.5 text-[15px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 inline-flex h-11 w-full items-center justify-center rounded-[8px] bg-[var(--accent)] px-5 text-[14px] font-medium text-[var(--bg-card)] transition-colors duration-150 hover:bg-[var(--accent-hover)] disabled:opacity-60"
            >
              {loading ? 'Signing in...' : 'Sign in'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
