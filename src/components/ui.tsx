import React from 'react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  FileArchive,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileVideo,
  Lock,
  X,
} from 'lucide-react';
import type { EvidenceAttachment } from '../types';

export function StatusBadge({
  status,
  isLocked,
}: {
  status: string;
  isLocked?: boolean;
}) {
  const s = status.toLowerCase();
  if (s === 'completed') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 ring-1 ring-emerald-600/20">
        <CheckCircle2 className="h-3.5 w-3.5" />
        Completed
        {isLocked && <Lock className="h-3 w-3 opacity-70" />}
      </span>
    );
  }
  if (s === 'in_progress' || s === 'in progress') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 ring-1 ring-amber-600/20">
        <Clock className="h-3.5 w-3.5" />
        In Progress
      </span>
    );
  }
  if (s === 'unassigned') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 ring-1 ring-slate-300">
        Unassigned
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 ring-1 ring-slate-300/80">
      <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
      {s === 'pending' ? 'Pending' : 'Not Started'}
    </span>
  );
}

/**
 * Renders full verbatim nominee answer text:
 * - Preserves paragraphs and line breaks
 * - Never truncates or shortens text
 * - Wraps cleanly without horizontal scroll
 * - Turns URLs into clickable links opening in new tab
 * - Shows "Not Provided" when empty
 */
export function LinkifiedText({ text }: { text: string }) {
  if (!text || text.trim().length === 0) {
    return (
      <span className="inline-flex items-center rounded-md bg-slate-100 px-2.5 py-1 text-sm font-medium text-slate-500 italic">
        Not Provided
      </span>
    );
  }

  const urlRegex = /(https?:\/\/[^\s<>"']+|www\.[^\s<>"']+)/gi;
  const parts = text.split(urlRegex);

  return (
    <div className="whitespace-pre-wrap break-words text-[15px] leading-7 text-slate-800">
      {parts.map((part, idx) => {
        if (/^(https?:\/\/|www\.)/i.test(part)) {
          const href = part.startsWith('http') ? part : `https://${part}`;
          return (
            <a
              key={idx}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-[#0F1B2D] underline decoration-[#C59B27] decoration-2 underline-offset-2 hover:text-[#9A7411] break-all"
            >
              {part}
              <ExternalLink className="inline h-3.5 w-3.5 shrink-0" />
            </a>
          );
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </div>
  );
}

export function EvidenceFileIcon({ fileType }: { fileType: string }) {
  const t = fileType.toLowerCase();
  if (['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(t)) {
    return <FileImage className="h-5 w-5 text-sky-600" />;
  }
  if (['mp4', 'mov', 'webm', 'avi'].includes(t)) {
    return <FileVideo className="h-5 w-5 text-violet-600" />;
  }
  if (['zip', 'rar', '7z', 'tar'].includes(t)) {
    return <FileArchive className="h-5 w-5 text-amber-600" />;
  }
  if (['xlsx', 'xls', 'csv'].includes(t)) {
    return <FileSpreadsheet className="h-5 w-5 text-emerald-600" />;
  }
  return <FileText className="h-5 w-5 text-[#0F1B2D]" />;
}

export function EvidenceViewerModal({
  attachment,
  onClose,
}: {
  attachment: EvidenceAttachment | null;
  onClose: () => void;
}) {
  if (!attachment) return null;

  const t = attachment.fileType.toLowerCase();
  const isImage = ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(t);
  const isVideo = ['mp4', 'mov', 'webm'].includes(t);
  const isPdf = t === 'pdf';
  const isOffice = ['ppt', 'pptx', 'doc', 'docx', 'xls', 'xlsx'].includes(t);
  const viewerUrl = isOffice
    ? `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(attachment.fileUrl)}`
    : attachment.fileUrl;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1B2D]/60 p-4 backdrop-blur-xs">
      <div className="flex h-[85vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <EvidenceFileIcon fileType={attachment.fileType} />
            <div className="min-w-0">
              <h3 className="truncate text-sm font-semibold text-[#0F1B2D]">
                {attachment.fileName}
              </h3>
              <p className="text-xs text-slate-500 uppercase tracking-wide">
                {attachment.label} · {attachment.fileType.toUpperCase()}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={attachment.fileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-[#0F1B2D] hover:bg-slate-50"
            >
              Open in New Tab
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              aria-label="Close document preview"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-slate-50 p-4 flex items-center justify-center">
          {isImage && (
            <img
              src={attachment.fileUrl}
              alt={attachment.fileName}
              className="max-h-full max-w-full rounded-lg object-contain shadow-sm"
            />
          )}
          {isVideo && (
            <video
              src={attachment.fileUrl}
              controls
              className="max-h-full max-w-full rounded-lg bg-black shadow-sm"
            />
          )}
          {(isPdf || isOffice) && (
            <iframe
              src={viewerUrl}
              title={attachment.fileName}
              className="h-full w-full rounded-lg border border-slate-200 bg-white"
            />
          )}
          {!isImage && !isVideo && !isPdf && !isOffice && (
            <div className="max-w-md rounded-xl border border-slate-200 bg-white p-8 text-center shadow-xs">
              <EvidenceFileIcon fileType={attachment.fileType} />
              <h4 className="mt-3 text-base font-semibold text-[#0F1B2D]">
                Download / External Review Required
              </h4>
              <p className="mt-1 text-sm text-slate-600">
                Archive and specialized files ({attachment.fileType.toUpperCase()}) open directly in a new tab or download securely without affecting your evaluation draft.
              </p>
              <a
                href={attachment.fileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#0F1B2D] px-4 py-2 text-sm font-medium text-white hover:bg-[#1B2D48]"
              >
                Open File in New Tab
                <ExternalLink className="h-4 w-4" />
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'primary',
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'primary' | 'danger' | 'gold';
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;

  const btnCls =
    tone === 'danger'
      ? 'bg-rose-600 hover:bg-rose-700 text-white'
      : tone === 'gold'
        ? 'bg-[#B8860B] hover:bg-[#9A7008] text-white'
        : 'bg-[#0F1B2D] hover:bg-[#1B2D48] text-white';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1B2D]/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl ring-1 ring-slate-200">
        <h3 className="text-lg font-semibold text-[#0F1B2D]">{title}</h3>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">{message}</p>
        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${btnCls}`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
