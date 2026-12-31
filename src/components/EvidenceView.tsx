import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Lock,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Upload,
  X,
} from 'lucide-react';
import type {
  ControlItem,
  ControlTestItem,
  EvidenceArtifactType,
  EvidenceItem,
  EvidenceStatus,
  NavItemId,
  ProjectItem,
} from '../types/grc';
import { PROTOTYPE_TODAY_ISO, formatShortDate } from '../utils/risk';
import {
  EVIDENCE_ARTIFACT_TYPES,
  EVIDENCE_STATUSES,
  canTransitionEvidenceStatus,
  formatFileSize,
  resolveControlForRecord,
} from '../utils/testing';
import {
  EmptyState,
  FormField,
  INPUT_CLASS,
  SELECT_CLASS,
  StatusBadge,
} from './ui/DesignSystem';
import type { BadgeTone } from './ui/DesignSystem';
import { CompactStatCard } from './ui/CompactFilterToolbar';

interface EvidenceViewProps {
  evidence: EvidenceItem[];
  controls: ControlItem[];
  controlTests: ControlTestItem[];
  projects: ProjectItem[];
  projectNameById: Map<string, string>;
  allowedViewIds: Set<NavItemId>;
  scopeLabel?: string;
  canUploadEvidence: boolean;
  canSubmitEvidence: boolean;
  canReviewEvidence: boolean;
  currentActorName: string;
  nextSequenceNumber: number;
  isUploadModalOpen: boolean;
  onCloseUploadModal: () => void;
  preselectedSubmitId: string | null;
  onClearPreselectedSubmit: () => void;
  onCreateEvidence: (item: EvidenceItem) => void;
  onSubmitEvidence: (
    evidenceId: string,
    payload: { fileName: string; fileSize: string; submissionNote: string },
  ) => void;
  onReviewEvidence: (
    evidenceId: string,
    nextStatus: 'Under Review' | 'Accepted' | 'Rejected',
    reviewNote?: string,
  ) => void;
  onNavigate: (view: NavItemId) => void;
}

type SortOption = 'id-asc' | 'due-asc' | 'uploaded-desc' | 'title-asc' | 'status';

const PAGE_SIZE_OPTIONS = [5, 10, 20] as const;

const EVIDENCE_STATUS_TABS: ('All' | EvidenceStatus)[] = [
  'All',
  ...EVIDENCE_STATUSES,
];

const EVIDENCE_STATUS_TONE: Record<EvidenceStatus, BadgeTone> = {
  Pending: 'warning',
  Submitted: 'info',
  'Under Review': 'indigo',
  Accepted: 'success',
  Rejected: 'danger',
};

const EVIDENCE_STATUS_RANK: Record<EvidenceStatus, number> = {
  Pending: 1,
  Rejected: 2,
  Submitted: 3,
  'Under Review': 4,
  Accepted: 5,
};


const EVIDENCE_ALLOWED_EXTENSIONS = [
  '.pdf',
  '.txt',
  '.eml',
  '.csv',
  '.xlsx',
  '.png',
  '.jpg',
  '.jpeg',
] as const;
const EVIDENCE_ACCEPT_ATTR = EVIDENCE_ALLOWED_EXTENSIONS.join(',');
const EVIDENCE_MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
const EVIDENCE_TEXT_EXTRACTABLE_EXTS = new Set(['.pdf', '.txt', '.eml', '.csv']);
const EVIDENCE_IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg']);

function getFileExtension(name: string): string {
  const trimmed = name.trim().toLowerCase();
  const dotIdx = trimmed.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === trimmed.length - 1) return '';
  return trimmed.slice(dotIdx);
}

interface SelectedFileMeta {
  name: string;
  sizeBytes: number;
  mimeType: string;
  ext: string;
  previewUrl: string | null;
}

interface UploadOrSubmitModalProps {
  isOpen: boolean;
  mode: 'create' | 'submit';
  target: EvidenceItem | null;
  controls: ControlItem[];
  projects: ProjectItem[];
  nextSequenceNumber: number;
  currentActorName: string;
  onClose: () => void;
  onCreate: (item: EvidenceItem) => void;
  onSubmitExisting: (
    evidenceId: string,
    payload: { fileName: string; fileSize: string; submissionNote: string },
  ) => void;
}

function EvidenceUploadModal({
  isOpen,
  mode,
  target,
  controls,
  projects,
  nextSequenceNumber,
  currentActorName,
  onClose,
  onCreate,
  onSubmitExisting,
}: UploadOrSubmitModalProps) {
  const [title, setTitle] = useState('');
  const [controlId, setControlId] = useState('');
  const [projectIds, setProjectIds] = useState<string[]>([]);
  const [artifactType, setArtifactType] =
    useState<EvidenceArtifactType>('System Export');
  const [dueDate, setDueDate] = useState('2027-01-31');
  const [fileName, setFileName] = useState('');
  const [fileSize, setFileSize] = useState('');
  const [submissionNote, setSubmissionNote] = useState('');
  const [initialStatus, setInitialStatus] = useState<'Pending' | 'Submitted'>('Submitted');
  const [selectedFileMeta, setSelectedFileMeta] = useState<SelectedFileMeta | null>(null);
  const [errors, setErrors] = useState<{
    title?: string;
    controlId?: string;
    projectIds?: string;
    fileName?: string;
    submissionNote?: string;
  }>({});
  const previewUrlRef = useRef<string | null>(null);

  const revokePreviewUrl = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      revokePreviewUrl();
    };
  }, [revokePreviewUrl]);

  const openerRef = useRef<HTMLElement | null>(null);
  const firstInputRef = useRef<HTMLInputElement>(null);

  const availableProjectIds = useMemo(
    () => new Set(projects.map((p) => p.id)),
    [projects],
  );

  useEffect(() => {
    if (!isOpen) return;
    openerRef.current = document.activeElement as HTMLElement | null;

    if (mode === 'submit' && target) {
      setTitle(target.title);
      setControlId(target.controlId);
      setProjectIds(target.projectIds);
      setArtifactType(target.artifactType);
      setFileName(target.status === 'Rejected' ? target.fileName ?? '' : '');
      setFileSize(target.status === 'Rejected' ? target.fileSize ?? '' : '');
      setSubmissionNote('');
      setInitialStatus('Submitted');
    } else {
      const firstCtl = controls[0];
      setTitle('');
      setControlId(firstCtl?.id ?? '');
      const defaultProjects = firstCtl
        ? firstCtl.projectIds.filter((pid) => availableProjectIds.has(pid))
        : projects[0]
        ? [projects[0].id]
        : [];
      setProjectIds(
        defaultProjects.length > 0
          ? defaultProjects
          : projects[0]
          ? [projects[0].id]
          : [],
      );
      setArtifactType('System Export');
      setDueDate('2027-01-31');
      setFileName('');
      setFileSize('');
      setSubmissionNote('');
      setInitialStatus('Submitted');
    }
    revokePreviewUrl();
    setSelectedFileMeta(null);
    setErrors({});
    window.setTimeout(() => firstInputRef.current?.focus(), 0);

    return () => {
      openerRef.current?.focus?.();
    };
  }, [availableProjectIds, controls, isOpen, mode, projects, revokePreviewUrl, target]);

  const handleClose = useCallback(() => {
    revokePreviewUrl();
    setSelectedFileMeta(null);
    setErrors({});
    onClose();
  }, [onClose, revokePreviewUrl]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [handleClose, isOpen]);

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    revokePreviewUrl();
    const ext = getFileExtension(file.name);
    const isImageFile =
      file.type.startsWith('image/') && EVIDENCE_IMAGE_EXTS.has(ext);
    const nextUrl = isImageFile ? URL.createObjectURL(file) : null;
    if (nextUrl) previewUrlRef.current = nextUrl;

    setSelectedFileMeta({
      name: file.name,
      sizeBytes: file.size,
      mimeType: file.type,
      ext,
      previewUrl: nextUrl,
    });
    setFileName(file.name);
    setFileSize(formatFileSize(file.size));
    if (errors.fileName) setErrors((p) => ({ ...p, fileName: undefined }));
  };

  const activeFileExt = getFileExtension(selectedFileMeta?.name || fileName);
  const isAllowedExtension =
    !activeFileExt ||
    (EVIDENCE_ALLOWED_EXTENSIONS as readonly string[]).includes(activeFileExt);
  const isFileOversized =
    selectedFileMeta !== null &&
    selectedFileMeta.sizeBytes > EVIDENCE_MAX_FILE_BYTES;
  const isUnsupportedSelectedFile =
    selectedFileMeta !== null && !isAllowedExtension;
  const hasPreviewSubject = Boolean(selectedFileMeta || fileName.trim().length > 0);

  const handleControlChange = (nextId: string) => {
    setControlId(nextId);
    const ctl = controls.find((c) => c.id === nextId);
    if (ctl) {
      setProjectIds(ctl.projectIds.filter((pid) => availableProjectIds.has(pid)));
    }
    if (errors.controlId) setErrors((p) => ({ ...p, controlId: undefined }));
  };

  const toggleProject = (pid: string) => {
    setProjectIds((prev) =>
      prev.includes(pid) ? prev.filter((id) => id !== pid) : [...prev, pid],
    );
    if (errors.projectIds) setErrors((p) => ({ ...p, projectIds: undefined }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: typeof errors = {};

    if (mode === 'submit' && target) {
      if (fileName.trim().length < 3) {
        nextErrors.fileName =
          'Select a file (simulated) or enter a valid file name.';
      }
      if (submissionNote.trim().length < 5) {
        nextErrors.submissionNote =
          'Add a brief submission note (at least 5 characters).';
      }
      if (Object.keys(nextErrors).length > 0) {
        setErrors(nextErrors);
        return;
      }
      onSubmitExisting(target.id, {
        fileName: fileName.trim(),
        fileSize: fileSize.trim() || '128 KB',
        submissionNote: submissionNote.trim(),
      });
      handleClose();
      return;
    }

    // Create new artifact
    const selectedCtl = controls.find((c) => c.id === controlId);
    if (title.trim().length < 5) {
      nextErrors.title = 'Enter a document title (at least 5 characters).';
    }
    if (!selectedCtl) {
      nextErrors.controlId = 'Select a linked control.';
    }
    if (projectIds.length === 0) {
      nextErrors.projectIds = 'Select at least one linked project.';
    }
    if (initialStatus === 'Submitted' && fileName.trim().length < 3) {
      nextErrors.fileName =
        'Select a file (simulated) or enter a file name to submit immediately.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const newItem: EvidenceItem = {
      id: `EVD-${nextSequenceNumber}`,
      title: title.trim(),
      controlId: selectedCtl!.id,
      controlCode: selectedCtl!.code,
      projectIds,
      artifactType,
      dueDate: dueDate || undefined,
      ...(initialStatus === 'Pending'
        ? {
            requestedBy: currentActorName,
            requestedDate: PROTOTYPE_TODAY_ISO,
            status: 'Pending',
          }
        : {
            uploadedBy: currentActorName,
            uploadedDate: PROTOTYPE_TODAY_ISO,
            fileName: fileName.trim(),
            fileSize: fileSize.trim() || '240 KB',
            submissionNote:
              submissionNote.trim() || 'Uploaded via prototype session state.',
            status: 'Submitted',
          }),
    };

    onCreate(newItem);
    handleClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="evidence-upload-title"
    >
      <button
        type="button"
        onClick={handleClose}
        aria-label="Close evidence upload modal backdrop"
        className="animate-backdrop-enter fixed inset-0 bg-[#141F1A]/35 backdrop-blur-[1px]"
      />

      <form
        onSubmit={handleSubmit}
        noValidate
        className="animate-modal-enter relative z-10 flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E5EAE7] bg-white shadow-xl"
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#E5EAE7] px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2
              id="evidence-upload-title"
              className="text-[18px] font-semibold tracking-[-0.015em] text-[#141F1A]"
            >
              {mode === 'submit'
                ? target?.status === 'Rejected'
                  ? `Resubmit ${target.id}`
                  : `Submit ${target?.id ?? 'Evidence'}`
                : 'Upload Evidence Artifact'}
            </h2>
            <p className="mt-0.5 text-[12.5px] text-[#65756E]">
              {mode === 'submit' && target
                ? `${target.controlCode} · ${target.title}`
                : 'Add a new evidence request or simulated artifact upload.'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close modal"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#52615A] transition-colors hover:bg-[#F3F6F4] hover:text-[#141F1A]"
          >
            <X className="h-5 w-5" strokeWidth={1.85} />
          </button>
        </div>

        <div className="subtle-scroll flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
          <div className="flex items-start gap-2 rounded-xl border border-[#CBE0FA] bg-[#E8F1FD] px-3.5 py-2.5 text-[12px] text-[#1D4F91]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} />
            <span>
              Simulated file handling: only file name and size metadata are kept in browser session state. No files are uploaded to a server.
            </span>
          </div>

          {mode === 'create' && (
            <>
              <FormField id="evd-title" label="Document title" error={errors.title}>
                <input
                  ref={firstInputRef}
                  id="evd-title"
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (errors.title) setErrors((p) => ({ ...p, title: undefined }));
                  }}
                  placeholder="e.g. Q1 Privileged Access Review Export"
                  className={INPUT_CLASS}
                />
              </FormField>

              <FormField id="evd-control" label="Linked control" error={errors.controlId}>
                <select
                  id="evd-control"
                  value={controlId}
                  onChange={(e) => handleControlChange(e.target.value)}
                  className={SELECT_CLASS}
                >
                  {controls.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </select>
              </FormField>

              <fieldset>
                <legend className="mb-1.5 text-[13px] font-medium text-[#2A3831]">
                  Linked projects
                </legend>
                <div className="grid grid-cols-1 gap-2 rounded-xl border border-[#E5EAE7] bg-[#FAFBFB] p-2.5 sm:grid-cols-2">
                  {projects.map((proj) => {
                    const checked = projectIds.includes(proj.id);
                    return (
                      <label
                        key={proj.id}
                        className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[12px] transition-colors ${
                          checked
                            ? 'border-[#118253]/40 bg-[#ECF7F1]'
                            : 'border-transparent bg-white hover:border-[#DCE3DF]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleProject(proj.id)}
                          className="h-3.5 w-3.5 shrink-0 accent-[#118253]"
                        />
                        <span className="truncate">
                          <span className="font-mono font-semibold text-[#118253]">
                            {proj.id}
                          </span>{' '}
                          {proj.name}
                        </span>
                      </label>
                    );
                  })}
                </div>
                {errors.projectIds && (
                  <p className="mt-1 text-[12px] font-medium text-[#B42318]">
                    {errors.projectIds}
                  </p>
                )}
              </fieldset>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <FormField id="evd-type" label="Artifact type">
                  <select
                    id="evd-type"
                    value={artifactType}
                    onChange={(e) =>
                      setArtifactType(e.target.value as EvidenceArtifactType)
                    }
                    className={SELECT_CLASS}
                  >
                    {EVIDENCE_ARTIFACT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </FormField>

                <FormField id="evd-initial-status" label="Initial status">
                  <select
                    id="evd-initial-status"
                    value={initialStatus}
                    onChange={(e) =>
                      setInitialStatus(e.target.value as 'Pending' | 'Submitted')
                    }
                    className={SELECT_CLASS}
                  >
                    <option value="Submitted">Submitted (Upload now)</option>
                    <option value="Pending">Pending (Request artifact)</option>
                  </select>
                </FormField>

                <FormField id="evd-due-date" label="Due date">
                  <input
                    id="evd-due-date"
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className={`${INPUT_CLASS} font-mono tabular-nums`}
                  />
                </FormField>
              </div>
            </>
          )}

          {(mode === 'submit' || initialStatus === 'Submitted') && (
            <>
              <div className="space-y-2">
                <label
                  htmlFor="evd-file-picker"
                  className="block text-[13px] font-medium text-[#2A3831]"
                >
                  Select file (simulated metadata)
                </label>
                <input
                  id="evd-file-picker"
                  type="file"
                  accept={EVIDENCE_ACCEPT_ATTR}
                  aria-describedby="evd-file-constraints"
                  onChange={handleFileChange}
                  className="block w-full rounded-xl border border-dashed border-[#C7D3CC] bg-[#FAFBFB] px-3 py-2.5 text-[12.5px] text-[#37463F] file:mr-3 file:rounded-lg file:border-0 file:bg-[#ECF7F1] file:px-3 file:py-1.5 file:text-[12px] file:font-semibold file:text-[#0B6B42] hover:file:bg-[#D9F1E4]"
                />
                <p
                  id="evd-file-constraints"
                  className="text-[11.5px] leading-snug text-[#65756E]"
                >
                  Supported types:{' '}
                  <span className="font-medium text-[#35463E]">
                    PDF, TXT, EML, CSV, XLSX, PNG, JPG/JPEG
                  </span>{' '}
                  · Max size:{' '}
                  <span className="font-mono font-medium text-[#35463E] tabular-nums">
                    10 MB
                  </span>
                  . Frontend hints only — authoritative validation runs server-side.
                </p>

                {isFileOversized && selectedFileMeta && (
                  <div
                    role="alert"
                    aria-live="polite"
                    className="animate-section-expand flex items-start gap-2 rounded-xl border border-[#F5C2C0] bg-[#FEF3F2] px-3.5 py-2.5 text-[12px] leading-snug text-[#912018]"
                  >
                    <AlertTriangle
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#B42318]"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                    <span>
                      <strong className="font-semibold">
                        Exceeds 10 MB limit ({formatFileSize(selectedFileMeta.sizeBytes)}):
                      </strong>{' '}
                      In production, the backend rejects files larger than 10 MB. This is a demo UI warning only and not authoritative security validation.
                    </span>
                  </div>
                )}

                {isUnsupportedSelectedFile && (
                  <div
                    role="alert"
                    aria-live="polite"
                    className="animate-section-expand flex items-start gap-2 rounded-xl border border-[#F2CF8C] bg-[#FEF7E8] px-3.5 py-2.5 text-[12px] leading-snug text-[#7A4904]"
                  >
                    <AlertTriangle
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#9A5B06]"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                    <span>
                      <strong className="font-semibold">
                        Unsupported file type ({activeFileExt || 'unknown'}):
                      </strong>{' '}
                      Select PDF, TXT, EML, CSV, XLSX, PNG, or JPG/JPEG. Demo hint only — content-based validation runs server-side.
                    </span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <FormField
                    id="evd-filename"
                    label="File name"
                    error={errors.fileName}
                  >
                    <input
                      ref={mode === 'submit' ? firstInputRef : undefined}
                      id="evd-filename"
                      type="text"
                      value={fileName}
                      onChange={(e) => {
                        const nextName = e.target.value;
                        if (selectedFileMeta && nextName !== selectedFileMeta.name) {
                          revokePreviewUrl();
                          setSelectedFileMeta(null);
                        }
                        setFileName(nextName);
                        if (errors.fileName) {
                          setErrors((p) => ({ ...p, fileName: undefined }));
                        }
                      }}
                      placeholder="e.g. billing-bridge-letter-2027.pdf"
                      className={`${INPUT_CLASS} font-mono text-[12.5px]`}
                    />
                  </FormField>
                </div>

                <FormField id="evd-filesize" label="File size">
                  <input
                    id="evd-filesize"
                    type="text"
                    value={fileSize}
                    onChange={(e) => setFileSize(e.target.value)}
                    placeholder="e.g. 420 KB"
                    className={`${INPUT_CLASS} font-mono text-[12.5px]`}
                  />
                </FormField>
              </div>

              {hasPreviewSubject && (
                <div
                  aria-label="Simulated file preview"
                  className="animate-section-expand rounded-xl border border-[#E2E8E5] bg-[#FAFBFB] p-3"
                >
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[#52615A]">
                      Inline Preview (Demo)
                    </span>
                    <span className="rounded-md border border-[#DCE4DF] bg-white px-2 py-0.5 font-mono text-[10.5px] font-semibold uppercase text-[#37463F]">
                      {activeFileExt ? activeFileExt.slice(1) : 'FILE'}
                    </span>
                  </div>

                  {selectedFileMeta?.previewUrl &&
                  EVIDENCE_IMAGE_EXTS.has(selectedFileMeta.ext) ? (
                    <div className="space-y-2">
                      <div className="flex max-h-44 items-center justify-center overflow-hidden rounded-lg border border-[#E5EAE7] bg-white p-1.5">
                        <img
                          src={selectedFileMeta.previewUrl}
                          alt={`Local preview of ${selectedFileMeta.name}`}
                          className="max-h-40 w-auto max-w-full rounded object-contain"
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#5C6B64]">
                        <span className="truncate font-mono text-[#141F1A]">
                          {selectedFileMeta.name}
                        </span>
                        <span className="shrink-0 font-mono tabular-nums">
                          {fileSize || formatFileSize(selectedFileMeta.sizeBytes)}
                        </span>
                      </div>
                      <p className="text-[11px] leading-snug text-[#6C7B74]">
                        Local browser image preview only — no image reading, OCR, malware scanning, or server upload is performed.
                      </p>
                    </div>
                  ) : (
                    <div className="flex items-start gap-3 rounded-lg border border-[#E5EAE7] bg-white p-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#ECF7F1] text-[#0C6842]">
                        {activeFileExt === '.xlsx' || activeFileExt === '.csv' ? (
                          <FileSpreadsheet className="h-5 w-5" strokeWidth={1.9} />
                        ) : EVIDENCE_IMAGE_EXTS.has(activeFileExt) ? (
                          <ImageIcon className="h-5 w-5" strokeWidth={1.9} />
                        ) : (
                          <FileText className="h-5 w-5" strokeWidth={1.9} />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-mono text-[12px] font-semibold text-[#141F1A]">
                          {selectedFileMeta?.name || fileName.trim()}
                        </p>
                        <p className="mt-0.5 text-[11.5px] text-[#5C6B64] tabular-nums">
                          {fileSize.trim() || 'Size not specified'}
                          {activeFileExt ? ` · ${activeFileExt.slice(1).toUpperCase()}` : ''}
                          {' · '}
                          Preview unavailable in static prototype
                        </p>
                        <p className="mt-1 text-[11px] leading-snug text-[#6C7B74]">
                          {EVIDENCE_TEXT_EXTRACTABLE_EXTS.has(activeFileExt)
                            ? 'Server-side inline preview and text extraction (PDF, TXT, EML, CSV only; no OCR) are handled by the Django backend.'
                            : 'No file content is parsed, extracted, scanned, or uploaded in this static prototype.'}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          <FormField
            id="evidence-note"
            label={
              mode === 'submit'
                ? 'Submission note (required)'
                : 'Notes (optional)'
            }
            error={errors.submissionNote}
          >
            <textarea
              id="evidence-note"
              rows={3}
              value={submissionNote}
              onChange={(e) => {
                setSubmissionNote(e.target.value);
                if (errors.submissionNote) {
                  setErrors((p) => ({ ...p, submissionNote: undefined }));
                }
              }}
              placeholder="Summarize artifact coverage, period, or attestation details..."
              className="w-full resize-none rounded-xl border border-[#DFE6E2] bg-[#FAFBFB] px-3.5 py-2.5 text-[13.5px] text-[#141F1A] placeholder-[#65756E] focus:border-[#118253] focus:bg-white focus:outline-none"
            />
          </FormField>
        </div>

        <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-[#E5EAE7] bg-[#FAFBFB] px-5 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={handleClose}
            className="rounded-xl px-4 py-2 text-[13.5px] font-medium text-[#52615A] transition-colors hover:bg-[#F3F6F4] hover:text-[#141F1A]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#118253] px-5 py-2 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#0C6842] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#118253]"
          >
            <Upload className="h-3.5 w-3.5" strokeWidth={2.2} />
            {mode === 'submit'
              ? target?.status === 'Rejected'
                ? 'Resubmit Evidence'
                : 'Confirm Submission'
              : initialStatus === 'Pending'
              ? 'Create Request'
              : 'Upload Artifact'}
          </button>
        </div>
      </form>
    </div>
  );
}

export function EvidenceView({
  evidence,
  controls,
  controlTests,
  projects,
  projectNameById,
  allowedViewIds,
  scopeLabel,
  canUploadEvidence,
  canSubmitEvidence,
  canReviewEvidence,
  currentActorName,
  nextSequenceNumber,
  isUploadModalOpen,
  onCloseUploadModal,
  preselectedSubmitId,
  onClearPreselectedSubmit,
  onCreateEvidence,
  onSubmitEvidence,
  onReviewEvidence,
  onNavigate,
}: EvidenceViewProps) {
  const [statusTab, setStatusTab] = useState<'All' | EvidenceStatus>('All');
  const [query, setQuery] = useState('');
  const [projectFilter, setProjectFilter] = useState<string>('All');
  const [controlFilter, setControlFilter] = useState<string>('All');
  const [typeFilter, setTypeFilter] = useState<'All' | EvidenceArtifactType>('All');
  const [sortBy, setSortBy] = useState<SortOption>('id-asc');
  const [pageSize, setPageSize] = useState<number>(5);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [selectedEvidenceId, setSelectedEvidenceId] = useState<string | null>(null);
  const [submitTargetId, setSubmitTargetId] = useState<string | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [isMoreFiltersOpen, setIsMoreFiltersOpen] = useState(false);
  const [isMobileFiltersOpen, setIsMobileFiltersOpen] = useState(false);

  const detailCloseRef = useRef<HTMLButtonElement>(null);
  const detailOpenerRef = useRef<HTMLElement | null>(null);
  const moreFiltersContainerRef = useRef<HTMLDivElement>(null);
  const moreFiltersButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isMoreFiltersOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        moreFiltersContainerRef.current &&
        !moreFiltersContainerRef.current.contains(event.target as Node)
      ) {
        setIsMoreFiltersOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMoreFiltersOpen(false);
        moreFiltersButtonRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMoreFiltersOpen]);

  const selectedEvidence = useMemo(
    () => evidence.find((e) => e.id === selectedEvidenceId) ?? null,
    [evidence, selectedEvidenceId],
  );

  const submitTarget = useMemo(
    () => evidence.find((e) => e.id === submitTargetId) ?? null,
    [evidence, submitTargetId],
  );

  useEffect(() => {
    if (preselectedSubmitId && canSubmitEvidence) {
      const target = evidence.find((e) => e.id === preselectedSubmitId);
      if (
        target &&
        (target.status === 'Pending' || target.status === 'Rejected')
      ) {
        setSubmitTargetId(target.id);
      }
      onClearPreselectedSubmit();
    }
  }, [canSubmitEvidence, evidence, onClearPreselectedSubmit, preselectedSubmitId]);

  useEffect(() => {
    if (selectedEvidenceId && !evidence.some((e) => e.id === selectedEvidenceId)) {
      setSelectedEvidenceId(null);
    }
  }, [evidence, selectedEvidenceId]);

  useEffect(() => {
    if (!selectedEvidence) return;
    setReviewNote(selectedEvidence.reviewNote ?? '');
    setReviewError('');
    window.setTimeout(() => detailCloseRef.current?.focus(), 0);
  }, [selectedEvidence]);

  useEffect(() => {
    if (!selectedEvidenceId) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedEvidenceId(null);
        detailOpenerRef.current?.focus?.();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [selectedEvidenceId]);

  const openDetails = (evdId: string, trigger?: HTMLElement | null) => {
    detailOpenerRef.current =
      trigger ?? (document.activeElement as HTMLElement | null);
    setSelectedEvidenceId(evdId);
  };

  const closeDetails = () => {
    setSelectedEvidenceId(null);
    detailOpenerRef.current?.focus?.();
  };

  const kpiSummary = useMemo(() => {
    const total = evidence.length;
    const pending = evidence.filter((e) => e.status === 'Pending').length;
    const submitted = evidence.filter((e) => e.status === 'Submitted').length;
    const underReview = evidence.filter(
      (e) => e.status === 'Under Review',
    ).length;
    const accepted = evidence.filter((e) => e.status === 'Accepted').length;
    const rejected = evidence.filter((e) => e.status === 'Rejected').length;
    return { total, pending, submitted, underReview, accepted, rejected };
  }, [evidence]);

  const projectOptions = useMemo(
    () => [
      { value: 'All', label: 'All Projects' },
      ...projects.map((p) => ({ value: p.id, label: `${p.id} · ${p.name}` })),
    ],
    [projects],
  );

  const controlOptions = useMemo(
    () => [
      { value: 'All', label: 'All Controls' },
      ...controls.map((c) => ({ value: c.id, label: `${c.code} · ${c.name}` })),
    ],
    [controls],
  );

  const sortLabelMap: Record<SortOption, string> = {
    'id-asc': 'Artifact ID',
    'due-asc': 'Due Date ↑',
    'uploaded-desc': 'Uploaded ↓',
    'title-asc': 'Title A–Z',
    status: 'Status',
  };

  const activeSecondaryFilters = useMemo(() => {
    const items: { key: string; label: string; onClear: () => void }[] = [];
    if (projectFilter !== 'All') {
      items.push({
        key: 'project',
        label: `Project: ${projectFilter}`,
        onClear: () => setProjectFilter('All'),
      });
    }
    if (controlFilter !== 'All') {
      const ctl = controls.find((c) => c.id === controlFilter);
      items.push({
        key: 'control',
        label: `Control: ${ctl?.code ?? controlFilter}`,
        onClear: () => setControlFilter('All'),
      });
    }
    if (typeFilter !== 'All') {
      items.push({
        key: 'type',
        label: `Type: ${typeFilter}`,
        onClear: () => setTypeFilter('All'),
      });
    }
    if (sortBy !== 'id-asc') {
      items.push({
        key: 'sort',
        label: `Sort: ${sortLabelMap[sortBy]}`,
        onClear: () => setSortBy('id-asc'),
      });
    }
    return items;
  }, [controlFilter, controls, projectFilter, sortBy, typeFilter]);

  const secondaryFilterCount = activeSecondaryFilters.length;
  const mobileActiveFilterCount =
    secondaryFilterCount + (statusTab !== 'All' ? 1 : 0);

  const hasActiveFilters =
    statusTab !== 'All' ||
    query.trim().length > 0 ||
    secondaryFilterCount > 0;

  const resetSecondaryFilters = () => {
    setProjectFilter('All');
    setControlFilter('All');
    setTypeFilter('All');
    setSortBy('id-asc');
    setCurrentPage(1);
  };

  const resetFilters = () => {
    setStatusTab('All');
    setQuery('');
    setProjectFilter('All');
    setControlFilter('All');
    setTypeFilter('All');
    setSortBy('id-asc');
    setIsMoreFiltersOpen(false);
    setCurrentPage(1);
  };

  const filteredEvidence = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = evidence.filter((evd) => {
      if (statusTab !== 'All' && evd.status !== statusTab) return false;
      const liveCtl = resolveControlForRecord(
        controls,
        evd.controlId,
        evd.controlCode,
      );
      const effectiveProjectIds =
        evd.projectIds.length > 0 ? evd.projectIds : liveCtl?.projectIds ?? [];
      if (
        projectFilter !== 'All' &&
        !effectiveProjectIds.includes(projectFilter)
      ) {
        return false;
      }
      if (controlFilter !== 'All' && evd.controlId !== controlFilter) {
        return false;
      }
      if (typeFilter !== 'All' && evd.artifactType !== typeFilter) return false;

      if (!q) return true;
      const code = (liveCtl?.code ?? evd.controlCode).toLowerCase();
      const name = (liveCtl?.name ?? '').toLowerCase();
      const projectMatch = effectiveProjectIds.some((pid) => {
        const pname = (projectNameById.get(pid) ?? '').toLowerCase();
        return pid.toLowerCase().includes(q) || pname.includes(q);
      });
      return (
        evd.id.toLowerCase().includes(q) ||
        evd.title.toLowerCase().includes(q) ||
        code.includes(q) ||
        name.includes(q) ||
        (evd.uploadedBy ?? '').toLowerCase().includes(q) ||
        (evd.requestedBy ?? '').toLowerCase().includes(q) ||
        (evd.fileName ?? '').toLowerCase().includes(q) ||
        projectMatch
      );
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      switch (sortBy) {
        case 'id-asc':
          return a.id.localeCompare(b.id, undefined, { numeric: true });
        case 'due-asc':
          return (a.dueDate ?? '9999-99-99').localeCompare(
            b.dueDate ?? '9999-99-99',
          );
        case 'uploaded-desc':
          return (b.uploadedDate ?? '').localeCompare(a.uploadedDate ?? '');
        case 'title-asc':
          return a.title.localeCompare(b.title);
        case 'status': {
          const diff =
            EVIDENCE_STATUS_RANK[a.status] - EVIDENCE_STATUS_RANK[b.status];
          return diff !== 0 ? diff : a.id.localeCompare(b.id);
        }
        default:
          return 0;
      }
    });
    return sorted;
  }, [
    controlFilter,
    controls,
    evidence,
    projectFilter,
    projectNameById,
    query,
    sortBy,
    statusTab,
    typeFilter,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredEvidence.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  useEffect(() => {
    setCurrentPage(1);
  }, [statusTab, query, projectFilter, controlFilter, typeFilter, sortBy, pageSize]);

  const paginatedEvidence = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredEvidence.slice(start, start + pageSize);
  }, [filteredEvidence, pageSize, safePage]);

  const rangeStart =
    filteredEvidence.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const rangeEnd = Math.min(safePage * pageSize, filteredEvidence.length);
  const pageNumbers = useMemo(
    () => Array.from({ length: totalPages }, (_, idx) => idx + 1),
    [totalPages],
  );

  const handleReviewAction = (
    nextStatus: 'Under Review' | 'Accepted' | 'Rejected',
  ) => {
    if (!selectedEvidence || !canReviewEvidence) return;
    if (!canTransitionEvidenceStatus(selectedEvidence.status, nextStatus)) return;

    if (nextStatus === 'Rejected' && reviewNote.trim().length < 5) {
      setReviewError(
        'Provide a brief revision note (at least 5 characters) explaining what needs updating.',
      );
      return;
    }

    onReviewEvidence(
      selectedEvidence.id,
      nextStatus,
      reviewNote.trim() || undefined,
    );
    setReviewError('');
  };

  const formatProjectSummary = (pids: string[]) => {
    if (pids.length === 0) return 'Unassigned';
    if (pids.length === 1) return pids[0];
    return `${pids[0]} +${pids.length - 1}`;
  };

  const canViewTesting = allowedViewIds.has('control-testing');

  return (
    <div className="space-y-4">
      {/* 4-Card Evidence Queue KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <CompactStatCard
          label="Total Artifacts"
          value={kpiSummary.total}
          sublabel={scopeLabel ?? 'Visible evidence queue'}
        />
        <CompactStatCard
          label="Pending"
          value={kpiSummary.pending}
          sublabel="Awaiting submission"
        />
        <CompactStatCard
          label="In Review Queue"
          value={kpiSummary.submitted + kpiSummary.underReview}
          sublabel={`${kpiSummary.submitted} submitted · ${kpiSummary.underReview} under review`}
        />
        <CompactStatCard
          label="Accepted / Rev."
          value={`${kpiSummary.accepted} / ${kpiSummary.rejected}`}
          sublabel="Accepted vs revision requested"
          accent="green"
        />
      </div>

      {/* Compact Integrated Filter Toolbar */}
      <div className="rounded-2xl border border-[#E5EAE7] bg-white px-2.5 py-2 shadow-[var(--shadow-panel)] sm:px-3">
        <div className="flex items-center gap-2 md:flex-wrap xl:flex-nowrap">
          {/* Search Input */}
          <label className="relative flex min-w-0 flex-1 items-center md:min-w-[190px] xl:min-w-[150px]">
            <Search
              className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#788780]"
              strokeWidth={2}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search evidence..."
              aria-label="Search evidence artifacts"
              className="h-9 w-full rounded-xl border border-[#DFE6E2] bg-[#FAFBFB] pl-8 pr-7 text-[13px] text-[#141F1A] placeholder-[#65756E] transition-colors focus:border-[#118253] focus:bg-white focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-2 flex h-5 w-5 items-center justify-center rounded-md text-[#788780] hover:bg-[#E5EAE7] hover:text-[#141F1A]"
              >
                <X className="h-3.5 w-3.5" strokeWidth={2} />
              </button>
            )}
          </label>

          {/* Desktop/Tablet Segmented Status Tabs */}
          <div
            role="tablist"
            aria-label="Filter evidence by status"
            className="hidden shrink-0 flex-wrap items-center gap-0.5 rounded-xl bg-[#F3F6F4] p-0.5 md:order-last md:flex md:w-full xl:order-none xl:w-auto xl:flex-nowrap"
          >
            {EVIDENCE_STATUS_TABS.map((status) => {
              const count =
                status === 'All'
                  ? evidence.length
                  : evidence.filter((e) => e.status === status).length;
              const active = statusTab === status;
              return (
                <button
                  key={status}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStatusTab(status)}
                  className={`inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2 text-[12px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#118253] ${
                    active
                      ? 'bg-white text-[#141F1A] shadow-sm'
                      : 'text-[#52615A] hover:text-[#141F1A]'
                  }`}
                >
                  <span>{status}</span>
                  <span className="font-mono text-[10.5px] text-[#6C7B74] tabular-nums">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Desktop/Tablet More Filters Popover */}
          <div ref={moreFiltersContainerRef} className="relative hidden shrink-0 md:block">
            <button
              ref={moreFiltersButtonRef}
              type="button"
              aria-expanded={isMoreFiltersOpen}
              aria-haspopup="dialog"
              onClick={() => setIsMoreFiltersOpen((open) => !open)}
              className={`inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-[12.5px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#118253] ${
                isMoreFiltersOpen || secondaryFilterCount > 0
                  ? 'border-[#118253]/40 bg-[#ECF7F1] text-[#0C6842]'
                  : 'border-[#DFE6E2] bg-[#FAFBFB] text-[#2A3831] hover:border-[#C5D0CA] hover:bg-[#F3F6F4]'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={2} />
              <span>More Filters</span>
              {secondaryFilterCount > 0 && (
                <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#118253] px-1 font-mono text-[10.5px] font-semibold leading-none text-white tabular-nums">
                  {secondaryFilterCount}
                </span>
              )}
            </button>

            {isMoreFiltersOpen && (
              <div
                role="dialog"
                aria-label="More evidence filters"
                className="animate-dropdown-enter absolute right-0 z-30 mt-2 w-[380px] max-w-[calc(100vw-2rem)] rounded-2xl border border-[#DFE6E2] bg-white p-4 shadow-[0_12px_32px_rgba(20,31,26,0.12)] sm:w-[420px]"
              >
                <div className="flex items-center justify-between gap-2 border-b border-[#EEF2F0] pb-2.5">
                  <div className="flex items-center gap-2">
                    <h3 className="text-[13px] font-semibold text-[#141F1A]">
                      More Filters
                    </h3>
                    {secondaryFilterCount > 0 && (
                      <span className="font-mono text-[11px] font-medium text-[#118253] tabular-nums">
                        {secondaryFilterCount} active
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsMoreFiltersOpen(false);
                      moreFiltersButtonRef.current?.focus();
                    }}
                    aria-label="Close more filters"
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-[#5E6E66] transition-colors hover:bg-[#F3F6F4] hover:text-[#141F1A]"
                  >
                    <X className="h-4 w-4" strokeWidth={2} />
                  </button>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {projects.length > 0 && (
                    <div>
                      <label
                        htmlFor="evd-filter-project"
                        className="mb-1 block text-[11.5px] font-medium text-[#52615A]"
                      >
                        Project
                      </label>
                      <select
                        id="evd-filter-project"
                        value={projectFilter}
                        onChange={(e) => setProjectFilter(e.target.value)}
                        className="h-9 w-full rounded-xl border border-[#DFE6E2] bg-[#FAFBFB] px-2.5 text-[12.5px] text-[#141F1A] focus:border-[#118253] focus:bg-white focus:outline-none"
                      >
                        {projectOptions.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="evd-filter-control"
                      className="mb-1 block text-[11.5px] font-medium text-[#52615A]"
                    >
                      Control
                    </label>
                    <select
                      id="evd-filter-control"
                      value={controlFilter}
                      onChange={(e) => setControlFilter(e.target.value)}
                      className="h-9 w-full rounded-xl border border-[#DFE6E2] bg-[#FAFBFB] px-2.5 text-[12.5px] text-[#141F1A] focus:border-[#118253] focus:bg-white focus:outline-none"
                    >
                      {controlOptions.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="evd-filter-type"
                      className="mb-1 block text-[11.5px] font-medium text-[#52615A]"
                    >
                      Evidence Type
                    </label>
                    <select
                      id="evd-filter-type"
                      value={typeFilter}
                      onChange={(e) =>
                        setTypeFilter(e.target.value as 'All' | EvidenceArtifactType)
                      }
                      className="h-9 w-full rounded-xl border border-[#DFE6E2] bg-[#FAFBFB] px-2.5 text-[12.5px] text-[#141F1A] focus:border-[#118253] focus:bg-white focus:outline-none"
                    >
                      <option value="All">All Types</option>
                      {EVIDENCE_ARTIFACT_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="evd-filter-sort"
                      className="mb-1 block text-[11.5px] font-medium text-[#52615A]"
                    >
                      Sort
                    </label>
                    <select
                      id="evd-filter-sort"
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as SortOption)}
                      className="h-9 w-full rounded-xl border border-[#DFE6E2] bg-[#FAFBFB] px-2.5 text-[12.5px] text-[#141F1A] focus:border-[#118253] focus:bg-white focus:outline-none"
                    >
                      <option value="id-asc">Artifact ID</option>
                      <option value="due-asc">Due Date ↑</option>
                      <option value="uploaded-desc">Uploaded ↓</option>
                      <option value="title-asc">Title A–Z</option>
                      <option value="status">Status</option>
                    </select>
                  </div>
                </div>

                {activeSecondaryFilters.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[#EEF2F0] pt-2.5">
                    {activeSecondaryFilters.map((chip) => (
                      <span
                        key={chip.key}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#CBE3D5] bg-[#ECF7F1] px-2 py-0.5 text-[11.5px] font-medium text-[#0C6842]"
                      >
                        <span>{chip.label}</span>
                        <button
                          type="button"
                          onClick={chip.onClear}
                          aria-label={`Remove ${chip.label}`}
                          className="rounded p-0.5 hover:bg-[#D4EEE0]"
                        >
                          <X className="h-3 w-3" strokeWidth={2.2} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#EEF2F0] pt-3">
                  <button
                    type="button"
                    onClick={resetSecondaryFilters}
                    disabled={secondaryFilterCount === 0}
                    className="rounded-lg px-2 py-1 text-[12px] font-medium text-[#52615A] transition-colors hover:bg-[#F3F6F4] hover:text-[#141F1A] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Clear these
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsMoreFiltersOpen(false);
                      moreFiltersButtonRef.current?.focus();
                    }}
                    className="h-8 rounded-lg bg-[#118253] px-3.5 text-[12px] font-semibold text-white transition-colors hover:bg-[#0C6842] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#118253]"
                  >
                    Apply & Close
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Mobile Compact Filters Toggle */}
          <button
            type="button"
            aria-expanded={isMobileFiltersOpen}
            onClick={() => setIsMobileFiltersOpen((open) => !open)}
            className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 text-[12.5px] font-medium transition-colors md:hidden ${
              isMobileFiltersOpen || mobileActiveFilterCount > 0
                ? 'border-[#118253]/40 bg-[#ECF7F1] text-[#0C6842]'
                : 'border-[#DFE6E2] bg-[#FAFBFB] text-[#2A3831]'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={2} />
            <span>Filters</span>
            {mobileActiveFilterCount > 0 && (
              <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#118253] px-1 font-mono text-[10.5px] font-semibold leading-none text-white tabular-nums">
                {mobileActiveFilterCount}
              </span>
            )}
          </button>

          {/* Desktop/Tablet Reset Filters */}
          <button
            type="button"
            onClick={resetFilters}
            disabled={!hasActiveFilters}
            className={`hidden h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 text-[12.5px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#118253] md:inline-flex ${
              hasActiveFilters
                ? 'border-[#DFE6E2] bg-white text-[#141F1A] hover:border-[#118253]/40 hover:bg-[#F3F6F4]'
                : 'cursor-not-allowed border-transparent bg-transparent text-[#98A69F]'
            }`}
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} />
            <span>Reset Filters</span>
          </button>
        </div>

        {/* Active Secondary Filter Summary Strip (shown only when secondary filters are applied) */}
        {activeSecondaryFilters.length > 0 && (
          <div className="mt-2 hidden flex-wrap items-center gap-1.5 border-t border-[#EEF2F0] pt-2 md:flex">
            <span className="text-[11px] font-medium text-[#6C7B74]">
              Active:
            </span>
            {activeSecondaryFilters.map((chip) => (
              <span
                key={chip.key}
                className="inline-flex items-center gap-1 rounded-lg border border-[#CBE3D5] bg-[#ECF7F1] px-2 py-0.5 text-[11.5px] font-medium text-[#0C6842]"
              >
                <span>{chip.label}</span>
                <button
                  type="button"
                  onClick={chip.onClear}
                  aria-label={`Remove ${chip.label}`}
                  className="rounded p-0.5 hover:bg-[#D4EEE0]"
                >
                  <X className="h-3 w-3" strokeWidth={2.2} />
                </button>
              </span>
            ))}
          </div>
        )}

        {/* Mobile Expandable Filter Panel */}
        {isMobileFiltersOpen && (
          <div className="animate-section-expand mt-2.5 space-y-2.5 border-t border-[#EEF2F0] pt-2.5 md:hidden">
            <div>
              <span className="mb-1.5 block text-[11.5px] font-medium text-[#52615A]">
                Status
              </span>
              <div
                role="tablist"
                aria-label="Filter evidence by status"
                className="flex flex-wrap gap-1 rounded-xl bg-[#F3F6F4] p-1"
              >
                {EVIDENCE_STATUS_TABS.map((status) => {
                  const count =
                    status === 'All'
                      ? evidence.length
                      : evidence.filter((e) => e.status === status).length;
                  const active = statusTab === status;
                  return (
                    <button
                      key={status}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setStatusTab(status)}
                      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1 text-[11.5px] font-medium transition-colors ${
                        active
                          ? 'bg-white text-[#141F1A] shadow-sm'
                          : 'text-[#52615A] hover:text-[#141F1A]'
                      }`}
                    >
                      <span>{status}</span>
                      <span className="font-mono text-[10px] text-[#6C7B74] tabular-nums">
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {projects.length > 0 && (
                <div>
                  <label
                    htmlFor="evd-mobile-project"
                    className="mb-1 block text-[11.5px] font-medium text-[#52615A]"
                  >
                    Project
                  </label>
                  <select
                    id="evd-mobile-project"
                    value={projectFilter}
                    onChange={(e) => setProjectFilter(e.target.value)}
                    className="h-9 w-full rounded-xl border border-[#DFE6E2] bg-[#FAFBFB] px-2.5 text-[12.5px] text-[#141F1A] focus:border-[#118253] focus:bg-white focus:outline-none"
                  >
                    {projectOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label
                  htmlFor="evd-mobile-control"
                  className="mb-1 block text-[11.5px] font-medium text-[#52615A]"
                >
                  Control
                </label>
                <select
                  id="evd-mobile-control"
                  value={controlFilter}
                  onChange={(e) => setControlFilter(e.target.value)}
                  className="h-9 w-full rounded-xl border border-[#DFE6E2] bg-[#FAFBFB] px-2.5 text-[12.5px] text-[#141F1A] focus:border-[#118253] focus:bg-white focus:outline-none"
                >
                  {controlOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="evd-mobile-type"
                  className="mb-1 block text-[11.5px] font-medium text-[#52615A]"
                >
                  Evidence Type
                </label>
                <select
                  id="evd-mobile-type"
                  value={typeFilter}
                  onChange={(e) =>
                    setTypeFilter(e.target.value as 'All' | EvidenceArtifactType)
                  }
                  className="h-9 w-full rounded-xl border border-[#DFE6E2] bg-[#FAFBFB] px-2.5 text-[12.5px] text-[#141F1A] focus:border-[#118253] focus:bg-white focus:outline-none"
                >
                  <option value="All">All Types</option>
                  {EVIDENCE_ARTIFACT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="evd-mobile-sort"
                  className="mb-1 block text-[11.5px] font-medium text-[#52615A]"
                >
                  Sort
                </label>
                <select
                  id="evd-mobile-sort"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  className="h-9 w-full rounded-xl border border-[#DFE6E2] bg-[#FAFBFB] px-2.5 text-[12.5px] text-[#141F1A] focus:border-[#118253] focus:bg-white focus:outline-none"
                >
                  <option value="id-asc">Artifact ID</option>
                  <option value="due-asc">Due Date ↑</option>
                  <option value="uploaded-desc">Uploaded ↓</option>
                  <option value="title-asc">Title A–Z</option>
                  <option value="status">Status</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-[#EEF2F0] pt-2.5">
              <button
                type="button"
                onClick={resetFilters}
                disabled={!hasActiveFilters}
                className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[12px] font-medium text-[#52615A] transition-colors hover:bg-[#F3F6F4] hover:text-[#141F1A] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} />
                <span>Reset Filters</span>
              </button>
              <button
                type="button"
                onClick={() => setIsMobileFiltersOpen(false)}
                className="h-8 rounded-lg bg-[#118253] px-3.5 text-[12px] font-semibold text-white transition-colors hover:bg-[#0C6842]"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Results Count & Scope Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[12.5px] text-[#5E6E66]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-[#141F1A] tabular-nums">
            Showing {rangeStart}–{rangeEnd} of {filteredEvidence.length} artifacts
          </span>
          {scopeLabel && (
            <>
              <span className="text-[#C5D0CA]" aria-hidden="true">
                ·
              </span>
              <span>{scopeLabel}</span>
            </>
          )}
        </div>
      </div>

      {/* Evidence Table Card */}
      <section className="overflow-hidden rounded-2xl border border-[#E5EAE7] bg-white shadow-[var(--shadow-panel)]">
        <div key={statusTab} className="animate-tab-enter">
        {filteredEvidence.length === 0 ? (
          <EmptyState
            icon={FileText}
            title={
              evidence.length === 0
                ? 'No evidence assigned'
                : 'No matching evidence artifacts'
            }
            description={
              evidence.length === 0
                ? 'There are currently no evidence artifacts in your role scope.'
                : 'Try selecting another status tab or resetting your active filters.'
            }
            actionLabel={
              evidence.length > 0 && hasActiveFilters
                ? 'Reset Filters'
                : undefined
            }
            onAction={
              evidence.length > 0 && hasActiveFilters
                ? resetFilters
                : undefined
            }
          />
        ) : (
          <>
            {/* Tablet & Desktop Table — balanced widths so dates never clip */}
            <div className="hidden overflow-x-auto subtle-scroll md:block">
              <table className="w-full table-fixed border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#ECEFED] bg-[#F7F9F8] text-[11.5px] font-semibold text-[#5C6B64]">
                    <th className="w-[13%] py-2.5 pl-3.5 pr-2 xl:w-[11%] xl:pl-5">
                      Artifact ID
                    </th>
                    <th className="w-[32%] px-2.5 py-2.5 xl:w-[25%]">
                      Document Title
                    </th>
                    <th className="hidden px-2.5 py-2.5 xl:table-cell xl:w-[9%]">
                      Control
                    </th>
                    <th className="hidden px-2.5 py-2.5 xl:table-cell xl:w-[11%]">
                      Type
                    </th>
                    <th className="w-[16%] px-2 py-2.5 xl:w-[13%]">
                      Contributor
                    </th>
                    <th className="w-[17%] px-2 py-2.5 xl:w-[13%]">
                      Status
                    </th>
                    <th className="w-[22%] py-2.5 pl-1.5 pr-3.5 text-right xl:w-[18%] xl:pr-5">
                      Date
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F0] text-[12.5px]">
                  {paginatedEvidence.map((evd) => {
                    const liveCtl = resolveControlForRecord(
                      controls,
                      evd.controlId,
                      evd.controlCode,
                    );
                    const displayCode = liveCtl?.code ?? evd.controlCode;
                    const displayDate = evd.uploadedDate
                      ? formatShortDate(evd.uploadedDate)
                      : evd.dueDate
                      ? `Due ${formatShortDate(evd.dueDate)}`
                      : 'Awaiting upload';
                    const personLabel =
                      evd.uploadedBy ??
                      (evd.requestedBy ? `Req. ${evd.requestedBy}` : 'Unassigned');

                    return (
                      <tr
                        key={evd.id}
                        tabIndex={0}
                        role="button"
                        aria-label={`View details for ${evd.id}: ${evd.title}`}
                        onClick={(e) => openDetails(evd.id, e.currentTarget)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            openDetails(evd.id, e.currentTarget);
                          }
                        }}
                        className="cursor-pointer align-middle transition-colors hover:bg-[#F6FAF8] focus-visible:bg-[#ECF7F1] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#118253]"
                      >
                        <td className="py-2.5 pl-3.5 pr-2 xl:pl-5">
                          <p className="truncate font-mono text-[12px] font-semibold text-[#118253] tabular-nums">
                            {evd.id}
                          </p>
                          <p className="mt-0.5 truncate font-mono text-[11px] text-[#6C7B74] tabular-nums">
                            {formatProjectSummary(evd.projectIds)}
                          </p>
                        </td>

                        <td className="min-w-0 px-2.5 py-2.5">
                          <p
                            title={evd.title}
                            className="truncate font-medium text-[#141F1A]"
                          >
                            {evd.title}
                          </p>
                          <p
                            title={`${displayCode} · ${evd.artifactType}${evd.fileName ? ` · ${evd.fileName}` : ''}`}
                            className="mt-0.5 truncate text-[11.5px] text-[#6C7B74]"
                          >
                            <span className="xl:hidden font-mono font-medium text-[#52615A]">
                              {displayCode}
                              <span className="mx-1 text-[#C1CCC6]" aria-hidden="true">
                                ·
                              </span>
                            </span>
                            {evd.fileName ? (
                              <span className="font-mono text-[11px]">
                                {evd.fileName}
                              </span>
                            ) : (
                              <span>Awaiting file upload</span>
                            )}
                            <span className="xl:hidden">
                              <span className="mx-1 text-[#C1CCC6]" aria-hidden="true">
                                ·
                              </span>
                              {evd.artifactType}
                            </span>
                          </p>
                        </td>

                        <td className="hidden px-2.5 py-2.5 xl:table-cell">
                          <p className="truncate font-mono text-[12px] text-[#37463F]">
                            {displayCode}
                          </p>
                        </td>

                        <td className="hidden px-2.5 py-2.5 xl:table-cell">
                          <p className="truncate text-[#52615A]">
                            {evd.artifactType}
                          </p>
                        </td>

                        <td className="px-2 py-2.5">
                          <p
                            title={personLabel}
                            className={`truncate ${
                              evd.uploadedBy ? 'text-[#37463F]' : 'text-[#6C7B74]'
                            }`}
                          >
                            {personLabel}
                          </p>
                        </td>

                        <td className="px-2 py-2.5">
                          <StatusBadge
                            label={evd.status}
                            tone={EVIDENCE_STATUS_TONE[evd.status]}
                            className="max-w-full truncate px-2 py-0.5 text-[11px] leading-[18px]"
                          />
                        </td>

                        <td className="py-2.5 pl-1.5 pr-3.5 text-right xl:pr-5">
                          <p
                            title={displayDate}
                            className={`whitespace-nowrap font-mono text-[11.5px] tabular-nums ${
                              evd.status === 'Pending'
                                ? 'font-medium text-[#9A5B06]'
                                : 'text-[#52615A]'
                            }`}
                          >
                            {displayDate}
                          </p>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Compact Card List */}
            <div className="divide-y divide-[#EEF2F0] md:hidden">
              {paginatedEvidence.map((evd) => {
                const liveCtl = resolveControlForRecord(
                  controls,
                  evd.controlId,
                  evd.controlCode,
                );
                const displayCode = liveCtl?.code ?? evd.controlCode;
                const canContribute =
                  canSubmitEvidence &&
                  (evd.status === 'Pending' || evd.status === 'Rejected');

                return (
                  <div
                    key={evd.id}
                    className="flex flex-col gap-2 px-4 py-3.5 transition-colors hover:bg-[#F6FAF8]"
                  >
                    <button
                      type="button"
                      onClick={(e) => openDetails(evd.id, e.currentTarget)}
                      className="flex w-full flex-col gap-1.5 text-left focus-visible:outline-2 focus-visible:outline-[#118253]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[12px] font-semibold text-[#118253]">
                              {evd.id}
                            </span>
                            <span className="text-[#C5D0CA]" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-mono text-[11px] text-[#52615A]">
                              {displayCode}
                            </span>
                            <span className="text-[#C5D0CA]" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-mono text-[11px] text-[#6C7B74]">
                              {formatProjectSummary(evd.projectIds)}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[13.5px] font-medium leading-snug text-[#141F1A]">
                            {evd.title}
                          </p>
                        </div>
                        <StatusBadge
                          label={evd.status}
                          tone={EVIDENCE_STATUS_TONE[evd.status]}
                          className="shrink-0 px-2 py-0 text-[11px] leading-[18px]"
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11.5px] text-[#5C6B64]">
                        <span className="truncate">
                          {evd.artifactType} ·{' '}
                          {evd.uploadedBy ?? 'Awaiting submission'}
                        </span>
                        <span className="font-mono tabular-nums">
                          {evd.uploadedDate
                            ? formatShortDate(evd.uploadedDate)
                            : evd.dueDate
                            ? `Due ${formatShortDate(evd.dueDate)}`
                            : 'No date'}
                        </span>
                      </div>
                    </button>

                    {canContribute && (
                      <div className="pt-0.5">
                        <button
                          type="button"
                          onClick={() => setSubmitTargetId(evd.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#118253] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#0C6842]"
                        >
                          <Upload className="h-3.5 w-3.5" strokeWidth={2.2} />
                          {evd.status === 'Rejected' ? 'Resubmit' : 'Submit'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Client-Side Pagination Footer */}
            <nav
              aria-label="Evidence pagination"
              className="flex flex-wrap items-center justify-between gap-3 border-t border-[#ECEFED] bg-[#FAFBFB] px-4 py-3 sm:px-5"
            >
              <div className="flex items-center gap-2 text-[12px] text-[#5C6B64]">
                <label htmlFor="evidence-page-size" className="whitespace-nowrap">
                  Rows per page
                </label>
                <select
                  id="evidence-page-size"
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className="h-8 rounded-lg border border-[#DCE3DF] bg-white px-2 text-[12px] font-medium text-[#141F1A] focus:border-[#118253] focus:outline-none"
                >
                  {PAGE_SIZE_OPTIONS.map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>
                <span className="hidden text-[#C5D0CA] sm:inline" aria-hidden="true">
                  |
                </span>
                <span className="hidden tabular-nums sm:inline">
                  Showing {rangeStart}–{rangeEnd} · Page {safePage} of {totalPages}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={safePage <= 1}
                  aria-label="Previous page"
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#DCE3DF] bg-white px-2.5 text-[12px] font-medium text-[#2A3831] transition-colors hover:bg-[#F3F6F4] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <ChevronLeft className="h-3.5 w-3.5" strokeWidth={2.2} />
                  <span className="hidden sm:inline">Previous</span>
                </button>

                {pageNumbers.map((page) => (
                  <button
                    key={page}
                    type="button"
                    onClick={() => setCurrentPage(page)}
                    aria-label={`Page ${page}`}
                    aria-current={page === safePage ? 'page' : undefined}
                    className={`flex h-8 min-w-8 items-center justify-center rounded-lg border px-2 font-mono text-[12px] font-semibold tabular-nums transition-colors ${
                      page === safePage
                        ? 'border-[#118253] bg-[#118253] text-white'
                        : 'border-[#DCE3DF] bg-white text-[#2A3831] hover:bg-[#F3F6F4]'
                    }`}
                  >
                    {page}
                  </button>
                ))}

                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={safePage >= totalPages}
                  aria-label="Next page"
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#DCE3DF] bg-white px-2.5 text-[12px] font-medium text-[#2A3831] transition-colors hover:bg-[#F3F6F4] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <span className="hidden sm:inline">Next</span>
                  <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.2} />
                </button>
              </div>
            </nav>
          </>
        )}
        </div>
      </section>

      {/* Evidence Details & Review Centered Modal (accessible to all roles in scope) */}
      {selectedEvidence && (() => {
        const liveCtl = resolveControlForRecord(
          controls,
          selectedEvidence.controlId,
          selectedEvidence.controlCode,
        );
        const displayCode = liveCtl?.code ?? selectedEvidence.controlCode;
        const linkedTests = canViewTesting
          ? controlTests.filter(
              (t) =>
                t.evidenceIds.includes(selectedEvidence.id) ||
                t.controlId === selectedEvidence.controlId,
            )
          : [];

        const canStartReview =
          canReviewEvidence &&
          canTransitionEvidenceStatus(selectedEvidence.status, 'Under Review');
        const canAccept =
          canReviewEvidence &&
          canTransitionEvidenceStatus(selectedEvidence.status, 'Accepted');
        const canReject =
          canReviewEvidence &&
          canTransitionEvidenceStatus(selectedEvidence.status, 'Rejected');
        const canContributeSubmit =
          canSubmitEvidence &&
          canTransitionEvidenceStatus(selectedEvidence.status, 'Submitted');

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="evidence-detail-title"
          >
            <button
              type="button"
              onClick={closeDetails}
              aria-label="Close evidence details backdrop"
              className="animate-backdrop-enter fixed inset-0 bg-[#141F1A]/35 backdrop-blur-[1px]"
            />
            <div className="animate-modal-enter relative z-10 flex max-h-[90dvh] w-full max-w-[580px] flex-col overflow-hidden rounded-2xl border border-[#E5EAE7] bg-white shadow-xl">
              <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#E5EAE7] px-5 py-4 sm:px-6">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[12px] font-semibold text-[#118253] tabular-nums">
                      {selectedEvidence.id}
                    </span>
                    <span className="rounded-md bg-[#F3F6F4] px-2 py-0.5 font-mono text-[11px] font-medium text-[#52615A]">
                      {displayCode}
                    </span>
                    <StatusBadge
                      label={selectedEvidence.status}
                      tone={EVIDENCE_STATUS_TONE[selectedEvidence.status]}
                      className="px-2 py-0 text-[11px] leading-[18px]"
                    />
                  </div>
                  <h2
                    id="evidence-detail-title"
                    className="mt-1.5 text-[17px] font-semibold leading-snug text-[#141F1A]"
                  >
                    {selectedEvidence.title}
                  </h2>
                </div>
                <button
                  ref={detailCloseRef}
                  type="button"
                  onClick={closeDetails}
                  aria-label="Close modal"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#52615A] transition-colors hover:bg-[#F3F6F4] hover:text-[#141F1A] focus-visible:outline-2 focus-visible:outline-[#118253]"
                >
                  <X className="h-5 w-5" strokeWidth={1.85} />
                </button>
              </div>

              <div className="subtle-scroll flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
                <dl className="grid grid-cols-2 gap-3.5 rounded-xl border border-[#ECEFED] bg-[#FAFBFB] p-3.5 text-[13px] sm:grid-cols-3">
                  <div>
                    <dt className="text-[11.5px] text-[#6C7B74]">Artifact Type</dt>
                    <dd className="mt-0.5 font-medium text-[#141F1A]">
                      {selectedEvidence.artifactType}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11.5px] text-[#6C7B74]">Uploaded By</dt>
                    <dd className="mt-0.5 font-medium text-[#141F1A]">
                      {selectedEvidence.uploadedBy ?? 'Not yet submitted'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11.5px] text-[#6C7B74]">Submitted Date</dt>
                    <dd className="mt-0.5 font-mono text-[12.5px] font-medium text-[#141F1A] tabular-nums">
                      {selectedEvidence.uploadedDate
                        ? formatShortDate(selectedEvidence.uploadedDate)
                        : '—'}
                    </dd>
                  </div>
                  {selectedEvidence.dueDate && (
                    <div>
                      <dt className="text-[11.5px] text-[#6C7B74]">Due Date</dt>
                      <dd className="mt-0.5 font-mono text-[12.5px] font-medium text-[#141F1A] tabular-nums">
                        {formatShortDate(selectedEvidence.dueDate)}
                      </dd>
                    </div>
                  )}
                  {selectedEvidence.requestedBy && (
                    <div>
                      <dt className="text-[11.5px] text-[#6C7B74]">Requested By</dt>
                      <dd className="mt-0.5 font-medium text-[#141F1A]">
                        {selectedEvidence.requestedBy}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-[11.5px] text-[#6C7B74]">Reviewer</dt>
                    <dd className="mt-0.5 font-medium text-[#141F1A]">
                      {selectedEvidence.reviewedBy ?? 'Pending review'}
                    </dd>
                  </div>
                </dl>

                {/* File Metadata */}
                <div className="rounded-xl border border-[#E5EAE7] bg-white p-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#ECF7F1] text-[#0C6842]">
                        <FileText className="h-4.5 w-4.5" strokeWidth={1.9} />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-mono text-[12.5px] font-semibold text-[#141F1A]">
                          {selectedEvidence.fileName ?? 'No file attached yet'}
                        </p>
                        <p className="text-[11.5px] text-[#6C7B74]">
                          {selectedEvidence.fileSize
                            ? `${selectedEvidence.fileSize} · Simulated metadata`
                            : 'Awaiting contributor submission'}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Submission Note */}
                {selectedEvidence.submissionNote && (
                  <div>
                    <h3 className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#6C7B74]">
                      Submission Note
                    </h3>
                    <p className="mt-1 rounded-xl bg-[#F6F8F7] px-3.5 py-2.5 text-[13px] text-[#2A3831]">
                      {selectedEvidence.submissionNote}
                    </p>
                  </div>
                )}

                {/* Existing Review Note */}
                {selectedEvidence.reviewNote && !canAccept && (
                  <div
                    className={`rounded-xl border px-3.5 py-2.5 text-[13px] ${
                      selectedEvidence.status === 'Rejected'
                        ? 'border-[#FACAC6] bg-[#FEECEB] text-[#B42318]'
                        : 'border-[#C6EBD5] bg-[#E5F7EC] text-[#0B6B42]'
                    }`}
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-[0.05em]">
                      {selectedEvidence.status === 'Rejected'
                        ? 'Revision Requested'
                        : 'Review Note'}
                    </p>
                    <p className="mt-0.5">{selectedEvidence.reviewNote}</p>
                  </div>
                )}

                {/* Linked Control Tests */}
                {canViewTesting && (
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#6C7B74]">
                        Linked Tests ({linkedTests.length})
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          closeDetails();
                          onNavigate('control-testing');
                        }}
                        className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#118253] hover:text-[#0C6842]"
                      >
                        Control Testing
                        <ArrowRight className="h-3 w-3" strokeWidth={2.3} />
                      </button>
                    </div>
                    {linkedTests.length === 0 ? (
                      <p className="mt-1.5 rounded-xl bg-[#F6F8F7] px-3.5 py-2 text-[12.5px] text-[#6C7B74]">
                        No control tests linked to this artifact yet.
                      </p>
                    ) : (
                      <div className="mt-1.5 divide-y divide-[#EEF2F0] rounded-xl border border-[#E5EAE7] bg-white">
                        {linkedTests.map((tst) => (
                          <div
                            key={tst.id}
                            className="flex items-center justify-between gap-3 px-3.5 py-2 text-[12.5px]"
                          >
                            <div className="min-w-0">
                              <span className="font-mono text-[11.5px] font-semibold text-[#118253]">
                                {tst.id}
                              </span>
                              <span className="mx-1.5 text-[#C5D0CA]">·</span>
                              <span className="text-[#5C6B64]">
                                {tst.cycle} R{tst.testingRound}
                              </span>
                            </div>
                            <StatusBadge
                              label={tst.result}
                              tone={
                                tst.result === 'Pass'
                                  ? 'success'
                                  : tst.result === 'Fail'
                                  ? 'danger'
                                  : tst.result === 'Partial'
                                  ? 'warning'
                                  : tst.result === 'In Review'
                                  ? 'indigo'
                                  : 'neutral'
                              }
                              className="px-2 py-0 text-[11px] leading-[18px]"
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Reviewer Controls */}
                {canReviewEvidence && (canStartReview || canAccept || canReject) && (
                  <div className="space-y-3 rounded-xl border border-[#DCE4DF] bg-[#F7FAF8] p-4">
                    <h3 className="text-[12.5px] font-semibold text-[#141F1A]">
                      Evidence Review Workflow
                    </h3>
                    {canStartReview && (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[12.5px] text-[#52615A]">
                          Move submitted artifact into active verification before accepting or requesting revisions.
                        </p>
                        <button
                          type="button"
                          onClick={() => handleReviewAction('Under Review')}
                          className="rounded-xl bg-[#118253] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#0C6842]"
                        >
                          Start Review
                        </button>
                      </div>
                    )}

                    {(canAccept || canReject) && (
                      <>
                        <FormField
                          id="evidence-review-note"
                          label="Review note (required to request revision)"
                          error={reviewError}
                        >
                          <textarea
                            id="evidence-review-note"
                            rows={2}
                            value={reviewNote}
                            onChange={(e) => {
                              setReviewNote(e.target.value);
                              if (reviewError) setReviewError('');
                            }}
                            placeholder="Document verification findings or explain required revisions..."
                            className="w-full resize-none rounded-xl border border-[#DFE6E2] bg-white px-3 py-2 text-[13px] text-[#141F1A] placeholder-[#65756E] focus:border-[#118253] focus:outline-none"
                          />
                        </FormField>
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => handleReviewAction('Rejected')}
                            className="rounded-xl border border-[#FACAC6] bg-white px-4 py-2 text-[13px] font-semibold text-[#B42318] hover:bg-[#FEECEB]"
                          >
                            Request Revision
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReviewAction('Accepted')}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#118253] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#0C6842]"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2.2} />
                            Accept Evidence
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>

              <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[#E5EAE7] bg-[#FAFBFB] px-5 py-3.5 sm:px-6">
                <div className="inline-flex items-center gap-2 text-[12px] font-medium text-[#52615A]">
                  <Lock className="h-3.5 w-3.5 text-[#788780]" strokeWidth={2} />
                  <span>
                    {canReviewEvidence
                      ? 'Reviewer actions update session state.'
                      : canSubmitEvidence
                      ? 'Contributor submission updates session state.'
                      : 'Read-only access'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {canContributeSubmit && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = selectedEvidence;
                        closeDetails();
                        setSubmitTargetId(target.id);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#118253] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#0C6842]"
                    >
                      <Upload className="h-3.5 w-3.5" strokeWidth={2.2} />
                      {selectedEvidence.status === 'Rejected'
                        ? 'Resubmit Evidence'
                        : 'Submit Evidence'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={closeDetails}
                    className="rounded-xl border border-[#DFE6E2] bg-white px-4 py-2 text-[13px] font-medium text-[#141F1A] hover:bg-[#F3F6F4]"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Upload / Submit Evidence Modal */}
      <EvidenceUploadModal
        isOpen={
          (isUploadModalOpen && canUploadEvidence) ||
          Boolean(submitTarget && canSubmitEvidence)
        }
        mode={submitTarget ? 'submit' : 'create'}
        target={submitTarget}
        controls={controls}
        projects={projects}
        nextSequenceNumber={nextSequenceNumber}
        currentActorName={currentActorName}
        onClose={() => {
          setSubmitTargetId(null);
          onCloseUploadModal();
        }}
        onCreate={onCreateEvidence}
        onSubmitExisting={onSubmitEvidence}
      />
    </div>
  );
}
