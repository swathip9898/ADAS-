import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ExternalLink,
  Eye,
  FileCheck2,
  Globe,
  Info,
  Lock,
  Mail,
  Paperclip,
  Save,
  Send,
  Star,
  User,
  XCircle,
} from 'lucide-react';
import { api } from '../../api';
import {
  ConfirmModal,
  EvidenceFileIcon,
  EvidenceViewerModal,
  LinkifiedText,
  StatusBadge,
} from '../../components/ui';
import type { EvidenceAttachment, JuryNomineeDetail, QuestionScore } from '../../types';

const RATING_SCALE = [
  { value: 1, label: 'Poor' },
  { value: 2, label: 'Below Expectations' },
  { value: 3, label: 'Meets Expectations' },
  { value: 4, label: 'Very Good' },
  { value: 5, label: 'Excellent' },
];

export function JuryEvaluationPage({
  nomineeId,
  onNavigateNominee,
  onBackToList,
}: {
  nomineeId: number;
  onNavigateNominee: (id: number) => void;
  onBackToList: () => void;
}) {
  const [detail, setDetail] = useState<JuryNomineeDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Local editable state
  const [scores, setScores] = useState<QuestionScore[]>([]);
  const [overallComment, setOverallComment] = useState('');
  const [dirty, setDirty] = useState(false);

  // Modals
  const [previewAttachment, setPreviewAttachment] = useState<EvidenceAttachment | null>(null);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [pendingNavAction, setPendingNavAction] = useState<(() => void) | null>(null);

  const loadNominee = useCallback(async (id: number) => {
    setLoading(true);
    setError('');
    setToast(null);
    try {
      const res = await api.get<JuryNomineeDetail>(`/api/jury/nominees/${id}`);
      setDetail(res);
      setScores(res.evaluation.scores);
      setOverallComment(res.evaluation.overallComment || '');
      setDirty(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load nominee details.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNominee(nomineeId);
  }, [nomineeId, loadNominee]);

  // Warn before browser refresh/close if unsaved changes exist
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  const canEdit = Boolean(
    detail && detail.evaluationPeriodOpen && !detail.evaluation.isLocked
  );

  const totalQuestions = detail?.questionsAndAnswers.length ?? 0;

  const ratedCount = useMemo(
    () => scores.filter((s) => s.score !== null).length,
    [scores]
  );

  const allQuestionsRated = totalQuestions > 0 && ratedCount === totalQuestions;

  const liveSum = useMemo(
    () => scores.reduce((acc, s) => acc + (s.score ?? 0), 0),
    [scores]
  );

  const liveAverage = useMemo(() => {
    if (ratedCount === 0) return null;
    return Number((liveSum / ratedCount).toFixed(2));
  }, [liveSum, ratedCount]);

  function updateQuestionScore(questionId: number, value: number) {
    if (!canEdit) return;
    setScores((prev) =>
      prev.map((s) => (s.questionId === questionId ? { ...s, score: value } : s))
    );
    setDirty(true);
  }

  function updateQuestionComment(questionId: number, comment: string) {
    if (!canEdit) return;
    setScores((prev) =>
      prev.map((s) => (s.questionId === questionId ? { ...s, comment } : s))
    );
    setDirty(true);
  }

  async function saveEvaluation(action: 'save' | 'submit'): Promise<boolean> {
    if (!detail) return false;
    setSaving(true);
    setToast(null);
    try {
      await api.put(`/api/jury/evaluations/${detail.nominee.id}`, {
        action,
        overallComment,
        scores,
      });
      await loadNominee(detail.nominee.id);
      setToast({
        type: 'success',
        text:
          action === 'submit'
            ? 'Final evaluation submitted and locked.'
            : 'Evaluation draft saved successfully.',
      });
      return true;
    } catch (err) {
      setToast({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save evaluation.',
      });
      return false;
    } finally {
      setSaving(false);
    }
  }

  function guardedNavigate(fn: () => void) {
    if (dirty && canEdit) {
      setPendingNavAction(() => fn);
    } else {
      fn();
    }
  }

  async function handleSaveAndNext() {
    if (!detail) return;
    if (canEdit) {
      const ok = await saveEvaluation('save');
      if (!ok) return;
    }
    const targetId =
      detail.categoryNavigation.nextPendingNomineeId ?? detail.categoryNavigation.nextNomineeId;
    if (targetId) {
      onNavigateNominee(targetId);
    } else {
      setToast({
        type: 'success',
        text: 'You have reached the end of all pending nominees in this category.',
      });
    }
  }

  function scrollToQuestion(questionId: number) {
    const el = document.getElementById(`question-card-${questionId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="h-16 animate-pulse rounded-2xl bg-white ring-1 ring-slate-200" />
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="h-[600px] animate-pulse rounded-2xl bg-white ring-1 ring-slate-200 lg:col-span-8" />
          <div className="h-[400px] animate-pulse rounded-2xl bg-white ring-1 ring-slate-200 lg:col-span-4" />
        </div>
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <button
          onClick={onBackToList}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#0F1B2D]"
        >
          <ChevronLeft className="h-4 w-4" />
          Back to Nominee List
        </button>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
          {error || 'Unable to load nominee.'}
        </div>
      </div>
    );
  }

  const {
    nominee,
    questionsAndAnswers,
    evidenceAttachments,
    declarations,
    evaluation,
    categoryNavigation,
    evaluationPeriodOpen,
  } = detail;

  const isCompleted = evaluation.status === 'completed';

  return (
    <div className="mx-auto max-w-[1440px] pb-28">
      {/* Top Bar */}
      <div className="mb-6 flex flex-col gap-3 rounded-2xl bg-white px-5 py-4 shadow-xs ring-1 ring-slate-200/90 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => guardedNavigate(onBackToList)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#0F1B2D] hover:bg-slate-50"
          >
            <ChevronLeft className="h-4 w-4" />
            Category List
          </button>
          <div className="text-xs text-slate-400">|</div>
          <div className="min-w-0">
            <div className="text-xs font-semibold uppercase tracking-wide text-[#9A7411]">
              {nominee.categoryName}
            </div>
            <div className="text-sm font-bold text-[#0F1B2D]">
              {nominee.companyName} — {nominee.nomineeName}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700">
            Nominee {categoryNavigation.currentPosition} of {categoryNavigation.totalInCategory}
          </span>
          <StatusBadge status={evaluation.status} isLocked={evaluation.isLocked} />
          {dirty && canEdit && (
            <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 ring-1 ring-amber-300">
              Unsaved changes
            </span>
          )}
        </div>
      </div>

      {/* Status Banners */}
      {!evaluationPeriodOpen && (
        <div className="mb-6 flex items-center gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800">
          <Lock className="h-5 w-5 shrink-0" />
          <div>
            <strong>Evaluation Period Closed:</strong> The Administrator has closed the evaluation period. Scores and comments are read-only.
          </div>
        </div>
      )}

      {evaluationPeriodOpen && evaluation.isLocked && (
        <div className="mb-6 flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4 text-sm text-emerald-900">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
          <div>
            <strong>Evaluation Submitted & Locked:</strong> Submitted on{' '}
            {evaluation.submittedAt ? new Date(evaluation.submittedAt).toLocaleString() : 'record'}. Contact the Administrator if you need this evaluation reopened for edits.
          </div>
        </div>
      )}

      {toast && (
        <div
          className={`mb-6 flex items-center justify-between rounded-2xl px-5 py-3.5 text-sm font-medium ring-1 ${
            toast.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 ring-emerald-200'
              : 'bg-rose-50 text-rose-800 ring-rose-200'
          }`}
        >
          <span>{toast.text}</span>
          <button onClick={() => setToast(null)} className="text-xs underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Main Layout: Questions + Inline Scoring on Left, Sticky Summary on Right */}
      <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
        {/* LEFT COLUMN: Dossier + Inline Per-Question 1-5 Scoring */}
        <div className="min-w-0 space-y-6 lg:col-span-8">
          {/* Section A – Nomination Information */}
          <section className="rounded-2xl bg-white p-6 shadow-xs ring-1 ring-slate-200/90">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Award className="h-5 w-5 text-[#9A7411]" />
                <h2 className="text-base font-bold text-[#0F1B2D]">
                  Section A – Nomination Information
                </h2>
              </div>
              <span className="font-mono text-xs font-semibold text-slate-600">
                {nominee.nominationReferenceId}
              </span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl bg-slate-50/80 p-3.5">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Award Track
                </div>
                <div className="mt-1 text-sm font-semibold text-[#0F1B2D]">
                  {nominee.trackName}
                </div>
              </div>
              <div className="rounded-xl bg-slate-50/80 p-3.5">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Award Category
                </div>
                <div className="mt-1 text-sm font-semibold text-[#0F1B2D]">
                  {nominee.categoryName}
                </div>
              </div>
              <div className="flex items-start gap-2.5 rounded-xl bg-slate-50/80 p-3.5">
                <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Company Name
                  </div>
                  <div className="mt-0.5 text-sm font-semibold text-[#0F1B2D]">
                    {nominee.companyName}
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-2.5 rounded-xl bg-slate-50/80 p-3.5">
                <User className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Nominee Name & Designation
                  </div>
                  <div className="mt-0.5 text-sm font-semibold text-[#0F1B2D]">
                    {nominee.nomineeName}
                  </div>
                  <div className="text-xs text-slate-600">{nominee.designation || 'Not Provided'}</div>
                </div>
              </div>
              <div className="flex items-start gap-2.5 rounded-xl bg-slate-50/80 p-3.5">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Company Contact Email
                  </div>
                  <div className="mt-0.5 truncate text-sm text-[#0F1B2D]">
                    {nominee.companyEmail || 'Not Provided'}
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-2.5 rounded-xl bg-slate-50/80 p-3.5">
                <Globe className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Country & Reference
                  </div>
                  <div className="mt-0.5 text-sm font-medium text-[#0F1B2D]">
                    {nominee.country || 'Not Provided'}
                  </div>
                  <div className="font-mono text-[11px] text-slate-500">
                    Submission ID: {nominee.submissionId}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Section B – Nominee Responses + Per-Question 1-5 Scoring */}
          <section className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <h2 className="text-base font-bold text-[#0F1B2D]">
                Section B – Nominee Responses & Question Scoring ({questionsAndAnswers.length} Questions)
              </h2>
              <span className="text-xs font-medium text-slate-500">
                Rate each response from 1 to 5 directly below the answer
              </span>
            </div>

            {questionsAndAnswers.map((qa) => {
              const current = scores.find((s) => s.questionId === qa.questionId) ?? {
                questionId: qa.questionId,
                questionCode: qa.questionCode,
                questionTitle: qa.questionTitle,
                score: null,
                comment: '',
              };
              const selectedScale = RATING_SCALE.find((r) => r.value === current.score);

              return (
                <article
                  key={qa.questionId}
                  id={`question-card-${qa.questionId}`}
                  className="scroll-mt-6 overflow-hidden rounded-2xl bg-white shadow-xs ring-1 ring-slate-200/90"
                >
                  <div className="p-6">
                    {/* Distinct Question Header */}
                    <div className="rounded-xl border border-slate-200/80 bg-[#F8F9FB] p-4">
                      <div className="text-xs font-bold uppercase tracking-wider text-[#9A7411]">
                        Question {qa.questionTitle}
                      </div>
                      <p className="mt-1.5 text-sm font-semibold leading-relaxed text-[#0F1B2D]">
                        {qa.questionPrompt}
                      </p>
                      {qa.evidenceGuidance && (
                        <div className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50/80 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200/70">
                          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#9A7411]" />
                          <span>{qa.evidenceGuidance}</span>
                        </div>
                      )}
                    </div>

                    {/* Complete Unmodified Answer Body */}
                    <div className="mt-4 px-1">
                      <LinkifiedText text={qa.answerText} />
                    </div>
                  </div>

                  {/* Inline 1-5 Rating Bar Directly Below Answer */}
                  <div className="border-t border-slate-200/90 bg-[#F8F9FB] px-6 py-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[#0F1B2D]">
                        <Star className="h-3.5 w-3.5 text-[#C59B27]" />
                        Score for Question {qa.questionCode} (1 to 5)
                      </div>
                      {selectedScale ? (
                        <span className="rounded-md bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-[#9A7411] ring-1 ring-amber-200">
                          {selectedScale.value} – {selectedScale.label}
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-slate-400">Not rated yet</span>
                      )}
                    </div>

                    <div className="mt-3 grid grid-cols-5 gap-2">
                      {RATING_SCALE.map((opt) => {
                        const active = current.score === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            disabled={!canEdit}
                            onClick={() => updateQuestionScore(qa.questionId, opt.value)}
                            className={`flex flex-col items-center justify-center rounded-xl px-2 py-2.5 text-center transition-all ${
                              active
                                ? 'bg-[#0F1B2D] text-[#E5BE53] shadow-sm ring-2 ring-[#C59B27]'
                                : canEdit
                                  ? 'border border-slate-200 bg-white text-slate-700 hover:border-[#0F1B2D]/40 hover:bg-slate-50'
                                  : 'border border-slate-100 bg-slate-100 text-slate-400 cursor-not-allowed'
                            }`}
                          >
                            <span className="text-sm font-bold">{opt.value}</span>
                            <span
                              className={`mt-0.5 hidden text-[10px] leading-tight sm:block ${
                                active ? 'text-slate-200' : 'text-slate-500'
                              }`}
                            >
                              {opt.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <textarea
                      rows={2}
                      disabled={!canEdit}
                      value={current.comment}
                      onChange={(e) => updateQuestionComment(qa.questionId, e.target.value)}
                      placeholder={`Optional evaluation note for Question ${qa.questionCode}...`}
                      className="mt-3 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-[#0F1B2D] outline-none transition focus:border-[#0F1B2D] disabled:cursor-not-allowed disabled:bg-slate-50 disabled:opacity-75"
                    />
                  </div>
                </article>
              );
            })}
          </section>

          {/* Section C – Supporting Documents */}
          <section className="rounded-2xl bg-white p-6 shadow-xs ring-1 ring-slate-200/90">
            <div className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
              <Paperclip className="h-5 w-5 text-[#9A7411]" />
              <h2 className="text-base font-bold text-[#0F1B2D]">
                Section C – Supporting Documents
              </h2>
            </div>

            {evidenceAttachments.length === 0 ? (
              <div className="rounded-xl bg-slate-50 px-4 py-5 text-sm text-slate-500 italic">
                No attachment provided
              </div>
            ) : (
              <div className="space-y-3">
                {evidenceAttachments.map((att) => (
                  <div
                    key={att.id}
                    className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <EvidenceFileIcon fileType={att.fileType} />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-[#0F1B2D]">
                          {att.fileName}
                        </div>
                        <div className="text-xs text-slate-500 uppercase">
                          {att.label} · {att.fileType}
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewAttachment(att)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F1B2D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1B2D48]"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Preview
                      </button>
                      <a
                        href={att.fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#0F1B2D] hover:bg-slate-50"
                      >
                        Open Link
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Section D – Declaration */}
          <section className="rounded-2xl bg-white p-6 shadow-xs ring-1 ring-slate-200/90">
            <div className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
              <FileCheck2 className="h-5 w-5 text-[#9A7411]" />
              <h2 className="text-base font-bold text-[#0F1B2D]">
                Section D – Nominee Declarations
              </h2>
            </div>

            {declarations.length === 0 ? (
              <p className="text-sm text-slate-500 italic">No declaration records available.</p>
            ) : (
              <div className="space-y-2.5">
                {declarations.map((decl) => (
                  <div
                    key={decl.id}
                    className={`flex items-start gap-3 rounded-xl px-4 py-3 text-sm ring-1 ${
                      decl.accepted
                        ? 'bg-emerald-50/50 text-slate-800 ring-emerald-200/80'
                        : 'bg-rose-50/60 text-rose-900 ring-rose-200'
                    }`}
                  >
                    {decl.accepted ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    ) : (
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    )}
                    <div className="flex-1">
                      <span className="font-medium">{decl.declarationText}</span>
                      <span
                        className={`ml-2 inline-block rounded px-1.5 py-0.5 text-[11px] font-semibold uppercase ${
                          decl.accepted
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {decl.accepted ? 'Accepted' : 'Not Accepted'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* RIGHT COLUMN: Sticky Score Tracker & Final Average Summary */}
        <aside className="space-y-3.5 lg:sticky lg:top-4 lg:col-span-4 lg:max-h-[calc(100vh-5.75rem)] lg:overflow-y-auto lg:pr-1">
          {/* Rating Scale Legend */}
          <div className="rounded-2xl bg-[#0F1B2D] p-4 text-white shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">Evaluation Scorecard</h2>
              <span className="rounded-full bg-[#C59B27]/20 px-2.5 py-0.5 text-xs font-semibold text-[#E5BE53]">
                {ratedCount} / {totalQuestions} Rated
              </span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
              Rate each question response (1–5). The final score is the average of all question ratings.
            </p>
            <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px]">
              {RATING_SCALE.map((r) => (
                <div
                  key={r.value}
                  className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2 py-1 text-slate-200"
                >
                  <span className="font-bold text-[#E5BE53]">{r.value}</span>
                  <span>{r.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Question-by-Question Navigator & Score Summary */}
          <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-slate-200/90">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
              Per-Question Scores (Click to Jump)
            </h3>

            <div className="mt-2.5 space-y-1.5">
              {questionsAndAnswers.map((qa) => {
                const s = scores.find((x) => x.questionId === qa.questionId);
                return (
                  <button
                    key={qa.questionId}
                    type="button"
                    onClick={() => scrollToQuestion(qa.questionId)}
                    className="flex w-full items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-1.5 text-left text-xs ring-1 ring-slate-200/70 transition hover:bg-slate-100"
                  >
                    <span className="truncate font-medium text-[#0F1B2D]">
                      {qa.questionTitle}
                    </span>
                    <span
                      className={`shrink-0 rounded-md px-2 py-0.5 font-bold ${
                        s?.score !== null && s?.score !== undefined
                          ? 'bg-[#0F1B2D] text-[#E5BE53]'
                          : 'bg-slate-200 text-slate-500'
                      }`}
                    >
                      {s?.score !== null && s?.score !== undefined ? `${s.score} / 5` : '—'}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Final Score Box (Average) */}
            <div className="mt-3.5 rounded-xl bg-[#F8F9FB] p-3.5 ring-1 ring-slate-200/80">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    {isCompleted || allQuestionsRated
                      ? 'Final Score (Average)'
                      : ratedCount > 0
                        ? `Live Average (${ratedCount}/${totalQuestions} Rated)`
                        : 'Final Score (Average)'}
                  </div>
                  <div className="mt-0.5 text-xl font-bold text-[#0F1B2D]">
                    {isCompleted && evaluation.averageScore !== null
                      ? `${evaluation.averageScore.toFixed(2)} / 5.00`
                      : liveAverage !== null
                        ? `${liveAverage.toFixed(2)} / 5.00`
                        : 'Not Rated Yet'}
                  </div>
                </div>
                {(isCompleted ? evaluation.totalScore !== null : ratedCount > 0) && (
                  <div className="text-right">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      Sum
                    </div>
                    <div className="mt-0.5 text-sm font-semibold text-slate-700">
                      {isCompleted && evaluation.totalScore !== null
                        ? `${evaluation.totalScore} / ${totalQuestions * 5}`
                        : `${liveSum} / ${ratedCount * 5}`}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {!isCompleted && (
              <p className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-500">
                <AlertCircle className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                {allQuestionsRated
                  ? `All ${totalQuestions} questions rated. Click "Submit Final" to save and lock.`
                  : `Rate all ${totalQuestions} questions (${totalQuestions - ratedCount} remaining) to submit your final score.`}
              </p>
            )}

            <div className="mt-3">
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                Overall Evaluation Comment
              </label>
              <textarea
                rows={2}
                disabled={!canEdit}
                value={overallComment}
                onChange={(e) => {
                  setOverallComment(e.target.value);
                  setDirty(true);
                }}
                placeholder="Summarize strengths, risks, validation maturity, and overall remarks..."
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs text-[#0F1B2D] outline-none transition focus:border-[#0F1B2D] focus:bg-white disabled:cursor-not-allowed disabled:opacity-70"
              />
            </div>

            {canEdit && (
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => saveEvaluation('save')}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#0F1B2D] hover:bg-slate-50 disabled:opacity-60"
                >
                  <Save className="h-3.5 w-3.5" />
                  Save Draft
                </button>
                <button
                  type="button"
                  disabled={saving || !allQuestionsRated}
                  onClick={() => setShowSubmitConfirm(true)}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#B8860B] px-3 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#9A7008] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  Submit Final
                </button>
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Fixed Bottom Navigation & Action Bar */}
      <div className="fixed bottom-0 left-0 right-0 z-20 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-md lg:left-64">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!categoryNavigation.prevNomineeId}
              onClick={() =>
                categoryNavigation.prevNomineeId &&
                guardedNavigate(() => onNavigateNominee(categoryNavigation.prevNomineeId!))
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F1B2D] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ArrowLeft className="h-4 w-4" />
              Previous Nominee
            </button>
            <span className="hidden px-2 text-xs font-semibold text-slate-600 sm:inline">
              Nominee {categoryNavigation.currentPosition} of {categoryNavigation.totalInCategory}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canEdit && (
              <>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => saveEvaluation('save')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#0F1B2D] hover:bg-slate-50 disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  Save Evaluation
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveAndNext}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F1B2D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1B2D48] disabled:opacity-50"
                >
                  Save & Next Nominee
                  <ArrowRight className="h-3.5 w-3.5 text-[#E5BE53]" />
                </button>
              </>
            )}

            <button
              type="button"
              disabled={!categoryNavigation.nextNomineeId}
              onClick={() =>
                categoryNavigation.nextNomineeId &&
                guardedNavigate(() => onNavigateNominee(categoryNavigation.nextNomineeId!))
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F1B2D] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next Nominee
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Supporting Document Preview Modal */}
      <EvidenceViewerModal
        attachment={previewAttachment}
        onClose={() => setPreviewAttachment(null)}
      />

      {/* Submit Final Confirmation Modal */}
      <ConfirmModal
        open={showSubmitConfirm}
        title="Submit Final Evaluation?"
        message={`Once submitted, all ${totalQuestions} question ratings will be finalized into an average score out of 5.00 and locked against further edits unless reopened by the Administrator.`}
        confirmLabel="Submit & Lock Evaluation"
        tone="gold"
        onCancel={() => setShowSubmitConfirm(false)}
        onConfirm={async () => {
          setShowSubmitConfirm(false);
          await saveEvaluation('submit');
        }}
      />

      {/* Unsaved Changes Guard Modal */}
      <ConfirmModal
        open={pendingNavAction !== null}
        title="Unsaved Evaluation Changes"
        message="You have unsaved ratings or comments on this nominee. Do you want to leave without saving?"
        confirmLabel="Leave Without Saving"
        cancelLabel="Stay & Continue Editing"
        tone="danger"
        onCancel={() => setPendingNavAction(null)}
        onConfirm={() => {
          const fn = pendingNavAction;
          setPendingNavAction(null);
          if (fn) fn();
        }}
      />
    </div>
  );
}
