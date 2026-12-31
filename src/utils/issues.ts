import type { IssueAccessMode } from '../config/roles';
import type { IssueActionItem, IssueStatus } from '../types/grc';
import { PROTOTYPE_TODAY_ISO } from './risk';

export function escapeCsvCell(value: string | number | boolean | undefined): string {
  const raw = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function downloadCsvFile(
  filename: string,
  headers: string[],
  rows: (string | number | boolean | undefined)[][],
): void {
  const csv = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function isIssueDueOverdue(
  dueDate: string,
  referenceDate: string = PROTOTYPE_TODAY_ISO,
): boolean {
  return Boolean(dueDate && dueDate < referenceDate);
}

/**
 * Computes the effective open/overdue status when creating, editing, or reopening an issue.
 */
export function deriveOpenOrOverdueStatus(
  dueDate: string,
  referenceDate: string = PROTOTYPE_TODAY_ISO,
): Exclude<IssueStatus, 'Draft' | 'Resolved'> {
  return isIssueDueOverdue(dueDate, referenceDate) ? 'Overdue' : 'Open';
}

export function isIssueInProjectScope(
  issue: Pick<IssueActionItem, 'projectId'>,
  visibleProjectIds: 'all' | string[],
): boolean {
  if (visibleProjectIds === 'all') return true;
  return visibleProjectIds.includes(issue.projectId);
}

/**
 * Filters issues strictly according to role access mode and project visibility:
 * - Business User (`assigned-only`): only explicitly assigned issue IDs
 * - PM / Auditor / Viewer / Admin: scoped to visibleProjectIds (or all if 'all')
 */
export function filterIssuesByScope(
  issues: IssueActionItem[],
  issueAccess: IssueAccessMode,
  assignedIssueIds: string[],
  visibleProjectIds: 'all' | string[],
): IssueActionItem[] {
  if (issueAccess === 'assigned-only') {
    const allowedIds = new Set(assignedIssueIds);
    return issues.filter((issue) => allowedIds.has(issue.id));
  }
  if (visibleProjectIds === 'all') return issues;
  const allowedProjects = new Set(visibleProjectIds);
  return issues.filter((issue) => allowedProjects.has(issue.projectId));
}

export function downloadIssuesCsv(
  issues: IssueActionItem[],
  projectNameById?: Map<string, string>,
  reviewedSet?: ReadonlySet<string>,
  filename = 'opengrc-issues-actions.csv',
): void {
  const headers = [
    'ID',
    'ProjectID',
    'Project',
    'Title',
    'Source',
    'ControlCode',
    'LinkedRecord',
    'Owner',
    'Priority',
    'Status',
    'DueDate',
    'AuditorReviewed',
    'Observation',
    'ResolutionNote',
  ];
  const rows = issues.map((issue) => [
    issue.id,
    issue.projectId,
    projectNameById?.get(issue.projectId) ?? '',
    issue.title,
    issue.source,
    issue.controlCode ?? '',
    issue.linkedRecordId ?? '',
    issue.owner,
    issue.priority,
    issue.status,
    issue.dueDate,
    reviewedSet?.has(issue.id) || issue.reviewedBy ? 'Yes' : 'No',
    issue.observation ?? '',
    issue.resolutionNote ?? '',
  ]);
  downloadCsvFile(filename, headers, rows);
}
