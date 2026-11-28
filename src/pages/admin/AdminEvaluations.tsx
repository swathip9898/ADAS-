import React, { useEffect, useMemo, useState } from 'react';
import { Eye, RotateCcw, Search, X } from 'lucide-react';
import { api } from '../../api';
import { ConfirmModal, StatusBadge } from '../../components/ui';
import type { QuestionScore } from '../../types';

interface AdminEvaluationRow {
  evaluationId: number | null;
  nomineeId: number;
  nominationReferenceId: string;
  submissionId: string;
  companyName: string;
  nomineeName: string;
  categoryId: number;
  categoryName: string;
  trackName: string;
  juryMemberId: number;
  juryName: string;
  juryEmail: string;
  status: 'not_started' | 'in_progress' | 'completed';
  totalScore: number | null;
  averageScore: number | null;
  overallComment: string;
  isLocked: boolean;
  submittedAt: string | null;
  questionScores: QuestionScore[];
}

export function AdminEvaluations() {
  const [rows, setRows] = useState<AdminEvaluationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [inspectRow, setInspectRow] = useState<AdminEvaluationRow | null>(null);
  const [reopenTarget, setReopenTarget] = useState<AdminEvaluationRow | null>(null);

  async function loadData() {
    setLoading(true);
    try {
      const res = await api.get<{ evaluations: AdminEvaluationRow[] }>('/api/admin/evaluations');
      setRows(res.evaluations);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  const categories = useMemo(
    () => Array.from(new Set(rows.map((r) => r.categoryName))),
    [rows]
  );

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && r.categoryName !== categoryFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${r.companyName} ${r.nomineeName} ${r.juryName} ${r.nominationReferenceId}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, statusFilter, categoryFilter, search]);

  async function handleReopen(row: AdminEvaluationRow) {
    if (!row.evaluationId) return;
    await api.post(`/api/admin/evaluations/${row.evaluationId}/reopen`);
    setReopenTarget(null);
    await loadData();
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F1B2D]">Individual Jury Evaluations</h1>
        <p className="mt-1 text-sm text-slate-600">
          Monitor every assigned jury-nominee evaluation, inspect individual criterion ratings, or reopen locked evaluations for revision.
        </p>
      </div>

      {/* Filters */}
      <div className="grid gap-3 rounded-2xl bg-white p-4 shadow-xs ring-1 ring-slate-200/90 md:grid-cols-12">
        <div className="relative md:col-span-5">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search jury member, company, or nominee..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2 pl-9 pr-3 text-sm outline-none focus:border-[#0F1B2D] focus:bg-white"
          />
        </div>
        <div className="md:col-span-4">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm outline-none focus:border-[#0F1B2D]"
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm outline-none focus:border-[#0F1B2D]"
          >
            <option value="all">All Statuses</option>
            <option value="completed">Completed</option>
            <option value="in_progress">In Progress</option>
            <option value="not_started">Not Started</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="h-64 animate-pulse rounded-2xl bg-white ring-1 ring-slate-200" />
      ) : (
        <div className="overflow-hidden rounded-2xl bg-white shadow-xs ring-1 ring-slate-200/90">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3.5">Nominee & Company</th>
                  <th className="px-4 py-3.5">Category</th>
                  <th className="px-4 py-3.5">Jury Member</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-center">Score</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((r) => (
                  <tr key={`${r.nomineeId}-${r.juryMemberId}`} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-[#0F1B2D]">{r.companyName}</div>
                      <div className="text-xs text-slate-500">
                        {r.nomineeName} · <span className="font-mono">{r.nominationReferenceId}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-700">{r.categoryName}</td>
                    <td className="px-4 py-3.5">
                      <div className="text-xs font-semibold text-[#0F1B2D]">{r.juryName}</div>
                      <div className="text-[11px] text-slate-500">{r.juryEmail}</div>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={r.status} isLocked={r.isLocked} />
                    </td>
                    <td className="px-4 py-3.5 text-center font-semibold text-[#0F1B2D]">
                      {r.averageScore !== null ? `${r.averageScore.toFixed(2)} / 5.00` : '—'}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {r.evaluationId && (
                          <button
                            onClick={() => setInspectRow(r)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-[#0F1B2D] hover:bg-slate-50"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Details
                          </button>
                        )}
                        {r.isLocked && r.evaluationId && (
                          <button
                            onClick={() => setReopenTarget(r)}
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Reopen
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Inspect Evaluation Modal */}
      {inspectRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1B2D]/60 p-4 backdrop-blur-xs">
          <div className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div>
                <div className="text-xs font-semibold uppercase text-[#9A7411]">
                  {inspectRow.categoryName}
                </div>
                <h3 className="mt-1 text-lg font-bold text-[#0F1B2D]">
                  {inspectRow.companyName} — {inspectRow.juryName}
                </h3>
              </div>
              <button
                onClick={() => setInspectRow(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {inspectRow.questionScores.map((qs) => (
                <div
                  key={qs.questionId}
                  className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200/70"
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#0F1B2D]">
                    <span>{qs.questionTitle}</span>
                    <span className="shrink-0 text-[#9A7411]">
                      {qs.score !== null ? `${qs.score} / 5` : 'Not rated'}
                    </span>
                  </div>
                  {qs.comment && <p className="mt-1 text-xs text-slate-600">{qs.comment}</p>}
                </div>
              ))}
            </div>

            <div className="mt-4 rounded-xl bg-[#F8F9FB] p-4 ring-1 ring-slate-200">
              <div className="flex items-center justify-between text-sm font-bold text-[#0F1B2D]">
                <span>Final Score (Average)</span>
                <span>
                  {inspectRow.averageScore !== null
                    ? `${inspectRow.averageScore.toFixed(2)} / 5.00`
                    : 'Pending Submit'}
                </span>
              </div>
              {inspectRow.overallComment && (
                <p className="mt-2 text-xs leading-relaxed text-slate-700">
                  <strong>Overall Comment:</strong> {inspectRow.overallComment}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={reopenTarget !== null}
        title="Reopen Submitted Evaluation?"
        message={
          reopenTarget
            ? `Reopening will unlock ${reopenTarget.juryName}'s evaluation of ${reopenTarget.companyName} so they can modify ratings and resubmit.`
            : ''
        }
        confirmLabel="Reopen Evaluation"
        tone="gold"
        onCancel={() => setReopenTarget(null)}
        onConfirm={() => reopenTarget && handleReopen(reopenTarget)}
      />
    </div>
  );
}
