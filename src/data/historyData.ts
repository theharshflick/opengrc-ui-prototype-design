import type {
  ControlTestItem,
  HistoryEntityType,
  HistoryEntry,
  HistoryEventSource,
  HistoryEventTone,
  ProjectItem,
  SettingsAuditEntry,
} from '../types/grc';
import { PROJECT_TRANSITION_ACTION_LABELS } from '../utils/projectLifecycle';

export const HISTORY_ENTITY_LABELS: Record<HistoryEntityType, string> = {
  project: 'Project',
  risk: 'Risk',
  control: 'Control',
  'control-test': 'Control Test',
  issue: 'Issue / Action',
  evidence: 'Evidence',
  'project-type': 'Project Type',
  settings: 'Settings',
};

export const HISTORY_SOURCE_LABELS: Record<HistoryEventSource, string> = {
  'demo-seed': 'Demo sample',
  metadata: 'Latest metadata',
  session: 'Session update',
};

export const HISTORY_ENTITY_TONES: Record<HistoryEntityType, HistoryEventTone> = {
  project: 'indigo',
  risk: 'warning',
  control: 'success',
  'control-test': 'info',
  issue: 'danger',
  evidence: 'neutral',
  'project-type': 'indigo',
  settings: 'neutral',
};

/**
 * Curated frontend-only demo history entries aligned to existing mock record IDs,
 * actors, and dates in `mockData.ts`. These are illustrative prototype entries —
 * not persisted server audit logs or complete historical records.
 */
export const INITIAL_HISTORY_EVENTS: HistoryEntry[] = [
  {
    id: 'HIS-1024',
    entityType: 'control-test',
    entityId: 'TST-511',
    entityLabel: 'CM-06 · Peer Approval Gate for Config Changes',
    action: 'Test submitted for review',
    summary: 'Q4 R2 validation cycle moved to In Review with open review note RN-104.',
    actor: 'Thomas Alvarez',
    timestamp: '2026-12-27T14:20:00Z',
    projectIds: ['PRJ-201', 'PRJ-202'],
    source: 'demo-seed',
    tone: 'info',
  },
  {
    id: 'HIS-1023',
    entityType: 'control-test',
    entityId: 'TST-504',
    entityLabel: 'BC-02 · Disaster Recovery Simulation',
    action: 'Test submitted for review',
    summary: 'Annual DR tabletop test cycle entered review pending sign-off note RN-105.',
    actor: 'Marcus Chen',
    timestamp: '2026-12-26T16:10:00Z',
    projectIds: ['PRJ-202'],
    source: 'demo-seed',
    tone: 'warning',
  },
  {
    id: 'HIS-1022',
    entityType: 'issue',
    entityId: 'ISS-307',
    entityLabel: 'Overdue access review exception follow-up',
    action: 'Issue record updated',
    summary: 'Updated remediation progress note and target follow-up status (demo record).',
    actor: 'David Park',
    timestamp: '2026-12-26T11:05:00Z',
    projectIds: ['PRJ-203'],
    source: 'demo-seed',
    tone: 'warning',
  },
  {
    id: 'HIS-1021',
    entityType: 'issue',
    entityId: 'ISS-309',
    entityLabel: 'Billing processor vendor bridge letter follow-up',
    action: 'Issue record updated',
    summary: 'Follow-up tracked against Q1 Critical Vendor Risk Review (PRJ-203).',
    actor: 'David Park',
    timestamp: '2026-12-24T15:30:00Z',
    projectIds: ['PRJ-203'],
    source: 'demo-seed',
    tone: 'info',
  },
  {
    id: 'HIS-1020',
    entityType: 'control-test',
    entityId: 'TST-503',
    entityLabel: 'CM-06 · Peer Approval Gate for Config Changes',
    action: 'Outcome reviewed',
    summary: 'Completed Q4 test review recorded with Pass result.',
    actor: 'Claire Dubois',
    timestamp: '2026-12-23T10:45:00Z',
    projectIds: ['PRJ-201', 'PRJ-205'],
    source: 'demo-seed',
    tone: 'success',
  },
  {
    id: 'HIS-1019',
    entityType: 'evidence',
    entityId: 'EVD-805',
    entityLabel: 'GitHub Branch Protection Rule Export',
    action: 'Evidence submitted',
    summary: 'System export attached for CM-06 verification queue.',
    actor: 'Thomas Alvarez',
    timestamp: '2026-12-22T09:15:00Z',
    projectIds: ['PRJ-201'],
    source: 'demo-seed',
    tone: 'info',
  },
  {
    id: 'HIS-1018',
    entityType: 'issue',
    entityId: 'ISS-304',
    entityLabel: 'Remediation audit verification',
    action: 'Auditor review recorded',
    summary: 'Independent verification date logged on issue record (demo data).',
    actor: 'Claire Dubois',
    timestamp: '2026-12-21T16:40:00Z',
    projectIds: ['PRJ-201'],
    source: 'demo-seed',
    tone: 'success',
  },
  {
    id: 'HIS-1017',
    entityType: 'control-test',
    entityId: 'TST-502',
    entityLabel: 'DG-07 · Automated Non-Production Data Purge',
    action: 'Outcome reviewed',
    summary: 'Reviewed Q4 control test execution with Pass result (18 samples).',
    actor: 'Claire Dubois',
    timestamp: '2026-12-21T13:20:00Z',
    projectIds: ['PRJ-201', 'PRJ-204'],
    source: 'demo-seed',
    tone: 'success',
  },
  {
    id: 'HIS-1016',
    entityType: 'evidence',
    entityId: 'EVD-801',
    entityLabel: 'Q4 Okta Offboarding Audit Export',
    action: 'Evidence under review',
    summary: 'Access log artifact queued for AC-04 auditor verification.',
    actor: 'Nadia Okafor',
    timestamp: '2026-12-21T09:00:00Z',
    projectIds: ['PRJ-201', 'PRJ-202'],
    source: 'demo-seed',
    tone: 'indigo',
  },
  {
    id: 'HIS-1015',
    entityType: 'issue',
    entityId: 'ISS-310',
    entityLabel: 'Closed remediation verification',
    action: 'Auditor review recorded',
    summary: 'Resolution reviewed and logged on ISS-310 (demo record).',
    actor: 'Claire Dubois',
    timestamp: '2026-12-20T17:15:00Z',
    projectIds: ['PRJ-201'],
    source: 'demo-seed',
    tone: 'success',
  },
  {
    id: 'HIS-1014',
    entityType: 'control-test',
    entityId: 'TST-501',
    entityLabel: 'AC-04 · Automated User Deprovisioning (24h)',
    action: 'Outcome reviewed',
    summary: 'Completed Q4 test review recorded with Fail result (25 samples).',
    actor: 'Claire Dubois',
    timestamp: '2026-12-20T14:00:00Z',
    projectIds: ['PRJ-201', 'PRJ-202'],
    source: 'demo-seed',
    tone: 'danger',
  },
  {
    id: 'HIS-1013',
    entityType: 'evidence',
    entityId: 'EVD-803',
    entityLabel: 'S3 Lifecycle Policy Configuration Snapshot',
    action: 'Evidence accepted',
    summary: 'Screenshot verified and accepted for DG-07.',
    actor: 'Claire Dubois',
    timestamp: '2026-12-20T11:30:00Z',
    projectIds: ['PRJ-204'],
    source: 'demo-seed',
    tone: 'success',
  },
  {
    id: 'HIS-1012',
    entityType: 'evidence',
    entityId: 'EVD-802',
    entityLabel: 'Signed Information Security Policy v3.2',
    action: 'Evidence accepted',
    summary: 'Policy attestation accepted for HR-03.',
    actor: 'Claire Dubois',
    timestamp: '2026-12-19T15:10:00Z',
    projectIds: ['PRJ-201', 'PRJ-202'],
    source: 'demo-seed',
    tone: 'success',
  },
  {
    id: 'HIS-1011',
    entityType: 'control',
    entityId: 'CTL-01',
    entityLabel: 'AC-04 · Automated User Deprovisioning (24h)',
    action: 'Control test date recorded',
    summary: 'Last tested date reflected from Q4 testing cycle (2026-12-18).',
    actor: 'Nadia Okafor',
    timestamp: '2026-12-18',
    projectIds: ['PRJ-201', 'PRJ-202'],
    source: 'demo-seed',
    tone: 'warning',
  },
  {
    id: 'HIS-1010',
    entityType: 'control-test',
    entityId: 'TST-510',
    entityLabel: 'LG-05 · Regulatory Filing Review',
    action: 'Outcome reviewed',
    summary: 'Reviewed LG-05 test cycle with Pass result (note RN-102 resolved; RN-101 open).',
    actor: 'Claire Dubois',
    timestamp: '2026-12-16',
    projectIds: ['PRJ-204'],
    source: 'demo-seed',
    tone: 'success',
  },
  {
    id: 'HIS-1009',
    entityType: 'project-type',
    entityId: 'PT-01',
    entityLabel: 'SOC 2 Readiness',
    action: 'Project type updated',
    summary: 'Template metadata last updated in Project Types & Settings (demo seed).',
    actor: 'Elena Vance',
    timestamp: '2026-12-15',
    source: 'demo-seed',
    tone: 'indigo',
  },
  {
    id: 'HIS-1008',
    entityType: 'project-type',
    entityId: 'PT-02',
    entityLabel: 'ISO 27001 Surveillance',
    action: 'Project type updated',
    summary: 'Template metadata last updated in Project Types & Settings (demo seed).',
    actor: 'Elena Vance',
    timestamp: '2026-12-12',
    source: 'demo-seed',
    tone: 'indigo',
  },
  {
    id: 'HIS-1007',
    entityType: 'risk',
    entityId: 'RSK-1042',
    entityLabel: 'Delayed vendor SOC 2 report renewal',
    action: 'Risk tracked in register',
    summary: 'High inherent risk linked to Q1 Critical Vendor Risk Review (PRJ-203).',
    actor: 'David Park',
    timestamp: '2026-11-18',
    projectIds: ['PRJ-203'],
    source: 'demo-seed',
    tone: 'warning',
  },
  {
    id: 'HIS-1006',
    entityType: 'risk',
    entityId: 'RSK-1041',
    entityLabel: 'Incomplete offboarding revocation on analytics DB',
    action: 'Risk tracked in register',
    summary: 'Linked to access control AC-04 across SOC 2 and ISO 27001 engagements.',
    actor: 'Nadia Okafor',
    timestamp: '2026-11-12',
    projectIds: ['PRJ-201', 'PRJ-202'],
    source: 'demo-seed',
    tone: 'danger',
  },
  {
    id: 'HIS-1005',
    entityType: 'project',
    entityId: 'PRJ-203',
    entityLabel: 'Q1 Critical Vendor Risk Review',
    action: 'Project initiated',
    summary: 'Recorded project start date (2026-11-10) in prototype portfolio.',
    actor: 'David Park',
    timestamp: '2026-11-10',
    projectIds: ['PRJ-203'],
    source: 'demo-seed',
    tone: 'indigo',
  },
  {
    id: 'HIS-1004',
    entityType: 'project',
    entityId: 'PRJ-202',
    entityLabel: 'ISO 27001:2022 Surveillance Audit',
    action: 'Project initiated',
    summary: 'Recorded project start date (2026-10-01) in prototype portfolio.',
    actor: 'Hannah Lindqvist',
    timestamp: '2026-10-01',
    projectIds: ['PRJ-202'],
    source: 'demo-seed',
    tone: 'indigo',
  },
  {
    id: 'HIS-1003',
    entityType: 'project',
    entityId: 'PRJ-201',
    entityLabel: 'SOC 2 Type II Annual Renewal',
    action: 'Project initiated',
    summary: 'Recorded project start date (2026-09-15) in prototype portfolio.',
    actor: 'Elena Vance',
    timestamp: '2026-09-15',
    projectIds: ['PRJ-201'],
    source: 'demo-seed',
    tone: 'indigo',
  },
  {
    id: 'HIS-1002',
    entityType: 'project',
    entityId: 'PRJ-204',
    entityLabel: 'GDPR Cross-Border Transfer Assessment',
    action: 'Project initiated',
    summary: 'Recorded project start date (2026-08-20) in prototype portfolio.',
    actor: 'Hannah Lindqvist',
    timestamp: '2026-08-20',
    projectIds: ['PRJ-204'],
    source: 'demo-seed',
    tone: 'indigo',
  },
  {
    id: 'HIS-1001',
    entityType: 'project',
    entityId: 'PRJ-205',
    entityLabel: 'Production Access Continuous Monitoring',
    action: 'Project initiated',
    summary: 'Recorded project start date (2026-07-01) in prototype portfolio.',
    actor: 'Elena Vance',
    timestamp: '2026-07-01',
    projectIds: ['PRJ-205'],
    source: 'demo-seed',
    tone: 'indigo',
  },
];

function parseTimestampMs(raw: string): number {
  const parsed = Date.parse(raw);
  if (Number.isNaN(parsed)) return 0;
  return parsed;
}

/**
 * Formats an ISO timestamp or YYYY-MM-DD string cleanly without fabricating times
 * when only a date is available.
 */
export function formatHistoryTimestamp(raw: string): string {
  if (!raw) return '—';
  const hasTime = /T\d{2}:\d{2}/.test(raw);
  const parsed = new Date(raw.includes('T') ? raw : `${raw}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return raw;

  const datePart = parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  if (!hasTime) return datePart;

  const timePart = parsed.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'UTC',
  });
  return `${datePart} · ${timePart} UTC`;
}

export interface MergeHistoryInput {
  baseEvents: HistoryEntry[];
  projects: ProjectItem[];
  controlTests: ControlTestItem[];
  settingsAudit: SettingsAuditEntry[];
}

/**
 * Combines centralized demo/session history entries with latest available
 * G-03 lifecycle metadata, G-04 testing/sign-off metadata, and Settings audit
 * entries. Only latest metadata fields actually present on records are surfaced;
 * this does not fabricate intermediate historical transitions.
 */
export function mergeAndSortHistoryEntries({
  baseEvents,
  projects,
  controlTests,
  settingsAudit,
}: MergeHistoryInput): HistoryEntry[] {
  const dedupeKeys = new Set<string>();
  const combined: HistoryEntry[] = [];

  const pushUnique = (entry: HistoryEntry) => {
    const key = [
      entry.entityType,
      entry.entityId,
      entry.action,
      entry.timestamp.slice(0, 10),
      entry.summary,
      entry.reason ?? '',
    ].join('|');
    if (dedupeKeys.has(key)) return;
    dedupeKeys.add(key);
    combined.push(entry);
  };

  for (const ev of baseEvents) {
    pushUnique(ev);
  }

  // Latest G-03 lifecycle transition metadata (only when present on the record)
  for (const project of projects) {
    if (project.lastTransitionAction && project.lastTransitionAt) {
      pushUnique({
        id: `META-PRJ-${project.id}-${project.lastTransitionAt}`,
        entityType: 'project',
        entityId: project.id,
        entityLabel: project.name,
        action: PROJECT_TRANSITION_ACTION_LABELS[project.lastTransitionAction],
        summary: `Latest lifecycle transition metadata recorded on ${project.id} (status: ${project.status}).`,
        actor: project.lastTransitionBy ?? 'Demo User',
        timestamp: project.lastTransitionAt,
        projectIds: [project.id],
        reason: project.lastTransitionReason,
        source: 'metadata',
        tone:
          project.lastTransitionAction === 'reopen' ||
          project.lastTransitionAction === 'backward'
            ? 'warning'
            : project.lastTransitionAction === 'close'
              ? 'neutral'
              : 'success',
      });
    }
  }

  // Latest G-04 testing edit / sign-off metadata (only when present on the record)
  for (const test of controlTests) {
    const label = `${test.controlCode} · ${test.controlName}`;
    if (test.lastEditReason && test.lastEditAt) {
      pushUnique({
        id: `META-TST-EDIT-${test.id}-${test.lastEditAt}`,
        entityType: 'control-test',
        entityId: test.id,
        entityLabel: label,
        action: 'Post-publish edit metadata',
        summary: `Latest edit reason recorded on ${test.id}. Prior intermediate edits are not persisted in this prototype.`,
        actor: test.lastEditBy ?? test.tester,
        timestamp: test.lastEditAt,
        projectIds: test.projectIds,
        reason: test.lastEditReason,
        source: 'metadata',
        tone: 'warning',
      });
    }
    if (test.preparerSignOff) {
      pushUnique({
        id: `META-TST-PREP-${test.id}-${test.preparerSignOff.signedAt}`,
        entityType: 'control-test',
        entityId: test.id,
        entityLabel: label,
        action: 'Preparer signed off',
        summary: `Latest preparer sign-off recorded for ${test.id}.`,
        actor: test.preparerSignOff.signedBy,
        timestamp: test.preparerSignOff.signedAt,
        projectIds: test.projectIds,
        source: 'metadata',
        tone: 'info',
      });
    }
    if (test.reviewerSignOff) {
      pushUnique({
        id: `META-TST-REV-${test.id}-${test.reviewerSignOff.signedAt}`,
        entityType: 'control-test',
        entityId: test.id,
        entityLabel: label,
        action: 'Reviewer signed off',
        summary: `Latest reviewer sign-off recorded for ${test.id}.`,
        actor: test.reviewerSignOff.signedBy,
        timestamp: test.reviewerSignOff.signedAt,
        projectIds: test.projectIds,
        source: 'metadata',
        tone: 'success',
      });
    }
    if (
      test.effectiveWithExceptions &&
      test.effectiveWithExceptionsJustification
    ) {
      pushUnique({
        id: `META-TST-EFFEXC-${test.id}`,
        entityType: 'control-test',
        entityId: test.id,
        entityLabel: label,
        action: 'Effective with Exceptions noted',
        summary: `Pass outcome recorded with written exception justification on ${test.id}.`,
        actor: test.reviewer ?? test.tester,
        timestamp: test.reviewedDate ?? test.testedDate ?? test.lastEditAt ?? '',
        projectIds: test.projectIds,
        reason: test.effectiveWithExceptionsJustification,
        source: 'metadata',
        tone: 'warning',
      });
    }
  }

  // Reuse existing Project Settings audit entries so both surfaces stay aligned
  settingsAudit.forEach((entry, idx) => {
    pushUnique({
      id: `META-SET-${idx}-${entry.updatedAt}`,
      entityType: 'settings',
      entityId: entry.section,
      entityLabel: entry.section,
      action: 'Settings updated',
      summary: entry.summary,
      actor: entry.updatedBy,
      timestamp: entry.updatedAt,
      source: 'metadata',
      tone: 'neutral',
    });
  });

  return combined.sort((a, b) => {
    const diff = parseTimestampMs(b.timestamp) - parseTimestampMs(a.timestamp);
    if (diff !== 0) return diff;
    return b.id.localeCompare(a.id);
  });
}

export function filterHistoryByRoleScope(
  entries: HistoryEntry[],
  visibleProjectIds: 'all' | string[],
  canManageAdmin: boolean,
): HistoryEntry[] {
  return entries.filter((entry) => {
    if (entry.entityType === 'settings' || entry.entityType === 'project-type') {
      return canManageAdmin;
    }
    if (visibleProjectIds === 'all') return true;
    if (!entry.projectIds || entry.projectIds.length === 0) return false;
    const allowed = new Set(visibleProjectIds);
    return entry.projectIds.some((pid) => allowed.has(pid));
  });
}

export function getRecordHistory(
  entries: HistoryEntry[] | undefined,
  entityType: HistoryEntityType,
  entityId: string,
): HistoryEntry[] {
  if (!entries || entries.length === 0) return [];
  return entries.filter(
    (entry) => entry.entityType === entityType && entry.entityId === entityId,
  );
}
