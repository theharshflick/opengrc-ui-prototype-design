import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Lock,
  Pencil,
  X,
} from 'lucide-react';
import type {
  ControlItem,
  ControlTestItem,
  ControlTestResult,
  EvidenceItem,
  NavItemId,
  ProjectItem,
} from '../types/grc';
import { RISK_OWNERS, PROTOTYPE_TODAY_ISO, formatShortDate } from '../utils/risk';
import {
  COMPLETED_TEST_RESULTS,
  TEST_CYCLES,
  TEST_RESULTS,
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
import {
  CompactFilterToolbar,
  CompactStatCard,
  ToolbarSelect,
} from './ui/CompactFilterToolbar';
import type { ActiveFilterChip } from './ui/CompactFilterToolbar';

interface ControlTestingViewProps {
  tests: ControlTestItem[];
  controls: ControlItem[];
  projects: ProjectItem[];
  projectNameById: Map<string, string>;
  evidence: EvidenceItem[];
  allowedViewIds: Set<NavItemId>;
  scopeLabel?: string;
  canCreateControlTests: boolean;
  canEditControlTests: boolean;
  currentActorName: string;
  currentRole: 'admin' | 'project_manager' | 'auditor' | 'viewer' | 'business_user';
  ownerOptions?: string[];
  nextSequenceNumber: number;
  isCreateModalOpen: boolean;
  onCloseCreateModal: () => void;
  onSaveTest: (test: ControlTestItem, mode: 'create' | 'edit') => void;
  onUpdateTestOutcome: (
    testId: string,
    result: ControlTestResult,
    details: { notes?: string; exceptionSummary?: string; reviewer?: string },
  ) => void;
  onNavigate: (view: NavItemId) => void;
}

type SortOption =
  | 'tested-desc'
  | 'tested-asc'
  | 'id-asc'
  | 'control-asc'
  | 'result';

const PAGE_SIZE_OPTIONS = [5, 10, 20] as const;

const RESULT_TONE: Record<ControlTestResult, BadgeTone> = {
  Pass: 'success',
  Fail: 'danger',
  Partial: 'warning',
  'In Review': 'indigo',
  'Not Tested': 'neutral',
};

const RESULT_RANK: Record<ControlTestResult, number> = {
  Fail: 1,
  Partial: 2,
  'In Review': 3,
  'Not Tested': 4,
  Pass: 5,
};

const EVIDENCE_TONE: Record<EvidenceItem['status'], BadgeTone> = {
  Pending: 'warning',
  Submitted: 'info',
  'Under Review': 'indigo',
  Accepted: 'success',
  Rejected: 'danger',
};


interface TestFormModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  initialTest: ControlTestItem | null;
  controls: ControlItem[];
  projects: ProjectItem[];
  evidence: EvidenceItem[];
  nextSequenceNumber: number;
  currentActorName: string;
  ownerOptions?: string[];
  onClose: () => void;
  onSave: (test: ControlTestItem, mode: 'create' | 'edit') => void;
}

function ControlTestFormModal({
  isOpen,
  mode,
  initialTest,
  controls,
  projects,
  evidence,
  nextSequenceNumber,
  currentActorName,
  ownerOptions,
  onClose,
  onSave,
}: TestFormModalProps) {
  const effectiveOwners = useMemo(
    () => (ownerOptions && ownerOptions.length > 0 ? ownerOptions : Array.from(RISK_OWNERS)),
    [ownerOptions],
  );
  const [controlId, setControlId] = useState('');
  const [projectIds, setProjectIds] = useState<string[]>([]);
  const [cycle, setCycle] = useState<string>(TEST_CYCLES[0]);
  const [testingRound, setTestingRound] = useState<number>(1);
  const [tester, setTester] = useState<string>(effectiveOwners[0] ?? RISK_OWNERS[0]);
  const [sampleSize, setSampleSize] = useState<number>(10);
  const [sampleDetails, setSampleDetails] = useState('');
  const [result, setResult] = useState<ControlTestResult>('Not Tested');
  const [notes, setNotes] = useState('');
  const [exceptionSummary, setExceptionSummary] = useState('');
  const [evidenceIds, setEvidenceIds] = useState<string[]>([]);
  const [errors, setErrors] = useState<{
    controlId?: string;
    projectIds?: string;
    sampleSize?: string;
    testingRound?: string;
    exceptionSummary?: string;
  }>({});

  const firstInputRef = useRef<HTMLSelectElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  const availableProjectIds = useMemo(
    () => new Set(projects.map((p) => p.id)),
    [projects],
  );

  const outOfScopeProjectIds = useMemo(() => {
    if (mode !== 'edit' || !initialTest) return [];
    return initialTest.projectIds.filter((pid) => !availableProjectIds.has(pid));
  }, [availableProjectIds, initialTest, mode]);

  useEffect(() => {
    if (!isOpen) return;
    openerRef.current = document.activeElement as HTMLElement | null;

    if (mode === 'edit' && initialTest) {
      const resolvedControl = resolveControlForRecord(
        controls,
        initialTest.controlId,
        initialTest.controlCode,
      );
      setControlId(resolvedControl?.id ?? initialTest.controlId);
      setProjectIds(
        initialTest.projectIds.filter((pid) => availableProjectIds.has(pid)),
      );
      setCycle(initialTest.cycle);
      setTestingRound(initialTest.testingRound || 1);
      setTester(initialTest.tester);
      setSampleSize(initialTest.sampleSize);
      setSampleDetails(initialTest.sampleDetails ?? '');
      setResult(initialTest.result);
      setNotes(initialTest.notes ?? '');
      setExceptionSummary(initialTest.exceptionSummary ?? '');
      setEvidenceIds(initialTest.evidenceIds ?? []);
    } else {
      const firstControl = controls[0];
      setControlId(firstControl?.id ?? '');
      const defaultProjects = firstControl
        ? firstControl.projectIds.filter((pid) => availableProjectIds.has(pid))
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
      setCycle(TEST_CYCLES[0]);
      setTestingRound(1);
      setTester(currentActorName || effectiveOwners[0] || RISK_OWNERS[0]);
      setSampleSize(15);
      setSampleDetails('');
      setResult('Not Tested');
      setNotes('');
      setExceptionSummary('');
      setEvidenceIds([]);
    }
    setErrors({});

    window.setTimeout(() => firstInputRef.current?.focus(), 0);

    return () => {
      openerRef.current?.focus?.();
    };
  }, [
    availableProjectIds,
    controls,
    currentActorName,
    effectiveOwners,
    initialTest,
    isOpen,
    mode,
    projects,
  ]);

  const handleClose = useCallback(() => {
    setErrors({});
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [handleClose, isOpen]);

  if (!isOpen) return null;

  const selectedControl = controls.find((c) => c.id === controlId);
  const matchingEvidence = evidence.filter(
    (evd) =>
      evd.controlId === controlId ||
      evidenceIds.includes(evd.id),
  );

  const handleControlChange = (nextControlId: string) => {
    setControlId(nextControlId);
    const nextControl = controls.find((c) => c.id === nextControlId);
    if (nextControl) {
      const scoped = nextControl.projectIds.filter((pid) =>
        availableProjectIds.has(pid),
      );
      setProjectIds(scoped);
      const suggestedEvd = evidence
        .filter((e) => e.controlId === nextControlId)
        .map((e) => e.id);
      setEvidenceIds(suggestedEvd);
    }
    if (errors.controlId) setErrors((p) => ({ ...p, controlId: undefined }));
  };

  const toggleProject = (pid: string) => {
    setProjectIds((prev) =>
      prev.includes(pid) ? prev.filter((id) => id !== pid) : [...prev, pid],
    );
    if (errors.projectIds) setErrors((p) => ({ ...p, projectIds: undefined }));
  };

  const toggleEvidence = (evdId: string) => {
    setEvidenceIds((prev) =>
      prev.includes(evdId)
        ? prev.filter((id) => id !== evdId)
        : [...prev, evdId],
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: typeof errors = {};

    if (!selectedControl) {
      nextErrors.controlId = 'Select a control in your assigned scope.';
    }
    const mergedProjectIds = Array.from(
      new Set([...projectIds, ...outOfScopeProjectIds]),
    );
    if (mergedProjectIds.length === 0) {
      nextErrors.projectIds = 'Select at least one linked project.';
    }
    if (!Number.isFinite(sampleSize) || sampleSize < 1) {
      nextErrors.sampleSize = 'Sample size must be at least 1.';
    }
    if (!Number.isFinite(testingRound) || testingRound < 1) {
      nextErrors.testingRound = 'Round must be 1 or greater.';
    }
    if (
      (result === 'Fail' || result === 'Partial') &&
      exceptionSummary.trim().length < 8
    ) {
      nextErrors.exceptionSummary =
        'Describe the exception or gap (at least 8 characters) for Fail or Partial results.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const isCompleted = COMPLETED_TEST_RESULTS.has(result);
    const saved: ControlTestItem = {
      id:
        mode === 'edit' && initialTest
          ? initialTest.id
          : `TST-${nextSequenceNumber}`,
      controlId: selectedControl!.id,
      controlCode: selectedControl!.code,
      controlName: selectedControl!.name,
      projectIds: mergedProjectIds,
      cycle,
      testingRound: Math.round(testingRound),
      tester: tester.trim() || currentActorName,
      reviewer:
        mode === 'edit' && initialTest?.reviewer
          ? initialTest.reviewer
          : isCompleted
          ? currentActorName
          : undefined,
      sampleSize: Math.round(sampleSize),
      sampleDetails: sampleDetails.trim() || undefined,
      result,
      testedDate:
        result === 'Not Tested'
          ? undefined
          : isCompleted
          ? PROTOTYPE_TODAY_ISO
          : initialTest?.testedDate ?? PROTOTYPE_TODAY_ISO,
      reviewedDate: isCompleted
        ? PROTOTYPE_TODAY_ISO
        : initialTest?.reviewedDate,
      notes: notes.trim() || undefined,
      exceptionSummary:
        result === 'Fail' || result === 'Partial'
          ? exceptionSummary.trim()
          : exceptionSummary.trim() || undefined,
      evidenceIds,
    };

    onSave(saved, mode);
    handleClose();
  };

  const testerOptions = Array.from(
    new Set([tester, currentActorName, ...effectiveOwners]),
  ).filter(Boolean);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="control-test-form-title"
    >
      <button
        type="button"
        onClick={handleClose}
        aria-label="Close control test modal backdrop"
        className="fixed inset-0 bg-[#141F1A]/35 backdrop-blur-[1px]"
      />

      <form
        onSubmit={handleSubmit}
        noValidate
        className="relative z-10 flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E5EAE7] bg-white shadow-xl"
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#E5EAE7] px-5 py-4 sm:px-6">
          <div>
            <h2
              id="control-test-form-title"
              className="text-[18px] font-semibold tracking-[-0.015em] text-[#141F1A]"
            >
              {mode === 'edit' ? `Edit Test ${initialTest?.id ?? ''}` : 'Start Control Test'}
            </h2>
            <p className="mt-0.5 text-[12.5px] text-[#65756E]">
              {mode === 'edit'
                ? 'Updates test parameters and notes in session state.'
                : 'Schedule or record a control test cycle linked to live evidence.'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close modal"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#52615A] transition-colors hover:bg-[#F3F6F4] hover:text-[#141F1A] focus-visible:outline-2 focus-visible:outline-[#118253]"
          >
            <X className="h-5 w-5" strokeWidth={1.85} />
          </button>
        </div>

        <div className="subtle-scroll flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
          <FormField id="test-control" label="Control" error={errors.controlId}>
            <select
              ref={firstInputRef}
              id="test-control"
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
            <div className="grid grid-cols-1 gap-2 rounded-xl border border-[#E5EAE7] bg-[#FAFBFB] p-3 sm:grid-cols-2">
              {projects.map((proj) => {
                const checked = projectIds.includes(proj.id);
                return (
                  <label
                    key={proj.id}
                    className={`flex cursor-pointer items-start gap-2 rounded-lg border px-2.5 py-2 text-[12px] transition-colors ${
                      checked
                        ? 'border-[#118253]/40 bg-[#ECF7F1] text-[#141F1A]'
                        : 'border-transparent bg-white text-[#37463F] hover:border-[#DCE3DF]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleProject(proj.id)}
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[#118253]"
                    />
                    <span className="min-w-0 leading-snug">
                      <span className="block font-mono text-[11px] font-semibold text-[#118253]">
                        {proj.id}
                      </span>
                      <span className="block truncate">{proj.name}</span>
                    </span>
                  </label>
                );
              })}
              {outOfScopeProjectIds.map((pid) => (
                <div
                  key={pid}
                  className="flex items-center gap-2 rounded-lg border border-[#E5EAE7] bg-[#F2F4F3] px-2.5 py-2 text-[12px] text-[#5C6B64]"
                >
                  <span className="font-mono font-semibold">{pid}</span>
                  <span className="truncate">(Shared outside scope)</span>
                </div>
              ))}
            </div>
            {errors.projectIds && (
              <p className="mt-1 text-[12px] font-medium text-[#B42318]">
                {errors.projectIds}
              </p>
            )}
          </fieldset>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <FormField id="test-cycle" label="Cycle">
              <select
                id="test-cycle"
                value={cycle}
                onChange={(e) => setCycle(e.target.value)}
                className={SELECT_CLASS}
              >
                {TEST_CYCLES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField id="test-round" label="Round" error={errors.testingRound}>
              <input
                id="test-round"
                type="number"
                min={1}
                max={12}
                value={testingRound}
                onChange={(e) => setTestingRound(Number(e.target.value))}
                className={`${INPUT_CLASS} font-mono tabular-nums`}
              />
            </FormField>

            <FormField id="test-samples" label="Sample size" error={errors.sampleSize}>
              <input
                id="test-samples"
                type="number"
                min={1}
                max={500}
                value={sampleSize}
                onChange={(e) => setSampleSize(Number(e.target.value))}
                className={`${INPUT_CLASS} font-mono tabular-nums`}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField id="test-tester" label="Tester">
              <select
                id="test-tester"
                value={tester}
                onChange={(e) => setTester(e.target.value)}
                className={SELECT_CLASS}
              >
                {testerOptions.map((person) => (
                  <option key={person} value={person}>
                    {person}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField id="test-result" label="Outcome / Status">
              <select
                id="test-result"
                value={result}
                onChange={(e) => {
                  setResult(e.target.value as ControlTestResult);
                  if (errors.exceptionSummary) {
                    setErrors((p) => ({ ...p, exceptionSummary: undefined }));
                  }
                }}
                className={SELECT_CLASS}
              >
                {TEST_RESULTS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <FormField id="test-sample-details" label="Sample selection details">
            <input
              id="test-sample-details"
              type="text"
              value={sampleDetails}
              onChange={(e) => setSampleDetails(e.target.value)}
              placeholder="e.g. 25 randomly sampled Q4 terminations"
              className={INPUT_CLASS}
            />
          </FormField>

          <FormField id="test-notes" label="Test notes">
            <textarea
              id="test-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Outline test steps performed and observations..."
              className="w-full resize-none rounded-xl border border-[#DFE6E2] bg-[#FAFBFB] px-3.5 py-2.5 text-[13.5px] text-[#141F1A] placeholder-[#8A9791] focus:border-[#118253] focus:bg-white focus:outline-none"
            />
          </FormField>

          <FormField
            id="test-exceptions"
            label={
              result === 'Fail' || result === 'Partial'
                ? 'Exception summary (required)'
                : 'Exception summary (optional)'
            }
            error={errors.exceptionSummary}
          >
            <textarea
              id="test-exceptions"
              rows={2}
              value={exceptionSummary}
              onChange={(e) => {
                setExceptionSummary(e.target.value);
                if (errors.exceptionSummary) {
                  setErrors((p) => ({ ...p, exceptionSummary: undefined }));
                }
              }}
              placeholder="Detail any control exceptions, sample failures, or follow-up items..."
              className="w-full resize-none rounded-xl border border-[#DFE6E2] bg-[#FAFBFB] px-3.5 py-2.5 text-[13.5px] text-[#141F1A] placeholder-[#8A9791] focus:border-[#118253] focus:bg-white focus:outline-none"
            />
          </FormField>

          <fieldset>
            <legend className="mb-1.5 text-[13px] font-medium text-[#2A3831]">
              Associated evidence ({evidenceIds.length})
            </legend>
            {matchingEvidence.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#DCE3DF] bg-[#FAFBFB] px-3.5 py-2.5 text-[12px] text-[#6C7B74]">
                No evidence artifacts linked to this control in your scope yet.
              </p>
            ) : (
              <div className="space-y-1.5 rounded-xl border border-[#E5EAE7] bg-[#FAFBFB] p-2.5">
                {matchingEvidence.map((evd) => {
                  const checked = evidenceIds.includes(evd.id);
                  return (
                    <label
                      key={evd.id}
                      className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-[12px] transition-colors ${
                        checked
                          ? 'border-[#118253]/40 bg-[#ECF7F1]'
                          : 'border-transparent bg-white hover:border-[#DCE3DF]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleEvidence(evd.id)}
                          className="h-3.5 w-3.5 shrink-0 accent-[#118253]"
                        />
                        <span className="font-mono text-[11px] font-semibold text-[#118253]">
                          {evd.id}
                        </span>
                        <span className="truncate text-[#2A3831]">
                          {evd.title}
                        </span>
                      </div>
                      <StatusBadge
                        label={evd.status}
                        tone={EVIDENCE_TONE[evd.status]}
                        className="shrink-0 px-2 py-0 text-[10.5px] leading-[16px]"
                      />
                    </label>
                  );
                })}
              </div>
            )}
          </fieldset>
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
            className="rounded-xl bg-[#118253] px-5 py-2 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#0C6842] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#118253]"
          >
            {mode === 'edit' ? 'Save Changes' : 'Start Test'}
          </button>
        </div>
      </form>
    </div>
  );
}

export function ControlTestingView({
  tests,
  controls,
  projects,
  projectNameById,
  evidence,
  allowedViewIds,
  scopeLabel,
  canCreateControlTests,
  canEditControlTests,
  currentActorName,
  currentRole,
  ownerOptions,
  nextSequenceNumber,
  isCreateModalOpen,
  onCloseCreateModal,
  onSaveTest,
  onUpdateTestOutcome,
  onNavigate,
}: ControlTestingViewProps) {
  const [query, setQuery] = useState('');
  const [projectFilter, setProjectFilter] = useState<string>('All');
  const [controlFilter, setControlFilter] = useState<string>('All');
  const [cycleFilter, setCycleFilter] = useState<string>('All');
  const [resultFilter, setResultFilter] = useState<'All' | ControlTestResult>('All');
  const [sortBy, setSortBy] = useState<SortOption>('tested-desc');
  const [pageSize, setPageSize] = useState<number>(5);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [selectedTestId, setSelectedTestId] = useState<string | null>(null);
  const [editingTest, setEditingTest] = useState<ControlTestItem | null>(null);

  // Outcome update form inside details modal
  const [nextOutcome, setNextOutcome] = useState<ControlTestResult>('In Review');
  const [outcomeNotes, setOutcomeNotes] = useState('');
  const [outcomeException, setOutcomeException] = useState('');
  const [outcomeError, setOutcomeError] = useState('');

  const detailCloseRef = useRef<HTMLButtonElement>(null);
  const detailOpenerRef = useRef<HTMLElement | null>(null);

  const selectedTest = useMemo(
    () => tests.find((t) => t.id === selectedTestId) ?? null,
    [tests, selectedTestId],
  );

  useEffect(() => {
    if (selectedTestId && !tests.some((t) => t.id === selectedTestId)) {
      setSelectedTestId(null);
    }
  }, [selectedTestId, tests]);

  useEffect(() => {
    if (!selectedTest) return;
    setNextOutcome(selectedTest.result);
    setOutcomeNotes(selectedTest.notes ?? '');
    setOutcomeException(selectedTest.exceptionSummary ?? '');
    setOutcomeError('');
    window.setTimeout(() => detailCloseRef.current?.focus(), 0);
  }, [selectedTest]);

  useEffect(() => {
    if (!selectedTestId) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedTestId(null);
        detailOpenerRef.current?.focus?.();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [selectedTestId]);

  const openDetails = (testId: string, trigger?: HTMLElement | null) => {
    detailOpenerRef.current = trigger ?? (document.activeElement as HTMLElement | null);
    setSelectedTestId(testId);
  };

  const closeDetails = () => {
    setSelectedTestId(null);
    detailOpenerRef.current?.focus?.();
  };

  const kpiSummary = useMemo(() => {
    const total = tests.length;
    const pass = tests.filter((t) => t.result === 'Pass').length;
    const fail = tests.filter((t) => t.result === 'Fail').length;
    const partial = tests.filter((t) => t.result === 'Partial').length;
    const pendingReview = tests.filter(
      (t) => t.result === 'In Review' || t.result === 'Not Tested',
    ).length;
    return { total, pass, fail, partial, pendingReview };
  }, [tests]);

  const cycleOptions = useMemo(() => {
    const set = new Set<string>(tests.map((t) => t.cycle));
    return [
      { value: 'All', label: 'All Cycles' },
      ...Array.from(set).sort().map((c) => ({ value: c, label: c })),
    ];
  }, [tests]);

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
    'tested-desc': 'Tested ↓',
    'tested-asc': 'Tested ↑',
    'id-asc': 'Test ID',
    'control-asc': 'Control Code',
    result: 'Outcome',
  };

  const activeSecondaryFilters = useMemo<ActiveFilterChip[]>(() => {
    const items: ActiveFilterChip[] = [];
    if (controlFilter !== 'All') {
      const ctl = controls.find((c) => c.id === controlFilter);
      items.push({
        key: 'control',
        label: `Control: ${ctl?.code ?? controlFilter}`,
        onClear: () => setControlFilter('All'),
      });
    }
    if (cycleFilter !== 'All') {
      items.push({
        key: 'cycle',
        label: `Cycle: ${cycleFilter}`,
        onClear: () => setCycleFilter('All'),
      });
    }
    if (sortBy !== 'tested-desc') {
      items.push({
        key: 'sort',
        label: `Sort: ${sortLabelMap[sortBy]}`,
        onClear: () => setSortBy('tested-desc'),
      });
    }
    return items;
  }, [controlFilter, controls, cycleFilter, sortBy]);

  const secondaryFilterCount = activeSecondaryFilters.length;
  const mobileActiveFilterCount =
    secondaryFilterCount +
    (projectFilter !== 'All' ? 1 : 0) +
    (resultFilter !== 'All' ? 1 : 0);

  const hasActiveFilters =
    query.trim().length > 0 ||
    projectFilter !== 'All' ||
    resultFilter !== 'All' ||
    secondaryFilterCount > 0;

  const resetSecondaryFilters = () => {
    setControlFilter('All');
    setCycleFilter('All');
    setSortBy('tested-desc');
    setCurrentPage(1);
  };

  const resetFilters = () => {
    setQuery('');
    setProjectFilter('All');
    setControlFilter('All');
    setCycleFilter('All');
    setResultFilter('All');
    setSortBy('tested-desc');
    setCurrentPage(1);
  };

  const filteredTests = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = tests.filter((test) => {
      const liveControl = resolveControlForRecord(
        controls,
        test.controlId,
        test.controlCode,
      );
      const effectiveProjectIds =
        test.projectIds.length > 0
          ? test.projectIds
          : liveControl?.projectIds ?? [];

      if (
        projectFilter !== 'All' &&
        !effectiveProjectIds.includes(projectFilter)
      ) {
        return false;
      }
      if (controlFilter !== 'All' && test.controlId !== controlFilter) {
        return false;
      }
      if (cycleFilter !== 'All' && test.cycle !== cycleFilter) return false;
      if (resultFilter !== 'All' && test.result !== resultFilter) return false;

      if (!q) return true;
      const code = (liveControl?.code ?? test.controlCode).toLowerCase();
      const name = (liveControl?.name ?? test.controlName).toLowerCase();
      const projectMatch = effectiveProjectIds.some((pid) => {
        const pname = (projectNameById.get(pid) ?? '').toLowerCase();
        return pid.toLowerCase().includes(q) || pname.includes(q);
      });
      return (
        test.id.toLowerCase().includes(q) ||
        code.includes(q) ||
        name.includes(q) ||
        test.tester.toLowerCase().includes(q) ||
        test.cycle.toLowerCase().includes(q) ||
        (test.notes ?? '').toLowerCase().includes(q) ||
        (test.exceptionSummary ?? '').toLowerCase().includes(q) ||
        projectMatch
      );
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      const codeA =
        resolveControlForRecord(controls, a.controlId, a.controlCode)?.code ??
        a.controlCode;
      const codeB =
        resolveControlForRecord(controls, b.controlId, b.controlCode)?.code ??
        b.controlCode;

      switch (sortBy) {
        case 'tested-desc':
          return (b.testedDate ?? '').localeCompare(a.testedDate ?? '');
        case 'tested-asc':
          return (a.testedDate ?? '9999-99-99').localeCompare(
            b.testedDate ?? '9999-99-99',
          );
        case 'id-asc':
          return a.id.localeCompare(b.id, undefined, { numeric: true });
        case 'control-asc':
          return codeA.localeCompare(codeB, undefined, { numeric: true });
        case 'result': {
          const diff = RESULT_RANK[a.result] - RESULT_RANK[b.result];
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
    cycleFilter,
    projectFilter,
    projectNameById,
    query,
    resultFilter,
    sortBy,
    tests,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredTests.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  useEffect(() => {
    setCurrentPage(1);
  }, [
    query,
    projectFilter,
    controlFilter,
    cycleFilter,
    resultFilter,
    sortBy,
    pageSize,
  ]);

  const paginatedTests = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredTests.slice(start, start + pageSize);
  }, [filteredTests, pageSize, safePage]);

  const rangeStart =
    filteredTests.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const rangeEnd = Math.min(safePage * pageSize, filteredTests.length);
  const pageNumbers = useMemo(
    () => Array.from({ length: totalPages }, (_, idx) => idx + 1),
    [totalPages],
  );

  const handleSaveOutcome = () => {
    if (!selectedTest || !canEditControlTests) return;
    if (
      (nextOutcome === 'Fail' || nextOutcome === 'Partial') &&
      outcomeException.trim().length < 8
    ) {
      setOutcomeError(
        'Enter an exception summary (at least 8 characters) before recording Fail or Partial.',
      );
      return;
    }
    const isCompleted = COMPLETED_TEST_RESULTS.has(nextOutcome);
    onUpdateTestOutcome(selectedTest.id, nextOutcome, {
      notes: outcomeNotes.trim() || undefined,
      exceptionSummary: outcomeException.trim() || undefined,
      reviewer: isCompleted ? currentActorName : selectedTest.reviewer,
    });
    setOutcomeError('');
  };

  const formatProjectSummary = (pids: string[]) => {
    if (pids.length === 0) return 'Unassigned';
    if (pids.length === 1) return pids[0];
    return `${pids[0]} +${pids.length - 1}`;
  };

  const isReviewerRole =
    currentRole === 'auditor' ||
    currentRole === 'admin' ||
    currentRole === 'project_manager';

  const canViewEvidence = allowedViewIds.has('evidence');
  const canViewControls = allowedViewIds.has('controls');

  return (
    <div className="space-y-4">
      {/* 4-Card Test Execution KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <CompactStatCard
          label="Total Tests"
          value={kpiSummary.total}
          sublabel={scopeLabel ?? 'Visible test cycles'}
        />
        <CompactStatCard
          label="Pass"
          value={kpiSummary.pass}
          sublabel="Operating effectively"
          accent="green"
        />
        <CompactStatCard
          label="Exceptions"
          value={kpiSummary.fail + kpiSummary.partial}
          sublabel={`${kpiSummary.fail} fail · ${kpiSummary.partial} partial`}
        />
        <CompactStatCard
          label="In Review / Open"
          value={kpiSummary.pendingReview}
          sublabel="In review or not tested"
        />
      </div>

      {/* Compact Control Testing Filter Toolbar */}
      <CompactFilterToolbar
        searchValue={query}
        onSearchChange={setQuery}
        searchPlaceholder="Search tests, controls, testers..."
        searchAriaLabel="Search control tests"
        primaryFilters={
          <>
            {projects.length > 0 && (
              <ToolbarSelect
                inline
                ariaLabel="Filter by project"
                value={projectFilter}
                onChange={setProjectFilter}
                className="max-w-[190px]"
                options={projectOptions}
              />
            )}
            <ToolbarSelect
              inline
              ariaLabel="Filter by outcome"
              value={resultFilter}
              onChange={(v) => setResultFilter(v as 'All' | ControlTestResult)}
              options={[
                { value: 'All', label: 'All Outcomes' },
                ...TEST_RESULTS.map((r) => ({ value: r, label: r })),
              ]}
            />
          </>
        }
        mobilePrimaryFilters={
          <>
            {projects.length > 0 && (
              <ToolbarSelect
                id="ct-mobile-project"
                label="Project"
                value={projectFilter}
                onChange={setProjectFilter}
                options={projectOptions}
              />
            )}
            <ToolbarSelect
              id="ct-mobile-outcome"
              label="Outcome"
              value={resultFilter}
              onChange={(v) => setResultFilter(v as 'All' | ControlTestResult)}
              options={[
                { value: 'All', label: 'All Outcomes' },
                ...TEST_RESULTS.map((r) => ({ value: r, label: r })),
              ]}
            />
          </>
        }
        secondaryFilters={
          <>
            <ToolbarSelect
              id="ct-filter-control"
              label="Control"
              value={controlFilter}
              onChange={setControlFilter}
              options={controlOptions}
            />
            <ToolbarSelect
              id="ct-filter-cycle"
              label="Cycle"
              value={cycleFilter}
              onChange={setCycleFilter}
              options={cycleOptions}
            />
            <ToolbarSelect
              id="ct-filter-sort"
              label="Sort"
              value={sortBy}
              onChange={(v) => setSortBy(v as SortOption)}
              options={[
                { value: 'tested-desc', label: 'Tested ↓' },
                { value: 'tested-asc', label: 'Tested ↑' },
                { value: 'id-asc', label: 'Test ID' },
                { value: 'control-asc', label: 'Control Code' },
                { value: 'result', label: 'Outcome' },
              ]}
            />
          </>
        }
        activeSecondaryChips={activeSecondaryFilters}
        mobileActiveFilterCount={mobileActiveFilterCount}
        hasActiveFilters={hasActiveFilters}
        onClearSecondary={resetSecondaryFilters}
        onResetAll={resetFilters}
      />

      {/* Results Count & Scope Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[12.5px] text-[#5E6E66]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-[#141F1A] tabular-nums">
            Showing {rangeStart}–{rangeEnd} of {filteredTests.length} tests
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
        {!canEditControlTests && <StatusBadge label="Read-only" tone="neutral" />}
      </div>

      {/* Control Tests Table Card */}
      <section className="overflow-hidden rounded-2xl border border-[#E5EAE7] bg-white shadow-[var(--shadow-panel)]">
        {filteredTests.length === 0 ? (
          <EmptyState
            icon={ClipboardCheck}
            title={
              tests.length === 0 ? 'No control tests in scope' : 'No matching tests'
            }
            description={
              tests.length === 0
                ? 'Start a new control test cycle to begin tracking sample testing.'
                : 'Adjust your search term or reset filters to view control tests in your scope.'
            }
            actionLabel={
              tests.length > 0 && hasActiveFilters ? 'Reset Filters' : undefined
            }
            onAction={
              tests.length > 0 && hasActiveFilters ? resetFilters : undefined
            }
          />
        ) : (
          <>
            {/* Tablet & Desktop Table — zero horizontal scroll */}
            <div className="hidden md:block">
              <table className="w-full table-fixed border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#ECEFED] bg-[#F7F9F8] text-[11.5px] font-semibold text-[#5C6B64]">
                    <th className="w-[14%] py-2.5 pl-3.5 pr-2 xl:w-[11%] xl:pl-5">
                      Test ID
                    </th>
                    <th className="w-[38%] px-2.5 py-2.5 xl:w-[30%]">
                      Control
                    </th>
                    <th className="hidden px-2.5 py-2.5 xl:table-cell xl:w-[12%]">
                      Cycle
                    </th>
                    <th className="hidden px-2.5 py-2.5 xl:table-cell xl:w-[14%]">
                      Tester
                    </th>
                    <th className="w-[13%] px-2 py-2.5 text-right xl:w-[9%]">
                      Samples
                    </th>
                    <th className="w-[19%] px-2.5 py-2.5 xl:w-[12%]">
                      Outcome
                    </th>
                    <th className="w-[16%] py-2.5 pl-1.5 pr-3.5 text-right xl:w-[12%] xl:pr-5">
                      Tested
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F0] text-[12.5px]">
                  {paginatedTests.map((test) => {
                    const liveControl = resolveControlForRecord(
                      controls,
                      test.controlId,
                      test.controlCode,
                    );
                    const displayCode = liveControl?.code ?? test.controlCode;
                    const displayName = liveControl?.name ?? test.controlName;
                    const projectTooltip = test.projectIds
                      .map((pid) => {
                        const pname = projectNameById.get(pid);
                        return pname ? `${pid} · ${pname}` : pid;
                      })
                      .join('\n');

                    return (
                      <tr
                        key={test.id}
                        tabIndex={0}
                        role="button"
                        aria-label={`View details for ${test.id}: ${displayCode} ${displayName}`}
                        onClick={(e) => openDetails(test.id, e.currentTarget)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            openDetails(test.id, e.currentTarget);
                          }
                        }}
                        className="cursor-pointer align-middle transition-colors hover:bg-[#F6FAF8] focus-visible:bg-[#ECF7F1] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#118253]"
                      >
                        <td className="py-2.5 pl-3.5 pr-2 xl:pl-5">
                          <p className="truncate font-mono text-[12px] font-semibold text-[#118253] tabular-nums">
                            {test.id}
                          </p>
                          <p
                            title={projectTooltip}
                            className="mt-0.5 truncate font-mono text-[11px] text-[#6C7B74] tabular-nums"
                          >
                            {formatProjectSummary(test.projectIds)}
                          </p>
                        </td>

                        <td className="min-w-0 px-2.5 py-2.5">
                          <p
                            title={displayName}
                            className="truncate font-medium text-[#141F1A]"
                          >
                            {displayName}
                          </p>
                          <p
                            title={`${displayCode} · ${test.cycle} R${test.testingRound} · ${test.tester}`}
                            className="mt-0.5 truncate text-[11.5px] text-[#6C7B74]"
                          >
                            <span className="font-mono font-medium text-[#52615A]">
                              {displayCode}
                            </span>
                            <span className="mx-1 text-[#C1CCC6]" aria-hidden="true">
                              ·
                            </span>
                            <span>{test.evidenceIds.length} evidence</span>
                            <span className="xl:hidden">
                              <span className="mx-1 text-[#C1CCC6]" aria-hidden="true">
                                ·
                              </span>
                              {test.cycle} R{test.testingRound}
                              <span className="mx-1 text-[#C1CCC6]" aria-hidden="true">
                                ·
                              </span>
                              {test.tester}
                            </span>
                          </p>
                        </td>

                        <td className="hidden px-2.5 py-2.5 xl:table-cell">
                          <p className="truncate text-[#37463F]">
                            {test.cycle}
                          </p>
                          <p className="mt-0.5 font-mono text-[11px] text-[#6C7B74]">
                            Round {test.testingRound}
                          </p>
                        </td>

                        <td className="hidden px-2.5 py-2.5 xl:table-cell">
                          <p
                            title={test.tester}
                            className="truncate text-[#37463F]"
                          >
                            {test.tester}
                          </p>
                        </td>

                        <td className="px-2 py-2.5 text-right font-mono text-[12px] font-medium text-[#141F1A] tabular-nums">
                          {test.sampleSize}
                        </td>

                        <td className="px-2.5 py-2.5">
                          <StatusBadge
                            label={test.result}
                            tone={RESULT_TONE[test.result]}
                            className="px-2 py-0.5 text-[11px] leading-[18px]"
                          />
                        </td>

                        <td className="py-2.5 pl-1.5 pr-3.5 text-right xl:pr-5">
                          <p className="whitespace-nowrap font-mono text-[11.5px] text-[#52615A] tabular-nums">
                            {test.testedDate
                              ? formatShortDate(test.testedDate)
                              : 'Pending'}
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
              {paginatedTests.map((test) => {
                const liveControl = resolveControlForRecord(
                  controls,
                  test.controlId,
                  test.controlCode,
                );
                const displayCode = liveControl?.code ?? test.controlCode;
                const displayName = liveControl?.name ?? test.controlName;

                return (
                  <button
                    key={test.id}
                    type="button"
                    onClick={(e) => openDetails(test.id, e.currentTarget)}
                    className="flex w-full flex-col gap-2 px-4 py-3.5 text-left transition-colors hover:bg-[#F6FAF8] focus-visible:bg-[#ECF7F1] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#118253]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[12px] font-semibold text-[#118253]">
                            {test.id}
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
                            {formatProjectSummary(test.projectIds)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[13.5px] font-medium leading-snug text-[#141F1A]">
                          {displayName}
                        </p>
                      </div>
                      <StatusBadge
                        label={test.result}
                        tone={RESULT_TONE[test.result]}
                        className="shrink-0 px-2 py-0 text-[11px] leading-[18px]"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11.5px] text-[#5C6B64]">
                      <span>
                        {test.cycle} R{test.testingRound} · {test.tester}
                      </span>
                      <span className="font-mono tabular-nums">
                        {test.sampleSize} samples ·{' '}
                        {test.testedDate
                          ? formatShortDate(test.testedDate)
                          : 'Not tested'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Client-Side Pagination Footer */}
            <nav
              aria-label="Control testing pagination"
              className="flex flex-wrap items-center justify-between gap-3 border-t border-[#ECEFED] bg-[#FAFBFB] px-4 py-3 sm:px-5"
            >
              <div className="flex items-center gap-2 text-[12px] text-[#5C6B64]">
                <label htmlFor="tests-page-size" className="whitespace-nowrap">
                  Rows per page
                </label>
                <select
                  id="tests-page-size"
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
                  Page {safePage} of {totalPages}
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
      </section>

      {/* Test Details Centered Modal */}
      {selectedTest && (() => {
        const liveControl = resolveControlForRecord(
          controls,
          selectedTest.controlId,
          selectedTest.controlCode,
        );
        const displayCode = liveControl?.code ?? selectedTest.controlCode;
        const displayName = liveControl?.name ?? selectedTest.controlName;
        const linkedEvidence = evidence.filter(
          (e) =>
            selectedTest.evidenceIds.includes(e.id) ||
            e.controlId === selectedTest.controlId,
        );

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="test-detail-title"
          >
            <button
              type="button"
              onClick={closeDetails}
              aria-label="Close test details backdrop"
              className="fixed inset-0 bg-[#141F1A]/35 backdrop-blur-[1px]"
            />
            <div className="relative z-10 flex max-h-[90dvh] w-full max-w-[600px] flex-col overflow-hidden rounded-2xl border border-[#E5EAE7] bg-white shadow-xl">
              <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#E5EAE7] px-5 py-4 sm:px-6">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[12px] font-semibold text-[#118253] tabular-nums">
                      {selectedTest.id}
                    </span>
                    <span className="rounded-md bg-[#F3F6F4] px-2 py-0.5 font-mono text-[11px] font-medium text-[#52615A]">
                      {displayCode}
                    </span>
                    <StatusBadge
                      label={selectedTest.result}
                      tone={RESULT_TONE[selectedTest.result]}
                      className="px-2 py-0 text-[11px] leading-[18px]"
                    />
                  </div>
                  <h2
                    id="test-detail-title"
                    className="mt-1.5 text-[17px] font-semibold leading-snug text-[#141F1A]"
                  >
                    {displayName}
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
                    <dt className="text-[11.5px] text-[#6C7B74]">Cycle & Round</dt>
                    <dd className="mt-0.5 font-medium text-[#141F1A]">
                      {selectedTest.cycle} · R{selectedTest.testingRound}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11.5px] text-[#6C7B74]">Sample Size</dt>
                    <dd className="mt-0.5 font-mono font-medium text-[#141F1A] tabular-nums">
                      {selectedTest.sampleSize} items
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11.5px] text-[#6C7B74]">Tester</dt>
                    <dd className="mt-0.5 font-medium text-[#141F1A]">
                      {selectedTest.tester}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11.5px] text-[#6C7B74]">Tested Date</dt>
                    <dd className="mt-0.5 font-mono text-[12.5px] font-medium text-[#141F1A] tabular-nums">
                      {selectedTest.testedDate
                        ? formatShortDate(selectedTest.testedDate)
                        : 'Not tested'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11.5px] text-[#6C7B74]">Reviewer</dt>
                    <dd className="mt-0.5 font-medium text-[#141F1A]">
                      {selectedTest.reviewer ?? 'Pending review'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11.5px] text-[#6C7B74]">Reviewed Date</dt>
                    <dd className="mt-0.5 font-mono text-[12.5px] font-medium text-[#141F1A] tabular-nums">
                      {selectedTest.reviewedDate
                        ? formatShortDate(selectedTest.reviewedDate)
                        : '—'}
                    </dd>
                  </div>
                </dl>

                {selectedTest.sampleDetails && (
                  <div>
                    <h3 className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#6C7B74]">
                      Sample Selection
                    </h3>
                    <p className="mt-1 text-[13px] text-[#2A3831]">
                      {selectedTest.sampleDetails}
                    </p>
                  </div>
                )}

                <div>
                  <h3 className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#6C7B74]">
                    Linked Projects
                  </h3>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    {selectedTest.projectIds.map((pid) => {
                      const pname = projectNameById.get(pid);
                      return (
                        <span
                          key={pid}
                          className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-[#E5EAE7] bg-[#FAFBFB] px-2.5 py-1 text-[12px]"
                        >
                          <span className="font-mono font-semibold text-[#118253]">
                            {pid}
                          </span>
                          {pname && (
                            <span className="truncate text-[#2A3831]">
                              {pname}
                            </span>
                          )}
                        </span>
                      );
                    })}
                    {canViewControls && liveControl && (
                      <button
                        type="button"
                        onClick={() => {
                          closeDetails();
                          onNavigate('controls');
                        }}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[12px] font-semibold text-[#118253] hover:bg-[#ECF7F1]"
                      >
                        Open Controls
                        <ArrowRight className="h-3 w-3" strokeWidth={2.2} />
                      </button>
                    )}
                  </div>
                </div>

                {/* Linked Evidence */}
                {canViewEvidence && (
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#6C7B74]">
                        Associated Evidence ({linkedEvidence.length})
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          closeDetails();
                          onNavigate('evidence');
                        }}
                        className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#118253] hover:text-[#0C6842]"
                      >
                        Evidence Queue
                        <ArrowRight className="h-3 w-3" strokeWidth={2.3} />
                      </button>
                    </div>
                    {linkedEvidence.length === 0 ? (
                      <p className="mt-1.5 rounded-xl bg-[#F6F8F7] px-3.5 py-2.5 text-[12.5px] text-[#6C7B74]">
                        No evidence artifacts linked in your scope.
                      </p>
                    ) : (
                      <div className="mt-1.5 divide-y divide-[#EEF2F0] rounded-xl border border-[#E5EAE7] bg-white">
                        {linkedEvidence.map((evd) => (
                          <div
                            key={evd.id}
                            className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-[12.5px]"
                          >
                            <div className="min-w-0">
                              <span className="font-mono text-[11.5px] font-semibold text-[#118253]">
                                {evd.id}
                              </span>
                              <p className="truncate font-medium text-[#141F1A]">
                                {evd.title}
                              </p>
                            </div>
                            <StatusBadge
                              label={evd.status}
                              tone={EVIDENCE_TONE[evd.status]}
                              className="shrink-0 px-2 py-0 text-[11px] leading-[18px]"
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Controlled Outcome Update / Review Section */}
                {canEditControlTests ? (
                  <div className="space-y-3 rounded-xl border border-[#DCE4DF] bg-[#F7FAF8] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-[12.5px] font-semibold text-[#141F1A]">
                        {isReviewerRole
                          ? 'Update Test Outcome & Review'
                          : 'Record Test Update'}
                      </h3>
                      <span className="text-[11px] text-[#5C6B64]">
                        Syncs with Controls effectiveness
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <FormField id="detail-outcome-select" label="Outcome">
                        <select
                          id="detail-outcome-select"
                          value={nextOutcome}
                          onChange={(e) => {
                            setNextOutcome(e.target.value as ControlTestResult);
                            if (outcomeError) setOutcomeError('');
                          }}
                          className={`${SELECT_CLASS} bg-white`}
                        >
                          {TEST_RESULTS.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      </FormField>

                      <div className="flex items-end">
                        {selectedTest.result === 'Not Tested' && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateTestOutcome(selectedTest.id, 'In Review', {
                                notes: outcomeNotes.trim() || undefined,
                                exceptionSummary:
                                  outcomeException.trim() || undefined,
                              })
                            }
                            className="h-10 w-full rounded-xl border border-[#118253]/40 bg-white px-3 text-[12.5px] font-semibold text-[#118253] transition-colors hover:bg-[#ECF7F1]"
                          >
                            Submit for Review
                          </button>
                        )}
                      </div>
                    </div>

                    <FormField id="detail-outcome-notes" label="Test notes">
                      <textarea
                        id="detail-outcome-notes"
                        rows={2}
                        value={outcomeNotes}
                        onChange={(e) => setOutcomeNotes(e.target.value)}
                        placeholder="Add testing observations or verification details..."
                        className="w-full resize-none rounded-xl border border-[#DFE6E2] bg-white px-3 py-2 text-[13px] text-[#141F1A] placeholder-[#8A9791] focus:border-[#118253] focus:outline-none"
                      />
                    </FormField>

                    <FormField
                      id="detail-outcome-exception"
                      label={
                        nextOutcome === 'Fail' || nextOutcome === 'Partial'
                          ? 'Exception summary (required)'
                          : 'Exception summary'
                      }
                      error={outcomeError}
                    >
                      <textarea
                        id="detail-outcome-exception"
                        rows={2}
                        value={outcomeException}
                        onChange={(e) => {
                          setOutcomeException(e.target.value);
                          if (outcomeError) setOutcomeError('');
                        }}
                        placeholder="Document exceptions or gaps identified during sampling..."
                        className="w-full resize-none rounded-xl border border-[#DFE6E2] bg-white px-3 py-2 text-[13px] text-[#141F1A] placeholder-[#8A9791] focus:border-[#118253] focus:outline-none"
                      />
                    </FormField>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleSaveOutcome}
                        className="rounded-xl bg-[#118253] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#0C6842] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#118253]"
                      >
                        Save Outcome
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2 rounded-xl border border-[#E5EAE7] bg-[#F6F8F7] p-3.5 text-[13px]">
                    <p className="text-[#2A3831]">
                      {selectedTest.notes || 'No test notes recorded.'}
                    </p>
                    {selectedTest.exceptionSummary && (
                      <p className="rounded-lg bg-[#FEECEB] px-3 py-2 text-[12.5px] font-medium text-[#B42318]">
                        Exception: {selectedTest.exceptionSummary}
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[#E5EAE7] bg-[#FAFBFB] px-5 py-3.5 sm:px-6">
                {canEditControlTests ? (
                  <>
                    <span className="text-[12px] text-[#65756E]">
                      Updates sync across Controls & Dashboard in session state.
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const target = selectedTest;
                          closeDetails();
                          setEditingTest(target);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#DFE6E2] bg-white px-3.5 py-2 text-[13px] font-medium text-[#141F1A] transition-colors hover:bg-[#F3F6F4]"
                      >
                        <Pencil className="h-3.5 w-3.5" strokeWidth={2.2} />
                        Edit Test
                      </button>
                      <button
                        type="button"
                        onClick={closeDetails}
                        className="rounded-xl bg-[#118253] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#0C6842]"
                      >
                        Close
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="inline-flex items-center gap-2 text-[12px] font-medium text-[#52615A]">
                      <Lock className="h-3.5 w-3.5 text-[#788780]" strokeWidth={2} />
                      <span>Read-only access in this role</span>
                    </div>
                    <button
                      type="button"
                      onClick={closeDetails}
                      className="rounded-xl border border-[#DFE6E2] bg-white px-4 py-2 text-[13px] font-medium text-[#141F1A] hover:bg-[#F3F6F4]"
                    >
                      Close
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Start / Edit Control Test Modal */}
      <ControlTestFormModal
        isOpen={(isCreateModalOpen && canCreateControlTests) || Boolean(editingTest && canEditControlTests)}
        mode={editingTest ? 'edit' : 'create'}
        initialTest={editingTest}
        controls={controls}
        projects={projects}
        evidence={evidence}
        nextSequenceNumber={nextSequenceNumber}
        currentActorName={currentActorName}
        ownerOptions={ownerOptions}
        onClose={() => {
          setEditingTest(null);
          onCloseCreateModal();
        }}
        onSave={onSaveTest}
      />
    </div>
  );
}
