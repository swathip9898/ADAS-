import React, { useEffect, useState } from 'react';
import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { api } from '../../api';
import type { AuthUser, JuryDashboardData } from '../../types';

export function JuryProfile({
  user,
  onUserUpdated,
}: {
  user: AuthUser;
  onUserUpdated: () => void;
}) {
  const [fullName, setFullName] = useState(user.fullName);
  const [organization, setOrganization] = useState(user.organization || '');
  const [designation, setDesignation] = useState(user.designation || '');
  const [expertise, setExpertise] = useState(user.expertise || '');
  const [bio, setBio] = useState(user.bio || '');
  const [newPassword, setNewPassword] = useState('');
  const [categories, setCategories] = useState<JuryDashboardData['assignedCategories']>([]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    api
      .get<JuryDashboardData>('/api/jury/dashboard')
      .then((d) => setCategories(d.assignedCategories))
      .catch(() => {});
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      await api.put('/api/jury/profile', {
        fullName,
        organization,
        designation,
        expertise,
        bio,
        newPassword: newPassword || undefined,
      });
      setNewPassword('');
      setMsg('Profile updated successfully.');
      onUserUpdated();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F1B2D]">Jury Profile & Assigned Scope</h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage your jury profile details and review your assigned award categories.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleSave}
          className="space-y-4 rounded-2xl bg-white p-6 shadow-xs ring-1 ring-slate-200/90 lg:col-span-7"
        >
          {msg && (
            <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800 ring-1 ring-emerald-200">
              <CheckCircle2 className="h-4 w-4" />
              {msg}
            </div>
          )}
          {err && (
            <div className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-200">
              {err}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Full Name
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-[#0F1B2D] outline-none focus:border-[#0F1B2D]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Email Address
            </label>
            <input
              type="email"
              disabled
              value={user.email}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-500"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Organization
              </label>
              <input
                type="text"
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-[#0F1B2D] outline-none focus:border-[#0F1B2D]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Designation
              </label>
              <input
                type="text"
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-[#0F1B2D] outline-none focus:border-[#0F1B2D]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Domain Expertise
            </label>
            <input
              type="text"
              value={expertise}
              onChange={(e) => setExpertise(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-[#0F1B2D] outline-none focus:border-[#0F1B2D]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
              New Password (Optional)
            </label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Leave blank to keep current password"
              className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-[#0F1B2D] outline-none focus:border-[#0F1B2D]"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-[#0F1B2D] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1B2D48] disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Update Profile'}
          </button>
        </form>

        <div className="space-y-4 rounded-2xl bg-white p-6 shadow-xs ring-1 ring-slate-200/90 lg:col-span-5">
          <div className="flex items-center gap-2 text-sm font-bold text-[#0F1B2D]">
            <ShieldCheck className="h-4 w-4 text-[#9A7411]" />
            Assigned Award Categories
          </div>
          <p className="text-xs text-slate-500">
            Access to nominees and evaluation forms is strictly scoped by the Administrator to these categories. Individual jury scores remain private.
          </p>
          <div className="space-y-2.5">
            {categories.map((c) => (
              <div key={c.id} className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200/70">
                <div className="text-[11px] font-medium text-slate-500">{c.trackName}</div>
                <div className="mt-0.5 text-xs font-semibold text-[#0F1B2D]">{c.name}</div>
                <div className="mt-1 text-[11px] text-slate-600">
                  {c.evaluatedNominees} / {c.totalNominees} evaluated
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
