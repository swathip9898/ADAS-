import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileUp,
  History,
  Lock,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import { api } from '../../api';
import type { CsvPreviewResponse } from '../../types';

interface AuditLogItem {
  id: number;
  actorEmail: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  createdAt: string;
}

interface ImportBatch {
  id: number;
  filename: string;
  imported_by_email: string;
  total_rows: number;
  inserted_count: number;
  updated_count: number;
  skipped_count: number;
  warning_count: number;
  error_count: number;
  created_at: string;
}

export function AdminSettings({
  onPortalSettingsChanged,
}: {
  onPortalSettingsChanged: () => void;
}) {
  const [evaluationPeriodOpen, setEvaluationPeriodOpen] = useState(true);
  const [portalTitle, setPortalTitle] = useState('ADAS Excellence Awards 2026');
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [batches, setBatches] = useState<ImportBatch[]>([]);
  const [savingSettings, setSavingSettings] = useState(false);

  // CSV Import State
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<CsvPreviewResponse | null>(null);
  const [resolutions, setResolutions] = useState<
    Record<string, { categoryName?: string; skip?: boolean }>
  >({});
  const [importing, setImporting] = useState(false);
  const [importMessage, setImportMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  async function loadSettingsAndBatches() {
    const [sRes, bRes] = await Promise.all([
      api.get<{
        settings: { evaluationPeriodOpen: boolean; portalTitle: string };
        auditLogs: AuditLogItem[];
      }>('/api/admin/settings'),
      api.get<{ batches: ImportBatch[] }>('/api/admin/import/batches'),
    ]);
    setEvaluationPeriodOpen(sRes.settings.evaluationPeriodOpen);
    setPortalTitle(sRes.settings.portalTitle);
    setAuditLogs(sRes.auditLogs);
    setBatches(bRes.batches);
  }

  useEffect(() => {
    loadSettingsAndBatches();
  }, []);

  async function toggleEvaluationPeriod() {
    setSavingSettings(true);
    try {
      const next = !evaluationPeriodOpen;
      await api.put('/api/admin/settings', { evaluationPeriodOpen: next });
      setEvaluationPeriodOpen(next);
      onPortalSettingsChanged();
      await loadSettingsAndBatches();
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleFileSelect(file: File | null) {
    setSelectedFile(file);
    setPreview(null);
    setResolutions({});
    setImportMessage(null);
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);
    try {
      const res = await api.post<CsvPreviewResponse>('/api/admin/import/preview', formData);
      setPreview(res);
    } catch (err) {
      setImportMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to validate CSV file.',
      });
    }
  }

  async function refreshPreviewWithResolutions(
    nextResolutions: Record<string, { categoryName?: string; skip?: boolean }>
  ) {
    setResolutions(nextResolutions);
    if (!selectedFile) return;
    const formData = new FormData();
    formData.append('file', selectedFile);
    formData.append('resolutions', JSON.stringify(nextResolutions));
    const res = await api.post<CsvPreviewResponse>('/api/admin/import/preview', formData);
    setPreview(res);
  }

  async function confirmImport() {
    if (!selectedFile) return;
    setImporting(true);
    setImportMessage(null);
    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('resolutions', JSON.stringify(resolutions));
      const res = await api.post<{
        insertedCount: number;
        updatedCount: number;
        skippedCount: number;
        warningCount: number;
        errorCount: number;
      }>('/api/admin/import/confirm', formData);
      setImportMessage({
        type: 'success',
        text: `Import confirmed: ${res.insertedCount} inserted, ${res.updatedCount} updated (no duplicates created), ${res.skippedCount} skipped.`,
      });
      setPreview(null);
      setSelectedFile(null);
      await loadSettingsAndBatches();
    } catch (err) {
      setImportMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Import failed.',
      });
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-[#0F1B2D]">
          CSV Import, Portal Controls & Audit Trail
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Import updated Fillout CSV exports with pre-import validation, control the evaluation window, and inspect security audit logs.
        </p>
      </div>

      {/* Evaluation Period Control */}
      <section className="rounded-2xl bg-white p-6 shadow-xs ring-1 ring-slate-200/90">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-base font-bold text-[#0F1B2D]">
              <ShieldCheck className="h-5 w-5 text-[#9A7411]" />
              Jury Evaluation Period Control
            </div>
            <p className="mt-1 text-xs text-slate-600">
              When closed, jury members can no longer create, edit, or submit evaluations. Existing drafts and submitted scores remain preserved.
            </p>
          </div>

          <button
            onClick={toggleEvaluationPeriod}
            disabled={savingSettings}
            className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold shadow-xs transition ${
              evaluationPeriodOpen
                ? 'border border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
                : 'bg-emerald-700 text-white hover:bg-emerald-800'
            }`}
          >
            {evaluationPeriodOpen ? (
              <>
                <Lock className="h-4 w-4" />
                Close Evaluation Period
              </>
            ) : (
              <>
                <Unlock className="h-4 w-4" />
                Reopen Evaluation Period
              </>
            )}
          </button>
        </div>
      </section>

      {/* Reusable CSV Import & Validation */}
      <section className="rounded-2xl bg-white p-6 shadow-xs ring-1 ring-slate-200/90 space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-base font-bold text-[#0F1B2D]">
              <FileUp className="h-5 w-5 text-[#9A7411]" />
              Reusable Fillout CSV Import & Validation
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Validates headers, detects duplicate Submission IDs, flags missing Award Categories or Reference IDs, and requires Administrator confirmation before importing.
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#0F1B2D] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1B2D48]">
            <FileUp className="h-4 w-4 text-[#E5BE53]" />
            Select Fillout CSV File
            <input
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => handleFileSelect(e.target.files?.[0] ?? null)}
            />
          </label>
        </div>

        {importMessage && (
          <div
            className={`rounded-xl px-4 py-3 text-sm font-medium ring-1 ${
              importMessage.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 ring-emerald-200'
                : 'bg-rose-50 text-rose-800 ring-rose-200'
            }`}
          >
            {importMessage.text}
          </div>
        )}

        {preview && (
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#0F1B2D]">
                  Validation Summary: {preview.filename}
                </h3>
                <p className="text-xs text-slate-600">
                  {preview.totalRows} rows parsed · {preview.summary.insertCount} new ·{' '}
                  {preview.summary.updateCount} existing Submission IDs to update ·{' '}
                  {preview.summary.needsReviewCount} requiring manual review ·{' '}
                  {preview.summary.errorCount} errors
                </p>
              </div>
              {preview.headersValid && (
                <button
                  onClick={confirmImport}
                  disabled={importing}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#B8860B] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#9A7008] disabled:opacity-60"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {importing ? 'Importing...' : 'Confirm & Import Validated Records'}
                </button>
              )}
            </div>

            {!preview.headersValid && (
              <div className="rounded-xl bg-rose-50 p-4 text-xs text-rose-800 ring-1 ring-rose-200">
                <strong>Header Validation Failed:</strong>
                <ul className="mt-1 list-disc pl-5">
                  {preview.headerErrors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            {preview.rows.length > 0 && (
              <div className="max-h-96 overflow-auto rounded-xl bg-white ring-1 ring-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 font-semibold uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2.5">Row</th>
                      <th className="px-3 py-2.5">Company & Nominee</th>
                      <th className="px-3 py-2.5">Category Mapping</th>
                      <th className="px-3 py-2.5">Action</th>
                      <th className="px-3 py-2.5">Validation Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {preview.rows.map((r) => {
                      const trackCats = preview.availableCategoriesByTrack[r.trackName] || [];
                      const needsCatFix = r.action === 'needs_review';
                      return (
                        <tr key={`${r.rowIndex}-${r.submissionId}`}>
                          <td className="px-3 py-2.5 font-mono text-slate-500">#{r.rowIndex}</td>
                          <td className="px-3 py-2.5">
                            <div className="font-semibold text-[#0F1B2D]">{r.companyName}</div>
                            <div className="text-[11px] text-slate-500">
                              {r.nomineeName} · {r.submissionId.slice(0, 8)}
                            </div>
                          </td>
                          <td className="px-3 py-2.5">
                            {needsCatFix ? (
                              <select
                                value={resolutions[r.submissionId]?.categoryName || ''}
                                onChange={(e) => {
                                  const next = {
                                    ...resolutions,
                                    [r.submissionId]: { categoryName: e.target.value },
                                  };
                                  refreshPreviewWithResolutions(next);
                                }}
                                className="rounded-lg border border-amber-300 bg-amber-50 px-2 py-1 text-xs font-medium text-[#0F1B2D]"
                              >
                                <option value="">Select category to resolve...</option>
                                {trackCats.map((catName) => (
                                  <option key={catName} value={catName}>
                                    {catName}
                                    {r.suggestedCategory === catName ? ' (Suggested)' : ''}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span className="font-medium text-slate-700">{r.categoryName}</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            <span
                              className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                                r.action === 'insert'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : r.action === 'update_existing'
                                    ? 'bg-sky-50 text-sky-700'
                                    : r.action === 'needs_review'
                                      ? 'bg-amber-50 text-amber-800'
                                      : 'bg-rose-50 text-rose-700'
                              }`}
                            >
                              {r.action.replace('_', ' ')}
                            </span>
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="space-y-1">
                              {r.issues.map((iss, idx) => (
                                <div
                                  key={idx}
                                  className={`flex items-start gap-1 text-[11px] ${
                                    iss.severity === 'error'
                                      ? 'text-rose-700'
                                      : iss.severity === 'warning'
                                        ? 'text-amber-800'
                                        : 'text-slate-600'
                                  }`}
                                >
                                  {iss.severity !== 'info' && (
                                    <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                                  )}
                                  <span>{iss.message}</span>
                                </div>
                              ))}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Import History */}
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
            Import Batch History
          </h3>
          <div className="mt-2 overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">File Name</th>
                  <th className="px-4 py-2.5">Imported By</th>
                  <th className="px-4 py-2.5 text-center">Rows</th>
                  <th className="px-4 py-2.5 text-center">Inserted</th>
                  <th className="px-4 py-2.5 text-center">Updated</th>
                  <th className="px-4 py-2.5 text-center">Warnings</th>
                  <th className="px-4 py-2.5">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {batches.map((b) => (
                  <tr key={b.id}>
                    <td className="px-4 py-2.5 font-semibold text-[#0F1B2D]">{b.filename}</td>
                    <td className="px-4 py-2.5 text-slate-600">{b.imported_by_email || 'system'}</td>
                    <td className="px-4 py-2.5 text-center">{b.total_rows}</td>
                    <td className="px-4 py-2.5 text-center font-semibold text-emerald-700">
                      {b.inserted_count}
                    </td>
                    <td className="px-4 py-2.5 text-center text-sky-700">{b.updated_count}</td>
                    <td className="px-4 py-2.5 text-center text-amber-700">{b.warning_count}</td>
                    <td className="px-4 py-2.5 text-slate-500">{b.created_at}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Audit Trail */}
      <section className="rounded-2xl bg-white p-6 shadow-xs ring-1 ring-slate-200/90">
        <div className="mb-3 flex items-center gap-2 text-base font-bold text-[#0F1B2D]">
          <History className="h-5 w-5 text-[#9A7411]" />
          Security & Evaluation Audit Trail
        </div>
        <div className="max-h-80 overflow-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 font-semibold text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Timestamp (UTC)</th>
                <th className="px-4 py-2.5">Actor</th>
                <th className="px-4 py-2.5">Action</th>
                <th className="px-4 py-2.5">Entity</th>
                <th className="px-4 py-2.5">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="px-4 py-2 font-mono text-[11px] text-slate-500">
                    {log.createdAt}
                  </td>
                  <td className="px-4 py-2 text-slate-700">
                    {log.actorEmail} ({log.actorRole})
                  </td>
                  <td className="px-4 py-2 font-semibold text-[#0F1B2D]">{log.action}</td>
                  <td className="px-4 py-2 text-slate-600">
                    {log.entityType} #{log.entityId}
                  </td>
                  <td className="px-4 py-2 font-mono text-[11px] text-slate-500">{log.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
