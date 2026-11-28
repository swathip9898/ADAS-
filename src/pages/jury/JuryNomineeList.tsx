import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  ChevronRight,
  FileText,
  Filter,
  Search,
} from 'lucide-react';
import { api } from '../../api';
import { StatusBadge } from '../../components/ui';
import type { JuryCategorySummary, JuryDashboardData, JuryNomineeListItem } from '../../types';

export function JuryNomineeList({
  initialCategoryId,
  initialStatusFilter,
  title,
  subtitle,
  onOpenNominee,
}: {
  initialCategoryId?: number | null;
  initialStatusFilter?: string;
  title?: string;
  subtitle?: string;
  onOpenNominee: (nomineeId: number) => void;
}) {
  const [nominees, setNominees] = useState<JuryNomineeListItem[]>([]);
  const [categories, setCategories] = useState<JuryCategorySummary[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(
    initialCategoryId ? String(initialCategoryId) : 'all'
  );
  const [statusFilter, setStatusFilter] = useState<string>(initialStatusFilter || 'all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'company' | 'nominee' | 'status' | 'category'>('category');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (initialCategoryId !== undefined) {
      setSelectedCategoryId(initialCategoryId ? String(initialCategoryId) : 'all');
    }
  }, [initialCategoryId]);

  useEffect(() => {
    if (initialStatusFilter !== undefined) {
      setStatusFilter(initialStatusFilter || 'all');
    }
  }, [initialStatusFilter]);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      api.get<JuryDashboardData>('/api/jury/dashboard'),
      api.get<{ nominees: JuryNomineeListItem[] }>('/api/jury/nominees'),
    ])
      .then(([dash, nomRes]) => {
        setCategories(dash.assignedCategories);
        setNominees(nomRes.nominees);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load nominees.'))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    let list = [...nominees];
    if (selectedCategoryId !== 'all') {
      list = list.filter((n) => String(n.categoryId) === selectedCategoryId);
    }
    if (statusFilter === 'pending') {
      list = list.filter((n) => n.evaluationStatus !== 'completed');
    } else if (statusFilter === 'completed') {
      list = list.filter((n) => n.evaluationStatus === 'completed');
    } else if (statusFilter === 'in_progress') {
      list = list.filter((n) => n.evaluationStatus === 'in_progress');
    } else if (statusFilter === 'not_started') {
      list = list.filter((n) => n.evaluationStatus === 'not_started');
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter((n) =>
        `${n.companyName} ${n.nomineeName} ${n.nominationReferenceId} ${n.submissionId} ${n.categoryName}`
          .toLowerCase()
          .includes(q)
      );
    }
    list.sort((a, b) => {
      if (sortBy === 'company') return a.companyName.localeCompare(b.companyName);
      if (sortBy === 'nominee') return a.nomineeName.localeCompare(b.nomineeName);
      if (sortBy === 'status') return a.evaluationStatus.localeCompare(b.evaluationStatus);
      return a.categoryName.localeCompare(b.categoryName) || a.companyName.localeCompare(b.companyName);
    });
    return list;
  }, [nominees, selectedCategoryId, statusFilter, search, sortBy]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F1B2D]">{title || 'Assigned Nominees'}</h1>
        <p className="mt-1 text-sm text-slate-600">
          {subtitle ||
            'Review complete nomination submissions, examine supporting evidence, and submit independent ratings.'}
        </p>
      </div>

      {/* Filters Bar */}
      <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-slate-200/90">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search company, nominee, or reference ID..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2 pl-9 pr-3 text-sm text-[#0F1B2D] outline-none focus:border-[#0F1B2D] focus:bg-white"
            />
          </div>

          <div className="md:col-span-3">
            <div className="relative">
              <Filter className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <select
                value={selectedCategoryId}
                onChange={(e) => setSelectedCategoryId(e.target.value)}
                aria-label="Filter by award category"
                className="w-full appearance-none rounded-xl border border-slate-200 bg-slate-50/50 py-2 pl-9 pr-8 text-sm text-[#0F1B2D] outline-none focus:border-[#0F1B2D] focus:bg-white"
              >
                <option value="all">All Assigned Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="md:col-span-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by evaluation status"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm text-[#0F1B2D] outline-none focus:border-[#0F1B2D] focus:bg-white"
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending Only</option>
              <option value="in_progress">In Progress</option>
              <option value="not_started">Not Started</option>
              <option value="completed">Completed</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <div className="relative">
              <ArrowUpDown className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                aria-label="Sort nominees"
                className="w-full appearance-none rounded-xl border border-slate-200 bg-slate-50/50 py-2 pl-9 pr-4 text-sm text-[#0F1B2D] outline-none focus:border-[#0F1B2D] focus:bg-white"
              >
                <option value="category">Sort: Category</option>
                <option value="company">Sort: Company</option>
                <option value="nominee">Sort: Nominee</option>
                <option value="status">Sort: Status</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl bg-white ring-1 ring-slate-200" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <p className="text-sm font-medium text-slate-700">No nominees match your current filters.</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl bg-white shadow-xs ring-1 ring-slate-200/90">
          {/* Desktop / Tablet Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">Company & Nominee</th>
                  <th className="px-5 py-3.5">Award Category</th>
                  <th className="px-5 py-3.5">Reference ID</th>
                  <th className="px-5 py-3.5">Country</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((nom) => (
                  <tr key={nom.id} className="transition-colors hover:bg-slate-50/70">
                    <td className="px-5 py-4">
                      <div className="font-semibold text-[#0F1B2D]">{nom.companyName}</div>
                      <div className="mt-0.5 text-xs text-slate-600">
                        {nom.nomineeName}
                        {nom.designation ? ` · ${nom.designation}` : ''}
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <div className="max-w-xs text-xs font-medium text-slate-800">
                        {nom.categoryName}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-500">
                        <span>{nom.trackName}</span>
                        {nom.evidenceCount > 0 && (
                          <span className="inline-flex items-center gap-1 text-[#9A7411]">
                            <FileText className="h-3 w-3" />
                            {nom.evidenceCount} file{nom.evidenceCount > 1 ? 's' : ''}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <div className="font-mono text-xs font-medium text-[#0F1B2D]">
                        {nom.nominationReferenceId}
                      </div>
                      <div className="font-mono text-[11px] text-slate-400">
                        ID: {nom.submissionId.slice(0, 8)}
                      </div>
                    </td>
                    <td className="px-5 py-4 text-xs text-slate-600">{nom.country || '—'}</td>
                    <td className="px-5 py-4">
                      <div className="flex flex-col items-start gap-1">
                        <StatusBadge status={nom.evaluationStatus} isLocked={nom.isLocked} />
                        {nom.evaluationStatus === 'completed' && nom.averageScore !== null && (
                          <span className="text-xs font-semibold text-emerald-700">
                            Final Avg: {nom.averageScore.toFixed(2)} / 5.00
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-4 text-right">
                      <button
                        onClick={() => onOpenNominee(nom.id)}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                          nom.evaluationStatus === 'completed'
                            ? 'border border-slate-200 bg-white text-[#0F1B2D] hover:bg-slate-50'
                            : 'bg-[#0F1B2D] text-white hover:bg-[#1B2D48]'
                        }`}
                      >
                        {nom.evaluationStatus === 'completed'
                          ? 'Review Submission'
                          : nom.evaluationStatus === 'in_progress'
                            ? 'Continue Evaluation'
                            : 'Evaluate Nominee'}
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Card Layout */}
          <div className="divide-y divide-slate-100 md:hidden">
            {filtered.map((nom) => (
              <div key={nom.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[#0F1B2D]">{nom.companyName}</div>
                    <div className="text-xs text-slate-600">
                      {nom.nomineeName} · {nom.designation}
                    </div>
                  </div>
                  <StatusBadge status={nom.evaluationStatus} isLocked={nom.isLocked} />
                </div>
                <div className="text-xs font-medium text-slate-700">{nom.categoryName}</div>
                <div className="flex items-center justify-between pt-1">
                  <span className="font-mono text-xs text-slate-500">
                    {nom.nominationReferenceId} · {nom.submissionId.slice(0, 8)}
                  </span>
                  <button
                    onClick={() => onOpenNominee(nom.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0F1B2D] px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    {nom.evaluationStatus === 'completed' ? 'Review' : 'Evaluate Nominee'}
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
