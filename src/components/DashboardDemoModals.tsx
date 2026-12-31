import { useEffect, useRef, useState } from 'react';
import { X, Lock } from 'lucide-react';
import { INITIAL_TEAM } from '../data/mockData';
import type {
  ControlItem,
  CustomFieldConfig,
  ProjectItem,
  ProjectTypeConfig,
} from '../types/grc';
import {
  getProjectStatusLabel,
  getProjectStatusTone,
  isProjectClosed,
} from '../utils/projectLifecycle';
import { FormField, INPUT_CLASS, SELECT_CLASS, StatusBadge } from './ui/DesignSystem';

const DEFAULT_PROJECT_OWNERS = Array.from(
  new Set(INITIAL_TEAM.filter((m) => m.role !== 'Auditor' && m.status === 'Active').map((m) => m.name)),
);

const PROJECT_FRAMEWORKS = [
  'SOC 2',
  'ISO 27001',
  'GDPR',
  'NIST CSF',
  'TPRM Standard',
];

const DEFAULT_PROJECT_TYPES: ProjectItem['type'][] = [
  'Audit Readiness',
  'Continuous Monitoring',
  'Vendor Review',
  'Regulatory',
];

interface CreateProjectDemoModalProps {
  isOpen: boolean;
  mode?: 'create' | 'edit';
  initialProject?: ProjectItem | null;
  nextSequenceNumber?: number;
  projectTypeConfigs?: ProjectTypeConfig[];
  ownerOptions?: string[];
  customFields?: CustomFieldConfig[];
  onClose: () => void;
  onSaveProject: (project: ProjectItem, mode: 'create' | 'edit') => void;
}

export function CreateProjectDemoModal({
  isOpen,
  mode = 'create',
  initialProject = null,
  nextSequenceNumber = 206,
  projectTypeConfigs,
  ownerOptions: ownerOptionsProp,
  customFields,
  onClose,
  onSaveProject,
}: CreateProjectDemoModalProps) {
  const isEdit = mode === 'edit' && Boolean(initialProject);
  const isClosedEdit = isEdit && Boolean(initialProject && isProjectClosed(initialProject.status));

  const availableProjectTypes = projectTypeConfigs
    ? projectTypeConfigs
        .filter((pt) => !pt.archived || (isEdit && initialProject?.type === pt.name))
        .map((pt) => pt.name)
    : DEFAULT_PROJECT_TYPES;

  const typeOptions =
    availableProjectTypes.length > 0 ? availableProjectTypes : DEFAULT_PROJECT_TYPES;

  const baseOwners =
    ownerOptionsProp && ownerOptionsProp.length > 0
      ? ownerOptionsProp
      : DEFAULT_PROJECT_OWNERS;

  const [name, setName] = useState('');
  const [framework, setFramework] = useState('SOC 2');
  const [projectType, setProjectType] = useState<ProjectItem['type']>(
    typeOptions[0] ?? 'Audit Readiness',
  );
  const [owner, setOwner] = useState(baseOwners[0] ?? 'Elena Vance');
  const [status, setStatus] = useState<ProjectItem['status']>('Active');
  const [progress, setProgress] = useState(0);
  const [startDate, setStartDate] = useState('2027-01-05');
  const [targetDate, setTargetDate] = useState('2027-06-30');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (isEdit && initialProject) {
      setName(initialProject.name);
      setFramework(initialProject.framework);
      setProjectType(initialProject.type);
      setOwner(initialProject.owner);
      setStatus(initialProject.status);
      setProgress(initialProject.progress);
      setStartDate(initialProject.startDate ?? '2026-09-01');
      setTargetDate(initialProject.targetDate);
      setDescription(initialProject.description ?? '');
    } else {
      setName('');
      const firstType = typeOptions[0] ?? 'Audit Readiness';
      const matchingConfig = projectTypeConfigs?.find((pt) => pt.name === firstType);
      setProjectType(firstType);
      setFramework(matchingConfig?.defaultFramework ?? 'SOC 2');
      setOwner(baseOwners[0] ?? 'Elena Vance');
      setStatus('Active');
      setProgress(0);
      setStartDate('2027-01-05');
      setTargetDate('2027-06-30');
      setDescription('');
    }
    setError('');
  }, [isOpen, isEdit, initialProject]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const ownerOptions = baseOwners.includes(owner)
    ? baseOwners
    : [owner, ...baseOwners];

  const mergedFrameworks = PROJECT_FRAMEWORKS.includes(framework)
    ? PROJECT_FRAMEWORKS
    : [framework, ...PROJECT_FRAMEWORKS];

  const mergedTypes = typeOptions.includes(projectType)
    ? typeOptions
    : [projectType, ...typeOptions];

  const projectCustomFields = (customFields ?? []).filter(
    (f) => f.entity === 'Project',
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (trimmedName.length < 4) {
      setError('Please enter a project name (at least 4 characters).');
      return;
    }

    if (isClosedEdit) {
      setError('Closed projects are read-only. Reopen the project from Project Details to make changes.');
      return;
    }

    const effectiveStatus = isEdit && initialProject ? initialProject.status : 'Active';
    const clampedProgress = Math.max(
      0,
      Math.min(100, isProjectClosed(effectiveStatus) ? 100 : Math.round(progress)),
    );

    const saved: ProjectItem = isEdit && initialProject
      ? {
          ...initialProject,
          name: trimmedName,
          framework,
          type: projectType,
          owner,
          status: initialProject.status,
          progress: clampedProgress,
          startDate: startDate || initialProject.startDate,
          targetDate,
          completedDate: initialProject.completedDate,
          description: description.trim() || undefined,
        }
      : {
          id: `PRJ-${nextSequenceNumber}`,
          name: trimmedName,
          framework,
          type: projectType,
          owner,
          status: 'Active',
          progress: 0,
          startDate: startDate || '2027-01-05',
          targetDate,
          controlsCount: 0,
          description:
            description.trim() ||
            `Governance initiative scoped under ${framework} (${projectType}).`,
          objectives: [
            'Confirm scope, stakeholders, and key audit milestones.',
            'Map applicable risks and operational controls for review.',
          ],
          illustrativeSummary: {
            risks: 0,
            controlTests: 0,
            evidence: 0,
            openIssues: 0,
          },
        };

    onSaveProject(saved, isEdit ? 'edit' : 'create');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-modal-title"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close project modal backdrop"
        className="animate-backdrop-enter fixed inset-0 bg-[#141F1A]/35 backdrop-blur-[1px]"
      />

      <form
        onSubmit={handleSubmit}
        className="animate-modal-enter relative z-10 flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E5EAE7] bg-white shadow-xl"
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#E5EAE7] px-5 py-4 sm:px-6">
          <div>
            <h2
              id="project-modal-title"
              className="text-[18px] font-semibold tracking-[-0.015em] text-[#141F1A]"
            >
              {isEdit ? `Edit ${initialProject?.id}` : 'Create Project'}
            </h2>
            <p className="mt-0.5 text-[12.5px] text-[#65756E]">
              {isEdit
                ? 'Updates prototype state for this session only.'
                : 'Adds a new project to prototype state for this session only.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#52615A] transition-colors hover:bg-[#F3F6F4] hover:text-[#141F1A] focus-visible:outline-2 focus-visible:outline-[#118253]"
          >
            <X className="h-5 w-5" strokeWidth={1.85} />
          </button>
        </div>

        <div className="subtle-scroll flex-1 space-y-3.5 overflow-y-auto px-5 py-4 sm:px-6">
          {isClosedEdit && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#D8E0DC] bg-[#F4F6F5] px-3.5 py-2.5 text-[12px] leading-relaxed text-[#37463F]"
            >
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#52615A]" strokeWidth={2} aria-hidden="true" />
              <span>
                This project is <strong>Closed</strong> and read-only. Reopen it via the
                lifecycle controls in Project Details before editing.
              </span>
            </div>
          )}
          <FormField id="proj-name-input" label="Project name" error={error}>
            <input
              id="proj-name-input"
              type="text"
              disabled={isClosedEdit}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError('');
              }}
              placeholder="e.g. Q2 Cloud Security Readiness Review"
              className={`${INPUT_CLASS} disabled:cursor-not-allowed disabled:opacity-60`}
            />
          </FormField>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <FormField id="proj-type" label="Project type">
              <select
                id="proj-type"
                value={projectType}
                onChange={(e) => {
                  const nextType = e.target.value as ProjectItem['type'];
                  setProjectType(nextType);
                  if (!isEdit) {
                    const matched = projectTypeConfigs?.find(
                      (pt) => pt.name === nextType,
                    );
                    if (matched?.defaultFramework) {
                      setFramework(matched.defaultFramework);
                    }
                  }
                }}
                className={SELECT_CLASS}
              >
                {mergedTypes.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField id="proj-framework" label="Framework">
              <select
                id="proj-framework"
                value={framework}
                onChange={(e) => setFramework(e.target.value)}
                className={SELECT_CLASS}
              >
                {mergedFrameworks.map((fw) => (
                  <option key={fw} value={fw}>
                    {fw}
                  </option>
                ))}
              </select>
            </FormField>
          </div>
          {projectCustomFields.length > 0 && (
            <p className="rounded-xl border border-[#E5EAE7] bg-[#F8FAF9] px-3 py-2 text-[11.5px] text-[#52615A]">
              Active project custom fields configured in Settings:{' '}
              <span className="font-medium text-[#141F1A]">
                {projectCustomFields.map((f) => f.name).join(', ')}
              </span>
            </p>
          )}

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <FormField id="proj-owner" label="Project owner">
              <select
                id="proj-owner"
                value={owner}
                onChange={(e) => setOwner(e.target.value)}
                className={SELECT_CLASS}
              >
                {ownerOptions.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </FormField>

            {isEdit ? (
              <FormField id="proj-status-readonly" label="Lifecycle status">
                <div
                  id="proj-status-readonly"
                  className="flex min-h-[42px] items-center justify-between gap-2 rounded-xl border border-[#DFE6E2] bg-[#F6F8F7] px-3.5 py-2"
                >
                  <StatusBadge
                    label={getProjectStatusLabel(status)}
                    tone={getProjectStatusTone(status)}
                  />
                  <span className="text-[11px] text-[#65756E]">
                    Change via Details
                  </span>
                </div>
              </FormField>
            ) : (
              <FormField id="proj-start-date" label="Start date">
                <input
                  id="proj-start-date"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className={`${INPUT_CLASS} font-mono`}
                />
              </FormField>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {isEdit && (
              <FormField id="proj-start-date-edit" label="Start date">
                <input
                  id="proj-start-date-edit"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className={`${INPUT_CLASS} font-mono`}
                />
              </FormField>
            )}

            <FormField id="proj-target-date" label="Target date">
              <input
                id="proj-target-date"
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className={`${INPUT_CLASS} font-mono`}
              />
            </FormField>

            {!isEdit && (
              <div className="flex items-end pb-2 text-[12px] text-[#65756E]">
                Initial status is set to <span className="mx-1 font-semibold text-[#118253]">Active</span> (0%).
              </div>
            )}
          </div>

          {isEdit && (
            <FormField id="proj-progress" label={`Completion progress (${status === 'Completed' ? 100 : progress}%)`}>
              <input
                id="proj-progress"
                type="range"
                min={0}
                max={100}
                step={1}
                disabled={status === 'Completed'}
                value={status === 'Completed' ? 100 : progress}
                onChange={(e) => setProgress(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-[#118253] disabled:opacity-50"
              />
            </FormField>
          )}

          <FormField id="proj-description" label="Description">
            <textarea
              id="proj-description"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Briefly summarize scope, key stakeholders, and compliance goals..."
              className="w-full rounded-xl border border-[#DFE6E2] bg-[#FAFBFB] px-3.5 py-2.5 text-[13.5px] text-[#141F1A] placeholder-[#65756E] transition-colors focus:border-[#118253] focus:bg-white focus:outline-none"
            />
          </FormField>

        </div>

        <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-[#E5EAE7] bg-[#FAFBFB] px-5 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2 text-[13.5px] font-medium text-[#52615A] transition-colors hover:bg-[#EDF2EF] hover:text-[#141F1A] focus-visible:outline-2 focus-visible:outline-[#118253]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isClosedEdit}
            className="rounded-xl bg-[#118253] px-5 py-2 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#0C6842] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#118253] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isEdit ? 'Save Changes' : 'Create Project'}
          </button>
        </div>
      </form>
    </div>
  );
}

interface RecordFindingDemoModalProps {
  isOpen: boolean;
  availableControls: ControlItem[];
  onClose: () => void;
  onSubmit: (payload: {
    title: string;
    controlId: string;
    controlCode: string;
    severity: 'High' | 'Medium' | 'Low';
    observation: string;
  }) => void;
}

export function RecordFindingDemoModal({
  isOpen,
  availableControls,
  onClose,
  onSubmit,
}: RecordFindingDemoModalProps) {
  const [title, setTitle] = useState('');
  const [controlId, setControlId] = useState(availableControls[0]?.id ?? '');
  const [severity, setSeverity] = useState<'High' | 'Medium' | 'Low'>('High');
  const [observation, setObservation] = useState('');
  const [error, setError] = useState('');

  const openerRef = useRef<HTMLElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    openerRef.current = document.activeElement as HTMLElement | null;
    if (!availableControls.some((c) => c.id === controlId)) {
      setControlId(availableControls[0]?.id ?? '');
    }
    window.setTimeout(() => titleInputRef.current?.focus(), 0);
    return () => {
      openerRef.current?.focus?.();
    };
  }, [availableControls, controlId, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const selectedControl =
    availableControls.find((c) => c.id === controlId) ?? availableControls[0];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 5) {
      setError('Please describe the audit finding (at least 5 characters).');
      return;
    }
    if (!selectedControl) {
      setError('No controls are available in your current scope.');
      return;
    }
    onSubmit({
      title: title.trim(),
      controlId: selectedControl.id,
      controlCode: selectedControl.code,
      severity,
      observation: observation.trim(),
    });
    setTitle('');
    setObservation('');
    setError('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="record-finding-title"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close record finding modal backdrop"
        className="animate-backdrop-enter fixed inset-0 bg-[#141F1A]/35 backdrop-blur-[1px]"
      />

      <form
        onSubmit={handleSubmit}
        className="animate-modal-enter relative z-10 flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-[#E5EAE7] bg-white shadow-xl"
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#E5EAE7] px-5 py-4 sm:px-6">
          <div>
            <h2
              id="record-finding-title"
              className="text-[18px] font-semibold tracking-[-0.015em] text-[#141F1A]"
            >
              Record Audit Finding
            </h2>
            <p className="mt-0.5 text-[12.5px] text-[#65756E]">
              Adds a finding to Issues & Actions in session state.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#52615A] transition-colors hover:bg-[#F3F6F4] hover:text-[#141F1A] focus-visible:outline-2 focus-visible:outline-[#118253]"
          >
            <X className="h-5 w-5" strokeWidth={1.85} />
          </button>
        </div>

        <div className="subtle-scroll flex-1 space-y-3.5 overflow-y-auto px-5 py-4 sm:px-6">
          <FormField id="finding-title-input" label="Finding summary" error={error}>
            <input
              ref={titleInputRef}
              id="finding-title-input"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (error) setError('');
              }}
              placeholder="e.g. Missing quarterly review sign-off for service accounts"
              className={INPUT_CLASS}
            />
          </FormField>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField id="finding-control" label="Control">
              <select
                id="finding-control"
                value={selectedControl?.id ?? ''}
                onChange={(e) => setControlId(e.target.value)}
                className={`${SELECT_CLASS} font-mono text-[12.5px]`}
              >
                {availableControls.map((ctl) => (
                  <option key={ctl.id} value={ctl.id}>
                    {ctl.code} — {ctl.name}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField id="finding-severity" label="Severity">
              <select
                id="finding-severity"
                value={severity}
                onChange={(e) =>
                  setSeverity(e.target.value as 'High' | 'Medium' | 'Low')
                }
                className={SELECT_CLASS}
              >
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </FormField>
          </div>

          <FormField id="finding-obs" label="Observation notes">
            <textarea
              id="finding-obs"
              rows={3}
              value={observation}
              onChange={(e) => setObservation(e.target.value)}
              placeholder="Detail sample evidence reviewed and exception criteria..."
              className="w-full rounded-xl border border-[#DFE6E2] bg-[#FAFBFB] px-3.5 py-2.5 text-[13.5px] text-[#141F1A] placeholder-[#65756E] transition-colors focus:border-[#118253] focus:bg-white focus:outline-none"
            />
          </FormField>
        </div>

        <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-[#E5EAE7] bg-[#FAFBFB] px-5 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2 text-[13.5px] font-medium text-[#52615A] transition-colors hover:bg-[#EDF2EF] hover:text-[#141F1A] focus-visible:outline-2 focus-visible:outline-[#118253]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-xl bg-[#118253] px-5 py-2 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#0C6842] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#118253]"
          >
            Log Finding
          </button>
        </div>
      </form>
    </div>
  );
}
