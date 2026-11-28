import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2, Clock, Trophy } from 'lucide-react';
import { api } from '../../api';
import type { CategoryConsolidatedResult } from '../../types';

export function AdminResults() {
  const [categories, setCategories] = useState<CategoryConsolidatedResult[]>([]);
  const [selectedCatId, setSelectedCatId] = useState<string>('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get<{ categories: CategoryConsolidatedResult[] }>('/api/admin/results')
      .then((res) => setCategories(res.categories))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="h-64 animate-pulse rounded-2xl bg-white ring-1 ring-slate-200" />;
  }

  const visible =
    selectedCatId === 'all'
      ? categories
      : categories.filter((c) => String(c.categoryId) === selectedCatId);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#9A7411]">
            Admin-Only Confidential Results
          </p>
          <h1 className="mt-1 text-2xl font-bold text-[#0F1B2D]">
            Consolidated Jury Scoring & Category Rankings
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Scores are consolidated strictly within each award category. Final rankings are unlocked only once all assigned jury evaluations in that category are completed.
          </p>
        </div>

        <select
          value={selectedCatId}
          onChange={(e) => setSelectedCatId(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-[#0F1B2D] outline-none focus:border-[#0F1B2D]"
        >
          <option value="all">All Award Categories</option>
          {categories.map((c) => (
            <option key={c.categoryId} value={String(c.categoryId)}>
              {c.categoryName}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-8">
        {visible.map((cat) => (
          <section
            key={cat.categoryId}
            className="overflow-hidden rounded-2xl bg-white shadow-xs ring-1 ring-slate-200/90"
          >
            {/* Category Header */}
            <div className="flex flex-col gap-3 border-b border-slate-200 bg-[#0F1B2D] px-6 py-5 text-white sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#E5BE53]">
                  {cat.trackName}
                </div>
                <h2 className="mt-0.5 text-lg font-bold">{cat.categoryName}</h2>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="rounded-full bg-white/10 px-3 py-1 font-medium">
                  {cat.nomineeCount} Nominees · {cat.assignedJuryCount} Assigned Jury
                </span>
                {cat.allRequiredEvaluationsCompleted ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 font-semibold text-emerald-200 ring-1 ring-emerald-400/40">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Rankings Finalized ({cat.completedEvaluationsCount}/{cat.expectedEvaluationsCount})
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 px-3 py-1 font-semibold text-amber-200 ring-1 ring-amber-400/40">
                    <Clock className="h-3.5 w-3.5" />
                    Rankings Pending ({cat.completedEvaluationsCount}/{cat.expectedEvaluationsCount} completed)
                  </span>
                )}
              </div>
            </div>

            {/* Category Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50/90 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">Category Rank</th>
                    <th className="px-5 py-3.5">Nominee & Company</th>
                    <th className="px-5 py-3.5 text-center">Jury Progress</th>
                    <th className="px-5 py-3.5">Individual Jury Averages</th>
                    <th className="px-5 py-3.5">Avg Score Per Question</th>
                    <th className="px-5 py-3.5 text-right">Final Avg Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {cat.nominees.map((nom) => (
                    <tr key={nom.nomineeId} className="hover:bg-slate-50/60">
                      <td className="px-5 py-4">
                        {cat.allRequiredEvaluationsCompleted && nom.rank !== null ? (
                          <div className="flex items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${
                                nom.rank === 1
                                  ? 'bg-amber-100 text-amber-900 ring-1 ring-[#C59B27]'
                                  : 'bg-slate-100 text-[#0F1B2D]'
                              }`}
                            >
                              {nom.rank === 1 && <Trophy className="h-3.5 w-3.5 text-[#9A7411]" />}
                              {nom.tieLabel || `#${nom.rank}`}
                            </span>
                            {nom.isTie && (
                              <span className="text-[11px] font-semibold text-amber-700">
                                Tie (No auto-tiebreak)
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-500">
                            Pending
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-4">
                        <div className="font-semibold text-[#0F1B2D]">{nom.companyName}</div>
                        <div className="text-xs text-slate-600">{nom.nomineeName}</div>
                        <div className="font-mono text-[11px] text-slate-400">
                          {nom.nominationReferenceId} · {nom.submissionId.slice(0, 8)}
                        </div>
                      </td>

                      <td className="px-5 py-4 text-center">
                        <span className="text-xs font-semibold text-[#0F1B2D]">
                          {nom.completedEvaluationsCount} / {nom.assignedJuryCount}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        {nom.juryEvaluations.length === 0 ? (
                          <span className="text-xs text-slate-400 italic">No jury assigned</span>
                        ) : (
                          <div className="space-y-1">
                            {nom.juryEvaluations.map((je) => (
                              <div
                                key={je.juryMemberId}
                                className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-2.5 py-1 text-xs"
                              >
                                <span className="font-medium text-slate-700">{je.juryName}</span>
                                <span
                                  className={`font-semibold ${
                                    je.status === 'completed'
                                      ? 'text-emerald-700'
                                      : je.status === 'in_progress'
                                        ? 'text-amber-700'
                                        : 'text-slate-400'
                                  }`}
                                >
                                  {je.status === 'completed' && je.averageScore !== null
                                    ? `${je.averageScore.toFixed(2)} / 5.00`
                                    : je.status === 'in_progress'
                                      ? 'In Progress'
                                      : 'Not Started'}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>

                      <td className="px-5 py-4">
                        <div className="grid grid-cols-4 gap-1.5">
                          {nom.averageQuestionScores.map((qs) => (
                            <div
                              key={qs.questionId}
                              title={qs.questionTitle}
                              className="rounded bg-slate-50 px-2 py-1 text-center text-[11px] ring-1 ring-slate-200/70"
                            >
                              <span className="text-slate-400">{qs.questionCode}: </span>
                              <span className="font-semibold text-[#0F1B2D]">
                                {qs.averageScore !== null ? qs.averageScore.toFixed(1) : '—'}
                              </span>
                            </div>
                          ))}
                        </div>
                      </td>

                      <td className="px-5 py-4 text-right">
                        {nom.averageFinalScore !== null ? (
                          <div>
                            <div className="inline-flex items-center gap-1 text-base font-bold text-[#0F1B2D]">
                              <Award className="h-4 w-4 text-[#C59B27]" />
                              {nom.averageFinalScore.toFixed(2)} / 5.00
                            </div>
                            {nom.averageTotalScore !== null && (
                              <div className="text-[11px] text-slate-500">
                                Avg sum: {nom.averageTotalScore.toFixed(1)}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Awaiting scores</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
