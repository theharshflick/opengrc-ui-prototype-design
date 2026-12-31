import type {
  ControlEffectiveness,
  ControlItem,
  ControlTestItem,
  ControlTestResult,
  ControlTestReviewNote,
  ControlTestSampleRow,
  ControlTestSampleStatus,
  EvidenceArtifactType,
  EvidenceItem,
  EvidenceStatus,
} from '../types/grc';

export const TEST_RESULTS: readonly ControlTestResult[] = [
  'Not Tested',
  'In Review',
  'Pass',
  'Partial',
  'Fail',
] as const;

export const COMPLETED_TEST_RESULTS: ReadonlySet<ControlTestResult> = new Set([
  'Pass',
  'Partial',
  'Fail',
]);

export const TEST_CYCLES: readonly string[] = [
  'Q4 2026',
  'Q3 2026',
  'Q1 2027',
  'Annual 2026',
] as const;

export const EVIDENCE_STATUSES: readonly EvidenceStatus[] = [
  'Pending',
  'Submitted',
  'Under Review',
  'Accepted',
  'Rejected',
] as const;

export const EVIDENCE_ARTIFACT_TYPES: readonly EvidenceArtifactType[] = [
  'Policy PDF',
  'System Export',
  'Access Log',
  'Attestation',
  'Screenshot',
] as const;

/**
 * Strict evidence status workflow:
 * Pending -> Submitted -> Under Review -> Accepted / Rejected
 * Rejected ("Request Revision") -> Submitted (resubmission)
 */
export const ALLOWED_EVIDENCE_TRANSITIONS: Record<
  EvidenceStatus,
  readonly EvidenceStatus[]
> = {
  Pending: ['Submitted'],
  Submitted: ['Under Review'],
  'Under Review': ['Accepted', 'Rejected'],
  Rejected: ['Submitted'],
  Accepted: [],
};

export function canTransitionEvidenceStatus(
  current: EvidenceStatus,
  next: EvidenceStatus,
): boolean {
  return ALLOWED_EVIDENCE_TRANSITIONS[current].includes(next);
}

/**
 * Resolves a control using immutable controlId first, falling back to controlCode
 * for backward compatibility with legacy mock references.
 */
export function resolveControlForRecord(
  controls: ControlItem[],
  controlId?: string,
  controlCode?: string,
): ControlItem | undefined {
  if (controlId) {
    const byId = controls.find((c) => c.id === controlId);
    if (byId) return byId;
  }
  if (controlCode) {
    return controls.find((c) => c.code === controlCode);
  }
  return undefined;
}

export function getEffectiveProjectIds(
  recordProjectIds: string[],
  control?: ControlItem,
): string[] {
  if (recordProjectIds.length > 0) return recordProjectIds;
  return control?.projectIds ?? [];
}

export function filterControlTestsByScope(
  tests: ControlTestItem[],
  controls: ControlItem[],
  visibleControlTestIds: 'all' | 'by-project' | string[],
  visibleProjectIds: 'all' | string[],
): ControlTestItem[] {
  if (visibleControlTestIds === 'all') return tests;
  if (visibleControlTestIds === 'by-project') {
    if (visibleProjectIds === 'all') return tests;
    const allowedProjects = new Set(visibleProjectIds);
    return tests.filter((test) => {
      const control = resolveControlForRecord(
        controls,
        test.controlId,
        test.controlCode,
      );
      const pids = getEffectiveProjectIds(test.projectIds, control);
      return pids.some((pid) => allowedProjects.has(pid));
    });
  }
  const allowedIds = new Set(visibleControlTestIds);
  return tests.filter((test) => allowedIds.has(test.id));
}

export function filterEvidenceByScope(
  evidence: EvidenceItem[],
  controls: ControlItem[],
  visibleEvidenceIds: 'all' | 'by-project' | string[],
  visibleProjectIds: 'all' | string[],
): EvidenceItem[] {
  if (visibleEvidenceIds === 'all') return evidence;
  if (visibleEvidenceIds === 'by-project') {
    if (visibleProjectIds === 'all') return evidence;
    const allowedProjects = new Set(visibleProjectIds);
    return evidence.filter((evd) => {
      const control = resolveControlForRecord(
        controls,
        evd.controlId,
        evd.controlCode,
      );
      const pids = getEffectiveProjectIds(evd.projectIds, control);
      return pids.some((pid) => allowedProjects.has(pid));
    });
  }
  const allowedIds = new Set(visibleEvidenceIds);
  return evidence.filter((evd) => allowedIds.has(evd.id));
}

export function mapTestResultToEffectiveness(
  result: ControlTestResult,
): ControlEffectiveness {
  switch (result) {
    case 'Pass':
      return 'Effective';
    case 'Fail':
      return 'Ineffective';
    case 'Partial':
      return 'Partially Effective';
    case 'In Review':
    case 'Not Tested':
    default:
      return 'Pending Review';
  }
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

export function isRecordInProjectScope(
  projectIds: string[],
  visibleProjectIds: 'all' | string[],
): boolean {
  if (visibleProjectIds === 'all') return true;
  const allowed = new Set(visibleProjectIds);
  return projectIds.some((pid) => allowed.has(pid));
}

export const MAX_DEMO_SAMPLE_GRID_ROWS = 50;

export const SAMPLE_STATUS_OPTIONS: readonly ControlTestSampleStatus[] = [
  'Pending',
  'Pass',
  'Exception',
  'N/A',
] as const;

/**
 * Determines whether a control test is considered published for edit-reason rules.
 * Existing mock records without an explicit `published` flag default to published
 * when they have progressed past `Not Tested`.
 */
export function isTestPublished(
  test: Pick<ControlTestItem, 'published' | 'result'>,
): boolean {
  return test.published !== undefined ? test.published : test.result !== 'Not Tested';
}

export function getOpenReviewNotes(
  test: Pick<ControlTestItem, 'reviewNotes'>,
): ControlTestReviewNote[] {
  return (test.reviewNotes ?? []).filter((note) => note.status === 'Open');
}

export function canReviewerSignOffTest(
  test: Pick<ControlTestItem, 'reviewNotes'>,
): { ok: boolean; openNotesCount: number } {
  const openNotesCount = getOpenReviewNotes(test).length;
  return { ok: openNotesCount === 0, openNotesCount };
}

export function hasAnyTestSignOff(
  test: Pick<ControlTestItem, 'preparerSignOff' | 'reviewerSignOff'>,
): boolean {
  return Boolean(test.preparerSignOff || test.reviewerSignOff);
}

/**
 * Builds deterministic sample rows for the interactive per-sample testing grid,
 * preserving any previously recorded sample data by index.
 */
export function buildSampleRows(
  sampleSize: number,
  controlCode: string,
  existing?: ControlTestSampleRow[],
): ControlTestSampleRow[] {
  const count = Math.max(0, Math.min(MAX_DEMO_SAMPLE_GRID_ROWS, Math.round(sampleSize)));
  const rows: ControlTestSampleRow[] = [];
  for (let i = 0; i < count; i++) {
    const prev = existing?.[i];
    const num = String(i + 1).padStart(2, '0');
    rows.push({
      id: prev?.id ?? `SMP-${num}`,
      label: prev?.label ?? `Sample ${num}`,
      reference: prev?.reference ?? `${controlCode}-${num}`,
      attributeChecked: prev?.attributeChecked ?? 'Control evidence verified',
      status: prev?.status ?? 'Pending',
      note: prev?.note ?? '',
    });
  }
  return rows;
}

export function sampleRowsEqual(
  a?: ControlTestSampleRow[],
  b?: ControlTestSampleRow[],
): boolean {
  const left = a ?? [];
  const right = b ?? [];
  if (left.length !== right.length) return false;
  for (let i = 0; i < left.length; i++) {
    if (
      left[i].id !== right[i].id ||
      left[i].status !== right[i].status ||
      (left[i].reference ?? '').trim() !== (right[i].reference ?? '').trim() ||
      (left[i].attributeChecked ?? '').trim() !==
        (right[i].attributeChecked ?? '').trim() ||
      (left[i].note ?? '').trim() !== (right[i].note ?? '').trim()
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Returns true when substantive testing parameters or outcomes changed in a way
 * that requires clearing existing preparer/reviewer sign-offs.
 */
export function hasSignOffInvalidatingChanges(
  existing: ControlTestItem,
  next: ControlTestItem,
): boolean {
  return (
    existing.result !== next.result ||
    existing.sampleSize !== next.sampleSize ||
    (existing.sampleDetails ?? '').trim() !== (next.sampleDetails ?? '').trim() ||
    (existing.dueDate ?? '') !== (next.dueDate ?? '') ||
    (existing.notes ?? '').trim() !== (next.notes ?? '').trim() ||
    (existing.exceptionSummary ?? '').trim() !==
      (next.exceptionSummary ?? '').trim() ||
    Boolean(existing.effectiveWithExceptions) !==
      Boolean(next.effectiveWithExceptions) ||
    (existing.effectiveWithExceptionsJustification ?? '').trim() !==
      (next.effectiveWithExceptionsJustification ?? '').trim() ||
    !sampleRowsEqual(existing.samples, next.samples)
  );
}

