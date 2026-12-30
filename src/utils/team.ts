import type {
  ControlItem,
  ControlTestItem,
  EvidenceItem,
  IssueActionItem,
  ProjectItem,
  TeamMemberItem,
  TeamMemberRole,
} from '../types/grc';

export const APPROVED_TEAM_ROLES: readonly TeamMemberRole[] = [
  'Admin',
  'Project Manager',
  'Auditor',
  'Viewer',
  'Business User',
] as const;

export const TEAM_DEPARTMENTS: readonly string[] = [
  'Governance & Risk',
  'Privacy & Compliance',
  'Identity Engineering',
  'Vendor Governance',
  'Platform Infrastructure',
  'Release Engineering',
  'Data Platform',
  'People Operations',
  'External Assurance',
  'Executive Leadership',
  'Finance Operations',
] as const;

export function getMemberInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '??';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export interface MemberAssignmentBreakdown {
  projects: number;
  risks: number;
  controls: number;
  tests: number;
  evidence: number;
  openIssues: number;
  total: number;
}

export function computeMemberAssignmentBreakdown(
  memberName: string,
  records: {
    projects: ProjectItem[];
    risks: { owner: string }[];
    controls: ControlItem[];
    controlTests: ControlTestItem[];
    evidence: EvidenceItem[];
    issues: IssueActionItem[];
  },
): MemberAssignmentBreakdown {
  const projects = records.projects.filter((p) => p.owner === memberName).length;
  const risks = records.risks.filter((r) => r.owner === memberName).length;
  const controls = records.controls.filter((c) => c.owner === memberName).length;
  const tests = records.controlTests.filter(
    (t) => t.tester === memberName || t.reviewer === memberName,
  ).length;
  const evidence = records.evidence.filter(
    (e) =>
      e.uploadedBy === memberName ||
      e.requestedBy === memberName ||
      e.reviewedBy === memberName,
  ).length;
  const openIssues = records.issues.filter(
    (i) => i.owner === memberName && i.status !== 'Resolved',
  ).length;
  return {
    projects,
    risks,
    controls,
    tests,
    evidence,
    openIssues,
    total: projects + risks + controls + tests + evidence + openIssues,
  };
}

export function getActiveMemberNames(
  teamMembers: TeamMemberItem[],
  options?: { excludeAuditors?: boolean },
): string[] {
  return teamMembers
    .filter((m) => m.status === 'Active')
    .filter((m) => (options?.excludeAuditors ? m.role !== 'Auditor' : true))
    .map((m) => m.name);
}
