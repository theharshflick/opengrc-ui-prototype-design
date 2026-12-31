import type { BadgeTone } from '../components/ui/DesignSystem';
import type { ControlTestItem, IssueActionItem, ProjectItem } from '../types/grc';

export type ProjectStatus = ProjectItem['status'];
export type ProjectTransitionKind = 'forward' | 'backward' | 'close' | 'reopen';

/**
 * Approved linear lifecycle order mapped onto the existing prototype statuses.
 * `Completed` represents the terminal Closed (read-only) lifecycle state.
 */
export const PROJECT_STATUS_ORDER: readonly ProjectStatus[] = [
  'Active',
  'In Review',
  'Completed',
] as const;

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  Active: 'Active',
  'In Review': 'In Review',
  Completed: 'Closed',
};

export const PROJECT_STATUS_LONG_LABELS: Record<ProjectStatus, string> = {
  Active: 'Active',
  'In Review': 'In Review',
  Completed: 'Completed (Closed)',
};

export const PROJECT_STATUS_TONE: Record<ProjectStatus, BadgeTone> = {
  Active: 'success',
  'In Review': 'warning',
  Completed: 'neutral',
};

export const PROJECT_TRANSITION_ACTION_LABELS: Record<ProjectTransitionKind, string> = {
  forward: 'Moved forward',
  backward: 'Moved backward',
  close: 'Closed',
  reopen: 'Reopened',
};

export interface ProjectTransitionOption {
  targetStatus: ProjectStatus;
  kind: ProjectTransitionKind;
  label: string;
  description: string;
  requiresReason: boolean;
}

/**
 * Single source of truth for allowed 1-step project lifecycle transitions:
 * - Active -> In Review (forward, 1 step)
 * - In Review -> Closed / Completed (forward closure, checks blockers)
 * - In Review -> Active (backward, 1 step, written reason required)
 * - Closed / Completed -> In Review (Manager reopen, written reason required)
 */
export function getAvailableProjectTransitions(
  current: ProjectStatus,
): ProjectTransitionOption[] {
  switch (current) {
    case 'Active':
      return [
        {
          targetStatus: 'In Review',
          kind: 'forward',
          label: 'Move to In Review',
          description: 'Advance this project one step into management and audit review.',
          requiresReason: false,
        },
      ];
    case 'In Review':
      return [
        {
          targetStatus: 'Active',
          kind: 'backward',
          label: 'Move Back to Active',
          description:
            'Return this project one step to Active execution. A written reason is required.',
          requiresReason: true,
        },
        {
          targetStatus: 'Completed',
          kind: 'close',
          label: 'Close Project',
          description:
            'Validate closure rules and lock this project in a read-only Closed state.',
          requiresReason: false,
        },
      ];
    case 'Completed':
      return [
        {
          targetStatus: 'In Review',
          kind: 'reopen',
          label: 'Reopen Project',
          description:
            'Manager-level action to unlock a Closed project and return it to In Review. A written reason is required.',
          requiresReason: true,
        },
      ];
    default:
      return [];
  }
}

export function getProjectTransitionOption(
  current: ProjectStatus,
  target: ProjectStatus,
): ProjectTransitionOption | undefined {
  return getAvailableProjectTransitions(current).find(
    (option) => option.targetStatus === target,
  );
}

export function isValidProjectTransition(
  current: ProjectStatus,
  target: ProjectStatus,
): boolean {
  return Boolean(getProjectTransitionOption(current, target));
}

export function isProjectClosed(status: ProjectStatus): boolean {
  return status === 'Completed';
}

export function getProjectStatusLabel(status: ProjectStatus): string {
  return PROJECT_STATUS_LABELS[status];
}

export function getProjectStatusTone(status: ProjectStatus): BadgeTone {
  return PROJECT_STATUS_TONE[status];
}

export interface ProjectClosureBlockers {
  unreviewedTests: ControlTestItem[];
  draftIssues: IssueActionItem[];
  openPublishedIssuesCount: number;
  canClose: boolean;
}

/**
 * Evaluates approved §6.3 project closure rules against current demo records:
 * 1. No unreviewed control tests remain (tests awaiting review or not yet tested).
 * 2. No draft issues remain (draft status will be populated when G-12 is implemented;
 *    published Open/Overdue issues are counted for informational context only and do
 *    not block closure).
 */
export function getProjectClosureBlockers(
  projectId: string,
  controlTests: ControlTestItem[],
  issues: IssueActionItem[],
): ProjectClosureBlockers {
  const projectTests = controlTests.filter((t) => t.projectIds.includes(projectId));
  const unreviewedTests = projectTests.filter(
    (t) => !t.reviewedDate || t.result === 'In Review' || t.result === 'Not Tested',
  );

  const projectIssues = issues.filter((i) => i.projectId === projectId);
  const draftIssues = projectIssues.filter(
    (i) => (i.status as string) === 'Draft',
  );
  const openPublishedIssuesCount = projectIssues.filter(
    (i) => i.status !== 'Resolved' && (i.status as string) !== 'Draft',
  ).length;

  return {
    unreviewedTests,
    draftIssues,
    openPublishedIssuesCount,
    canClose: unreviewedTests.length === 0 && draftIssues.length === 0,
  };
}
