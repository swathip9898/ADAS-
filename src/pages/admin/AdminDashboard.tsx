import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Building2,
  CheckCircle2,
  Clock,
  Eye,
  FolderKanban,
  Lock,
  Percent,
  Search,
  Users,
} from 'lucide-react';
import { api } from '../../api';
import { StatusBadge } from '../../components/ui';
import type { AdminDashboardData } from '../../types';

function normalizeCompanyKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(private limited|pvt\.?\s*ltd\.?|ltd\.?|inc\.?)\b/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function AdminDashboard({
  onInspectNominee,
}: {
  onInspectNominee: (nomineeId: number) => void;
}) {
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Nomination Overview Filters
  const [search, setSearch] = useState('');
  const [trackFilter, setTrackFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [companyFilter, setCompanyFilter] = useState('all');

  useEffect(() => {
    api
      .get<AdminDashboardData>('/api/admin/dashboard')
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load dashboard.'))
      .finally(() => setLoading(false));
  }, []);

  const tracks = useMemo(() => {
    if (!data) return [];
    return Array.from(new Set(data.nomineeOverview.map((n) => n.trackName)));
  }, [data]);

  const categories = useMemo(() => {
    if (!data) return [];
    return Array.from(new Set(data.nomineeOverview.map((n) => n.categoryName)));
  }, [data]);

  const companies = useMemo(() => {
    if (!data) return [];
    const map = new Map<string, { key: string; label: string; count: number }>();
    for (const n of data.nomineeOverview) {
      const key = normalizeCompanyKey(n.companyName);
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(key, { key, label: n.companyName, count: 1 });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [data]);

  const multiAwardCompanies = useMemo(() => {
    if (!data) return [];
    const groups = new Map<
      string,
      {
        key: string;
        displayName: string;
        submissions: AdminDashboardData['nomineeOverview'];
      }
    >();
    for (const n of data.nomineeOverview) {
      const key = normalizeCompanyKey(n.companyName);
      const existing = groups.get(key);
      if (existing) {
        existing.submissions.push(n);
      } else {
        groups.set(key, { key, displayName: n.companyName, submissions: [n] });
      }
    }
    return Array.from(groups.values()).filter((g) => g.submissions.length > 1);
  }, [data]);

  const companySubmissionCountMap = useMemo(() => {
    const counts = new Map<string, number>();
    if (!data) return counts;
    for (const n of data.nomineeOverview) {
      const key = normalizeCompanyKey(n.companyName);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  }, [data]);

  const filteredNominees = useMemo(() => {
    if (!data) return [];
    return data.nomineeOverview.filter((n) => {
      if (trackFilter !== 'all' && n.trackName !== trackFilter) return false;
      if (categoryFilter !== 'all' && n.categoryName !== categoryFilter) return false;
      if (statusFilter !== 'all' && n.evaluationStatus !== statusFilter) return false;
      if (companyFilter !== 'all' && normalizeCompanyKey(n.companyName) !== companyFilter) {
        return false;
      }
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${n.nomineeName} ${n.companyName} ${n.nominationReferenceId} ${n.submissionId}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, trackFilter, categoryFilter, statusFilter, companyFilter, search]);

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-white ring-1 ring-slate-200" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-4xl rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
        {error || 'Unable to load dashboard.'}
      </div>
    );
  }

  const { summary, categoryOverview, evaluationPeriodOpen } = data;

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#9A7411]">
            Executive Overview
          </p>
          <h1 className="mt-1 text-2xl font-bold text-[#0F1B2D] sm:text-3xl">
            ADAS Excellence Awards Dashboard
          </h1>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 self-start rounded-full px-3.5 py-1.5 text-xs font-semibold ring-1 ${
            evaluationPeriodOpen
              ? 'bg-emerald-50 text-emerald-800 ring-emerald-200'
              : 'bg-rose-50 text-rose-800 ring-rose-200'
          }`}
        >
          {!evaluationPeriodOpen && <Lock className="h-3.5 w-3.5" />}
          Evaluation Period: {evaluationPeriodOpen ? 'Open for Jury' : 'Closed'}
        </span>
      </div>

      {/* 6 Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <div className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-slate-200/90">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
            <span>Total Nominations</span>
            <Award className="h-4 w-4 text-[#9A7411]" />
          </div>
          <div className="mt-3 text-3xl font-bold text-[#0F1B2D]">{summary.totalNominations}</div>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-slate-200/90">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
            <span>Award Categories</span>
            <FolderKanban className="h-4 w-4 text-[#0F1B2D]" />
          </div>
          <div className="mt-3 text-3xl font-bold text-[#0F1B2D]">{summary.totalCategories}</div>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-slate-200/90">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
            <span>Jury Members</span>
            <Users className="h-4 w-4 text-[#0F1B2D]" />
          </div>
          <div className="mt-3 text-3xl font-bold text-[#0F1B2D]">{summary.totalJuryMembers}</div>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-slate-200/90">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
            <span>Completed</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-3 text-3xl font-bold text-emerald-700">
            {summary.evaluationsCompleted}
          </div>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-slate-200/90">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
            <span>Pending</span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-3 text-3xl font-bold text-amber-700">
            {summary.evaluationsPending}
          </div>
        </div>

        <div className="rounded-2xl bg-[#0F1B2D] p-5 text-white shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-300">
            <span>Completion</span>
            <Percent className="h-4 w-4 text-[#E5BE53]" />
          </div>
          <div className="mt-3 text-3xl font-bold text-[#E5BE53]">
            {summary.overallCompletionPercentage}%
          </div>
        </div>
      </div>

      {/* Award Category Overview */}
      <section className="rounded-2xl bg-white p-6 shadow-xs ring-1 ring-slate-200/90">
        <div className="mb-4">
          <h2 className="text-lg font-bold text-[#0F1B2D]">Award Category Overview</h2>
          <p className="text-xs text-slate-500">
            Nomination volume and jury evaluation progress across all represented award categories.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Award Category</th>
                <th className="px-4 py-3 text-center">Nominees</th>
                <th className="px-4 py-3 text-center">Assigned Jury</th>
                <th className="px-4 py-3 text-center">Evaluated Nominees</th>
                <th className="px-4 py-3 text-center">Pending Evals</th>
                <th className="px-4 py-3">Completion</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {categoryOverview.map((cat) => (
                <tr key={cat.categoryId} className="hover:bg-slate-50/60">
                  <td className="px-4 py-3.5">
                    <div className="font-semibold text-[#0F1B2D]">{cat.categoryName}</div>
                    <div className="text-xs text-slate-500">{cat.trackName}</div>
                  </td>
                  <td className="px-4 py-3.5 text-center font-semibold text-[#0F1B2D]">
                    {cat.totalNominees}
                  </td>
                  <td className="px-4 py-3.5 text-center text-slate-600">
                    {cat.assignedJuryCount}
                  </td>
                  <td className="px-4 py-3.5 text-center font-semibold text-emerald-700">
                    {cat.evaluatedNominees}
                  </td>
                  <td className="px-4 py-3.5 text-center font-semibold text-amber-700">
                    {cat.pendingEvaluations}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-3">
                      <div className="h-2 w-28 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-[#C59B27]"
                          style={{ width: `${cat.completionPercentage}%` }}
                        />
                      </div>
                      <span className="text-xs font-semibold text-[#0F1B2D]">
                        {cat.completionPercentage}%
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Companies with Multiple Award Nominations */}
      {multiAwardCompanies.length > 0 && (
        <section className="rounded-2xl bg-white p-6 shadow-xs ring-1 ring-slate-200/90">
          <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-[#9A7411]" />
              <h2 className="text-lg font-bold text-[#0F1B2D]">
                Multi-Category Nominees ({multiAwardCompanies.length} Companies ·{' '}
                {multiAwardCompanies.reduce((acc, g) => acc + g.submissions.length, 0)} Nominations)
              </h2>
            </div>
            <p className="text-xs text-slate-500">
              Each award submission is tracked separately by unique Submission ID.
            </p>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {multiAwardCompanies.map((group) => (
              <div
                key={group.key}
                className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-sm text-[#0F1B2D]">{group.displayName}</div>
                  <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-[#9A7411]">
                    {group.submissions.length} Awards
                  </span>
                </div>
                <div className="mt-3 space-y-2">
                  {group.submissions.map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => onInspectNominee(sub.id)}
                      className="flex w-full items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-left text-xs ring-1 ring-slate-200/80 transition hover:ring-[#C59B27]"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-[#0F1B2D]">
                          {sub.categoryName}
                        </div>
                        <div className="font-mono text-[10px] text-slate-400">
                          {sub.nominationReferenceId} · {sub.submissionId.slice(0, 8)}
                        </div>
                      </div>
                      <Eye className="h-3.5 w-3.5 shrink-0 text-[#9A7411]" />
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Nomination Overview */}
      <section className="rounded-2xl bg-white p-6 shadow-xs ring-1 ring-slate-200/90">
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#0F1B2D]">Nomination Overview</h2>
            <p className="text-xs text-slate-500">
              Showing {filteredNominees.length} of {data.nomineeOverview.length} submissions
            </p>
          </div>
        </div>

        {/* Filters */}
        <div className="mb-5 grid gap-3 md:grid-cols-12">
          <div className="relative md:col-span-4">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search nominee, company, or reference ID..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2 pl-9 pr-3 text-sm text-[#0F1B2D] outline-none focus:border-[#0F1B2D] focus:bg-white"
            />
          </div>
          <div className="md:col-span-2">
            <select
              value={trackFilter}
              onChange={(e) => setTrackFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs font-medium text-[#0F1B2D] outline-none focus:border-[#0F1B2D]"
            >
              <option value="all">All Tracks</option>
              {tracks.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs font-medium text-[#0F1B2D] outline-none focus:border-[#0F1B2D]"
            >
              <option value="all">All Categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <select
              value={companyFilter}
              onChange={(e) => setCompanyFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs font-medium text-[#0F1B2D] outline-none focus:border-[#0F1B2D]"
            >
              <option value="all">All Companies ({companies.length})</option>
              {companies.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                  {c.count > 1 ? ` (${c.count} Awards)` : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs font-medium text-[#0F1B2D] outline-none focus:border-[#0F1B2D]"
            >
              <option value="all">All Statuses</option>
              <option value="Completed">Completed</option>
              <option value="In Progress">In Progress</option>
              <option value="Pending">Pending</option>
              <option value="Unassigned">Unassigned</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Ref ID</th>
                <th className="px-4 py-3">Company Name</th>
                <th className="px-4 py-3">Nominee</th>
                <th className="px-4 py-3">Track & Category</th>
                <th className="px-4 py-3">Country</th>
                <th className="px-4 py-3">Submission Date</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Dossier</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredNominees.map((nom) => (
                <tr key={nom.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3.5">
                    <div className="font-mono text-xs font-semibold text-[#0F1B2D]">
                      {nom.nominationReferenceId}
                    </div>
                    <div className="font-mono text-[10px] text-slate-400">
                      {nom.submissionId.slice(0, 8)}
                    </div>
                  </td>
                  <td className="px-4 py-3.5 font-semibold text-[#0F1B2D]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span>{nom.companyName}</span>
                      {(companySubmissionCountMap.get(normalizeCompanyKey(nom.companyName)) ?? 1) >
                        1 && (
                        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-[#9A7411] ring-1 ring-amber-200">
                          {companySubmissionCountMap.get(normalizeCompanyKey(nom.companyName))} Awards
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="text-slate-800">{nom.nomineeName}</div>
                    <div className="text-xs text-slate-500">{nom.designation}</div>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="max-w-xs text-xs font-medium text-slate-800">
                      {nom.categoryName}
                    </div>
                    <div className="text-[11px] text-slate-500">{nom.trackName}</div>
                  </td>
                  <td className="px-4 py-3.5 text-xs text-slate-600">{nom.country || '—'}</td>
                  <td className="px-4 py-3.5 text-xs text-slate-600">
                    {nom.submissionDate ? nom.submissionDate.split(' GMT')[0] : '—'}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex flex-col items-start gap-1">
                      <StatusBadge status={nom.evaluationStatus} />
                      <span className="text-[11px] text-slate-500">
                        {nom.completedEvaluationsCount}/{nom.assignedJuryCount} jury
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <button
                      onClick={() => onInspectNominee(nom.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#0F1B2D] hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Inspect
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
