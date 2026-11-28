import React, { useEffect, useState } from 'react';
import { CheckCircle2, Edit3, FolderKanban, Save } from 'lucide-react';
import { api } from '../../api';
import type { AdminCategoryItem, EvaluationCriterion } from '../../types';

export function AdminCategories() {
  const [categories, setCategories] = useState<AdminCategoryItem[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [editingCriteria, setEditingCriteria] = useState<EvaluationCriterion[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');

  async function loadCategories() {
    setLoading(true);
    try {
      const res = await api.get<{ categories: AdminCategoryItem[] }>('/api/admin/categories');
      setCategories(res.categories);
      if (res.categories.length > 0 && !selectedId) {
        setSelectedId(res.categories[0].id);
        setEditingCriteria(res.categories[0].criteria);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCategories();
  }, []);

  const activeCategory = categories.find((c) => c.id === selectedId) || null;

  function selectCategory(cat: AdminCategoryItem) {
    setSelectedId(cat.id);
    setEditingCriteria(cat.criteria.map((c) => ({ ...c })));
    setToast('');
  }

  async function handleSaveCriteria(e: React.FormEvent) {
    e.preventDefault();
    if (!activeCategory) return;
    setSaving(true);
    setToast('');
    try {
      await api.put(`/api/admin/categories/${activeCategory.id}/criteria`, {
        criteria: editingCriteria,
      });
      await loadCategories();
      setToast('Evaluation criteria saved for this category.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div className="h-64 animate-pulse rounded-2xl bg-white ring-1 ring-slate-200" />;
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F1B2D]">
          Award Categories & Judging Criteria Configuration
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Configure the six evaluation criterion names and descriptions for each award category. Unconfigured criteria default to Criterion 1–6.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Category List */}
        <div className="space-y-2.5 lg:col-span-5">
          {categories.map((cat) => {
            const active = cat.id === selectedId;
            return (
              <button
                key={cat.id}
                onClick={() => selectCategory(cat)}
                className={`w-full rounded-2xl p-4 text-left transition-all ${
                  active
                    ? 'bg-[#0F1B2D] text-white shadow-sm ring-2 ring-[#C59B27]'
                    : 'bg-white text-[#0F1B2D] ring-1 ring-slate-200 hover:ring-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[11px] font-semibold uppercase tracking-wide ${
                      active ? 'text-[#E5BE53]' : 'text-slate-500'
                    }`}
                  >
                    {cat.trackName}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      active ? 'bg-white/10 text-white' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {cat.nomineeCount} nominees · {cat.juryCount} jury
                  </span>
                </div>
                <div className="mt-1.5 flex items-center gap-2 text-sm font-bold">
                  <FolderKanban className={`h-4 w-4 shrink-0 ${active ? 'text-[#E5BE53]' : 'text-[#9A7411]'}`} />
                  <span>{cat.name}</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Criteria Editor & Questions */}
        {activeCategory && (
          <div className="space-y-6 lg:col-span-7">
            <form
              onSubmit={handleSaveCriteria}
              className="rounded-2xl bg-white p-6 shadow-xs ring-1 ring-slate-200/90"
            >
              <div className="mb-5 flex items-center justify-between border-b border-slate-100 pb-4">
                <div>
                  <div className="flex items-center gap-2 text-base font-bold text-[#0F1B2D]">
                    <Edit3 className="h-4 w-4 text-[#9A7411]" />
                    6 Evaluation Criteria (1–5 Scale, Max 30)
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">{activeCategory.name}</p>
                </div>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#0F1B2D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1B2D48] disabled:opacity-60"
                >
                  <Save className="h-3.5 w-3.5 text-[#E5BE53]" />
                  {saving ? 'Saving...' : 'Save Criteria'}
                </button>
              </div>

              {toast && (
                <div className="mb-4 flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800 ring-1 ring-emerald-200">
                  <CheckCircle2 className="h-4 w-4" />
                  {toast}
                </div>
              )}

              <div className="space-y-4">
                {editingCriteria.map((cr, idx) => (
                  <div
                    key={cr.criterionNumber}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                  >
                    <div className="mb-2 text-xs font-bold uppercase tracking-wide text-[#9A7411]">
                      Scoring Criterion {cr.criterionNumber}
                    </div>
                    <div className="space-y-2.5">
                      <input
                        type="text"
                        value={cr.name}
                        onChange={(e) => {
                          const val = e.target.value;
                          setEditingCriteria((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, name: val } : item))
                          );
                        }}
                        placeholder={`Criterion ${cr.criterionNumber}`}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-[#0F1B2D] outline-none focus:border-[#0F1B2D]"
                      />
                      <textarea
                        rows={2}
                        value={cr.description}
                        onChange={(e) => {
                          const val = e.target.value;
                          setEditingCriteria((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, description: val } : item
                            )
                          );
                        }}
                        placeholder="Optional criterion description and judging guidance..."
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-[#0F1B2D]"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </form>

            {/* Category Nomination Questions */}
            <div className="rounded-2xl bg-white p-6 shadow-xs ring-1 ring-slate-200/90">
              <h3 className="text-sm font-bold text-[#0F1B2D]">
                Mapped Nomination Form Questions ({activeCategory.questions.length})
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Imported verbatim from Fillout CSV for this category.
              </p>
              <div className="mt-4 space-y-3">
                {activeCategory.questions.map((q) => (
                  <div key={q.id} className="rounded-xl bg-slate-50 p-3.5 ring-1 ring-slate-200/70">
                    <div className="text-xs font-bold text-[#9A7411]">{q.question_title}</div>
                    <div className="mt-1 text-xs text-slate-800">{q.question_prompt}</div>
                    {q.evidence_guidance && (
                      <div className="mt-1.5 text-[11px] font-medium text-amber-800">
                        {q.evidence_guidance}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
