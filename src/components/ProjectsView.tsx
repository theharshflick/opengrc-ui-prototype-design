import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  FolderSearch,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ControlItem,
  ControlTestItem,
  EvidenceItem,
  HistoryEntry,
  IssueActionItem,
  NavItemId,
  ObjectiveStatus,
  ProjectItem,
  ProjectObjectiveItem,
  RiskItem,
} from '../types/grc';
import { getRecordHistory } from '../data/historyData';
import { HistoryTimeline, RecordDetailTabs } from './HistoryTimeline';
import type { RecordDetailTabId } from './HistoryTimeline';
import {
  PROJECT_STATUS_LABELS,
  PROJECT_STATUS_LONG_LABELS,
  PROJECT_STATUS_ORDER,
  PROJECT_STATUS_TONE,
  PROJECT_TRANSITION_ACTION_LABELS,
  getAvailableProjectTransitions,
  getProjectClosureBlockers,
  getProjectStatusLabel,
  getProjectStatusTone,
  isProjectClosed,
} from '../utils/projectLifecycle';
import type {
  ProjectClosureBlockers,
  ProjectTransitionOption,
} from '../utils/projectLifecycle';
import {
  ConfirmDialog,
  EmptyState,
  FormField,
  INPUT_CLASS,
  SELECT_CLASS,
  StatusBadge,
} from './ui/DesignSystem';
import type { BadgeTone } from './ui/DesignSystem';
import {
  CompactFilterToolbar,
  CompactStatCard,
  ToolbarSelect,
} from './ui/CompactFilterToolbar';
import type { ActiveFilterChip } from './ui/CompactFilterToolbar';

interface ProjectsViewProps {
  projects: ProjectItem[];
  objectives?: ProjectObjectiveItem[];
  risks?: RiskItem[];
  controls?: ControlItem[];
  controlTests?: ControlTestItem[];
  evidence?: EvidenceItem[];
  issues?: IssueActionItem[];
  historyEntries?: HistoryEntry[];
  visibleProjectIds: 'all' | string[];
  scopeLabel?: string;
  readOnly?: boolean;
  canManageProjects: boolean;
  allowedViewIds: Set<NavItemId>;
  projectTypeOptions?: string[];
  ownerOptions?: string[];
  onNavigate: (view: NavItemId) => void;
  onEditProject: (project: ProjectItem) => void;
  onTransitionProject?: (
    projectId: string,
    nextStatus: ProjectItem['status'],
    options?: { reason?: string },
  ) => { ok: boolean; reason?: string } | void;
  onSaveObjective?: (
    objective: ProjectObjectiveItem,
    mode: 'create' | 'edit',
  ) => void;
  onUpdateObjectiveProgress?: (
    id: string,
    status: ObjectiveStatus,
    progress: number,
  ) => void;
  onDeleteObjective?: (id: string) => { ok: boolean; reason?: string } | void;
}

export interface ObjectiveDependencies {
  linkedRisks: RiskItem[];
  linkedControls: ControlItem[];
  canDelete: boolean;
}

export function getActiveObjectives(
  objectives: ProjectObjectiveItem[],
  projectId?: string,
): ProjectObjectiveItem[] {
  return objectives.filter(
    (obj) => !obj.deleted && (!projectId || obj.projectId === projectId),
  );
}

export function getObjectiveDependencies(
  objectiveId: string,
  risks: RiskItem[],
  controls: ControlItem[],
): ObjectiveDependencies {
  const linkedRisks = risks.filter((risk) => risk.objectiveId === objectiveId);
  const linkedControls = controls.filter((control) =>
    Boolean(control.objectiveIds?.includes(objectiveId)),
  );
  return {
    linkedRisks,
    linkedControls,
    canDelete: linkedRisks.length === 0 && linkedControls.length === 0,
  };
}

type SortOption = 'date-asc' | 'date-desc' | 'name-asc' | 'progress-desc' | 'progress-asc';

const STATUS_TONE: Record<ProjectItem['status'], BadgeTone> = PROJECT_STATUS_TONE;

const WORKFLOW_STEPS: {
  id: string;
  label: string;
  targetView?: NavItemId;
  note: string;
}[] = [
  { id: 'project', label: 'Project', note: 'Scope & charter' },
  { id: 'objectives', label: 'Objectives', note: 'Target outcomes' },
  { id: 'risks-controls', label: 'Risks & Controls', targetView: 'controls', note: 'Controls library' },
  { id: 'testing', label: 'Control Testing', targetView: 'control-testing', note: 'Validation cycle' },
  { id: 'evidence', label: 'Evidence', targetView: 'evidence', note: 'Audit artifacts' },
  { id: 'issues', label: 'Issues & Actions', targetView: 'issues-actions', note: 'Remediation log' },
  { id: 'reports', label: 'Reports', targetView: 'reports-analytics', note: 'Readiness summary' },
];

function formatDate(iso?: string): string {
  if (!iso) return 'Not set';
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}


const OBJECTIVE_STATUS_OPTIONS: ObjectiveStatus[] = [
  'Not Started',
  'In Progress',
  'Completed',
  'At Risk',
];

const OBJECTIVE_STATUS_TONE: Record<ObjectiveStatus, BadgeTone> = {
  'Not Started': 'neutral',
  'In Progress': 'info',
  Completed: 'success',
  'At Risk': 'danger',
};

const OBJECTIVE_BAR_COLOR: Record<ObjectiveStatus, string> = {
  'Not Started': 'bg-[#B9C5BF]',
  'In Progress': 'bg-[#1D6FD1]',
  Completed: 'bg-[#1CA063]',
  'At Risk': 'bg-[#D92D20]',
};

interface ObjectiveFormModalProps {
  isOpen: boolean;
  projectId: string;
  initialObjective: ProjectObjectiveItem | null;
  ownerOptions: string[];
  onClose: () => void;
  onSave: (objective: ProjectObjectiveItem, mode: 'create' | 'edit') => void;
}

function ObjectiveFormModal({
  isOpen,
  projectId,
  initialObjective,
  ownerOptions,
  onClose,
  onSave,
}: ObjectiveFormModalProps) {
  const mode = initialObjective ? 'edit' : 'create';
  const defaultOwner = ownerOptions[0] ?? 'Elena Vance';

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [owner, setOwner] = useState(defaultOwner);
  const [status, setStatus] = useState<ObjectiveStatus>('Not Started');
  const [progress, setProgress] = useState<number>(0);
  const [targetDate, setTargetDate] = useState('2027-02-28');
  const [errors, setErrors] = useState<{
    title?: string;
    owner?: string;
    progress?: string;
    targetDate?: string;
  }>({});

  useEffect(() => {
    if (!isOpen) return;
    if (initialObjective) {
      setTitle(initialObjective.title);
      setDescription(initialObjective.description ?? '');
      setOwner(initialObjective.owner);
      setStatus(initialObjective.status);
      setProgress(initialObjective.progress);
      setTargetDate(initialObjective.targetDate);
    } else {
      setTitle('');
      setDescription('');
      setOwner(defaultOwner);
      setStatus('Not Started');
      setProgress(0);
      setTargetDate('2027-02-28');
    }
    setErrors({});
  }, [defaultOwner, initialObjective, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: typeof errors = {};
    if (title.trim().length < 4) {
      nextErrors.title = 'Enter a descriptive objective title (at least 4 characters).';
    }
    if (!owner.trim()) {
      nextErrors.owner = 'Select an objective owner.';
    }
    if (!Number.isInteger(progress) || progress < 0 || progress > 100) {
      nextErrors.progress = 'Progress must be a whole number from 0 to 100.';
    }
    if (!targetDate.trim()) {
      nextErrors.targetDate = 'Target date is required.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const normalizedProgress = status === 'Completed' ? 100 : progress;
    const saved: ProjectObjectiveItem = {
      id: initialObjective?.id ?? `OBJ-${Date.now().toString().slice(-4)}`,
      projectId,
      title: title.trim(),
      description: description.trim() || undefined,
      owner: owner.trim(),
      status,
      progress: normalizedProgress,
      targetDate: targetDate.trim(),
    };
    onSave(saved, mode);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="objective-modal-title"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close objective modal backdrop"
        className="animate-backdrop-enter fixed inset-0 bg-[#141F1A]/40 backdrop-blur-[1px]"
      />
      <form
        noValidate
        onSubmit={handleSubmit}
        className="animate-modal-enter relative z-10 flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E5EAE7] bg-white shadow-xl"
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#E5EAE7] px-5 py-4 sm:px-6">
          <div>
            <h2
              id="objective-modal-title"
              className="text-[17px] font-bold tracking-[-0.015em] text-[#141F1A]"
            >
              {mode === 'create' ? 'Add Objective' : 'Edit Objective'}
            </h2>
            <p className="mt-0.5 text-[12px] text-[#65756E]">
              Linked to <span className="font-mono font-semibold text-[#118253]">{projectId}</span> (local demo state).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close objective modal"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#52615A] hover:bg-[#F3F6F4] hover:text-[#141F1A]"
          >
            <X className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>

        <div className="subtle-scroll flex-1 space-y-3.5 overflow-y-auto px-5 py-4 sm:px-6">
          <FormField id="obj-title" label="Objective title" error={errors.title}>
            <input
              id="obj-title"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (errors.title) setErrors((prev) => ({ ...prev, title: undefined }));
              }}
              placeholder="e.g. Remediate all critical IAM exceptions"
              className={INPUT_CLASS}
            />
          </FormField>

          <FormField id="obj-desc" label="Description (optional)">
            <textarea
              id="obj-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Outline target outcome or verification criteria..."
              className="w-full rounded-xl border border-[#DFE6E2] bg-[#FAFBFB] px-3.5 py-2 text-[13px] text-[#141F1A] placeholder-[#65756E] focus:border-[#118253] focus:bg-white focus:outline-none"
            />
          </FormField>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <FormField id="obj-owner" label="Owner" error={errors.owner}>
              <select
                id="obj-owner"
                value={owner}
                onChange={(e) => {
                  setOwner(e.target.value);
                  if (errors.owner) setErrors((prev) => ({ ...prev, owner: undefined }));
                }}
                className={SELECT_CLASS}
              >
                {ownerOptions.includes(owner) ? null : (
                  <option value={owner}>{owner}</option>
                )}
                {ownerOptions.map((person) => (
                  <option key={person} value={person}>
                    {person}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField id="obj-target-date" label="Target date" error={errors.targetDate}>
              <input
                id="obj-target-date"
                type="date"
                value={targetDate}
                onChange={(e) => {
                  setTargetDate(e.target.value);
                  if (errors.targetDate) {
                    setErrors((prev) => ({ ...prev, targetDate: undefined }));
                  }
                }}
                className={`${INPUT_CLASS} font-mono`}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <FormField id="obj-status" label="Status">
              <select
                id="obj-status"
                value={status}
                onChange={(e) => {
                  const next = e.target.value as ObjectiveStatus;
                  setStatus(next);
                  if (next === 'Completed') setProgress(100);
                  else if (next === 'Not Started') setProgress(0);
                }}
                className={SELECT_CLASS}
              >
                {OBJECTIVE_STATUS_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField id="obj-progress" label="Progress (%)" error={errors.progress}>
              <input
                id="obj-progress"
                type="number"
                min={0}
                max={100}
                step={1}
                value={progress}
                onChange={(e) => {
                  const val = Math.round(Number(e.target.value));
                  setProgress(Number.isFinite(val) ? val : 0);
                  if (errors.progress) setErrors((prev) => ({ ...prev, progress: undefined }));
                }}
                className={`${INPUT_CLASS} font-mono`}
              />
            </FormField>
          </div>
        </div>

        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[#E5EAE7] bg-[#FAFBFB] px-5 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2 text-[13px] font-medium text-[#52615A] hover:bg-[#EDF2EF] hover:text-[#141F1A]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-xl bg-[#118253] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#0C6842]"
          >
            {mode === 'create' ? 'Add Objective' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  );
}

interface ProjectTransitionModalProps {
  project: ProjectItem;
  transition: ProjectTransitionOption;
  closureBlockers: ProjectClosureBlockers | null;
  canOpenControlTesting: boolean;
  onCancel: () => void;
  onOpenControlTesting: () => void;
  onConfirm: (reason?: string) => { ok: boolean; reason?: string } | void;
}

function ProjectTransitionModal({
  project,
  transition,
  closureBlockers,
  canOpenControlTesting,
  onCancel,
  onOpenControlTesting,
  onConfirm,
}: ProjectTransitionModalProps) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setReason('');
    setError('');
  }, [project.id, transition.kind, transition.targetStatus]);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onCancel]);

  const isClose = transition.kind === 'close';
  const isBlockedClose = isClose && Boolean(closureBlockers && !closureBlockers.canClose);
  const isBackward = transition.kind === 'backward';
  const isReopen = transition.kind === 'reopen';

  const modalTitle = isClose
    ? 'Close Project'
    : isReopen
      ? 'Reopen Closed Project'
      : isBackward
        ? 'Move Project Back'
        : 'Advance Project Status';

  const confirmLabel = isClose
    ? 'Confirm Close Project'
    : isReopen
      ? 'Confirm Reopen'
      : isBackward
        ? 'Confirm Backward Move'
        : 'Confirm Move to In Review';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isBlockedClose) return;

    const trimmed = reason.trim();
    if (transition.requiresReason && trimmed.length < 5) {
      setError('A written reason is required (at least 5 characters).');
      return;
    }

    const result = onConfirm(trimmed || undefined);
    if (result && !result.ok) {
      setError(result.reason ?? 'Unable to apply this lifecycle transition.');
      return;
    }
    onCancel();
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-transition-title"
    >
      <button
        type="button"
        onClick={onCancel}
        aria-label="Close lifecycle transition modal backdrop"
        className="animate-backdrop-enter fixed inset-0 bg-[#141F1A]/45 backdrop-blur-[1px]"
      />

      <form
        noValidate
        onSubmit={handleSubmit}
        className="animate-modal-enter relative z-10 flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E5EAE7] bg-white shadow-xl"
      >
        {/* Header */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#E5EAE7] px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2
              id="project-transition-title"
              className="text-[17px] font-bold tracking-[-0.015em] text-[#141F1A]"
            >
              {modalTitle}
            </h2>
            <p className="mt-0.5 text-[12px] text-[#65756E]">
              <span className="font-mono font-semibold text-[#118253]">{project.id}</span>
              {' · '}
              <span className="font-medium text-[#37463F]">{project.name}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close lifecycle transition modal"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#52615A] hover:bg-[#F3F6F4] hover:text-[#141F1A]"
          >
            <X className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>

        {/* Body */}
        <div className="subtle-scroll flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
          {/* Status transition preview */}
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#E5EAE7] bg-[#FAFBFB] px-3.5 py-2.5 text-[12.5px]">
            <span className="text-[#65756E]">Status change:</span>
            <StatusBadge
              label={getProjectStatusLabel(project.status)}
              tone={getProjectStatusTone(project.status)}
            />
            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#8A9791]" strokeWidth={2} aria-hidden="true" />
            <StatusBadge
              label={getProjectStatusLabel(transition.targetStatus)}
              tone={getProjectStatusTone(transition.targetStatus)}
            />
          </div>

          <p className="text-[13px] leading-relaxed text-[#37463F]">
            {transition.description}
          </p>

          {/* Closure Blocker Checks */}
          {isClose && closureBlockers && (
            <div className="space-y-3">
              {isBlockedClose ? (
                <div
                  role="alert"
                  className="rounded-xl border border-[#F0C8C5] bg-[#FEF3F2] p-3.5 text-[12.5px] leading-relaxed text-[#7A271A]"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#B42318]"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1 space-y-2">
                      <p className="font-semibold text-[#911C13]">
                        Project closure blocked
                      </p>
                      <p>
                        Complete all mandatory closure checks before closing this project.
                        Simulated closure is disabled until every blocker below is resolved.
                      </p>

                      {closureBlockers.unreviewedTests.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="text-[12px] font-semibold text-[#911C13]">
                            Unreviewed Control Tests ({closureBlockers.unreviewedTests.length}):
                          </p>
                          <ul className="space-y-1.5">
                            {closureBlockers.unreviewedTests.map((tst) => (
                              <li
                                key={tst.id}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#F2D3D0] bg-white px-2.5 py-1.5 text-[12px] text-[#37463F]"
                              >
                                <span className="min-w-0">
                                  <span className="font-mono font-semibold text-[#911C13]">
                                    {tst.id}
                                  </span>
                                  {' · '}
                                  <span className="font-mono">{tst.controlCode}</span>
                                  {' · '}
                                  <span className="text-[#52615A]">{tst.cycle}</span>
                                </span>
                                <StatusBadge
                                  label={
                                    tst.result === 'In Review' || tst.result === 'Not Tested'
                                      ? tst.result
                                      : 'Awaiting Review'
                                  }
                                  tone="warning"
                                />
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {closureBlockers.draftIssues.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="text-[12px] font-semibold text-[#911C13]">
                            Draft Issues ({closureBlockers.draftIssues.length}):
                          </p>
                          <ul className="space-y-1.5">
                            {closureBlockers.draftIssues.map((iss) => (
                              <li
                                key={iss.id}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#F2D3D0] bg-white px-2.5 py-1.5 text-[12px] text-[#37463F]"
                              >
                                <span>
                                  <span className="font-mono font-semibold text-[#911C13]">
                                    {iss.id}
                                  </span>
                                  {' · '}
                                  {iss.title}
                                </span>
                                <StatusBadge label="Draft" tone="neutral" />
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {canOpenControlTesting && closureBlockers.unreviewedTests.length > 0 && (
                        <button
                          type="button"
                          onClick={onOpenControlTesting}
                          className="mt-1 inline-flex items-center gap-1 rounded-lg border border-[#F0C8C5] bg-white px-2.5 py-1 text-[11.5px] font-semibold text-[#911C13] transition-colors hover:bg-[#FEE4E2]"
                        >
                          Open Control Testing
                          <ArrowRight className="h-3 w-3" strokeWidth={2.2} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div
                  role="status"
                  className="rounded-xl border border-[#CBE3D5] bg-[#ECF7F1] p-3.5 text-[12.5px] leading-relaxed text-[#0C6842]"
                >
                  <div className="flex items-start gap-2">
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#118253]"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                    <div className="space-y-1">
                      <p className="font-semibold">All closure checks satisfied</p>
                      <ul className="list-disc space-y-0.5 pl-4 text-[12px]">
                        <li>0 unreviewed control tests remain for this project.</li>
                        <li>0 draft issues remain for this project.</li>
                      </ul>
                    </div>
                  </div>
                </div>
              )}

              <p className="rounded-xl border border-[#E5EAE7] bg-[#FAFBFB] px-3 py-2 text-[11.5px] leading-relaxed text-[#52615A]">
                <strong className="font-semibold text-[#37463F]">Draft issues check note:</strong>{' '}
                The Issue Draft/Publish workflow is scheduled separately (G-12). Currently{' '}
                <strong className="font-semibold tabular-nums">
                  {closureBlockers.openPublishedIssuesCount}
                </strong>{' '}
                published open/overdue issue
                {closureBlockers.openPublishedIssuesCount === 1 ? '' : 's'} exist
                {closureBlockers.openPublishedIssuesCount === 1 ? 's' : ''} for reference and
                do not block closure.
              </p>
            </div>
          )}

          {/* Backward warning */}
          {isBackward && (
            <div className="flex items-start gap-2 rounded-xl border border-[#F2DCAB] bg-[#FFFBEB] px-3.5 py-2.5 text-[12px] leading-relaxed text-[#92400E]">
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]"
                strokeWidth={2}
                aria-hidden="true"
              />
              <span>
                Moving a project backward in its lifecycle requires a written audit reason
                explaining why additional active work is needed.
              </span>
            </div>
          )}

          {/* Reopen info */}
          {isReopen && (
            <div className="flex items-start gap-2 rounded-xl border border-[#CBE3D5] bg-[#ECF7F1] px-3.5 py-2.5 text-[12px] leading-relaxed text-[#0C6842]">
              <RotateCcw
                className="mt-0.5 h-4 w-4 shrink-0 text-[#118253]"
                strokeWidth={2}
                aria-hidden="true"
              />
              <span>
                Reopening unlocks <strong>{project.name}</strong> from its read-only Closed
                state, clears its closed date, and returns it to <strong>In Review</strong>.
              </span>
            </div>
          )}

          {/* Mandatory written reason for backward and reopen transitions */}
          {transition.requiresReason && (
            <FormField
              id="project-transition-reason"
              label="Written reason (required)"
              error={error}
            >
              <textarea
                id="project-transition-reason"
                rows={3}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  if (error) setError('');
                }}
                placeholder={
                  isReopen
                    ? 'Explain why this closed project is being reopened (e.g., follow-up audit inquiry)...'
                    : 'Explain why this project is moving back to Active...'
                }
                aria-required="true"
                className="w-full rounded-xl border border-[#DFE6E2] bg-[#FAFBFB] px-3.5 py-2.5 text-[13px] text-[#141F1A] placeholder-[#65756E] focus:border-[#118253] focus:bg-white focus:outline-none"
              />
            </FormField>
          )}

          {!transition.requiresReason && error && (
            <p role="alert" className="text-[12px] font-medium text-[#B42318]">
              {error}
            </p>
          )}

          <p className="text-[11px] text-[#6C7B74]">
            Simulated frontend demo state only — no backend persistence or server-side authorization is enforced.
          </p>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-[#E5EAE7] bg-[#FAFBFB] px-5 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl px-4 py-2 text-[13px] font-medium text-[#52615A] transition-colors hover:bg-[#EDF2EF] hover:text-[#141F1A] focus-visible:outline-2 focus-visible:outline-[#118253]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isBlockedClose}
            className={`rounded-xl px-4 py-2 text-[13px] font-semibold text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#118253] disabled:cursor-not-allowed disabled:opacity-50 ${
              isBackward
                ? 'bg-[#B45309] hover:bg-[#92400E]'
                : 'bg-[#118253] hover:bg-[#0C6842]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </form>
    </div>
  );
}

export function ProjectsView({
  projects,
  objectives = [],
  risks = [],
  controls = [],
  controlTests = [],
  evidence = [],
  issues = [],
  historyEntries = [],
  visibleProjectIds,
  scopeLabel,
  readOnly = false,
  canManageProjects,
  allowedViewIds,
  projectTypeOptions,
  ownerOptions = ['Elena Vance', 'Hannah Lindqvist', 'Nadia Okafor', 'David Park', 'Marcus Chen'],
  onNavigate,
  onEditProject,
  onTransitionProject,
  onSaveObjective,
  onUpdateObjectiveProgress,
  onDeleteObjective,
}: ProjectsViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [sortBy, setSortBy] = useState<SortOption>('date-asc');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<RecordDetailTabId>('details');
  const [activeTransition, setActiveTransition] =
    useState<ProjectTransitionOption | null>(null);
  const [isObjectiveModalOpen, setIsObjectiveModalOpen] = useState(false);
  const [editingObjective, setEditingObjective] =
    useState<ProjectObjectiveItem | null>(null);
  const [deletingObjective, setDeletingObjective] =
    useState<ProjectObjectiveItem | null>(null);

  const canManageLifecycle =
    canManageProjects && !readOnly && Boolean(onTransitionProject);

  const scopedProjects = useMemo(() => {
    if (visibleProjectIds === 'all') return projects;
    const allowed = new Set(visibleProjectIds);
    return projects.filter((p) => allowed.has(p.id));
  }, [projects, visibleProjectIds]);

  const selectedProject = useMemo(
    () => scopedProjects.find((p) => p.id === selectedProjectId) ?? null,
    [scopedProjects, selectedProjectId],
  );

  const isSelectedProjectClosed = selectedProject
    ? isProjectClosed(selectedProject.status)
    : false;
  const canEditSelectedProject =
    canManageProjects && !readOnly && !isSelectedProjectClosed;
  const canEditObjectives =
    canEditSelectedProject && Boolean(onSaveObjective);
  const canDeleteObjectives =
    canEditSelectedProject && Boolean(onDeleteObjective);

  const availableTransitions = useMemo(
    () =>
      selectedProject
        ? getAvailableProjectTransitions(selectedProject.status)
        : [],
    [selectedProject],
  );

  const selectedProjectClosureBlockers = useMemo(
    () =>
      selectedProject
        ? getProjectClosureBlockers(selectedProject.id, controlTests, issues)
        : null,
    [controlTests, issues, selectedProject],
  );

  const hasSelectedProjectStructuredObjectives = useMemo(() => {
    if (!selectedProject) return false;
    return objectives.some((obj) => obj.projectId === selectedProject.id);
  }, [objectives, selectedProject]);

  const selectedProjectObjectives = useMemo(() => {
    if (!selectedProject) return [];
    return getActiveObjectives(objectives, selectedProject.id);
  }, [objectives, selectedProject]);

  const deletingObjectiveDeps = useMemo(() => {
    if (!deletingObjective) return null;
    return getObjectiveDependencies(deletingObjective.id, risks, controls);
  }, [controls, deletingObjective, risks]);

  const selectedProjectLiveSummary = useMemo(() => {
    if (!selectedProject) {
      return {
        objectives: 0,
        risks: 0,
        controls: 0,
        controlTests: 0,
        evidence: 0,
        openIssues: 0,
      };
    }
    const pid = selectedProject.id;
    const hasStructured = objectives.some((o) => o.projectId === pid);
    const activeStructuredCount = getActiveObjectives(objectives, pid).length;
    return {
      objectives: hasStructured
        ? activeStructuredCount
        : selectedProject.objectives?.length ?? 0,
      risks: risks.filter((r) => r.projectId === pid).length,
      controls: controls.filter((c) => c.projectIds.includes(pid)).length,
      controlTests: controlTests.filter((t) => t.projectIds.includes(pid)).length,
      evidence: evidence.filter((e) => e.projectIds.includes(pid)).length,
      openIssues: issues.filter(
        (i) => i.projectId === pid && i.status !== 'Resolved',
      ).length,
    };
  }, [controlTests, controls, evidence, issues, objectives, risks, selectedProject]);

  // Close drawer cleanly on Escape when stacked dialogs aren't open
  useEffect(() => {
    if (
      !selectedProject ||
      isObjectiveModalOpen ||
      deletingObjective ||
      activeTransition
    ) {
      return;
    }
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedProjectId(null);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [activeTransition, deletingObjective, isObjectiveModalOpen, selectedProject]);

  // Reset stacked modals whenever selected project changes or closes
  useEffect(() => {
    setDetailTab('details');
    setActiveTransition(null);
    setIsObjectiveModalOpen(false);
    setEditingObjective(null);
    setDeletingObjective(null);
  }, [selectedProjectId]);

  const selectedProjectHistory = useMemo(
    () =>
      selectedProject
        ? getRecordHistory(historyEntries, 'project', selectedProject.id)
        : [],
    [historyEntries, selectedProject],
  );

  // Clear selection if role switch hides the selected project
  useEffect(() => {
    if (selectedProjectId && !scopedProjects.some((p) => p.id === selectedProjectId)) {
      setSelectedProjectId(null);
    }
  }, [scopedProjects, selectedProjectId]);

  const summary = useMemo(() => {
    const total = scopedProjects.length;
    const active = scopedProjects.filter((p) => p.status === 'Active').length;
    const inReview = scopedProjects.filter((p) => p.status === 'In Review').length;
    const completed = scopedProjects.filter((p) => p.status === 'Completed').length;
    const avgProgress =
      total > 0
        ? Math.round(
            scopedProjects.reduce((sum, p) => sum + p.progress, 0) / total,
          )
        : 0;
    return { total, active, inReview, completed, avgProgress };
  }, [scopedProjects]);

  const sortLabels: Record<SortOption, string> = {
    'date-asc': 'Target Date ↑',
    'date-desc': 'Target Date ↓',
    'name-asc': 'Name A–Z',
    'progress-desc': 'Progress High',
    'progress-asc': 'Progress Low',
  };

  const activeSecondaryChips = useMemo<ActiveFilterChip[]>(() => {
    const items: ActiveFilterChip[] = [];
    if (typeFilter !== 'All') {
      items.push({
        key: 'type',
        label: `Type: ${typeFilter}`,
        onClear: () => setTypeFilter('All'),
      });
    }
    if (sortBy !== 'date-asc') {
      items.push({
        key: 'sort',
        label: `Sort: ${sortLabels[sortBy]}`,
        onClear: () => setSortBy('date-asc'),
      });
    }
    return items;
  }, [typeFilter, sortBy]);

  const mobileActiveFilterCount =
    activeSecondaryChips.length + (statusFilter !== 'All' ? 1 : 0);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    statusFilter !== 'All' ||
    activeSecondaryChips.length > 0;

  const handleClearSecondary = () => {
    setTypeFilter('All');
    setSortBy('date-asc');
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setTypeFilter('All');
    setStatusFilter('All');
    setSortBy('date-asc');
  };

  const filteredProjects = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const list = scopedProjects.filter((p) => {
      if (typeFilter !== 'All' && p.type !== typeFilter) return false;
      if (statusFilter !== 'All' && p.status !== statusFilter) return false;
      if (!query) return true;
      return (
        p.id.toLowerCase().includes(query) ||
        p.name.toLowerCase().includes(query) ||
        p.owner.toLowerCase().includes(query) ||
        p.framework.toLowerCase().includes(query)
      );
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      switch (sortBy) {
        case 'date-asc':
          return a.targetDate.localeCompare(b.targetDate);
        case 'date-desc':
          return b.targetDate.localeCompare(a.targetDate);
        case 'name-asc':
          return a.name.localeCompare(b.name);
        case 'progress-desc':
          return b.progress - a.progress;
        case 'progress-asc':
          return a.progress - b.progress;
        default:
          return 0;
      }
    });
    return sorted;
  }, [scopedProjects, searchQuery, typeFilter, statusFilter, sortBy]);

  return (
    <div className="space-y-4">
      {/* 3-Card Portfolio KPI Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <CompactStatCard
          label="Total Projects"
          value={summary.total}
          sublabel={`${summary.active} active · ${summary.inReview} in review`}
        />
        <CompactStatCard
          label="Closed"
          value={summary.completed}
          sublabel="Completed cycles"
        />
        <CompactStatCard
          label="Avg. Progress"
          value={`${summary.avgProgress}%`}
          sublabel={scopeLabel ?? 'Across visible scope'}
          accent="green"
        />
      </div>

      {/* Compact Search, Status & More Filters Toolbar */}
      <div className="space-y-2">
        <CompactFilterToolbar
          searchValue={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder="Search project name, ID, owner, or framework..."
          searchAriaLabel="Search projects"
          primaryFilters={
            <ToolbarSelect
              inline
              ariaLabel="Filter by project status"
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: 'All', label: 'All Statuses' },
                { value: 'Active', label: PROJECT_STATUS_LONG_LABELS.Active },
                { value: 'In Review', label: PROJECT_STATUS_LONG_LABELS['In Review'] },
                { value: 'Completed', label: PROJECT_STATUS_LONG_LABELS.Completed },
              ]}
            />
          }
          mobilePrimaryFilters={
            <ToolbarSelect
              id="proj-mobile-status"
              label="Status"
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: 'All', label: 'All Statuses' },
                { value: 'Active', label: PROJECT_STATUS_LONG_LABELS.Active },
                { value: 'In Review', label: PROJECT_STATUS_LONG_LABELS['In Review'] },
                { value: 'Completed', label: PROJECT_STATUS_LONG_LABELS.Completed },
              ]}
            />
          }
          secondaryFilters={
            <>
              <ToolbarSelect
                id="proj-filter-type"
                label="Project Type"
                value={typeFilter}
                onChange={setTypeFilter}
                options={[
                  { value: 'All', label: 'All Types' },
                  ...Array.from(
                    new Set([
                      ...(projectTypeOptions && projectTypeOptions.length > 0
                        ? projectTypeOptions
                        : [
                            'Audit Readiness',
                            'Continuous Monitoring',
                            'Vendor Review',
                            'Regulatory',
                          ]),
                      ...scopedProjects.map((p) => p.type),
                    ]),
                  ).map((typeName) => ({ value: typeName, label: typeName })),
                ]}
              />
              <ToolbarSelect
                id="proj-filter-sort"
                label="Sort"
                value={sortBy}
                onChange={(val) => setSortBy(val as SortOption)}
                options={[
                  { value: 'date-asc', label: 'Target Date ↑' },
                  { value: 'date-desc', label: 'Target Date ↓' },
                  { value: 'name-asc', label: 'Name A–Z' },
                  { value: 'progress-desc', label: 'Progress High' },
                  { value: 'progress-asc', label: 'Progress Low' },
                ]}
              />
            </>
          }
          activeSecondaryChips={activeSecondaryChips}
          mobileActiveFilterCount={mobileActiveFilterCount}
          hasActiveFilters={hasActiveFilters}
          onClearSecondary={handleClearSecondary}
          onResetAll={handleResetFilters}
        />

        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[12px] text-[#6C7B74]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-[#141F1A] tabular-nums">
              {filteredProjects.length} of {scopedProjects.length} projects shown
            </span>
            {scopeLabel && (
              <>
                <span className="text-[#D2DAD5]" aria-hidden="true">
                  ·
                </span>
                <span>{scopeLabel}</span>
              </>
            )}
          </div>
          {(readOnly || !canManageProjects) && (
            <StatusBadge label="Read-only" tone="neutral" />
          )}
        </div>
      </div>

      {/* Project Cards Grid or Empty State */}
      {filteredProjects.length === 0 ? (
        <section className="rounded-2xl border border-[#E5EAE7] bg-white shadow-[var(--shadow-panel)]">
          <EmptyState
            icon={FolderSearch}
            title="No matching projects"
            description={
              scopedProjects.length === 0
                ? 'There are no projects assigned in your current scope.'
                : 'No projects match your current search or filter selection.'
            }
            actionLabel={hasActiveFilters ? 'Reset Filters' : undefined}
            onAction={hasActiveFilters ? handleResetFilters : undefined}
          />
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
          {filteredProjects.map((project) => {
            const isCompleted = isProjectClosed(project.status);
            return (
              <button
                key={project.id}
                type="button"
                onClick={() => setSelectedProjectId(project.id)}
                className="group flex h-full flex-col justify-between rounded-2xl border border-[#E5EAE7] bg-white p-4 text-left shadow-[var(--shadow-panel)] transition-colors hover:border-[#118253]/45 hover:bg-[#FCFDFC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#118253]"
              >
                <div className="w-full">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11.5px] font-semibold text-[#118253] tabular-nums">
                      {project.id}
                    </span>
                    <div className="inline-flex items-center gap-1.5">
                      {isCompleted && (
                        <Lock
                          className="h-3.5 w-3.5 shrink-0 text-[#6C7B74]"
                          strokeWidth={2}
                          aria-label="Closed read-only project"
                        />
                      )}
                      <StatusBadge
                        label={PROJECT_STATUS_LABELS[project.status]}
                        tone={STATUS_TONE[project.status]}
                      />
                    </div>
                  </div>

                  <p className="mt-2 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#6C7B74]">
                    {project.type}
                  </p>

                  <h3 className="mt-0.5 line-clamp-2 text-[15px] font-semibold leading-snug text-[#141F1A] group-hover:text-[#0C6842]">
                    {project.name}
                  </h3>

                  <p className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-[#52615A]">
                    <span className="font-medium text-[#37463F]">{project.framework}</span>
                    <span className="text-[#C5D0CA]" aria-hidden="true">·</span>
                    <span className="truncate">{project.owner}</span>
                  </p>
                </div>

                <div className="mt-4 w-full border-t border-[#F0F4F2] pt-3">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="text-[#6C7B74]">Completion</span>
                    <span className="font-mono font-semibold text-[#141F1A] tabular-nums">
                      {project.progress}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#EDF2EF]">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        isCompleted ? 'bg-[#6C7B74]' : 'bg-[#1CA063]'
                      }`}
                      style={{ width: `${project.progress}%` }}
                    />
                  </div>

                  <div className="mt-2.5 flex items-center justify-between gap-2 text-[11.5px] text-[#6C7B74]">
                    <span className="tabular-nums" title="Illustrative program control count">
                      {project.controlsCount} program controls
                    </span>
                    <span className="whitespace-nowrap font-mono tabular-nums">
                      {isCompleted && project.completedDate
                        ? `Closed ${formatDate(project.completedDate)}`
                        : `Due ${formatDate(project.targetDate)}`}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Project Details Centered Modal */}
      {selectedProject && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="project-drawer-title"
        >
          <button
            type="button"
            onClick={() => setSelectedProjectId(null)}
            aria-label="Close project details backdrop"
            className="animate-backdrop-enter fixed inset-0 bg-[#141F1A]/35 backdrop-blur-[1px]"
          />

          <div className="animate-modal-enter relative z-10 flex max-h-[90dvh] w-full max-w-[600px] flex-col overflow-hidden rounded-2xl border border-[#E5EAE7] bg-white shadow-xl">
            {/* Modal Header */}
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#E5EAE7] px-5 py-4 sm:px-6">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[12px] font-semibold text-[#118253] tabular-nums">
                    {selectedProject.id}
                  </span>
                  <StatusBadge
                    label={PROJECT_STATUS_LABELS[selectedProject.status]}
                    tone={STATUS_TONE[selectedProject.status]}
                  />
                  {isSelectedProjectClosed && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-[#D8E0DC] bg-[#F4F6F5] px-2 py-0.5 text-[11px] font-semibold text-[#52615A]">
                      <Lock className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                      Read-only
                    </span>
                  )}
                  <span className="text-[12px] text-[#6C7B74]">
                    {selectedProject.type}
                  </span>
                </div>
                <h2
                  id="project-drawer-title"
                  className="mt-1.5 text-[18px] font-bold leading-snug tracking-[-0.015em] text-[#141F1A]"
                >
                  {selectedProject.name}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setSelectedProjectId(null)}
                aria-label="Close project details"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#52615A] transition-colors hover:bg-[#F3F6F4] hover:text-[#141F1A] focus-visible:outline-2 focus-visible:outline-[#118253]"
              >
                <X className="h-5 w-5" strokeWidth={1.9} />
              </button>
            </div>

            <RecordDetailTabs
              activeTab={detailTab}
              onTabChange={setDetailTab}
              historyCount={selectedProjectHistory.length}
              idPrefix="project-detail"
            />

            {/* Scrollable Modal Body */}
            <div className="subtle-scroll flex-1 space-y-5 overflow-y-auto px-5 py-4 sm:px-6">
              {detailTab === 'history' ? (
                <div
                  id="project-detail-panel-history"
                  role="tabpanel"
                  aria-labelledby="project-detail-tab-history"
                  className="animate-content-enter"
                >
                  <HistoryTimeline
                    entries={selectedProjectHistory}
                    variant="compact"
                    showCoverageNote
                    coverageNoteText="Shows curated demo entries and the latest G-03 lifecycle transition metadata recorded on this project. Earlier intermediate transitions are not persisted in this prototype."
                    emptyTitle={`No demo history for ${selectedProject.id}`}
                    emptyDescription="This project has no recorded demo sample events or lifecycle transitions in the current session."
                  />
                </div>
              ) : (
              <div
                id="project-detail-panel-details"
                role="tabpanel"
                aria-labelledby="project-detail-tab-details"
                className="animate-content-enter space-y-5"
              >
              {/* Closed project read-only banner */}
              {isSelectedProjectClosed && (
                <div
                  role="status"
                  className="flex items-start gap-2.5 rounded-xl border border-[#D8E0DC] bg-[#F4F6F5] px-3.5 py-3 text-[12.5px] leading-relaxed text-[#37463F]"
                >
                  <Lock
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#52615A]"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="font-semibold text-[#141F1A]">
                      Project Closed — Read-only
                    </p>
                    <p className="mt-0.5 text-[12px] text-[#52615A]">
                      Editing and objective updates are disabled while this project is in the
                      Closed state. All details remain viewable for audit reference.
                      {canManageLifecycle &&
                        ' Managers can reopen it below with a written reason.'}
                    </p>
                  </div>
                </div>
              )}

              {/* Lifecycle Status & Controls */}
              <section className="rounded-xl border border-[#ECEFED] bg-[#FAFBFB] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#52615A]">
                    Lifecycle Status
                  </h3>
                  <span className="text-[11px] font-medium text-[#6C7B74]">
                    Demo workflow controls
                  </span>
                </div>

                {/* 3-stage visual rail */}
                <ol
                  className="mt-2.5 flex flex-wrap items-center gap-1.5"
                  aria-label="Project lifecycle stages"
                >
                  {PROJECT_STATUS_ORDER.map((stage, idx) => {
                    const currentIdx = PROJECT_STATUS_ORDER.indexOf(
                      selectedProject.status,
                    );
                    const isCurrent = stage === selectedProject.status;
                    const isDone = idx < currentIdx;
                    return (
                      <li key={stage} className="inline-flex items-center gap-1.5">
                        <span
                          aria-current={isCurrent ? 'step' : undefined}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11.5px] font-semibold ${
                            isCurrent
                              ? isProjectClosed(stage)
                                ? 'border-[#52615A] bg-[#52615A] text-white'
                                : 'border-[#118253] bg-[#118253] text-white'
                              : isDone
                                ? 'border-[#CBE3D5] bg-[#ECF7F1] text-[#0C6842]'
                                : 'border-[#E5EAE7] bg-white text-[#6C7B74]'
                          }`}
                        >
                          {isDone && (
                            <CheckCircle2 className="h-3 w-3 shrink-0" strokeWidth={2.2} aria-hidden="true" />
                          )}
                          {isCurrent && isProjectClosed(stage) && (
                            <Lock className="h-3 w-3 shrink-0" strokeWidth={2.2} aria-hidden="true" />
                          )}
                          <span>{PROJECT_STATUS_LABELS[stage]}</span>
                        </span>
                        {idx < PROJECT_STATUS_ORDER.length - 1 && (
                          <ChevronRight
                            className="h-3.5 w-3.5 shrink-0 text-[#BAC6C0]"
                            strokeWidth={2}
                            aria-hidden="true"
                          />
                        )}
                      </li>
                    );
                  })}
                </ol>

                {/* Latest transition audit note (demo state) */}
                {selectedProject.lastTransitionAction &&
                  selectedProject.lastTransitionAt && (
                    <div className="mt-2.5 rounded-lg border border-[#E5EAE7] bg-white px-3 py-2 text-[11.5px] leading-relaxed text-[#52615A]">
                      <span className="font-semibold text-[#141F1A]">
                        {PROJECT_TRANSITION_ACTION_LABELS[selectedProject.lastTransitionAction]}
                      </span>{' '}
                      by{' '}
                      <span className="font-medium text-[#37463F]">
                        {selectedProject.lastTransitionBy ?? 'Demo User'}
                      </span>{' '}
                      on{' '}
                      <span className="font-mono tabular-nums">
                        {formatDate(selectedProject.lastTransitionAt)}
                      </span>
                      {selectedProject.lastTransitionReason && (
                        <p className="mt-1 text-[#37463F]">
                          <strong className="font-medium text-[#52615A]">Reason:</strong>{' '}
                          {selectedProject.lastTransitionReason}
                        </p>
                      )}
                    </div>
                  )}

                {/* Valid next-step lifecycle buttons (Admin / PM only) */}
                {canManageLifecycle && availableTransitions.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#E6ECE9] pt-3">
                    {availableTransitions.map((option) => {
                      const isPrimary =
                        option.kind === 'forward' || option.kind === 'close';
                      const isBackward = option.kind === 'backward';
                      const isReopen = option.kind === 'reopen';
                      return (
                        <button
                          key={`${option.kind}-${option.targetStatus}`}
                          type="button"
                          onClick={() => setActiveTransition(option)}
                          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[12.5px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#118253] ${
                            isPrimary
                              ? 'bg-[#118253] text-white hover:bg-[#0C6842]'
                              : isBackward
                                ? 'border border-[#E6C98F] bg-[#FFFBEB] text-[#92400E] hover:bg-[#FEF3C7]'
                                : isReopen
                                  ? 'border border-[#118253]/40 bg-[#ECF7F1] text-[#0C6842] hover:border-[#118253] hover:bg-[#DCF2E5]'
                                  : 'border border-[#DCE4DF] bg-white text-[#37463F] hover:bg-[#F3F6F4]'
                          }`}
                        >
                          {isBackward && (
                            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
                          )}
                          {isReopen && (
                            <RotateCcw className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
                          )}
                          <span>{option.label}</span>
                          {isPrimary && (
                            <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {!canManageLifecycle && (
                  <p className="mt-2.5 flex items-center gap-1.5 border-t border-[#E6ECE9] pt-2.5 text-[11.5px] text-[#65756E]">
                    <Lock className="h-3.5 w-3.5 shrink-0 text-[#788780]" strokeWidth={2} aria-hidden="true" />
                    <span>Lifecycle transitions and reopening require Admin or Project Manager role.</span>
                  </p>
                )}
              </section>

              {/* A. Project Overview */}
              <section>
                <h3 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#52615A]">
                  Project Overview
                </h3>
                <p className="mt-2 text-[13.5px] leading-relaxed text-[#37463F]">
                  {selectedProject.description ??
                    'No summary description provided for this project yet.'}
                </p>

                <dl className="mt-3.5 grid grid-cols-2 gap-3 rounded-xl border border-[#ECEFED] bg-[#FAFBFB] p-3.5 text-[12.5px]">
                  <div>
                    <dt className="text-[#6C7B74]">Framework</dt>
                    <dd className="mt-0.5 font-semibold text-[#141F1A]">
                      {selectedProject.framework}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#6C7B74]">Owner</dt>
                    <dd className="mt-0.5 font-semibold text-[#141F1A]">
                      {selectedProject.owner}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#6C7B74]">Start Date</dt>
                    <dd className="mt-0.5 font-mono font-medium text-[#141F1A] tabular-nums">
                      {formatDate(selectedProject.startDate)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#6C7B74]">
                      {isSelectedProjectClosed &&
                      selectedProject.completedDate
                        ? 'Closed Date'
                        : 'Target Date'}
                    </dt>
                    <dd className="mt-0.5 font-mono font-medium text-[#141F1A] tabular-nums">
                      {isSelectedProjectClosed &&
                      selectedProject.completedDate
                        ? formatDate(selectedProject.completedDate)
                        : formatDate(selectedProject.targetDate)}
                    </dd>
                  </div>
                </dl>

                <div className="mt-3.5">
                  <div className="flex items-center justify-between text-[12.5px]">
                    <span className="font-medium text-[#52615A]">
                      Completion Progress
                    </span>
                    <span className="font-mono font-semibold text-[#118253] tabular-nums">
                      {selectedProject.progress}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#EDF2EF]">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        isSelectedProjectClosed
                          ? 'bg-[#6C7B74]'
                          : 'bg-[#1CA063]'
                      }`}
                      style={{ width: `${selectedProject.progress}%` }}
                    />
                  </div>
                </div>
              </section>

              {/* B. Project Summary (Live scoped counts) */}
              <section>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#52615A]">
                    Program Summary
                  </h3>
                  <span className="rounded-md bg-[#ECF7F1] px-2 py-0.5 text-[10.5px] font-medium text-[#0C6842]">
                    Live scoped counts
                  </span>
                </div>
                <p className="mt-1 text-[11.5px] text-[#6C7B74]">
                  Totals are calculated dynamically from records currently visible in your role scope.
                </p>

                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {[
                    {
                      label: 'Objectives',
                      value: selectedProjectLiveSummary.objectives,
                    },
                    {
                      label: 'Risks',
                      value: selectedProjectLiveSummary.risks,
                    },
                    {
                      label: 'Controls',
                      value: selectedProjectLiveSummary.controls,
                    },
                    {
                      label: 'Control Tests',
                      value: selectedProjectLiveSummary.controlTests,
                    },
                    {
                      label: 'Evidence',
                      value: selectedProjectLiveSummary.evidence,
                    },
                    {
                      label: 'Open Issues',
                      value: selectedProjectLiveSummary.openIssues,
                    },
                  ].map((stat) => (
                    <div
                      key={stat.label}
                      className="rounded-xl border border-[#ECEFED] bg-[#FAFBFB] px-3 py-2.5"
                    >
                      <p className="text-[11px] font-medium text-[#6C7B74]">
                        {stat.label}
                      </p>
                      <p className="mt-0.5 font-mono text-[17px] font-bold text-[#141F1A] tabular-nums">
                        {stat.value}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Structured Objectives Management */}
                <div className="mt-3.5 rounded-xl border border-[#ECEFED] bg-white p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Target className="h-4 w-4 text-[#118253]" strokeWidth={2} />
                      <h4 className="text-[12.5px] font-semibold text-[#141F1A]">
                        Objectives ({selectedProjectLiveSummary.objectives})
                      </h4>
                    </div>
                    {canEditObjectives && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingObjective(null);
                          setIsObjectiveModalOpen(true);
                        }}
                        className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#118253]/35 bg-[#ECF7F1] px-2.5 text-[11.5px] font-semibold text-[#0C6842] transition-colors hover:border-[#118253] hover:bg-[#DCF2E5]"
                      >
                        <Plus className="h-3 w-3" strokeWidth={2.4} />
                        Add Objective
                      </button>
                    )}
                  </div>

                  {selectedProjectObjectives.length > 0 ? (
                    <div className="mt-3 space-y-2.5">
                      {selectedProjectObjectives.map((obj) => (
                        <article
                          key={obj.id}
                          className="rounded-xl border border-[#E5EAE7] bg-[#FAFBFB] p-3"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono text-[10.5px] font-semibold text-[#118253] tabular-nums">
                                  {obj.id}
                                </span>
                                <StatusBadge
                                  label={obj.status}
                                  tone={OBJECTIVE_STATUS_TONE[obj.status]}
                                />
                              </div>
                              <p className="mt-1 text-[13px] font-semibold leading-snug text-[#141F1A]">
                                {obj.title}
                              </p>
                              {obj.description && (
                                <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#52615A]">
                                  {obj.description}
                                </p>
                              )}
                            </div>
                            {(canEditObjectives || canDeleteObjectives) && (
                              <div className="flex shrink-0 items-center gap-1.5">
                                {canEditObjectives && (
                                  <button
                                    type="button"
                                    aria-label={`Edit objective ${obj.id}`}
                                    onClick={() => {
                                      setEditingObjective(obj);
                                      setIsObjectiveModalOpen(true);
                                    }}
                                    className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-[#DCE4DF] bg-white px-2 text-[11px] font-medium text-[#35463E] transition-colors hover:border-[#118253]/45 hover:bg-[#ECF7F1] hover:text-[#118253]"
                                  >
                                    <Pencil className="h-3 w-3" strokeWidth={2} />
                                    Edit
                                  </button>
                                )}
                                {canDeleteObjectives && (
                                  <button
                                    type="button"
                                    aria-label={`Delete objective ${obj.id}`}
                                    onClick={() => setDeletingObjective(obj)}
                                    className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-[#F0D1CE] bg-white px-2 text-[11px] font-medium text-[#B42318] transition-colors hover:border-[#B42318]/50 hover:bg-[#FEF3F2]"
                                  >
                                    <Trash2 className="h-3 w-3" strokeWidth={2} />
                                    Delete
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6C7B74]">
                            <span>
                              Owner:{' '}
                              <strong className="font-medium text-[#141F1A]">
                                {obj.owner}
                              </strong>
                            </span>
                            <span className="font-mono tabular-nums">
                              Due {formatDate(obj.targetDate)}
                            </span>
                          </div>

                          <div className="mt-2">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="text-[#6C7B74]">Progress</span>
                              <span className="font-mono font-semibold text-[#141F1A] tabular-nums">
                                {obj.progress}%
                              </span>
                            </div>
                            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#E6ECE9]">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${OBJECTIVE_BAR_COLOR[obj.status]}`}
                                style={{ width: `${Math.max(0, Math.min(100, obj.progress))}%` }}
                              />
                            </div>
                          </div>

                          {canEditObjectives && onUpdateObjectiveProgress && (
                            <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-[#E8EEEA] pt-2">
                              <select
                                aria-label={`Update status for ${obj.id}`}
                                value={obj.status}
                                onChange={(e) => {
                                  const nextStatus = e.target.value as ObjectiveStatus;
                                  const nextProgress =
                                    nextStatus === 'Completed'
                                      ? 100
                                      : nextStatus === 'Not Started'
                                        ? 0
                                        : obj.progress === 100
                                          ? 85
                                          : obj.progress;
                                  onUpdateObjectiveProgress(
                                    obj.id,
                                    nextStatus,
                                    nextProgress,
                                  );
                                }}
                                className="h-7 rounded-lg border border-[#DCE4DF] bg-white px-2 text-[11px] font-medium text-[#141F1A] focus:border-[#118253] focus:outline-none"
                              >
                                {OBJECTIVE_STATUS_OPTIONS.map((opt) => (
                                  <option key={opt} value={opt}>
                                    {opt}
                                  </option>
                                ))}
                              </select>
                              <label className="flex flex-1 items-center gap-2 text-[11px] text-[#52615A]">
                                <span className="sr-only">Update progress for {obj.id}</span>
                                <input
                                  type="range"
                                  min={0}
                                  max={100}
                                  step={5}
                                  value={obj.progress}
                                  onChange={(e) => {
                                    const nextPct = Number(e.target.value);
                                    const nextStatus: ObjectiveStatus =
                                      nextPct === 100
                                        ? 'Completed'
                                        : nextPct === 0
                                          ? 'Not Started'
                                          : obj.status === 'Completed' || obj.status === 'Not Started'
                                            ? 'In Progress'
                                            : obj.status;
                                    onUpdateObjectiveProgress(
                                      obj.id,
                                      nextStatus,
                                      nextPct,
                                    );
                                  }}
                                  className="h-1.5 min-w-[80px] flex-1 accent-[#118253]"
                                />
                              </label>
                            </div>
                          )}
                        </article>
                      ))}
                    </div>
                  ) : !hasSelectedProjectStructuredObjectives &&
                    selectedProject.objectives &&
                    selectedProject.objectives.length > 0 ? (
                    <div className="mt-2 space-y-1.5">
                      <p className="text-[11px] text-[#6C7B74]">
                        Legacy summary bullets (add a structured objective to track owner, status, and progress).
                      </p>
                      <ul className="space-y-1.5 text-[12.5px] text-[#37463F]">
                        {selectedProject.objectives.map((obj, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <span
                              className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#118253]"
                              aria-hidden="true"
                            />
                            <span>{obj}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <p className="mt-2 rounded-lg border border-dashed border-[#D7E0DB] bg-[#FAFBFB] px-3 py-2.5 text-[12px] text-[#6C7B74]">
                      No objectives defined yet for this project.
                    </p>
                  )}
                </div>
              </section>

              {/* C. Project Workflow Navigation */}
              <section>
                <h3 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#52615A]">
                  Workflow Navigation
                </h3>
                <p className="mt-1 text-[11.5px] text-[#6C7B74]">
                  Jump to related workspace modules permitted for your role.
                </p>

                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  {WORKFLOW_STEPS.map((step, idx) => {
                    const canOpen =
                      step.targetView && allowedViewIds.has(step.targetView);
                    const isCurrent = step.id === 'project';
                    return (
                      <div key={step.id} className="inline-flex items-center gap-1.5">
                        {canOpen ? (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedProjectId(null);
                              onNavigate(step.targetView!);
                            }}
                            title={`Open ${step.label} module`}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#CBE3D5] bg-[#ECF7F1] px-2.5 py-1.5 text-[12px] font-semibold text-[#0C6842] transition-colors hover:border-[#118253] hover:bg-[#DCF2E5] focus-visible:outline-2 focus-visible:outline-[#118253]"
                          >
                            <span>{step.label}</span>
                            <ArrowRight className="h-3 w-3 shrink-0" strokeWidth={2.2} />
                          </button>
                        ) : (
                          <span
                            title={
                              isCurrent
                                ? 'Current project view'
                                : step.targetView
                                  ? 'Not available in your current role'
                                  : step.note
                            }
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[12px] font-medium ${
                              isCurrent
                                ? 'border-[#118253] bg-[#118253] text-white'
                                : 'border-[#E5EAE7] bg-[#F4F6F5] text-[#6C7B74]'
                            }`}
                          >
                            {!isCurrent && step.targetView && (
                              <Lock className="h-3 w-3 shrink-0" strokeWidth={2} aria-hidden="true" />
                            )}
                            <span>{step.label}</span>
                          </span>
                        )}
                        {idx < WORKFLOW_STEPS.length - 1 && (
                          <ChevronRight
                            className="h-3.5 w-3.5 shrink-0 text-[#BAC6C0]"
                            strokeWidth={2}
                            aria-hidden="true"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
              </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[#E5EAE7] bg-[#FAFBFB] px-5 py-3.5 sm:px-6">
              {canEditSelectedProject ? (
                <>
                  <span className="text-[12px] text-[#65756E]">
                    Demo edit updates session state only.
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedProjectId(null)}
                      className="rounded-xl px-3.5 py-2 text-[13px] font-medium text-[#52615A] transition-colors hover:bg-[#EDF2EF] hover:text-[#141F1A] focus-visible:outline-2 focus-visible:outline-[#118253]"
                    >
                      Close
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onEditProject(selectedProject);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#118253] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#0C6842] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#118253]"
                    >
                      <Pencil className="h-3.5 w-3.5" strokeWidth={2.2} />
                      Edit Project
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="inline-flex items-center gap-2 text-[12px] font-medium text-[#52615A]">
                    <Lock className="h-3.5 w-3.5 text-[#788780]" strokeWidth={2} aria-hidden="true" />
                    <span>
                      {isSelectedProjectClosed
                        ? 'Closed project — editing disabled (read-only)'
                        : 'Read-only access in this role'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedProjectId(null)}
                    className="rounded-xl border border-[#DFE6E2] bg-white px-4 py-2 text-[13px] font-medium text-[#141F1A] transition-colors hover:bg-[#F3F6F4] focus-visible:outline-2 focus-visible:outline-[#118253]"
                  >
                    Close
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
      {selectedProject && onSaveObjective && canEditObjectives && (
        <ObjectiveFormModal
          isOpen={isObjectiveModalOpen}
          projectId={selectedProject.id}
          initialObjective={editingObjective}
          ownerOptions={ownerOptions}
          onClose={() => {
            setIsObjectiveModalOpen(false);
            setEditingObjective(null);
          }}
          onSave={onSaveObjective}
        />
      )}
      {selectedProject &&
        deletingObjective &&
        deletingObjectiveDeps &&
        canDeleteObjectives && (
          <ConfirmDialog
            isOpen={Boolean(deletingObjective)}
            title="Delete Objective"
            description={
              deletingObjectiveDeps.canDelete
                ? `Remove "${deletingObjective.title}" (${deletingObjective.id}) from ${selectedProject.name}? Deletion removes this objective from normal project views.`
                : `Cannot delete "${deletingObjective.title}" (${deletingObjective.id}) from ${selectedProject.name}. Move or delete all linked risks and controls before deleting this objective.`
            }
            confirmLabel="Delete Objective"
            destructive
            confirmDisabled={!deletingObjectiveDeps.canDelete}
            zIndexClass="z-[60]"
            onCancel={() => setDeletingObjective(null)}
            onConfirm={() => {
              if (!deletingObjectiveDeps.canDelete || !onDeleteObjective) return;
              const result = onDeleteObjective(deletingObjective.id);
              if (result && !result.ok) return;
              setDeletingObjective(null);
            }}
          >
            {deletingObjectiveDeps.canDelete ? (
              <p className="mt-3 rounded-xl border border-[#DCE4DF] bg-[#FAFBFB] px-3 py-2.5 text-[12px] leading-relaxed text-[#52615A]">
                No linked risks or controls depend on this objective. In this demo
                prototype, deletion marks it as soft-deleted in session state so it
                is hidden from normal project views.
              </p>
            ) : (
              <div
                role="alert"
                className="mt-3 rounded-xl border border-[#F0C8C5] bg-[#FEF3F2] px-3 py-2.5 text-[12px] leading-relaxed text-[#7A271A]"
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#B42318]"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 space-y-1.5">
                    <p className="font-semibold text-[#911C13]">
                      Deletion blocked by linked records
                    </p>
                    <p>
                      An objective with risks or controls cannot be deleted until
                      they are moved or deleted. No linked records will be changed.
                    </p>
                    {deletingObjectiveDeps.linkedRisks.length > 0 && (
                      <p>
                        <strong className="font-semibold">
                          Linked Risks ({deletingObjectiveDeps.linkedRisks.length}):
                        </strong>{' '}
                        <span className="font-mono text-[11.5px]">
                          {deletingObjectiveDeps.linkedRisks
                            .map((r) => r.id)
                            .join(', ')}
                        </span>
                      </p>
                    )}
                    {deletingObjectiveDeps.linkedControls.length > 0 && (
                      <p>
                        <strong className="font-semibold">
                          Linked Controls (
                          {deletingObjectiveDeps.linkedControls.length}):
                        </strong>{' '}
                        <span className="font-mono text-[11.5px]">
                          {deletingObjectiveDeps.linkedControls
                            .map((c) => c.code)
                            .join(', ')}
                        </span>
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </ConfirmDialog>
        )}
      {selectedProject && activeTransition && canManageLifecycle && onTransitionProject && (
        <ProjectTransitionModal
          project={selectedProject}
          transition={activeTransition}
          closureBlockers={selectedProjectClosureBlockers}
          canOpenControlTesting={allowedViewIds.has('control-testing')}
          onCancel={() => setActiveTransition(null)}
          onOpenControlTesting={() => {
            setActiveTransition(null);
            setSelectedProjectId(null);
            onNavigate('control-testing');
          }}
          onConfirm={(reason) =>
            onTransitionProject(selectedProject.id, activeTransition.targetStatus, {
              reason,
            })
          }
        />
      )}
    </div>
  );
}
