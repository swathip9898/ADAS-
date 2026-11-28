import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Plus,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { api } from '../../api';
import type { AdminCategoryItem, AdminJuryMember } from '../../types';

export function AdminJuryManagement() {
  const [jury, setJury] = useState<AdminJuryMember[]>([]);
  const [categories, setCategories] = useState<AdminCategoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AdminJuryMember | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [organization, setOrganization] = useState('');
  const [designation, setDesignation] = useState('');
  const [expertise, setExpertise] = useState('');
  const [phone, setPhone] = useState('');
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);

  async function loadAll() {
    setLoading(true);
    try {
      const [jRes, cRes] = await Promise.all([
        api.get<{ juryMembers: AdminJuryMember[] }>('/api/admin/jury'),
        api.get<{ categories: AdminCategoryItem[] }>('/api/admin/categories'),
      ]);
      setJury(jRes.juryMembers);
      setCategories(cRes.categories);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load jury data.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  function openAddModal() {
    setEditing(null);
    setFullName('');
    setEmail('');
    setPassword('Jury@2026');
    setOrganization('');
    setDesignation('');
    setExpertise('');
    setPhone('');
    setSelectedCategoryIds([]);
    setError('');
    setModalOpen(true);
  }

  function openEditModal(member: AdminJuryMember) {
    setEditing(member);
    setFullName(member.fullName);
    setEmail(member.email);
    setPassword('');
    setOrganization(member.organization);
    setDesignation(member.designation);
    setExpertise(member.expertise);
    setPhone(member.phone);
    setSelectedCategoryIds(member.assignedCategoryIds);
    setError('');
    setModalOpen(true);
  }

  function toggleCategory(catId: number) {
    setSelectedCategoryIds((prev) =>
      prev.includes(catId) ? prev.filter((id) => id !== catId) : [...prev, catId]
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (editing) {
        await api.put(`/api/admin/jury/${editing.juryMemberId}`, {
          fullName,
          email,
          organization,
          designation,
          expertise,
          phone,
          password: password || undefined,
          categoryIds: selectedCategoryIds,
        });
      } else {
        await api.post('/api/admin/jury', {
          fullName,
          email,
          password,
          organization,
          designation,
          expertise,
          phone,
          categoryIds: selectedCategoryIds,
        });
      }
      setModalOpen(false);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save jury member.');
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(member: AdminJuryMember) {
    await api.put(`/api/admin/jury/${member.juryMemberId}`, {
      isActive: !member.isActive,
    });
    await loadAll();
  }

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#0F1B2D]">Jury Management & Allocation</h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage jury accounts, assign multiple award categories per juror, and monitor individual completion progress.
          </p>
        </div>
        <button
          onClick={openAddModal}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0F1B2D] px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#1B2D48]"
        >
          <Plus className="h-4 w-4 text-[#E5BE53]" />
          Add Jury Member
        </button>
      </div>

      {loading ? (
        <div className="h-64 animate-pulse rounded-2xl bg-white ring-1 ring-slate-200" />
      ) : (
        <>
          {/* Jury Member Cards / Table */}
          <div className="grid gap-5 lg:grid-cols-2">
            {jury.map((m) => {
              const pct =
                m.totalAssignedNominees > 0
                  ? Math.round((m.completedEvaluations / m.totalAssignedNominees) * 100)
                  : 0;
              return (
                <div
                  key={m.juryMemberId}
                  className={`rounded-2xl bg-white p-6 shadow-xs ring-1 ${
                    m.isActive ? 'ring-slate-200/90' : 'bg-slate-50/70 ring-slate-200 opacity-80'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold text-[#0F1B2D]">{m.fullName}</h3>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            m.isActive
                              ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                              : 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'
                          }`}
                        >
                          {m.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">{m.email}</div>
                      {(m.designation || m.organization) && (
                        <div className="mt-1 text-xs font-medium text-slate-700">
                          {m.designation}
                          {m.organization ? ` · ${m.organization}` : ''}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => openEditModal(m)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#0F1B2D] hover:bg-slate-50"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit & Assign
                      </button>
                      <button
                        onClick={() => toggleActive(m)}
                        title={m.isActive ? 'Deactivate Account' : 'Activate Account'}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                          m.isActive
                            ? 'border-rose-200 text-rose-700 hover:bg-rose-50'
                            : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                        }`}
                      >
                        {m.isActive ? (
                          <UserX className="h-3.5 w-3.5" />
                        ) : (
                          <UserCheck className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Assigned Categories */}
                  <div className="mt-4">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Assigned Categories ({m.assignedCategories.length})
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {m.assignedCategories.length === 0 ? (
                        <span className="text-xs text-slate-400 italic">No categories assigned</span>
                      ) : (
                        m.assignedCategories.map((c) => (
                          <span
                            key={c.id}
                            className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-[#0F1B2D]"
                          >
                            {c.name} ({c.nomineeCount})
                          </span>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Evaluation Progress */}
                  <div className="mt-5 border-t border-slate-100 pt-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-600">
                        Evaluations Completed:{' '}
                        <strong className="text-[#0F1B2D]">
                          {m.completedEvaluations} / {m.totalAssignedNominees}
                        </strong>
                      </span>
                      <span className="font-semibold text-[#9A7411]">{pct}%</span>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-[#C59B27]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Category-wise Jury Allocation Table */}
          <section className="rounded-2xl bg-white p-6 shadow-xs ring-1 ring-slate-200/90">
            <h2 className="text-base font-bold text-[#0F1B2D]">Category-Wise Jury Allocation</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Overview of which active jury members are allocated to each award category.
            </p>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Award Category</th>
                    <th className="px-4 py-3 text-center">Nominees</th>
                    <th className="px-4 py-3">Assigned Active Jury Members</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {categories.map((cat) => {
                    const assigned = jury.filter(
                      (j) => j.isActive && j.assignedCategoryIds.includes(cat.id)
                    );
                    return (
                      <tr key={cat.id}>
                        <td className="px-4 py-3.5">
                          <div className="font-semibold text-[#0F1B2D]">{cat.name}</div>
                          <div className="text-xs text-slate-500">{cat.trackName}</div>
                        </td>
                        <td className="px-4 py-3.5 text-center font-semibold text-[#0F1B2D]">
                          {cat.nomineeCount}
                        </td>
                        <td className="px-4 py-3.5">
                          {assigned.length === 0 ? (
                            <span className="text-xs text-rose-600 font-medium">
                              No active jury assigned
                            </span>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {assigned.map((j) => (
                                <span
                                  key={j.juryMemberId}
                                  className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800 ring-1 ring-emerald-200"
                                >
                                  <CheckCircle2 className="h-3 w-3" />
                                  {j.fullName}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* Add / Edit Jury Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1B2D]/60 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl ring-1 ring-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <h3 className="text-lg font-bold text-[#0F1B2D]">
                {editing ? 'Edit Jury Member & Category Assignment' : 'Add New Jury Member'}
              </h3>
              <button
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {error && (
                <div className="rounded-xl bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 ring-1 ring-rose-200">
                  {error}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-500">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0F1B2D]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-500">
                    Work Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0F1B2D]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-500">
                    Organization
                  </label>
                  <input
                    type="text"
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0F1B2D]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-500">
                    Designation
                  </label>
                  <input
                    type="text"
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0F1B2D]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-500">
                    Expertise
                  </label>
                  <input
                    type="text"
                    value={expertise}
                    onChange={(e) => setExpertise(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0F1B2D]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-500">
                    {editing ? 'Reset Password (Optional)' : 'Initial Password *'}
                  </label>
                  <input
                    type="password"
                    required={!editing}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={editing ? 'Leave blank to keep existing' : 'Min 6 characters'}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0F1B2D]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-slate-500">
                  Assign Award Categories (Multi-Select)
                </label>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {categories.map((cat) => {
                    const checked = selectedCategoryIds.includes(cat.id);
                    return (
                      <label
                        key={cat.id}
                        className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-xs transition ${
                          checked
                            ? 'border-[#0F1B2D] bg-[#0F1B2D]/5'
                            : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCategory(cat.id)}
                          className="mt-0.5 rounded border-slate-300 text-[#0F1B2D]"
                        />
                        <div>
                          <div className="font-semibold text-[#0F1B2D]">{cat.name}</div>
                          <div className="text-[11px] text-slate-500">
                            {cat.trackName} · {cat.nomineeCount} nominees
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#0F1B2D] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1B2D48] disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Jury Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
