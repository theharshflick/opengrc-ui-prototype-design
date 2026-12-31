import type { NavItemId, NavSectionId, PreviewRole } from '../types/grc';

export interface RoleNavEntry {
  id: NavItemId;
  section: NavSectionId;
  label?: string;
  description?: string;
}

export interface RoleMetricCard {
  id: string;
  period: string;
  value: string;
  label: string;
  tone?: 'default' | 'soft-green' | 'soft-indigo';
  targetView?: NavItemId;
}

export interface RoleQuickAction {
  id: string;
  label: string;
  description: string;
  targetView?: NavItemId;
  actionType?: 'navigate' | 'create-project' | 'record-finding';
  variant?: 'primary' | 'secondary';
  toastMessage?: string;
}

export interface RoleActivityItem {
  id: string;
  title: string;
  meta: string;
  time: string;
  status?: string;
  targetView?: NavItemId;
}

export interface RoleQueueItem {
  id: string;
  code: string;
  title: string;
  meta: string;
  status: string;
  tone: 'success' | 'info' | 'warning' | 'danger' | 'neutral' | 'indigo';
  targetView: NavItemId;
}

export type IssueAccessMode = 'manage' | 'review' | 'assigned-only' | 'read-only';

export interface RolePreviewConfig {
  id: PreviewRole;
  label: string;
  shortDescription: string;
  demoUserTitle: string;
  canManageAdmin: boolean;
  canManageProjects: boolean;
  canCreateRisk: boolean;
  canEditRiskTreatment: boolean;
  canManageControls: boolean;
  canCreateControlTests: boolean;
  canEditControlTests: boolean;
  canUploadEvidence: boolean;
  canReviewEvidence: boolean;
  issueAccess: IssueAccessMode;
  assignedIssueIds: string[];
  canExportRiskCsv: boolean;
  canSubmitEvidence: boolean;
  visibleProjectIds: 'all' | string[];
  projectScopeLabel?: string;
  visibleRiskIds: 'all' | 'by-project' | string[];
  riskScopeLabel?: string;
  visibleControlCodes: 'all' | 'by-project' | string[];
  controlScopeLabel?: string;
  visibleControlTestIds: 'all' | 'by-project' | string[];
  controlTestScopeLabel?: string;
  visibleEvidenceIds: 'all' | 'by-project' | string[];
  evidenceScopeLabel?: string;
  readOnly: boolean;
  headerPrimaryAction: {
    label: string;
    actionType: 'add-risk' | 'export-csv' | 'navigate' | 'create-project';
    targetView?: NavItemId;
    toastMessage?: string;
  };
  navigation: RoleNavEntry[];
  metrics: RoleMetricCard[];
  quickActions: RoleQuickAction[];
  primaryListTitle: string;
  primaryListSubtitle: string;
  primaryListItems: RoleQueueItem[];
  secondaryListTitle: string;
  secondaryListItems: RoleQueueItem[];
  recentActivityTitle: string;
  recentActivity: RoleActivityItem[];
  progressTitle?: string;
  progressItems?: {
    id: string;
    label: string;
    detail: string;
    pct: number;
    targetView?: NavItemId;
  }[];
}

export const ROLE_ORDER: PreviewRole[] = [
  'admin',
  'project_manager',
  'auditor',
  'viewer',
  'business_user',
];

export const ROLE_CONFIGS: Record<PreviewRole, RolePreviewConfig> = {
  admin: {
    id: 'admin',
    label: 'Admin',
    shortDescription: 'Full workspace and administration view',
    demoUserTitle: 'VP of Governance',
    canManageAdmin: true,
    canManageProjects: true,
    canCreateRisk: true,
    canEditRiskTreatment: true,
    canManageControls: true,
    canCreateControlTests: true,
    canEditControlTests: true,
    canUploadEvidence: true,
    canReviewEvidence: true,
    issueAccess: 'manage',
    assignedIssueIds: [],
    canExportRiskCsv: true,
    canSubmitEvidence: false,
    visibleProjectIds: 'all',
    projectScopeLabel: 'Organization-wide portfolio',
    visibleRiskIds: 'all',
    riskScopeLabel: 'Organization-wide register',
    visibleControlCodes: 'all',
    controlScopeLabel: 'Organization control library',
    visibleControlTestIds: 'all',
    controlTestScopeLabel: 'Organization-wide test cycles',
    visibleEvidenceIds: 'all',
    evidenceScopeLabel: 'Organization evidence repository',
    readOnly: false,
    headerPrimaryAction: {
      label: 'Export Risk CSV',
      actionType: 'export-csv',
    },
    navigation: [
      { id: 'dashboard', section: 'workspace' },
      { id: 'my-work', section: 'workspace' },
      { id: 'projects', section: 'workspace' },
      { id: 'risk-register', section: 'workspace' },
      { id: 'risk-assessment', section: 'workspace' },
      { id: 'controls', section: 'workspace' },
      { id: 'rcm', section: 'workspace' },
      { id: 'control-testing', section: 'workspace' },
      { id: 'evidence', section: 'workspace' },
      { id: 'data-checks', section: 'workspace' },
      { id: 'issues-actions', section: 'workspace' },
      { id: 'reports-analytics', section: 'workspace' },
      { id: 'history', section: 'workspace' },
      { id: 'team-management', section: 'administration' },
      { id: 'project-settings', section: 'administration' },
    ],
    metrics: [
      { id: 'adm-projects', period: 'Active portfolio', value: '5', label: 'Total Projects', tone: 'default', targetView: 'projects' },
      { id: 'adm-risks', period: 'Live register', value: '10', label: 'Total Risks', tone: 'soft-indigo', targetView: 'risk-register' },
      { id: 'adm-controls', period: 'Mapped library', value: '10', label: 'Total Controls', tone: 'soft-green', targetView: 'controls' },
      { id: 'adm-issues', period: 'Unresolved items', value: '4', label: 'Open Issues', tone: 'default', targetView: 'issues-actions' },
    ],
    quickActions: [
      { id: 'qa-users', label: 'Manage Users', description: 'Review roles and team assignments', targetView: 'team-management', variant: 'primary' },
      { id: 'qa-types', label: 'Manage Project Types', description: 'Update frameworks and SLA defaults', targetView: 'project-settings', variant: 'secondary' },
      { id: 'qa-org', label: 'View Reports', description: 'Inspect cross-program readiness', targetView: 'reports-analytics', variant: 'secondary' },
    ],
    primaryListTitle: 'Team Overview',
    primaryListSubtitle: 'Active governance owners',
    primaryListItems: [
      { id: 'tm-1', code: 'EV', title: 'Elena Vance', meta: 'Governance & Risk · 14 items', status: 'Administrator', tone: 'success', targetView: 'team-management' },
      { id: 'tm-2', code: 'HL', title: 'Hannah Lindqvist', meta: 'Privacy & Compliance · 22 items', status: 'GRC Manager', tone: 'indigo', targetView: 'team-management' },
      { id: 'tm-3', code: 'NO', title: 'Nadia Okafor', meta: 'Identity Engineering · 19 items', status: 'Control Owner', tone: 'info', targetView: 'team-management' },
      { id: 'tm-4', code: 'DP', title: 'David Park', meta: 'Vendor Governance · 11 items', status: 'GRC Manager', tone: 'indigo', targetView: 'team-management' },
    ],
    secondaryListTitle: 'Organization Overview',
    secondaryListItems: [
      { id: 'org-1', code: 'PRJ-201', title: 'SOC 2 Type II Annual Renewal', meta: '84% complete · Elena Vance', status: 'Active', tone: 'success', targetView: 'projects' },
      { id: 'org-2', code: 'PRJ-202', title: 'ISO 27001:2022 Surveillance Audit', meta: '67% complete · Hannah Lindqvist', status: 'Active', tone: 'success', targetView: 'projects' },
      { id: 'org-3', code: 'PRJ-203', title: 'Q1 Critical Vendor Risk Review', meta: '52% complete · David Park', status: 'In Review', tone: 'warning', targetView: 'projects' },
    ],
    recentActivityTitle: 'Recent Activity',
    recentActivity: [
      { id: 'act-a1', title: 'Branch protection export submitted for CM-06', meta: 'Thomas Alvarez · Evidence', time: '2 hrs ago', targetView: 'evidence' },
      { id: 'act-a2', title: 'Vendor bridge letter requested for billing processor', meta: 'David Park · RSK-1042', time: '5 hrs ago', targetView: 'risk-register' },
      { id: 'act-a3', title: 'Quarterly DR tabletop scheduled with SRE', meta: 'Marcus Chen · BC-02', time: 'Yesterday', targetView: 'controls' },
      { id: 'act-a4', title: 'External auditor invitation sent to Claire Dubois', meta: 'Elena Vance · Team', time: '2 days ago', targetView: 'team-management' },
    ],
  },

  project_manager: {
    id: 'project_manager',
    label: 'Project Manager',
    shortDescription: 'Projects, risks, controls, and team execution',
    demoUserTitle: 'Program Lead (Preview)',
    canManageAdmin: false,
    canManageProjects: true,
    canCreateRisk: true,
    canEditRiskTreatment: true,
    canManageControls: true,
    canCreateControlTests: true,
    canEditControlTests: true,
    canUploadEvidence: true,
    canReviewEvidence: true,
    issueAccess: 'manage',
    assignedIssueIds: [],
    canExportRiskCsv: true,
    canSubmitEvidence: false,
    visibleProjectIds: ['PRJ-201', 'PRJ-202', 'PRJ-203', 'PRJ-204'],
    projectScopeLabel: 'Projects you manage',
    visibleRiskIds: 'by-project',
    riskScopeLabel: 'Risks in assigned projects',
    visibleControlCodes: 'by-project',
    controlScopeLabel: 'Controls in assigned projects',
    visibleControlTestIds: 'by-project',
    controlTestScopeLabel: 'Tests in assigned projects',
    visibleEvidenceIds: 'by-project',
    evidenceScopeLabel: 'Evidence in assigned projects',
    readOnly: false,
    headerPrimaryAction: {
      label: 'Create Project',
      actionType: 'create-project',
    },
    navigation: [
      { id: 'dashboard', section: 'workspace' },
      { id: 'my-work', section: 'workspace' },
      { id: 'projects', section: 'workspace' },
      { id: 'risk-register', section: 'workspace' },
      { id: 'risk-assessment', section: 'workspace' },
      { id: 'controls', section: 'workspace' },
      { id: 'rcm', section: 'workspace' },
      { id: 'control-testing', section: 'workspace' },
      { id: 'evidence', section: 'workspace' },
      { id: 'data-checks', section: 'workspace' },
      { id: 'issues-actions', section: 'workspace' },
      { id: 'reports-analytics', section: 'workspace' },
      { id: 'history', section: 'workspace' },
    ],
    metrics: [
      { id: 'pm-projects', period: 'Managed scope', value: '4', label: 'Managed Projects', tone: 'default', targetView: 'projects' },
      { id: 'pm-progress', period: 'Average milestone', value: '74%', label: 'Project Progress', tone: 'soft-green', targetView: 'projects' },
      { id: 'pm-risks', period: 'High severity', value: '3', label: 'High-Priority Risks', tone: 'soft-indigo', targetView: 'risk-register' },
      { id: 'pm-actions', period: 'Unresolved items', value: '4', label: 'Pending Actions', tone: 'default', targetView: 'issues-actions' },
    ],
    quickActions: [
      { id: 'qa-manage-risks', label: 'Manage Risks', description: 'Review owners and treatment plans', targetView: 'risk-register', variant: 'secondary' },
      { id: 'qa-assign-act', label: 'Track Actions', description: 'Monitor remediation due dates', targetView: 'issues-actions', variant: 'secondary' },
    ],
    progressTitle: 'Managed Project Progress',
    progressItems: [
      { id: 'pp-1', label: 'SOC 2 Type II Annual Renewal', detail: '68 controls · Target Mar 15', pct: 84, targetView: 'projects' },
      { id: 'pp-2', label: 'GDPR Cross-Border Transfer Assessment', detail: '19 controls · Target Jan 28', pct: 91, targetView: 'projects' },
      { id: 'pp-3', label: 'ISO 27001:2022 Surveillance Audit', detail: '93 controls · Target Apr 30', pct: 67, targetView: 'projects' },
      { id: 'pp-4', label: 'Q1 Critical Vendor Risk Review', detail: '24 controls · Target Feb 10', pct: 52, targetView: 'projects' },
    ],
    primaryListTitle: 'High-Priority Risks',
    primaryListSubtitle: 'Escalate before audit window',
    primaryListItems: [
      { id: 'pmr-1', code: 'RSK-1042', title: 'Delayed vendor SOC 2 report renewal', meta: 'David Park · Due Jan 18', status: 'High', tone: 'danger', targetView: 'risk-register' },
      { id: 'pmr-2', code: 'RSK-1041', title: 'Incomplete offboarding revocation on analytics DB', meta: 'Nadia Okafor · Due Jan 12', status: 'High', tone: 'danger', targetView: 'risk-register' },
      { id: 'pmr-3', code: 'RSK-1028', title: 'API key rotation interval exceeds 90 days', meta: 'Marcus Chen · Due Jan 15', status: 'High', tone: 'danger', targetView: 'risk-register' },
    ],
    secondaryListTitle: 'Controls Overview',
    secondaryListItems: [
      { id: 'pmc-1', code: 'CM-06', title: 'Peer Approval Gate for Config Changes', meta: 'Continuous · Thomas Alvarez', status: 'Effective', tone: 'success', targetView: 'controls' },
      { id: 'pmc-2', code: 'AC-04', title: 'Automated User Deprovisioning (24h)', meta: 'Continuous · Nadia Okafor', status: 'Ineffective', tone: 'danger', targetView: 'controls' },
      { id: 'pmc-3', code: 'BC-02', title: 'Disaster Recovery Simulation', meta: 'Semi-Annual · Marcus Chen', status: 'Pending Review', tone: 'neutral', targetView: 'controls' },
    ],
    recentActivityTitle: 'Recent Project Activity',
    recentActivity: [
      { id: 'act-pm1', title: 'GDPR RoPA appendix moved to final counsel review', meta: 'Hannah Lindqvist · PRJ-204', time: '1 hr ago', targetView: 'projects' },
      { id: 'act-pm2', title: 'Action ISS-309 assigned for vendor bridge letter', meta: 'David Park · PRJ-203', time: '4 hrs ago', targetView: 'issues-actions' },
      { id: 'act-pm3', title: 'Milestone reached: 84% SOC 2 evidence collected', meta: 'Elena Vance · PRJ-201', time: 'Yesterday', targetView: 'evidence' },
      { id: 'act-pm4', title: 'Control BC-02 test sample uploaded for Q4', meta: 'Marcus Chen · PRJ-202', time: '2 days ago', targetView: 'control-testing' },
    ],
  },

  auditor: {
    id: 'auditor',
    label: 'Auditor',
    shortDescription: 'Testing, evidence review, and findings workflow',
    demoUserTitle: 'External Auditor (Preview)',
    canManageAdmin: false,
    canManageProjects: false,
    canCreateRisk: false,
    canEditRiskTreatment: false,
    canManageControls: false,
    canCreateControlTests: true,
    canEditControlTests: true,
    canUploadEvidence: false,
    canReviewEvidence: true,
    issueAccess: 'review',
    assignedIssueIds: [],
    canExportRiskCsv: true,
    canSubmitEvidence: false,
    visibleProjectIds: ['PRJ-201', 'PRJ-202', 'PRJ-203'],
    projectScopeLabel: 'Assigned audit engagements',
    visibleRiskIds: 'by-project',
    riskScopeLabel: 'Risks in assigned audit projects',
    visibleControlCodes: 'by-project',
    controlScopeLabel: 'Controls in assigned audit projects',
    visibleControlTestIds: 'by-project',
    controlTestScopeLabel: 'Tests in assigned audit projects',
    visibleEvidenceIds: 'by-project',
    evidenceScopeLabel: 'Evidence in assigned audit projects',
    readOnly: false,
    headerPrimaryAction: {
      label: 'Start Testing',
      actionType: 'navigate',
      targetView: 'control-testing',
      toastMessage: 'Navigated to Q4 control testing queue',
    },
    navigation: [
      { id: 'dashboard', section: 'workspace' },
      { id: 'my-work', section: 'workspace' },
      { id: 'projects', section: 'workspace', label: 'Assigned Projects', description: 'Audit engagements and readiness cycles assigned to you' },
      { id: 'risk-register', section: 'workspace' },
      { id: 'risk-assessment', section: 'workspace' },
      { id: 'controls', section: 'workspace' },
      { id: 'rcm', section: 'workspace' },
      { id: 'control-testing', section: 'workspace' },
      { id: 'evidence', section: 'workspace' },
      { id: 'data-checks', section: 'workspace' },
      { id: 'issues-actions', section: 'workspace' },
      { id: 'reports-analytics', section: 'workspace' },
      { id: 'history', section: 'workspace' },
    ],
    metrics: [
      { id: 'aud-projects', period: 'Assigned scope', value: '3', label: 'Assigned Audits', tone: 'default', targetView: 'projects' },
      { id: 'aud-tests', period: 'In review queue', value: '1', label: 'Pending Control Tests', tone: 'soft-indigo', targetView: 'control-testing' },
      { id: 'aud-evd', period: 'Ready for verification', value: '4', label: 'Evidence Awaiting Review', tone: 'soft-green', targetView: 'evidence' },
      { id: 'aud-findings', period: 'Open & overdue', value: '4', label: 'Open Findings', tone: 'default', targetView: 'issues-actions' },
    ],
    quickActions: [
      { id: 'qa-review-evd', label: 'Review Evidence', description: 'Verify submitted audit artifacts', targetView: 'evidence', variant: 'secondary' },
      { id: 'qa-record-find', label: 'Record Finding', description: 'Log observations & exceptions (demo)', actionType: 'record-finding', variant: 'secondary' },
    ],
    primaryListTitle: 'Pending Control Tests',
    primaryListSubtitle: 'Awaiting sign-off & exception review',
    primaryListItems: [
      { id: 'aut-1', code: 'TST-504', title: 'Semi-Annual Disaster Recovery Simulation', meta: 'BC-02 · Sample size 1 · Marcus Chen', status: 'In Review', tone: 'warning', targetView: 'control-testing' },
      { id: 'aut-4', code: 'TST-501', title: 'Automated User Deprovisioning within 24h', meta: 'AC-04 · Sample size 25 · Exception noted', status: 'Fail', tone: 'danger', targetView: 'control-testing' },
    ],
    secondaryListTitle: 'Evidence Awaiting Review',
    secondaryListItems: [
      { id: 'aut-2', code: 'EVD-801', title: 'Q4 Okta Offboarding Audit Export', meta: 'AC-04 · Access Log · Dec 21', status: 'Under Review', tone: 'indigo', targetView: 'evidence' },
      { id: 'aut-3', code: 'EVD-805', title: 'GitHub Branch Protection Rule Export', meta: 'CM-06 · System Export · Dec 22', status: 'Submitted', tone: 'info', targetView: 'evidence' },
    ],
    recentActivityTitle: 'Recent Audit Activity',
    recentActivity: [
      { id: 'act-au1', title: 'Submitted EVD-805 ready for CM-06 verification', meta: 'Control CM-06', time: '3 hrs ago', targetView: 'evidence' },
      { id: 'act-au2', title: 'Flagged exception on TST-501 during Q4 sample test', meta: 'Control AC-04', time: 'Yesterday', targetView: 'control-testing' },
      { id: 'act-au3', title: 'Pending vendor bridge letter requested (EVD-804)', meta: 'Control CC-9.2', time: '2 days ago', targetView: 'evidence' },
      { id: 'act-au4', title: 'Accepted security policy v3.2 attestation (EVD-802)', meta: 'Control HR-03', time: '3 days ago', targetView: 'evidence' },
    ],
  },

  viewer: {
    id: 'viewer',
    label: 'Viewer',
    shortDescription: 'Read-only access to assigned programs and reports',
    demoUserTitle: 'Executive Stakeholder (Preview)',
    canManageAdmin: false,
    canManageProjects: false,
    canCreateRisk: false,
    canEditRiskTreatment: false,
    canManageControls: false,
    canCreateControlTests: false,
    canEditControlTests: false,
    canUploadEvidence: false,
    canReviewEvidence: false,
    issueAccess: 'read-only',
    assignedIssueIds: [],
    canExportRiskCsv: false,
    canSubmitEvidence: false,
    visibleProjectIds: ['PRJ-201', 'PRJ-204', 'PRJ-205'],
    projectScopeLabel: 'Assigned read-only programs',
    visibleRiskIds: 'by-project',
    riskScopeLabel: 'Read-only risks in assigned projects',
    visibleControlCodes: 'by-project',
    controlScopeLabel: 'Read-only controls in assigned projects',
    visibleControlTestIds: 'by-project',
    controlTestScopeLabel: 'Read-only tests in assigned projects',
    visibleEvidenceIds: [],
    readOnly: true,
    headerPrimaryAction: {
      label: 'View Reports',
      actionType: 'navigate',
      targetView: 'reports-analytics',
    },
    navigation: [
      { id: 'dashboard', section: 'workspace' },
      { id: 'projects', section: 'workspace', label: 'Assigned Projects', description: 'Read-only visibility into assigned compliance initiatives' },
      { id: 'risk-register', section: 'workspace' },
      { id: 'risk-assessment', section: 'workspace' },
      { id: 'controls', section: 'workspace' },
      { id: 'rcm', section: 'workspace' },
      { id: 'control-testing', section: 'workspace' },
      { id: 'data-checks', section: 'workspace' },
      { id: 'issues-actions', section: 'workspace' },
      { id: 'reports-analytics', section: 'workspace' },
      { id: 'history', section: 'workspace' },
    ],
    metrics: [
      { id: 'vw-projects', period: 'Read-only scope', value: '3', label: 'Assigned Projects', tone: 'default', targetView: 'projects' },
      { id: 'vw-risks', period: 'Monitored posture', value: '6', label: 'Tracked Risks', tone: 'soft-indigo', targetView: 'risk-register' },
      { id: 'vw-controls', period: '4 of 7 effective', value: '57%', label: 'Control Health', tone: 'soft-green', targetView: 'controls' },
      { id: 'vw-reports', period: 'Published snapshots', value: '4', label: 'Available Reports', tone: 'default', targetView: 'reports-analytics' },
    ],
    quickActions: [
      { id: 'qa-vw-proj', label: 'View Projects', description: 'Inspect assigned program status', targetView: 'projects', variant: 'secondary' },
      { id: 'qa-vw-risks', label: 'Review Risks', description: 'Browse read-only risk posture', targetView: 'risk-register', variant: 'secondary' },
    ],
    progressTitle: 'Assigned Project Status',
    progressItems: [
      { id: 'vp-1', label: 'SOC 2 Type II Annual Renewal', detail: 'Active · Target Mar 15', pct: 84, targetView: 'projects' },
      { id: 'vp-2', label: 'GDPR Cross-Border Transfer Assessment', detail: 'In Review · Target Jan 28', pct: 91, targetView: 'projects' },
      { id: 'vp-3', label: 'Production Access Continuous Monitoring', detail: 'Completed · Dec 15', pct: 100, targetView: 'projects' },
    ],
    primaryListTitle: 'Risk Overview',
    primaryListSubtitle: 'Read-only snapshot',
    primaryListItems: [
      { id: 'vr-1', code: 'RSK-1031', title: 'Manual exception approvals lack secondary sign-off', meta: 'Change Management · Thomas Alvarez', status: 'Not Started', tone: 'neutral', targetView: 'risk-register' },
      { id: 'vr-4', code: 'RSK-1041', title: 'Incomplete offboarding revocation on analytics DB', meta: 'Access Control · Nadia Okafor', status: 'High', tone: 'danger', targetView: 'risk-register' },
      { id: 'vr-5', code: 'RSK-1039', title: 'EU backup data residency documentation gap', meta: 'Privacy & GDPR · Hannah Lindqvist', status: 'Scheduled', tone: 'info', targetView: 'risk-register' },
    ],
    secondaryListTitle: 'Control Overview',
    secondaryListItems: [
      { id: 'vr-2', code: 'DG-07', title: 'Automated Non-Production Data Purge', meta: 'Data Governance · Priya Nair', status: 'Effective', tone: 'success', targetView: 'controls' },
      { id: 'vr-3', code: 'CM-06', title: 'Peer Approval Gate for Config Changes', meta: 'Change Mgmt · Thomas Alvarez', status: 'Effective', tone: 'success', targetView: 'controls' },
      { id: 'vr-6', code: 'AC-04', title: 'Automated User Deprovisioning (24h)', meta: 'Identity & Access · Nadia Okafor', status: 'Ineffective', tone: 'danger', targetView: 'controls' },
    ],
    recentActivityTitle: 'Recent Read-Only Activity',
    recentActivity: [
      { id: 'act-vw1', title: 'Published Q4 SOC 2 readiness report', meta: 'Reports & Analytics', time: 'Today', targetView: 'reports-analytics' },
      { id: 'act-vw2', title: 'Continuous monitoring project marked completed', meta: 'PRJ-205 · NIST CSF', time: '2 days ago', targetView: 'projects' },
      { id: 'act-vw3', title: 'GDPR baseline review updated to 92% coverage', meta: 'PRJ-204', time: '4 days ago', targetView: 'reports-analytics' },
    ],
  },

  business_user: {
    id: 'business_user',
    label: 'Business User',
    shortDescription: 'Assigned actions and evidence submissions',
    demoUserTitle: 'Control Contributor (Preview)',
    canManageAdmin: false,
    canManageProjects: false,
    canCreateRisk: false,
    canEditRiskTreatment: false,
    canManageControls: false,
    canCreateControlTests: false,
    canEditControlTests: false,
    canUploadEvidence: false,
    canReviewEvidence: false,
    issueAccess: 'assigned-only',
    assignedIssueIds: ['ISS-308'],
    canExportRiskCsv: false,
    canSubmitEvidence: true,
    visibleProjectIds: [],
    visibleRiskIds: [],
    visibleControlCodes: ['AC-04', 'CC-9.2', 'DG-07', 'HR-03', 'SC-12'],
    controlScopeLabel: 'Controls assigned or relevant to you',
    visibleControlTestIds: [],
    visibleEvidenceIds: ['EVD-804', 'EVD-801', 'EVD-802', 'EVD-803'],
    evidenceScopeLabel: 'Your assigned and submitted evidence',
    readOnly: false,
    headerPrimaryAction: {
      label: 'My Actions',
      actionType: 'navigate',
      targetView: 'my-tasks',
    },
    navigation: [
      { id: 'my-tasks', section: 'workspace', label: 'My Actions', description: 'Your assigned compliance actions and evidence submissions' },
    ],
    metrics: [
      { id: 'bu-tasks', period: 'Assigned to you', value: '3', label: 'My Assigned Tasks', tone: 'default', targetView: 'my-tasks' },
      { id: 'bu-evd', period: 'Action needed', value: '1', label: 'Pending Evidence Submissions', tone: 'soft-indigo', targetView: 'evidence' },
      { id: 'bu-ctl', period: 'Your domain', value: '5', label: 'Assigned Controls', tone: 'soft-green', targetView: 'controls' },
      { id: 'bu-iss', period: 'Assigned action', value: '1', label: 'Relevant Issues', tone: 'default', targetView: 'issues-actions' },
    ],
    quickActions: [
      { id: 'qa-bu-tasks', label: 'View Assigned Tasks', description: 'Check deadlines and submit updates', targetView: 'my-tasks', variant: 'secondary' },
      { id: 'qa-bu-controls', label: 'Relevant Controls', description: 'Inspect controls assigned to you', targetView: 'controls', variant: 'secondary' },
    ],
    primaryListTitle: 'Upcoming Due Dates',
    primaryListSubtitle: 'Sorted by target date',
    primaryListItems: [
      { id: 'bu-1', code: 'EVD-804', title: 'Upload Cloud Billing Processor Bridge Letter', meta: 'CC-9.2 · Due Jan 10', status: 'Pending', tone: 'warning', targetView: 'evidence' },
      { id: 'bu-2', code: 'ISS-308', title: 'Rotate legacy ETL API token in production vault', meta: 'SC-12 · Due Jan 15', status: 'In Progress', tone: 'info', targetView: 'my-tasks' },
      { id: 'bu-3', code: 'EVD-801', title: 'Confirm Q4 Okta offboarding export accuracy', meta: 'AC-04 · Due Jan 18', status: 'Under Review', tone: 'indigo', targetView: 'evidence' },
    ],
    secondaryListTitle: 'Assigned Controls',
    secondaryListItems: [
      { id: 'buc-1', code: 'AC-04', title: 'Automated User Deprovisioning (24h)', meta: 'Continuous · Identity & Access', status: 'Ineffective', tone: 'danger', targetView: 'controls' },
      { id: 'buc-2', code: 'DG-07', title: 'Non-Production Data Retention Purge', meta: 'Monthly · Data Governance', status: 'Effective', tone: 'success', targetView: 'controls' },
      { id: 'buc-3', code: 'HR-03', title: 'Security Awareness Attestation', meta: 'Annual · People Security', status: 'Effective', tone: 'success', targetView: 'controls' },
    ],
    recentActivityTitle: 'Recent Updates',
    recentActivity: [
      { id: 'act-bu1', title: 'Evidence request EVD-804 pending submission (CC-9.2)', meta: 'Due Jan 10', time: '2 hrs ago', targetView: 'evidence' },
      { id: 'act-bu2', title: 'Control HR-03 attestation accepted by reviewer', meta: 'Evidence EVD-802', time: 'Yesterday', targetView: 'evidence' },
      { id: 'act-bu3', title: 'Reminder: Verify staging retention purge output', meta: 'Control DG-07', time: '3 days ago', targetView: 'controls' },
    ],
  },
};
