import React, { useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  ChevronLeft,
  ExternalLink,
  Eye,
  FileCheck2,
  Globe,
  Info,
  Mail,
  Paperclip,
  Phone,
  Search,
  User,
  XCircle,
} from 'lucide-react';
import { api } from '../../api';
import {
  EvidenceFileIcon,
  EvidenceViewerModal,
  LinkifiedText,
  StatusBadge,
} from '../../components/ui';
import type {
  AdminDashboardData,
  DeclarationItem,
  EvidenceAttachment,
  QuestionAnswer,
} from '../../types';

interface AdminNomineeDetail {
  nominee: {
    id: number;
    submissionId: string;
    nominationReferenceId: string;
    trackName: string;
    categoryId: number;
    categoryName: string;
    companyName: string;
    nomineeName: string;
    designation: string;
    email: string;
    contactNumber: string;
    country: string;
    submittedAt: string;
    lastUpdatedAt: string;
    filloutUrl: string;
  };
  questionsAndAnswers: QuestionAnswer[];
  evidenceAttachments: EvidenceAttachment[];
  declarations: DeclarationItem[];
}

export function AdminNominees({
  selectedNomineeId,
  onSelectNominee,
}: {
  selectedNomineeId: number | null;
  onSelectNominee: (id: number | null) => void;
}) {
  const [list, setList] = useState<AdminDashboardData['nomineeOverview']>([]);
  const [detail, setDetail] = useState<AdminNomineeDetail | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [previewAttachment, setPreviewAttachment] = useState<EvidenceAttachment | null>(null);

  useEffect(() => {
    api
      .get<AdminDashboardData>('/api/admin/dashboard')
      .then((d) => setList(d.nomineeOverview))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!selectedNomineeId) {
      setDetail(null);
      return;
    }
    api
      .get<AdminNomineeDetail>(`/api/admin/nominees/${selectedNomineeId}`)
      .then(setDetail)
      .catch(() => setDetail(null));
  }, [selectedNomineeId]);

  if (selectedNomineeId && detail) {
    const { nominee, questionsAndAnswers, evidenceAttachments, declarations } = detail;
    return (
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex items-center justify-between">
          <button
            onClick={() => onSelectNominee(null)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F1B2D] hover:bg-slate-50"
          >
            <ChevronLeft className="h-4 w-4" />
            All Nominees
          </button>
          <span className="font-mono text-xs text-slate-500">
            Submission ID: {nominee.submissionId}
          </span>
        </div>

        <section className="rounded-2xl bg-white p-6 shadow-xs ring-1 ring-slate-200/90">
          <div className="border-b border-slate-100 pb-4">
            <div className="text-xs font-bold uppercase tracking-wider text-[#9A7411]">
              {nominee.trackName} · {nominee.categoryName}
            </div>
            <h1 className="mt-1 text-2xl font-bold text-[#0F1B2D]">{nominee.companyName}</h1>
            <p className="mt-0.5 text-sm text-slate-600">
              {nominee.nomineeName} · {nominee.designation}
            </p>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex items-start gap-2 text-xs">
              <Building2 className="mt-0.5 h-4 w-4 text-slate-400" />
              <div>
                <div className="font-semibold text-slate-500">Reference ID</div>
                <div className="font-mono font-semibold text-[#0F1B2D]">
                  {nominee.nominationReferenceId}
                </div>
              </div>
            </div>
            <div className="flex items-start gap-2 text-xs">
              <Mail className="mt-0.5 h-4 w-4 text-slate-400" />
              <div className="min-w-0">
                <div className="font-semibold text-slate-500">Company Email</div>
                <div className="truncate text-[#0F1B2D]">{nominee.email || 'Not Provided'}</div>
              </div>
            </div>
            <div className="flex items-start gap-2 text-xs">
              <Phone className="mt-0.5 h-4 w-4 text-slate-400" />
              <div>
                <div className="font-semibold text-slate-500">Contact Number</div>
                <div className="text-[#0F1B2D]">{nominee.contactNumber || 'Not Provided'}</div>
              </div>
            </div>
            <div className="flex items-start gap-2 text-xs">
              <Globe className="mt-0.5 h-4 w-4 text-slate-400" />
              <div>
                <div className="font-semibold text-slate-500">Country</div>
                <div className="text-[#0F1B2D]">{nominee.country || 'Not Provided'}</div>
              </div>
            </div>
          </div>
        </section>

        <section className="space-y-4">
          {questionsAndAnswers.map((qa) => (
            <article
              key={qa.questionId}
              className="rounded-2xl bg-white p-6 shadow-xs ring-1 ring-slate-200/90"
            >
              <div className="rounded-xl border border-slate-200/80 bg-[#F8F9FB] p-4">
                <div className="text-xs font-bold uppercase tracking-wider text-[#9A7411]">
                  Question {qa.questionTitle}
                </div>
                <p className="mt-1 text-sm font-semibold text-[#0F1B2D]">{qa.questionPrompt}</p>
                {qa.evidenceGuidance && (
                  <div className="mt-2.5 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#9A7411]" />
                    <span>{qa.evidenceGuidance}</span>
                  </div>
                )}
              </div>
              <div className="mt-4 px-1">
                <LinkifiedText text={qa.answerText} />
              </div>
            </article>
          ))}
        </section>

        <section className="rounded-2xl bg-white p-6 shadow-xs ring-1 ring-slate-200/90">
          <div className="mb-3 flex items-center gap-2 text-base font-bold text-[#0F1B2D]">
            <Paperclip className="h-5 w-5 text-[#9A7411]" />
            Supporting Documents
          </div>
          {evidenceAttachments.length === 0 ? (
            <p className="text-sm text-slate-500 italic">No attachment provided</p>
          ) : (
            <div className="space-y-2.5">
              {evidenceAttachments.map((att) => (
                <div
                  key={att.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5"
                >
                  <div className="flex items-center gap-3">
                    <EvidenceFileIcon fileType={att.fileType} />
                    <div>
                      <div className="text-sm font-semibold text-[#0F1B2D]">{att.fileName}</div>
                      <div className="text-xs text-slate-500 uppercase">{att.fileType}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setPreviewAttachment(att)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0F1B2D] px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Preview
                    </button>
                    <a
                      href={att.fileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#0F1B2D]"
                    >
                      Open
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl bg-white p-6 shadow-xs ring-1 ring-slate-200/90">
          <div className="mb-3 flex items-center gap-2 text-base font-bold text-[#0F1B2D]">
            <FileCheck2 className="h-5 w-5 text-[#9A7411]" />
            Declarations
          </div>
          <div className="space-y-2">
            {declarations.map((d) => (
              <div
                key={d.id}
                className="flex items-center gap-2.5 rounded-xl bg-slate-50 px-4 py-2.5 text-sm"
              >
                {d.accepted ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <XCircle className="h-4 w-4 shrink-0 text-rose-600" />
                )}
                <span>{d.declarationText}</span>
              </div>
            ))}
          </div>
        </section>

        <EvidenceViewerModal
          attachment={previewAttachment}
          onClose={() => setPreviewAttachment(null)}
        />
      </div>
    );
  }

  const filtered = list.filter((n) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return `${n.companyName} ${n.nomineeName} ${n.categoryName} ${n.nominationReferenceId} ${n.submissionId}`
      .toLowerCase()
      .includes(q);
  });

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#0F1B2D]">All Nominee Submissions</h1>
          <p className="mt-1 text-sm text-slate-600">
            {list.length} total nominations imported. Duplicate company names across distinct Submission IDs are preserved separately.
          </p>
        </div>
        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search company, nominee, ID..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-[#0F1B2D]"
          />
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
                  <th className="px-4 py-3.5">Submission & Ref ID</th>
                  <th className="px-4 py-3.5">Company & Nominee</th>
                  <th className="px-4 py-3.5">Award Category</th>
                  <th className="px-4 py-3.5">Evaluation Status</th>
                  <th className="px-4 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((n) => (
                  <tr key={n.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3.5">
                      <div className="font-mono text-xs font-semibold text-[#0F1B2D]">
                        {n.nominationReferenceId}
                      </div>
                      <div className="font-mono text-[11px] text-slate-400">
                        {n.submissionId.slice(0, 13)}...
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-[#0F1B2D]">{n.companyName}</div>
                      <div className="flex items-center gap-1.5 text-xs text-slate-600">
                        <User className="h-3 w-3 text-slate-400" />
                        {n.nomineeName} · {n.designation}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="text-xs font-semibold text-slate-800">{n.categoryName}</div>
                      <div className="text-[11px] text-slate-500">{n.trackName}</div>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={n.evaluationStatus} />
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <button
                        onClick={() => onSelectNominee(n.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F1B2D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1B2D48]"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        View Full Dossier
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
