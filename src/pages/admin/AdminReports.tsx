import React from 'react';
import {
  Award,
  BarChart3,
  Clock,
  Download,
  FileSpreadsheet,
  FolderKanban,
  Users,
} from 'lucide-react';

const REPORTS = [
  {
    id: 'complete-nominees',
    title: '1. Complete Nominee Details',
    description:
      'Full dossier export including Submission ID, Nomination Reference ID, nominee contact details, all category-specific questions & verbatim answers, evidence links, and declaration confirmations.',
    icon: <Award className="h-5 w-5 text-[#9A7411]" />,
  },
  {
    id: 'category-nominations',
    title: '2. Category-Wise Nomination List',
    description:
      'Clean roster organized by Award Track and Award Category with Nomination Reference IDs, companies, nominees, designations, and countries.',
    icon: <FolderKanban className="h-5 w-5 text-[#0F1B2D]" />,
  },
  {
    id: 'individual-evaluations',
    title: '3. Individual Jury Evaluation Reports',
    description:
      'Detailed breakdown of every jury member’s 1–5 ratings and comments per question, final average score (/5.00), overall comments, and submission timestamp.',
    icon: <Users className="h-5 w-5 text-[#0F1B2D]" />,
  },
  {
    id: 'consolidated-scoring',
    title: '4. Consolidated Jury Scoring Report',
    description:
      'Nominee-level consolidated view combining individual jury average scores, per-question averages, final average score (/5.00), and category rank.',
    icon: <BarChart3 className="h-5 w-5 text-[#9A7411]" />,
  },
  {
    id: 'category-rankings',
    title: '5. Category-Wise Final Rankings',
    description:
      'Official ranking table grouped strictly per award category, including completion gating status and explicit tie indicators.',
    icon: <FileSpreadsheet className="h-5 w-5 text-emerald-700" />,
  },
  {
    id: 'pending-evaluations',
    title: '6. Pending Evaluation Report',
    description:
      'Actionable follow-up list of every assigned jury-nominee pair still in Not Started or In Progress status.',
    icon: <Clock className="h-5 w-5 text-amber-700" />,
  },
];

export function AdminReports() {
  function downloadReport(reportId: string, format: 'xlsx' | 'csv') {
    window.open(`/api/admin/exports/${reportId}?format=${format}`, '_blank');
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#9A7411]">
          Reports & Audit Exports
        </p>
        <h1 className="mt-1 text-2xl font-bold text-[#0F1B2D]">Export Center</h1>
        <p className="mt-1 text-sm text-slate-600">
          Generate Excel (.xlsx) or CSV (.csv) exports on demand. All exports preserve Nomination Reference IDs and unique Submission IDs.
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        {REPORTS.map((r) => (
          <div
            key={r.id}
            className="flex flex-col justify-between rounded-2xl bg-white p-6 shadow-xs ring-1 ring-slate-200/90"
          >
            <div>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100">
                  {r.icon}
                </div>
                <h2 className="text-base font-bold text-[#0F1B2D]">{r.title}</h2>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-slate-600">{r.description}</p>
            </div>

            <div className="mt-5 flex items-center gap-2.5 border-t border-slate-100 pt-4">
              <button
                onClick={() => downloadReport(r.id, 'xlsx')}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0F1B2D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1B2D48]"
              >
                <Download className="h-3.5 w-3.5 text-[#E5BE53]" />
                Export Excel (.xlsx)
              </button>
              <button
                onClick={() => downloadReport(r.id, 'csv')}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F1B2D] hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
