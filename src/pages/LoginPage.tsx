import React, { useState } from 'react';
import { Award, Lock, Mail, ShieldCheck } from 'lucide-react';
import { api } from '../api';
import type { AuthUser } from '../types';

export function LoginPage({ onLogin }: { onLogin: (user: AuthUser) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.post<{ user: AuthUser }>('/api/auth/login', { email, password });
      onLogin(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col justify-center bg-[#F7F8FA] px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0F1B2D] shadow-md ring-1 ring-[#C59B27]/50">
            <Award className="h-7 w-7 text-[#E5BE53]" />
          </div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#9A7411]">
            2026 Jury Evaluation Portal
          </p>
          <h1 className="mt-1.5 text-2xl font-bold text-[#0F1B2D] sm:text-3xl">
            ADAS Excellence Awards
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Confidential nomination review and independent jury scoring workspace.
          </p>
        </div>

        <div className="rounded-2xl bg-white p-8 shadow-sm ring-1 ring-slate-200/90">
          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                {error}
              </div>
            )}

            <div>
              <label htmlFor="email" className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Work Email Address
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@organization.org"
                  className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm text-[#0F1B2D] outline-none transition focus:border-[#0F1B2D] focus:ring-2 focus:ring-[#0F1B2D]/10"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Password
              </label>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  id="password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm text-[#0F1B2D] outline-none transition focus:border-[#0F1B2D] focus:ring-2 focus:ring-[#0F1B2D]/10"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F1B2D] px-4 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-[#1B2D48] disabled:opacity-60"
            >
              <ShieldCheck className="h-4 w-4 text-[#E5BE53]" />
              {loading ? 'Signing in...' : 'Sign In to Portal'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
