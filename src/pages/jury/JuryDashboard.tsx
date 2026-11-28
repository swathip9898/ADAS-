import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  FolderKanban,
  Lock,
} from 'lucide-react';
import { api } from '../../api';
import type { AuthUser, JuryDashboardData } from '../../types';

export function JuryDashboard({
  user,
  onSelectCategory,
  onNavigateEvaluations,
}: {
  user: AuthUser;
  onSelectCategory: (categoryId: number) => void;
  onNavigateEvaluations: (statusFilter?: string) => void;
}) {
  const [data, setData] = useState<JuryDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get<JuryDashboardData>('/api/jury/dashboard')
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load dashboard.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="h-24 animate-pulse rounded-2xl bg-white ring-1 ring-slate-200" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 animate-pulse rounded-2xl bg-white ring-1 ring-slate-200" />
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

  const { summary, assignedCategories, evaluationPeriodOpen } = data;

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      {/* Welcome Banner */}
      <div className="rounded-2xl bg-white p-6 shadow-xs ring-1 ring-slate-200/90 sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#9A7411]">
              Jury Evaluation Workspace
            </p>
            <h1 className="mt-1 text-2xl font-bold text-[#0F1B2D] sm:text-3xl">
              Welcome, {user.fullName}
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              {user.designation ? `${user.designation}` : 'ADAS Excellence Awards Jury Member'}
              {user.organization ? ` · ${user.organization}` : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {!evaluationPeriodOpen && (
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 ring-1 ring-rose-200">
                <Lock className="h-3.5 w-3.5" />
                Evaluation Period Closed
              </span>
            )}
            <button
              onClick={() => onNavigateEvaluations('pending')}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0F1B2D] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#1B2D48]"
            >
              Review Pending Nominees
              <ArrowRight className="h-4 w-4 text-[#E5BE53]" />
            </button>
          </div>
        </div>

        {/* Overall Progress Bar */}
        <div className="mt-6 border-t border-slate-100 pt-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-600">
            <span>Overall Evaluation Progress</span>
            <span className="font-semibold text-[#0F1B2D]">
              {summary.evaluatedNominees} of {summary.totalAssignedNominees} nominees evaluated ({summary.overallProgressPercentage}%)
            </span>
          </div>
          <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#0F1B2D] to-[#C59B27] transition-all duration-500"
              style={{ width: `${summary.overallProgressPercentage}%` }}
            />
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-slate-200/90">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Assigned Categories
            </span>
            <FolderKanban className="h-4 w-4 text-[#9A7411]" />
          </div>
          <div className="mt-3 text-3xl font-bold text-[#0F1B2D]">
            {summary.assignedCategoriesCount}
          </div>
          <p className="mt-1 text-xs text-slate-500">Award categories allocated</p>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-slate-200/90">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Assigned Nominees
            </span>
            <Award className="h-4 w-4 text-[#0F1B2D]" />
          </div>
          <div className="mt-3 text-3xl font-bold text-[#0F1B2D]">
            {summary.totalAssignedNominees}
          </div>
          <p className="mt-1 text-xs text-slate-500">Total submissions to review</p>
        </div>

        <button
          type="button"
          onClick={() => onNavigateEvaluations('completed')}
          className="rounded-2xl bg-white p-5 text-left shadow-xs ring-1 ring-slate-200/90 transition hover:ring-emerald-300"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Evaluated Nominees
            </span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-3 text-3xl font-bold text-emerald-700">
            {summary.evaluatedNominees}
          </div>
          <p className="mt-1 text-xs text-slate-500">Submitted & completed</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateEvaluations('pending')}
          className="rounded-2xl bg-white p-5 text-left shadow-xs ring-1 ring-slate-200/90 transition hover:ring-amber-300"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Pending Evaluations
            </span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-3 text-3xl font-bold text-amber-700">
            {summary.pendingEvaluations}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {summary.inProgressNominees > 0
              ? `${summary.inProgressNominees} draft(s) in progress`
              : 'Awaiting your review'}
          </p>
        </button>
      </div>

      {/* Category Cards */}
      <div>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#0F1B2D]">Your Assigned Award Categories</h2>
            <p className="text-sm text-slate-600">
              Select a category below to review its nominees and submit your confidential ratings.
            </p>
          </div>
        </div>

        {assignedCategories.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <p className="text-sm font-medium text-slate-700">
              No award categories are currently assigned to your jury account.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Please contact the Awards Administrator for category allocation.
            </p>
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {assignedCategories.map((cat) => (
              <div
                key={cat.id}
                onClick={() => onSelectCategory(cat.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') onSelectCategory(cat.id);
                }}
                className="group cursor-pointer rounded-2xl bg-white p-6 shadow-xs ring-1 ring-slate-200/90 transition-all hover:-translate-y-0.5 hover:shadow-md hover:ring-[#C59B27]/60"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <span className="inline-block rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                      {cat.trackName}
                    </span>
                    <h3 className="mt-2.5 text-base font-bold text-[#0F1B2D] group-hover:text-[#9A7411] transition-colors">
                      {cat.name}
                    </h3>
                  </div>
                  <span className="shrink-0 rounded-full bg-[#0F1B2D]/5 px-3 py-1 text-xs font-semibold text-[#0F1B2D]">
                    {cat.totalNominees} {cat.totalNominees === 1 ? 'Nominee' : 'Nominees'}
                  </span>
                </div>

                <div className="mt-5 grid grid-cols-3 gap-3 rounded-xl bg-slate-50 p-3 text-center">
                  <div>
                    <div className="text-xs text-slate-500">Evaluated</div>
                    <div className="mt-0.5 text-base font-bold text-emerald-700">
                      {cat.evaluatedNominees}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Pending</div>
                    <div className="mt-0.5 text-base font-bold text-amber-700">
                      {cat.pendingEvaluations}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Progress</div>
                    <div className="mt-0.5 text-base font-bold text-[#0F1B2D]">
                      {cat.completionPercentage}%
                    </div>
                  </div>
                </div>

                <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-[#C59B27] transition-all"
                    style={{ width: `${cat.completionPercentage}%` }}
                  />
                </div>

                <div className="mt-4 flex items-center justify-between text-xs font-semibold text-[#0F1B2D]">
                  <span>Open Nominee List</span>
                  <ArrowRight className="h-4 w-4 text-[#9A7411] transition-transform group-hover:translate-x-1" />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
