import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { IssueAccessMode } from '../config/roles';
import type {
  ControlItem,
  HistoryEntry,
  IssueActionItem,
  IssuePriority,
  IssueStatus,
  NavItemId,
  ProjectItem,
} from '../types/grc';
import { getRecordHistory } from '../data/historyData';
import { HistoryTimeline, RecordDetailTabs } from './HistoryTimeline';
import type { RecordDetailTabId } from './HistoryTimeline';
import {
  deriveOpenOrOverdueStatus,
  downloadIssuesCsv,
  isIssueDueOverdue,
} from '../utils/issues';
import { PROTOTYPE_TODAY_ISO, formatShortDate } from '../utils/risk';
import { resolveControlForRecord } from '../utils/testing';
import {
  CompactFilterToolbar,
  CompactStatCard,
  ToolbarSelect,
} from './ui/CompactFilterToolbar';
import type { ActiveFilterChip } from './ui/CompactFilterToolbar';
import {
  EmptyState,
  FormField,
  INPUT_CLASS,
  SELECT_CLASS,
  StatusBadge,
} from './ui/DesignSystem';
import type { BadgeTone } from './ui/DesignSystem';

interface IssuesActionsViewProps {
  issues: IssueActionItem[];
  projects: ProjectItem[];
  controls: ControlItem[];
  historyEntries?: HistoryEntry[];
  projectNameById: Map<string, string>;
  ownerOptions: string[];
  reviewedIssueIds: string[];
  issueAccess: IssueAccessMode;
  canExportRiskCsv: boolean;
  assignedIssueIds?: string[];
  scopeLabel?: string;
  currentActorName: string;
  nextSequenceNumber: number;
  allowedViewIds: Set<NavItemId>;
  isCreateModalOpen: boolean;
  onOpenCreateModal: () => void;
  onCloseCreateModal: () => void;
  onSaveIssue: (issue: IssueActionItem, mode: 'create' | 'edit') => void;
  onPublishIssue: (id: string) => void;
  onToggleIssueStatus: (id: string, resolutionNote?: string) => void;
  onToggleIssueReview: (id: string) => void;
  onNavigate: (view: NavItemId) => void;
  onNotify: (msg: string) => void;
}

type SortOption =
  | 'due-asc'
  | 'due-desc'
  | 'priority-desc'
  | 'id-desc'
  | 'status';

const PAGE_SIZE_OPTIONS = [5, 10, 20] as const;

const PRIORITY_TONE: Record<IssuePriority, BadgeTone> = {
  High: 'danger',
  Medium: 'warning',
  Low: 'success',
};

const STATUS_TONE: Record<IssueStatus, BadgeTone> = {
  Draft: 'neutral',
  Overdue: 'danger',
  Open: 'info',
  Resolved: 'success',
};

const PRIORITY_WEIGHT: Record<IssuePriority, number> = {
  High: 3,
  Medium: 2,
  Low: 1,
};

const STATUS_WEIGHT: Record<IssueStatus, number> = {
  Overdue: 4,
  Open: 3,
  Draft: 2,
  Resolved: 1,
};

const SORT_LABELS: Record<SortOption, string> = {
  'due-asc': 'Due Date ↑',
  'due-desc': 'Due Date ↓',
  'priority-desc': 'Priority High',
  'id-desc': 'Newest ID',
  status: 'Status Urgency',
};

/* ------------------------- Issue Create / Edit Modal ------------------------- */
interface IssueFormModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  initialIssue: IssueActionItem | null;
  projects: ProjectItem[];
  controls: ControlItem[];
  ownerOptions: string[];
  nextSequenceNumber: number;
  onClose: () => void;
  onSave: (issue: IssueActionItem, mode: 'create' | 'edit') => void;
}

function IssueFormModal({
  isOpen,
  mode,
  initialIssue,
  projects,
  controls,
  ownerOptions,
  nextSequenceNumber,
  onClose,
  onSave,
}: IssueFormModalProps) {
  const isEdit = mode === 'edit' && Boolean(initialIssue);

  const [title, setTitle] = useState('');
  const [projectId, setProjectId] = useState('');
  const [controlId, setControlId] = useState('');
  const [owner, setOwner] = useState('');
  const [priority, setPriority] = useState<IssuePriority>('Medium');
  const [dueDate, setDueDate] = useState('2027-01-31');
  const [source, setSource] = useState('');
  const [observation, setObservation] = useState('');
  const [errors, setErrors] = useState<{
    title?: string;
    projectId?: string;
    owner?: string;
    dueDate?: string;
  }>({});

  useEffect(() => {
    if (!isOpen) return;
    if (isEdit && initialIssue) {
      setTitle(initialIssue.title);
      setProjectId(initialIssue.projectId);
      setControlId(initialIssue.controlId ?? '');
      setOwner(initialIssue.owner);
      setPriority(initialIssue.priority);
      setDueDate(initialIssue.dueDate);
      setSource(initialIssue.source);
      setObservation(initialIssue.observation ?? '');
    } else {
      setTitle('');
      setProjectId(projects[0]?.id ?? '');
      setControlId(controls[0]?.id ?? '');
      setOwner(ownerOptions[0] ?? 'Elena Vance');
      setPriority('Medium');
      setDueDate('2027-01-31');
      setSource('Internal Review · Issues & Actions');
      setObservation('');
    }
    setErrors({});
  }, [controls, initialIssue, isEdit, isOpen, ownerOptions, projects]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  const scopedControlsForProject = useMemo(() => {
    if (!projectId) return controls;
    const matching = controls.filter((c) => c.projectIds.includes(projectId));
    return matching.length > 0 ? matching : controls;
  }, [controls, projectId]);

  const mergedOwnerOptions = useMemo(() => {
    const set = new Set(ownerOptions);
    if (owner) set.add(owner);
    return Array.from(set);
  }, [owner, ownerOptions]);

  if (!isOpen) return null;

  const saveWithTarget = (target: 'draft' | 'publish') => {
    const nextErrors: typeof errors = {};
    if (title.trim().length < 5) {
      nextErrors.title = 'Enter a concise action item title (at least 5 characters).';
    }
    if (!projectId || !projects.some((p) => p.id === projectId)) {
      nextErrors.projectId = 'Select an accessible project.';
    }
    if (!owner.trim()) {
      nextErrors.owner = 'Assign an owner.';
    }
    if (!dueDate.trim()) {
      nextErrors.dueDate = 'Target due date is required.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const linkedControl = controls.find((c) => c.id === controlId);
    const derivedStatus: IssueStatus =
      target === 'draft'
        ? 'Draft'
        : isEdit && initialIssue?.status === 'Resolved'
          ? 'Resolved'
          : deriveOpenOrOverdueStatus(dueDate.trim());

    const saved: IssueActionItem =
      isEdit && initialIssue
        ? {
            ...initialIssue,
            title: title.trim(),
            projectId,
            controlId: linkedControl?.id,
            controlCode: linkedControl?.code,
            owner: owner.trim(),
            priority,
            dueDate: dueDate.trim(),
            status: derivedStatus,
            source:
              source.trim() ||
              (linkedControl
                ? `${linkedControl.code} · Remediation Action`
                : `${projectId} · Action Item`),
            observation: observation.trim() || undefined,
            updatedAt: PROTOTYPE_TODAY_ISO,
          }
        : {
            id: `ISS-${nextSequenceNumber}`,
            title: title.trim(),
            projectId,
            controlId: linkedControl?.id,
            controlCode: linkedControl?.code,
            owner: owner.trim(),
            priority,
            status: derivedStatus,
            dueDate: dueDate.trim(),
            source:
              source.trim() ||
              (linkedControl
                ? `${linkedControl.code} · Remediation Action`
                : `${projectId} · Action Item`),
            observation: observation.trim() || undefined,
            createdAt: PROTOTYPE_TODAY_ISO,
            updatedAt: PROTOTYPE_TODAY_ISO,
          };

    onSave(saved, isEdit ? 'edit' : 'create');
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    saveWithTarget(
      isEdit && initialIssue?.status === 'Draft' ? 'draft' : 'publish',
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="issue-form-modal-title"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close issue modal backdrop"
        className="animate-backdrop-enter fixed inset-0 bg-[#141F1A]/35 backdrop-blur-[1px]"
      />
      <form
        noValidate
        onSubmit={handleSubmit}
        className="animate-modal-enter relative z-10 flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E5EAE7] bg-white shadow-xl"
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#E5EAE7] px-5 py-4 sm:px-6">
          <div>
            <h2
              id="issue-form-modal-title"
              className="text-[18px] font-semibold tracking-[-0.015em] text-[#141F1A]"
            >
              {isEdit ? `Edit ${initialIssue?.id}` : 'Create Issue / Action'}
            </h2>
            <p className="mt-0.5 text-[12.5px] text-[#65756E]">
              Updates session state only. Overdue status derives automatically from due date.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#52615A] transition-colors hover:bg-[#F3F6F4] hover:text-[#141F1A]"
          >
            <X className="h-5 w-5" strokeWidth={1.85} />
          </button>
        </div>

        <div className="subtle-scroll flex-1 space-y-3.5 overflow-y-auto px-5 py-4 sm:px-6">
          <FormField id="issue-title-input" label="Action item title" error={errors.title}>
            <input
              id="issue-title-input"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (errors.title) setErrors((p) => ({ ...p, title: undefined }));
              }}
              placeholder="e.g. Remediate quarterly access review exception"
              className={INPUT_CLASS}
            />
          </FormField>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <FormField id="issue-project" label="Project" error={errors.projectId}>
              <select
                id="issue-project"
                value={projectId}
                onChange={(e) => {
                  setProjectId(e.target.value);
                  if (errors.projectId) setErrors((p) => ({ ...p, projectId: undefined }));
                }}
                className={SELECT_CLASS}
              >
                {projects.length === 0 ? (
                  <option value="">No projects in scope</option>
                ) : (
                  projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.id} · {p.name}
                    </option>
                  ))
                )}
              </select>
            </FormField>

            <FormField id="issue-control" label="Linked control (optional)">
              <select
                id="issue-control"
                value={controlId}
                onChange={(e) => setControlId(e.target.value)}
                className={`${SELECT_CLASS} font-mono text-[12.5px]`}
              >
                <option value="">None linked</option>
                {scopedControlsForProject.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            <FormField id="issue-owner" label="Owner" error={errors.owner}>
              <select
                id="issue-owner"
                value={owner}
                onChange={(e) => {
                  setOwner(e.target.value);
                  if (errors.owner) setErrors((p) => ({ ...p, owner: undefined }));
                }}
                className={SELECT_CLASS}
              >
                {mergedOwnerOptions.map((person) => (
                  <option key={person} value={person}>
                    {person}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField id="issue-priority" label="Priority">
              <select
                id="issue-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as IssuePriority)}
                className={SELECT_CLASS}
              >
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </FormField>

            <FormField id="issue-due-date" label="Due date" error={errors.dueDate}>
              <input
                id="issue-due-date"
                type="date"
                value={dueDate}
                onChange={(e) => {
                  setDueDate(e.target.value);
                  if (errors.dueDate) setErrors((p) => ({ ...p, dueDate: undefined }));
                }}
                className={`${INPUT_CLASS} font-mono`}
              />
            </FormField>
          </div>

          {dueDate && isIssueDueOverdue(dueDate) && initialIssue?.status !== 'Resolved' && (
            <p className="rounded-xl border border-[#FACAC6] bg-[#FEECEB] px-3 py-2 text-[12px] font-medium text-[#B42318]">
              Due date is earlier than the prototype reference date ({PROTOTYPE_TODAY_ISO}). This item will be tracked as Overdue.
            </p>
          )}

          <FormField id="issue-source" label="Source reference">
            <input
              id="issue-source"
              type="text"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder="e.g. TST-501 · Control Testing"
              className={INPUT_CLASS}
            />
          </FormField>

          <FormField id="issue-observation" label="Observation / remediation notes">
            <textarea
              id="issue-observation"
              rows={3}
              value={observation}
              onChange={(e) => setObservation(e.target.value)}
              placeholder="Document finding context, exception details, or planned action steps..."
              className="w-full rounded-xl border border-[#DFE6E2] bg-[#FAFBFB] px-3.5 py-2.5 text-[13.5px] text-[#141F1A] placeholder-[#65756E] transition-colors focus:border-[#118253] focus:bg-white focus:outline-none"
            />
          </FormField>
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-[#E5EAE7] bg-[#FAFBFB] px-5 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2 text-[13.5px] font-medium text-[#52615A] transition-colors hover:bg-[#EDF2EF] hover:text-[#141F1A]"
          >
            Cancel
          </button>
          {(!isEdit || initialIssue?.status === 'Draft') && (
            <button
              type="button"
              disabled={projects.length === 0}
              onClick={() => saveWithTarget('draft')}
              className="rounded-xl border border-[#DCE4DF] bg-white px-4 py-2 text-[13.5px] font-semibold text-[#2A3831] transition-colors hover:border-[#118253]/45 hover:bg-[#ECF7F1] hover:text-[#0C6842] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isEdit ? 'Save Draft' : 'Save as Draft'}
            </button>
          )}
          <button
            type="button"
            disabled={projects.length === 0}
            onClick={() => saveWithTarget('publish')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#118253] px-5 py-2 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#0C6842] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {!isEdit || initialIssue?.status === 'Draft' ? (
              <>
                <Send className="h-3.5 w-3.5" strokeWidth={2.2} />
                <span>Publish Issue</span>
              </>
            ) : (
              'Save Changes'
            )}
          </button>
        </div>
      </form>
    </div>
  );
}

/* ------------------------- Main Issues & Actions View ------------------------- */
export function IssuesActionsView({
  issues,
  projects,
  controls,
  projectNameById,
  ownerOptions,
  reviewedIssueIds,
  issueAccess,
  canExportRiskCsv,
  assignedIssueIds = [],
  historyEntries = [],
  scopeLabel,
  currentActorName,
  nextSequenceNumber,
  allowedViewIds,
  isCreateModalOpen,
  onOpenCreateModal,
  onCloseCreateModal,
  onSaveIssue,
  onPublishIssue,
  onToggleIssueStatus,
  onToggleIssueReview,
  onNavigate,
  onNotify,
}: IssuesActionsViewProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | IssueStatus>('All');
  const [priorityFilter, setPriorityFilter] = useState<'All' | IssuePriority>('All');
  const [projectFilter, setProjectFilter] = useState<string>('All');
  const [ownerFilter, setOwnerFilter] = useState<string>('All');
  const [sortBy, setSortBy] = useState<SortOption>('due-asc');
  const [pageSize, setPageSize] = useState<number>(5);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<RecordDetailTabId>('details');
  const [editingIssue, setEditingIssue] = useState<IssueActionItem | null>(null);
  const [resolutionNoteDraft, setResolutionNoteDraft] = useState('');

  const reviewedSet = useMemo(() => new Set(reviewedIssueIds), [reviewedIssueIds]);
  const assignedSet = useMemo(() => new Set(assignedIssueIds), [assignedIssueIds]);

  const canManage = issueAccess === 'manage';
  const isAuditor = issueAccess === 'review';

  const canResolveItem = () => issueAccess === 'manage';

  const selectedIssue = useMemo(
    () => issues.find((item) => item.id === selectedIssueId) ?? null,
    [issues, selectedIssueId],
  );

  const selectedIssueHistory = useMemo(
    () =>
      selectedIssue
        ? getRecordHistory(historyEntries, 'issue', selectedIssue.id)
        : [],
    [historyEntries, selectedIssue],
  );

  useEffect(() => {
    setDetailTab('details');
  }, [selectedIssueId]);

  useEffect(() => {
    if (selectedIssueId && !issues.some((i) => i.id === selectedIssueId)) {
      setSelectedIssueId(null);
    }
  }, [issues, selectedIssueId]);

  useEffect(() => {
    if (selectedIssue) {
      setResolutionNoteDraft(selectedIssue.resolutionNote ?? '');
    }
  }, [selectedIssue]);

  useEffect(() => {
    if (!selectedIssue) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedIssueId(null);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [selectedIssue]);

  const filterOwnerOptions = useMemo(() => {
    const merged = new Set<string>(ownerOptions);
    issues.forEach((i) => merged.add(i.owner));
    return Array.from(merged).sort((a, b) => a.localeCompare(b));
  }, [issues, ownerOptions]);

  const kpiStats = useMemo(() => {
    const draft = issues.filter((i) => i.status === 'Draft').length;
    const open = issues.filter((i) => i.status === 'Open').length;
    const overdue = issues.filter((i) => i.status === 'Overdue').length;
    const resolved = issues.filter((i) => i.status === 'Resolved').length;
    const highOpen = issues.filter(
      (i) => i.status !== 'Resolved' && i.status !== 'Draft' && i.priority === 'High',
    ).length;
    const reviewedCount = issues.filter(
      (i) => reviewedSet.has(i.id) || Boolean(i.reviewedBy),
    ).length;
    return {
      total: issues.length,
      draft,
      open,
      overdue,
      resolved,
      highOpen,
      reviewedCount,
    };
  }, [issues, reviewedSet]);

  const activeSecondaryChips = useMemo<ActiveFilterChip[]>(() => {
    const items: ActiveFilterChip[] = [];
    if (projectFilter !== 'All') {
      items.push({
        key: 'project',
        label: `Project: ${projectFilter}`,
        onClear: () => setProjectFilter('All'),
      });
    }
    if (ownerFilter !== 'All') {
      items.push({
        key: 'owner',
        label: `Owner: ${ownerFilter}`,
        onClear: () => setOwnerFilter('All'),
      });
    }
    if (sortBy !== 'due-asc') {
      items.push({
        key: 'sort',
        label: `Sort: ${SORT_LABELS[sortBy]}`,
        onClear: () => setSortBy('due-asc'),
      });
    }
    return items;
  }, [ownerFilter, projectFilter, sortBy]);

  const mobileActiveFilterCount =
    activeSecondaryChips.length +
    (statusFilter !== 'All' ? 1 : 0) +
    (priorityFilter !== 'All' ? 1 : 0);

  const hasActiveFilters =
    query.trim().length > 0 ||
    statusFilter !== 'All' ||
    priorityFilter !== 'All' ||
    activeSecondaryChips.length > 0;

  const clearSecondaryFilters = () => {
    setProjectFilter('All');
    setOwnerFilter('All');
    setSortBy('due-asc');
  };

  const resetAllFilters = () => {
    setQuery('');
    setStatusFilter('All');
    setPriorityFilter('All');
    setProjectFilter('All');
    setOwnerFilter('All');
    setSortBy('due-asc');
  };

  const filteredIssues = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = issues.filter((item) => {
      if (statusFilter !== 'All' && item.status !== statusFilter) return false;
      if (priorityFilter !== 'All' && item.priority !== priorityFilter) return false;
      if (projectFilter !== 'All' && item.projectId !== projectFilter) return false;
      if (ownerFilter !== 'All' && item.owner !== ownerFilter) return false;
      if (!q) return true;

      const projectName = (projectNameById.get(item.projectId) ?? '').toLowerCase();
      return (
        item.id.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.source.toLowerCase().includes(q) ||
        item.owner.toLowerCase().includes(q) ||
        item.projectId.toLowerCase().includes(q) ||
        projectName.includes(q) ||
        (item.controlCode ?? '').toLowerCase().includes(q) ||
        (item.observation ?? '').toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      switch (sortBy) {
        case 'due-asc':
          return a.dueDate.localeCompare(b.dueDate);
        case 'due-desc':
          return b.dueDate.localeCompare(a.dueDate);
        case 'priority-desc': {
          const diff = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
          return diff !== 0 ? diff : a.dueDate.localeCompare(b.dueDate);
        }
        case 'status': {
          const diff = STATUS_WEIGHT[b.status] - STATUS_WEIGHT[a.status];
          return diff !== 0 ? diff : a.dueDate.localeCompare(b.dueDate);
        }
        case 'id-desc':
        default:
          return b.id.localeCompare(a.id);
      }
    });
  }, [
    issues,
    ownerFilter,
    priorityFilter,
    projectFilter,
    projectNameById,
    query,
    sortBy,
    statusFilter,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredIssues.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  useEffect(() => {
    setCurrentPage(1);
  }, [
    query,
    statusFilter,
    priorityFilter,
    projectFilter,
    ownerFilter,
    sortBy,
    pageSize,
  ]);

  const paginatedIssues = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredIssues.slice(start, start + pageSize);
  }, [filteredIssues, pageSize, safePage]);

  const rangeStart = filteredIssues.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const rangeEnd = Math.min(safePage * pageSize, filteredIssues.length);
  const pageNumbers = useMemo(
    () => Array.from({ length: totalPages }, (_, idx) => idx + 1),
    [totalPages],
  );

  const handleExportCsv = () => {
    if (!canExportRiskCsv) {
      onNotify('CSV export is restricted in this role');
      return;
    }
    downloadIssuesCsv(filteredIssues, projectNameById, reviewedSet);
    onNotify(`Exported ${filteredIssues.length} scoped issues to CSV`);
  };

  const handleQuickFieldUpdate = (
    issue: IssueActionItem,
    patch: Partial<Pick<IssueActionItem, 'owner' | 'priority' | 'dueDate'>>,
  ) => {
    if (!canManage) return;
    const nextDue = patch.dueDate ?? issue.dueDate;
    const nextStatus: IssueStatus =
      issue.status === 'Draft'
        ? 'Draft'
        : issue.status === 'Resolved'
          ? 'Resolved'
          : deriveOpenOrOverdueStatus(nextDue);
    onSaveIssue(
      {
        ...issue,
        ...patch,
        status: nextStatus,
        updatedAt: PROTOTYPE_TODAY_ISO,
      },
      'edit',
    );
  };

  const handleRowKeyDown = (
    event: React.KeyboardEvent<HTMLTableRowElement>,
    issueId: string,
  ) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      setSelectedIssueId(issueId);
    }
  };

  const isModalOpen = isCreateModalOpen || Boolean(editingIssue);

  return (
    <div className="space-y-4">
      {/* Compact 4-Card KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <CompactStatCard
          label="Total Issues"
          value={kpiStats.total}
          sublabel={
            kpiStats.draft > 0
              ? `${kpiStats.draft} draft · ${scopeLabel ?? 'Visible scope'}`
              : scopeLabel ?? 'Visible scope'
          }
        />
        <CompactStatCard
          label="Open Actions"
          value={kpiStats.open}
          sublabel={`${kpiStats.highOpen} high priority active`}
        />
        <CompactStatCard
          label="Overdue"
          value={kpiStats.overdue}
          sublabel={`Past ${formatShortDate(PROTOTYPE_TODAY_ISO)}`}
        />
        <CompactStatCard
          label="Resolved"
          value={kpiStats.resolved}
          sublabel={`${kpiStats.reviewedCount} auditor reviewed`}
          accent="green"
        />
      </div>

      {/* Filter Toolbar */}
      <div className="space-y-2">
        <CompactFilterToolbar
          searchValue={query}
          onSearchChange={setQuery}
          searchPlaceholder="Search ID, title, source, control, or owner..."
          searchAriaLabel="Search issues and action items"
          primaryFilters={
            <>
              <ToolbarSelect
                inline
                ariaLabel="Filter by issue status"
                value={statusFilter}
                onChange={(v) => setStatusFilter(v as 'All' | IssueStatus)}
                options={[
                  { value: 'All', label: 'All Statuses' },
                  { value: 'Draft', label: 'Draft' },
                  { value: 'Overdue', label: 'Overdue' },
                  { value: 'Open', label: 'Open' },
                  { value: 'Resolved', label: 'Resolved' },
                ]}
              />
              <ToolbarSelect
                inline
                ariaLabel="Filter by priority"
                value={priorityFilter}
                onChange={(v) => setPriorityFilter(v as 'All' | IssuePriority)}
                options={[
                  { value: 'All', label: 'All Priorities' },
                  { value: 'High', label: 'High' },
                  { value: 'Medium', label: 'Medium' },
                  { value: 'Low', label: 'Low' },
                ]}
              />
            </>
          }
          mobilePrimaryFilters={
            <>
              <ToolbarSelect
                id="iss-mobile-status"
                label="Status"
                value={statusFilter}
                onChange={(v) => setStatusFilter(v as 'All' | IssueStatus)}
                options={[
                  { value: 'All', label: 'All Statuses' },
                  { value: 'Draft', label: 'Draft' },
                  { value: 'Overdue', label: 'Overdue' },
                  { value: 'Open', label: 'Open' },
                  { value: 'Resolved', label: 'Resolved' },
                ]}
              />
              <ToolbarSelect
                id="iss-mobile-priority"
                label="Priority"
                value={priorityFilter}
                onChange={(v) => setPriorityFilter(v as 'All' | IssuePriority)}
                options={[
                  { value: 'All', label: 'All Priorities' },
                  { value: 'High', label: 'High' },
                  { value: 'Medium', label: 'Medium' },
                  { value: 'Low', label: 'Low' },
                ]}
              />
            </>
          }
          secondaryFilters={
            <>
              <ToolbarSelect
                id="iss-filter-project"
                label="Project"
                value={projectFilter}
                onChange={setProjectFilter}
                options={[
                  { value: 'All', label: 'All Projects' },
                  ...projects.map((p) => ({
                    value: p.id,
                    label: `${p.id} · ${p.name}`,
                  })),
                ]}
              />
              <ToolbarSelect
                id="iss-filter-owner"
                label="Owner"
                value={ownerFilter}
                onChange={setOwnerFilter}
                options={[
                  { value: 'All', label: 'All Owners' },
                  ...filterOwnerOptions.map((o) => ({ value: o, label: o })),
                ]}
              />
              <ToolbarSelect
                id="iss-filter-sort"
                label="Sort By"
                value={sortBy}
                onChange={(v) => setSortBy(v as SortOption)}
                options={[
                  { value: 'due-asc', label: 'Due Date ↑' },
                  { value: 'due-desc', label: 'Due Date ↓' },
                  { value: 'priority-desc', label: 'Priority High' },
                  { value: 'status', label: 'Status Urgency' },
                  { value: 'id-desc', label: 'Newest ID' },
                ]}
              />
            </>
          }
          activeSecondaryChips={activeSecondaryChips}
          mobileActiveFilterCount={mobileActiveFilterCount}
          hasActiveFilters={hasActiveFilters}
          onClearSecondary={clearSecondaryFilters}
          onResetAll={resetAllFilters}
        />

        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[12px] text-[#6C7B74]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-[#141F1A] tabular-nums">
              {filteredIssues.length} of {issues.length} issues shown
            </span>
            {scopeLabel && (
              <>
                <span className="text-[#D2DAD5]" aria-hidden="true">·</span>
                <span>{scopeLabel}</span>
              </>
            )}
          </div>
          <div className="flex items-center gap-2">
            {issueAccess === 'read-only' && (
              <StatusBadge label="Read-only" tone="neutral" />
            )}
            {issueAccess === 'assigned-only' && (
              <StatusBadge label="Assigned scope" tone="indigo" />
            )}
            {canExportRiskCsv && filteredIssues.length > 0 && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#DFE6E2] bg-white px-2.5 text-[12px] font-medium text-[#2A3831] transition-colors hover:border-[#118253]/40 hover:bg-[#ECF7F1] hover:text-[#0C6842]"
              >
                <Download className="h-3.5 w-3.5" strokeWidth={2} />
                Export CSV
              </button>
            )}
            {canManage && (
              <button
                type="button"
                onClick={onOpenCreateModal}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#118253] px-3 text-[12px] font-semibold text-white transition-colors hover:bg-[#0C6842] md:hidden"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2.4} />
                New Issue
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Responsive Table & Mobile Stacked Cards */}
      <section className="overflow-hidden rounded-2xl border border-[#E5EAE7] bg-white shadow-[var(--shadow-panel)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECEFED] px-4 py-3 sm:px-5">
          <div className="flex flex-wrap items-baseline gap-2">
            <h2 className="text-[15.5px] font-semibold tracking-[-0.01em] text-[#141F1A]">
              Remediation &amp; Action Register
            </h2>
            <span className="text-[12px] text-[#6C7B74]">
              Click any item to inspect lifecycle, observations, and review state
            </span>
          </div>
          <p className="text-[12px] text-[#6C7B74] tabular-nums">
            {filteredIssues.length === 0
              ? '0 entries'
              : `Showing ${rangeStart}–${rangeEnd} of ${filteredIssues.length}`}
          </p>
        </div>

        {filteredIssues.length === 0 ? (
          issues.length === 0 ? (
            <EmptyState
              icon={AlertCircle}
              title="No issues in your current scope"
              description="There are no remediation items or findings assigned to your visible projects."
              actionLabel={canManage ? 'Create Issue' : undefined}
              onAction={canManage ? onOpenCreateModal : undefined}
            />
          ) : (
            <EmptyState
              icon={AlertCircle}
              title="No matching issues found"
              description="Adjust your search term or reset active filters to view issues in scope."
              actionLabel="Reset Filters"
              onAction={resetAllFilters}
            />
          )
        ) : (
          <>
            {/* Desktop & Tablet Table (Zero horizontal scroll) */}
            <div className="hidden overflow-x-auto subtle-scroll md:block">
              <table className="w-full table-fixed border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#ECEFED] bg-[#F7F9F8] text-[11px] font-semibold text-[#5C6B64]">
                    <th className="w-[12%] py-2.5 pl-4 pr-1.5 lg:w-[11%] xl:w-[9%]">Issue ID</th>
                    <th className="w-[33%] px-2 py-2.5 lg:w-[23%] xl:w-[23%]">Action Item</th>
                    <th className="hidden px-2 py-2.5 xl:table-cell xl:w-[9%]">Project</th>
                    <th className="hidden px-2 py-2.5 lg:table-cell lg:w-[13%] xl:w-[12%]">Owner</th>
                    <th className="w-[12%] px-1.5 py-2.5 lg:w-[11%] xl:w-[9%]">Priority</th>
                    <th className="w-[14%] px-1.5 py-2.5 lg:w-[13%] xl:w-[11%]">Status</th>
                    <th className="w-[15%] px-1.5 py-2.5 text-right lg:w-[15%] xl:w-[14%]">Due Date</th>
                    <th className="w-[14%] py-2.5 pl-1.5 pr-4 text-right lg:w-[14%] xl:w-[13%]">
                      {isAuditor ? 'Review' : 'Action'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F0] text-[12.5px]">
                  {paginatedIssues.map((item) => {
                    const liveControl = resolveControlForRecord(
                      controls,
                      item.controlId,
                      item.controlCode,
                    );
                    const displayControl = liveControl?.code ?? item.controlCode;
                    const isReviewed = reviewedSet.has(item.id) || Boolean(item.reviewedBy);
                    const overdue = item.status === 'Overdue';
                    const canAct = canResolveItem();
                    const projectName =
                      projectNameById.get(item.projectId) ?? item.projectId;

                    return (
                      <tr
                        key={item.id}
                        tabIndex={0}
                        role="button"
                        aria-label={`Inspect issue ${item.id}: ${item.title}`}
                        onClick={() => setSelectedIssueId(item.id)}
                        onKeyDown={(e) => handleRowKeyDown(e, item.id)}
                        className="cursor-pointer align-middle transition-colors hover:bg-[#F6FAF8] focus-visible:bg-[#ECF7F1] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#118253]"
                      >
                        <td className="py-2.5 pl-4 pr-1.5">
                          <span className="block truncate font-mono text-[11.5px] font-semibold text-[#118253] tabular-nums">
                            {item.id}
                          </span>
                          {isReviewed && (
                            <span className="mt-0.5 inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#0C6842]">
                              <Check className="h-2.5 w-2.5" strokeWidth={3} />
                              Reviewed
                            </span>
                          )}
                        </td>

                        <td className="min-w-0 px-2 py-2.5">
                          <p
                            title={item.title}
                            className={`truncate font-medium ${
                              item.status === 'Resolved'
                                ? 'text-[#788780] line-through'
                                : 'text-[#141F1A]'
                            }`}
                          >
                            {item.title}
                          </p>
                          <p className="mt-0.5 truncate text-[11px] text-[#6C7B74]">
                            {item.source}
                            {displayControl && (
                              <>
                                <span className="mx-1 text-[#C5D0CA]">·</span>
                                <span className="font-mono text-[#52615A]">
                                  {displayControl}
                                </span>
                              </>
                            )}
                            <span className="lg:hidden">
                              <span className="mx-1 text-[#C5D0CA]">·</span>
                              {item.owner}
                            </span>
                          </p>
                        </td>

                        <td className="hidden px-2 py-2.5 xl:table-cell">
                          <span
                            title={`${item.projectId} · ${projectName}`}
                            className="block truncate font-mono text-[11.5px] text-[#52615A]"
                          >
                            {item.projectId}
                          </span>
                        </td>

                        <td className="hidden px-2 py-2.5 lg:table-cell">
                          <span
                            title={item.owner}
                            className="block truncate text-[#37463F]"
                          >
                            {item.owner}
                          </span>
                        </td>

                        <td className="px-1.5 py-2.5">
                          <StatusBadge
                            label={item.priority}
                            tone={PRIORITY_TONE[item.priority]}
                            className="px-2 py-0 text-[11px] leading-[18px]"
                          />
                        </td>

                        <td className="px-1.5 py-2.5">
                          <StatusBadge
                            label={item.status}
                            tone={STATUS_TONE[item.status]}
                            className="px-2 py-0 text-[11px] leading-[18px]"
                          />
                        </td>

                        <td className="px-1.5 py-2.5 text-right">
                          <span
                            className={`whitespace-nowrap font-mono text-[11px] tabular-nums ${
                              overdue ? 'font-semibold text-[#B42318]' : 'text-[#52615A]'
                            }`}
                          >
                            {formatShortDate(item.dueDate)}
                          </span>
                        </td>

                        <td
                          className="py-2.5 pl-1.5 pr-4 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {item.status === 'Draft' ? (
                            canManage ? (
                              <button
                                type="button"
                                onClick={() => onPublishIssue(item.id)}
                                className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-[#118253] px-2.5 py-1 text-[11.5px] font-semibold text-white transition-colors hover:bg-[#0C6842]"
                              >
                                <Send className="h-3 w-3" strokeWidth={2.2} />
                                Publish
                              </button>
                            ) : (
                              <span className="text-[11.5px] text-[#788780]">
                                Draft
                              </span>
                            )
                          ) : isAuditor ? (
                            <button
                              type="button"
                              onClick={() => onToggleIssueReview(item.id)}
                              className={`inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
                                reviewedSet.has(item.id)
                                  ? 'bg-[#EAF6EF] text-[#0C6842] hover:bg-[#D7EEDF]'
                                  : 'border border-[#DCE4DF] bg-white text-[#2A3831] hover:border-[#118253]/50 hover:bg-[#ECF7F1] hover:text-[#0C6842]'
                              }`}
                            >
                              {reviewedSet.has(item.id) && (
                                <Check className="h-3 w-3" strokeWidth={2.5} />
                              )}
                              {reviewedSet.has(item.id) ? 'Reviewed' : 'Review'}
                            </button>
                          ) : canAct ? (
                            <button
                              type="button"
                              onClick={() => onToggleIssueStatus(item.id)}
                              className={`inline-flex items-center whitespace-nowrap rounded-lg px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
                                item.status === 'Resolved'
                                  ? 'border border-[#DCE4DF] bg-white text-[#52615A] hover:bg-[#F3F6F4]'
                                  : 'bg-[#EAF6EF] text-[#0C6842] hover:bg-[#D7EEDF]'
                              }`}
                            >
                              {item.status === 'Resolved' ? 'Reopen' : 'Resolve'}
                            </button>
                          ) : (
                            <span className="text-[11.5px] text-[#788780]">
                              View
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Stacked Cards */}
            <div className="divide-y divide-[#EEF2F0] md:hidden">
              {paginatedIssues.map((item) => {
                const liveControl = resolveControlForRecord(
                  controls,
                  item.controlId,
                  item.controlCode,
                );
                const displayControl = liveControl?.code ?? item.controlCode;
                const isReviewed = reviewedSet.has(item.id) || Boolean(item.reviewedBy);
                const canAct = canResolveItem();
                const overdue = item.status === 'Overdue';

                return (
                  <div key={item.id} className="px-4 py-3.5">
                    <button
                      type="button"
                      onClick={() => setSelectedIssueId(item.id)}
                      className="block w-full text-left"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5 font-mono text-[11.5px]">
                          <span className="font-semibold text-[#118253]">{item.id}</span>
                          <span className="text-[#C5D0CA]">·</span>
                          <span className="truncate text-[#6C7B74]">{item.projectId}</span>
                          {displayControl && (
                            <>
                              <span className="text-[#C5D0CA]">·</span>
                              <span className="text-[#52615A]">{displayControl}</span>
                            </>
                          )}
                        </div>
                        <StatusBadge
                          label={item.priority}
                          tone={PRIORITY_TONE[item.priority]}
                          className="px-2 py-0 text-[11px] leading-[18px]"
                        />
                      </div>

                      <p
                        className={`mt-1.5 text-[13.5px] font-medium leading-snug ${
                          item.status === 'Resolved'
                            ? 'text-[#788780] line-through'
                            : 'text-[#141F1A]'
                        }`}
                      >
                        {item.title}
                      </p>

                      <p className="mt-1 truncate text-[11.5px] text-[#6C7B74]">
                        {item.owner} · {item.source}
                      </p>
                    </button>

                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <StatusBadge
                          label={item.status}
                          tone={STATUS_TONE[item.status]}
                          className="px-2 py-0 text-[11px] leading-[18px]"
                        />
                        {isReviewed && (
                          <span className="inline-flex items-center gap-0.5 rounded-md bg-[#ECF7F1] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#0C6842]">
                            <Check className="h-3 w-3" strokeWidth={2.5} />
                            Reviewed
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <span
                          className={`font-mono text-[11px] tabular-nums ${
                            overdue ? 'font-semibold text-[#B42318]' : 'text-[#52615A]'
                          }`}
                        >
                          {formatShortDate(item.dueDate)}
                        </span>
                        {item.status === 'Draft' ? (
                          canManage ? (
                            <button
                              type="button"
                              onClick={() => onPublishIssue(item.id)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#118253] px-2.5 py-1 text-[11.5px] font-semibold text-white"
                            >
                              <Send className="h-3 w-3" strokeWidth={2.2} />
                              Publish
                            </button>
                          ) : null
                        ) : isAuditor ? (
                          <button
                            type="button"
                            onClick={() => onToggleIssueReview(item.id)}
                            className="rounded-lg border border-[#DCE4DF] bg-white px-2.5 py-1 text-[11.5px] font-semibold text-[#2A3831]"
                          >
                            {reviewedSet.has(item.id) ? 'Clear' : 'Review'}
                          </button>
                        ) : canAct ? (
                          <button
                            type="button"
                            onClick={() => onToggleIssueStatus(item.id)}
                            className={`rounded-lg px-2.5 py-1 text-[11.5px] font-semibold ${
                              item.status === 'Resolved'
                                ? 'border border-[#DCE4DF] text-[#52615A]'
                                : 'bg-[#EAF6EF] text-[#0C6842]'
                            }`}
                          >
                            {item.status === 'Resolved' ? 'Reopen' : 'Resolve'}
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Pagination Footer */}
            <nav
              aria-label="Issues pagination"
              className="flex flex-wrap items-center justify-between gap-3 border-t border-[#ECEFED] bg-[#FAFBFB] px-4 py-3 sm:px-5"
            >
              <div className="flex items-center gap-2 text-[12px] text-[#5C6B64]">
                <label htmlFor="issues-page-size" className="whitespace-nowrap">
                  Rows per page
                </label>
                <select
                  id="issues-page-size"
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
                <span className="hidden text-[#C5D0CA] sm:inline">|</span>
                <span className="hidden tabular-nums sm:inline">
                  Page {safePage} of {totalPages}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={safePage <= 1}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#DCE3DF] bg-white px-2.5 text-[12px] font-medium text-[#2A3831] hover:bg-[#F3F6F4] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <ChevronLeft className="h-3.5 w-3.5" strokeWidth={2.2} />
                  <span className="hidden sm:inline">Previous</span>
                </button>
                {pageNumbers.map((page) => (
                  <button
                    key={page}
                    type="button"
                    onClick={() => setCurrentPage(page)}
                    aria-current={page === safePage ? 'page' : undefined}
                    className={`flex h-8 min-w-8 items-center justify-center rounded-lg border px-2 font-mono text-[12px] font-semibold tabular-nums ${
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
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#DCE3DF] bg-white px-2.5 text-[12px] font-medium text-[#2A3831] hover:bg-[#F3F6F4] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <span className="hidden sm:inline">Next</span>
                  <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.2} />
                </button>
              </div>
            </nav>
          </>
        )}
      </section>

      {/* Issue Detail Modal / Drawer */}
      {selectedIssue && (() => {
        const liveControl = resolveControlForRecord(
          controls,
          selectedIssue.controlId,
          selectedIssue.controlCode,
        );
        const displayControl = liveControl?.code ?? selectedIssue.controlCode;
        const isReviewed =
          reviewedSet.has(selectedIssue.id) || Boolean(selectedIssue.reviewedBy);
        const canAct = canResolveItem();
        const projectName =
          projectNameById.get(selectedIssue.projectId) ?? selectedIssue.projectId;
        const detailOwners = Array.from(
          new Set([selectedIssue.owner, ...ownerOptions]),
        );

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="issue-detail-title"
          >
            <button
              type="button"
              onClick={() => setSelectedIssueId(null)}
              aria-label="Close issue detail backdrop"
              className="animate-backdrop-enter fixed inset-0 bg-[#141F1A]/35 backdrop-blur-[1px]"
            />
            <div className="animate-modal-enter relative z-10 flex max-h-[90dvh] w-full max-w-[540px] flex-col overflow-hidden rounded-2xl border border-[#E5EAE7] bg-white shadow-xl">
              {/* Header */}
              <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#E5EAE7] px-5 py-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[12px] font-semibold text-[#118253]">
                      {selectedIssue.id}
                    </span>
                    <StatusBadge
                      label={selectedIssue.status}
                      tone={STATUS_TONE[selectedIssue.status]}
                    />
                    <StatusBadge
                      label={selectedIssue.priority}
                      tone={PRIORITY_TONE[selectedIssue.priority]}
                    />
                    {isReviewed && (
                      <StatusBadge label="Auditor Reviewed" tone="success" />
                    )}
                  </div>
                  <h2
                    id="issue-detail-title"
                    className="mt-1.5 text-[17px] font-semibold leading-snug text-[#141F1A]"
                  >
                    {selectedIssue.title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedIssueId(null)}
                  aria-label="Close detail panel"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#52615A] hover:bg-[#F3F6F4] hover:text-[#141F1A]"
                >
                  <X className="h-5 w-5" strokeWidth={1.9} />
                </button>
              </div>

              <RecordDetailTabs
                activeTab={detailTab}
                onTabChange={setDetailTab}
                historyCount={selectedIssueHistory.length}
                idPrefix="issue-detail"
              />

              {/* Body */}
              <div className="subtle-scroll flex-1 space-y-4 overflow-y-auto px-5 py-4">
                {detailTab === 'history' ? (
                  <div
                    id="issue-detail-panel-history"
                    role="tabpanel"
                    aria-labelledby="issue-detail-tab-history"
                    className="animate-content-enter"
                  >
                    <HistoryTimeline
                      entries={selectedIssueHistory}
                      variant="compact"
                      showCoverageNote
                      emptyTitle={`No demo history for ${selectedIssue.id}`}
                      emptyDescription="No demo sample events have been seeded for this issue record yet. Full remediation audit history is not stored in this static prototype."
                    />
                  </div>
                ) : (
                <div
                  id="issue-detail-panel-details"
                  role="tabpanel"
                  aria-labelledby="issue-detail-tab-details"
                  className="animate-content-enter space-y-4"
                >
                {/* Lifecycle Progress */}
                <section className="rounded-xl border border-[#ECEFED] bg-[#FAFBFB] p-3.5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#52615A]">
                    Issue Lifecycle
                  </p>
                  <div className="mt-2.5 grid grid-cols-2 gap-2 text-center text-[11.5px] sm:grid-cols-4">
                    {[
                      {
                        label: 'Draft',
                        tone:
                          selectedIssue.status === 'Draft'
                            ? 'border-[#C8D2CD] bg-[#EEF2F0] text-[#3F4E47]'
                            : 'border-[#E5EAE7] bg-white text-[#6C7B74]',
                      },
                      {
                        label: selectedIssue.status === 'Overdue' ? 'Overdue' : 'Open',
                        tone:
                          selectedIssue.status === 'Draft'
                            ? 'border-[#E5EAE7] bg-white text-[#6C7B74]'
                            : selectedIssue.status === 'Overdue'
                              ? 'border-[#FACAC6] bg-[#FEECEB] text-[#B42318]'
                              : 'border-[#CBE3D5] bg-[#ECF7F1] text-[#0C6842]',
                      },
                      {
                        label: isReviewed ? 'Reviewed' : 'Audit Review',
                        tone: isReviewed
                          ? 'border-[#CBE3D5] bg-[#ECF7F1] text-[#0C6842]'
                          : 'border-[#E5EAE7] bg-white text-[#6C7B74]',
                      },
                      {
                        label: 'Resolved',
                        tone:
                          selectedIssue.status === 'Resolved'
                            ? 'border-[#118253] bg-[#118253] text-white'
                            : 'border-[#E5EAE7] bg-white text-[#6C7B74]',
                      },
                    ].map((step) => (
                      <div
                        key={step.label}
                        className={`rounded-lg border px-2 py-1.5 font-semibold ${step.tone}`}
                      >
                        {step.label}
                      </div>
                    ))}
                  </div>
                  {selectedIssue.status === 'Draft' && (
                    <p className="mt-2.5 rounded-lg border border-[#D8E0DC] bg-[#F2F5F3] px-2.5 py-1.5 text-[11.5px] font-medium text-[#3F4E47]">
                      Unpublished draft. Publishing assigns Open or Overdue status based on the target due date. Draft issues block project closure.
                    </p>
                  )}
                  {selectedIssue.id === 'ISS-308' && (
                    <p className="mt-2.5 rounded-lg border border-[#D6DCF2] bg-[#EEF0FA] px-2.5 py-1.5 text-[11.5px] font-medium text-[#3B4A7E]">
                      Synchronized with contributor task <span className="font-mono font-semibold">TSK-102</span>. Resolving or reopening updates both records.
                    </p>
                  )}
                </section>

                {/* Metadata Grid */}
                <dl className="grid grid-cols-2 gap-3 text-[12.5px]">
                  <div className="col-span-2">
                    <dt className="text-[#6C7B74]">Project</dt>
                    <dd className="mt-0.5 font-medium text-[#141F1A]">
                      <span className="font-mono text-[#118253]">
                        {selectedIssue.projectId}
                      </span>
                      <span className="mx-1.5 text-[#C5D0CA]">·</span>
                      {projectName}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#6C7B74]">Source</dt>
                    <dd className="mt-0.5 font-medium text-[#141F1A]">
                      {selectedIssue.source}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-[#6C7B74]">Linked Control</dt>
                    <dd className="mt-0.5 font-mono font-medium text-[#141F1A]">
                      {displayControl ? (
                        allowedViewIds.has('controls') ? (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedIssueId(null);
                              onNavigate('controls');
                            }}
                            className="block w-full break-words text-left text-[#118253] hover:underline"
                          >
                            {displayControl}
                            {liveControl ? ` · ${liveControl.name}` : ''}
                          </button>
                        ) : (
                          displayControl
                        )
                      ) : (
                        <span className="font-sans text-[#788780]">None</span>
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#6C7B74]">Created</dt>
                    <dd className="mt-0.5 font-mono text-[#52615A] tabular-nums">
                      {formatShortDate(selectedIssue.createdAt)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#6C7B74]">Last Updated</dt>
                    <dd className="mt-0.5 font-mono text-[#52615A] tabular-nums">
                      {formatShortDate(selectedIssue.updatedAt)}
                    </dd>
                  </div>
                </dl>

                {/* Observation Notes (Preserved from Record Finding) */}
                <div>
                  <h3 className="text-[12px] font-semibold uppercase tracking-[0.05em] text-[#52615A]">
                    Observation Notes
                  </h3>
                  <p className="mt-1.5 rounded-xl border border-[#ECEFED] bg-[#F7F9F8] p-3 text-[13px] leading-relaxed text-[#2A3831]">
                    {selectedIssue.observation ??
                      'No observation notes recorded yet.'}
                  </p>
                </div>

                {/* Quick Management Controls (Owner, Priority, Due Date) */}
                {canManage ? (
                  <section className="rounded-xl border border-[#E5EAE7] bg-white p-3.5">
                    <h3 className="text-[12px] font-semibold uppercase tracking-[0.05em] text-[#52615A]">
                      Ownership &amp; Schedule
                    </h3>
                    <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <FormField id="detail-issue-owner" label="Owner">
                        <select
                          id="detail-issue-owner"
                          value={selectedIssue.owner}
                          onChange={(e) =>
                            handleQuickFieldUpdate(selectedIssue, { owner: e.target.value })
                          }
                          className="h-9 w-full rounded-lg border border-[#DFE6E2] bg-[#FAFBFB] px-2.5 text-[12.5px] text-[#141F1A] focus:border-[#118253] focus:outline-none"
                        >
                          {detailOwners.map((o) => (
                            <option key={o} value={o}>
                              {o}
                            </option>
                          ))}
                        </select>
                      </FormField>
                      <FormField id="detail-issue-priority" label="Priority">
                        <select
                          id="detail-issue-priority"
                          value={selectedIssue.priority}
                          onChange={(e) =>
                            handleQuickFieldUpdate(selectedIssue, {
                              priority: e.target.value as IssuePriority,
                            })
                          }
                          className="h-9 w-full rounded-lg border border-[#DFE6E2] bg-[#FAFBFB] px-2.5 text-[12.5px] text-[#141F1A] focus:border-[#118253] focus:outline-none"
                        >
                          <option value="High">High</option>
                          <option value="Medium">Medium</option>
                          <option value="Low">Low</option>
                        </select>
                      </FormField>
                      <FormField id="detail-issue-due" label="Due Date">
                        <input
                          id="detail-issue-due"
                          type="date"
                          value={selectedIssue.dueDate}
                          onChange={(e) =>
                            handleQuickFieldUpdate(selectedIssue, {
                              dueDate: e.target.value,
                            })
                          }
                          className="h-9 w-full rounded-lg border border-[#DFE6E2] bg-[#FAFBFB] px-2 font-mono text-[12px] text-[#141F1A] focus:border-[#118253] focus:outline-none"
                        />
                      </FormField>
                    </div>
                  </section>
                ) : (
                  <dl className="grid grid-cols-3 gap-3 rounded-xl border border-[#ECEFED] bg-[#FAFBFB] p-3 text-[12.5px]">
                    <div>
                      <dt className="text-[#6C7B74]">Owner</dt>
                      <dd className="mt-0.5 font-medium text-[#141F1A]">
                        {selectedIssue.owner}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#6C7B74]">Priority</dt>
                      <dd className="mt-0.5 font-medium text-[#141F1A]">
                        {selectedIssue.priority}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#6C7B74]">Due Date</dt>
                      <dd className="mt-0.5 font-mono text-[#141F1A] tabular-nums">
                        {formatShortDate(selectedIssue.dueDate)}
                      </dd>
                    </div>
                  </dl>
                )}

                {/* Auditor Review History */}
                <section className="rounded-xl border border-[#ECEFED] bg-[#FAFBFB] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#141F1A]">
                      <ShieldCheck className="h-4 w-4 text-[#118253]" strokeWidth={2} />
                      Auditor Review Status
                    </span>
                    <StatusBadge
                      label={isReviewed ? 'Reviewed' : 'Pending Review'}
                      tone={isReviewed ? 'success' : 'neutral'}
                    />
                  </div>
                  <p className="mt-1.5 text-[12px] text-[#65756E]">
                    {selectedIssue.reviewedBy
                      ? `Reviewed by ${selectedIssue.reviewedBy} on ${formatShortDate(selectedIssue.reviewedDate)}.`
                      : reviewedSet.has(selectedIssue.id)
                        ? `Flagged reviewed by ${currentActorName} in this session.`
                        : 'Awaiting independent auditor verification.'}
                  </p>
                </section>

                {/* Resolution Note Input / Display */}
                {canAct &&
                selectedIssue.status !== 'Resolved' &&
                selectedIssue.status !== 'Draft' ? (
                  <FormField id="detail-resolution-note" label="Resolution note (optional)">
                    <textarea
                      id="detail-resolution-note"
                      rows={2}
                      value={resolutionNoteDraft}
                      onChange={(e) => setResolutionNoteDraft(e.target.value)}
                      placeholder="Summarize corrective action taken before marking resolved..."
                      className="w-full rounded-xl border border-[#DFE6E2] bg-[#FAFBFB] px-3 py-2 text-[13px] text-[#141F1A] placeholder-[#65756E] focus:border-[#118253] focus:bg-white focus:outline-none"
                    />
                  </FormField>
                ) : selectedIssue.resolutionNote ? (
                  <div>
                    <h3 className="text-[12px] font-semibold uppercase tracking-[0.05em] text-[#52615A]">
                      Resolution Note
                    </h3>
                    <p className="mt-1.5 rounded-xl border border-[#CBE3D5] bg-[#ECF7F1] p-3 text-[13px] text-[#0C6842]">
                      {selectedIssue.resolutionNote}
                    </p>
                  </div>
                ) : null}
                </div>
                )}
              </div>

              {/* Footer */}
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#E5EAE7] bg-[#FAFBFB] px-5 py-3.5">
                {canManage ? (
                  <button
                    type="button"
                    onClick={() => setEditingIssue(selectedIssue)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#DFE6E2] bg-white px-3.5 py-2 text-[13px] font-medium text-[#141F1A] hover:bg-[#F3F6F4]"
                  >
                    <Pencil className="h-3.5 w-3.5" strokeWidth={2.2} />
                    Edit
                  </button>
                ) : (
                  <div className="inline-flex items-center gap-1.5 text-[12px] text-[#65756E]">
                    <Lock className="h-3.5 w-3.5" strokeWidth={2} />
                    {isAuditor
                      ? 'Auditor review mode'
                      : issueAccess === 'assigned-only'
                        ? 'Assigned action'
                        : 'Read-only'}
                  </div>
                )}

                <div className="flex items-center gap-2">
                  {selectedIssue.status === 'Draft' ? (
                    canManage ? (
                      <button
                        type="button"
                        onClick={() => onPublishIssue(selectedIssue.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#118253] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#0C6842]"
                      >
                        <Send className="h-3.5 w-3.5" strokeWidth={2.2} />
                        Publish Issue
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setSelectedIssueId(null)}
                        className="rounded-xl border border-[#DFE6E2] bg-white px-4 py-2 text-[13px] font-medium text-[#141F1A] hover:bg-[#F3F6F4]"
                      >
                        Close
                      </button>
                    )
                  ) : (
                    <>
                      {isAuditor && (
                        <button
                          type="button"
                          onClick={() => onToggleIssueReview(selectedIssue.id)}
                          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-[13px] font-semibold transition-colors ${
                            reviewedSet.has(selectedIssue.id)
                              ? 'border border-[#DFE6E2] bg-white text-[#52615A] hover:bg-[#F3F6F4]'
                              : 'bg-[#118253] text-white hover:bg-[#0C6842]'
                          }`}
                        >
                          <Check className="h-4 w-4" strokeWidth={2.4} />
                          {reviewedSet.has(selectedIssue.id)
                            ? 'Clear Review'
                            : 'Mark Reviewed'}
                        </button>
                      )}

                      {canAct && (
                        <button
                          type="button"
                          onClick={() =>
                            onToggleIssueStatus(
                              selectedIssue.id,
                              selectedIssue.status === 'Resolved'
                                ? undefined
                                : resolutionNoteDraft,
                            )
                          }
                          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-[13px] font-semibold transition-colors ${
                            selectedIssue.status === 'Resolved'
                              ? 'border border-[#DFE6E2] bg-white text-[#2A3831] hover:bg-[#F3F6F4]'
                              : 'bg-[#118253] text-white hover:bg-[#0C6842]'
                          }`}
                        >
                          {selectedIssue.status === 'Resolved' ? (
                            <>
                              <RotateCcw className="h-3.5 w-3.5" strokeWidth={2.2} />
                              Reopen Issue
                            </>
                          ) : (
                            <>
                              <Check className="h-4 w-4" strokeWidth={2.4} />
                              Mark Resolved
                            </>
                          )}
                        </button>
                      )}

                      {!isAuditor && !canAct && (
                        <button
                          type="button"
                          onClick={() => setSelectedIssueId(null)}
                          className="rounded-xl border border-[#DFE6E2] bg-white px-4 py-2 text-[13px] font-medium text-[#141F1A] hover:bg-[#F3F6F4]"
                        >
                          Close
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Create / Edit Modal */}
      <IssueFormModal
        isOpen={isModalOpen && canManage}
        mode={editingIssue ? 'edit' : 'create'}
        initialIssue={editingIssue}
        projects={projects}
        controls={controls}
        ownerOptions={ownerOptions}
        nextSequenceNumber={nextSequenceNumber}
        onClose={() => {
          setEditingIssue(null);
          onCloseCreateModal();
        }}
        onSave={onSaveIssue}
      />
    </div>
  );
}
