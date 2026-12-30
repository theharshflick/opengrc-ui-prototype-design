import type {
  ControlEffectiveness,
  ControlItem,
  ControlTestItem,
  ControlTestResult,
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
