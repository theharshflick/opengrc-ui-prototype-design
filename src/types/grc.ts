export type PreviewRole =
  | 'admin'
  | 'project_manager'
  | 'auditor'
  | 'viewer'
  | 'business_user';

export type NavItemId =
  | 'dashboard'
  | 'my-work'
  | 'projects'
  | 'my-tasks'
  | 'risk-register'
  | 'risk-assessment'
  | 'controls'
  | 'rcm'
  | 'control-testing'
  | 'evidence'
  | 'data-checks'
  | 'issues-actions'
  | 'reports-analytics'
  | 'history'
  | 'team-management'
  | 'project-settings'
  | 'search';

export type NavSectionId = 'workspace' | 'administration';

export interface NavItemConfig {
  id: NavItemId;
  label: string;
  section: NavSectionId;
  description: string;
}

export const NAV_SECTIONS: { id: NavSectionId; label: string }[] = [
  { id: 'workspace', label: 'Workspace' },
  { id: 'administration', label: 'Administration' },
];

export const NAV_ITEMS: NavItemConfig[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    section: 'workspace',
    description: 'Executive governance overview and risk posture metrics',
  },
  {
    id: 'my-work',
    label: 'My Work',
    section: 'workspace',
    description: 'Assigned control tests, pending reviews, and open review notes',
  },
  {
    id: 'projects',
    label: 'Projects',
    section: 'workspace',
    description: 'Active audit programs, readiness sprints, and compliance initiatives',
  },
  {
    id: 'my-tasks',
    label: 'My Assigned Tasks',
    section: 'workspace',
    description: 'Open compliance tasks and evidence submissions assigned to you',
  },
  {
    id: 'risk-register',
    label: 'Risk Register',
    section: 'workspace',
    description: 'Centralized inventory of identified organizational and operational risks',
  },
  {
    id: 'risk-assessment',
    label: 'Risk Assessment',
    section: 'workspace',
    description: 'Likelihood and impact scoring matrix across active risk items',
  },
  {
    id: 'controls',
    label: 'Controls',
    section: 'workspace',
    description: 'Mapped security, privacy, and financial governance control library',
  },
  {
    id: 'rcm',
    label: 'Risk Control Matrix',
    section: 'workspace',
    description: 'Cross-reference risks against mapped controls, ratings, and coverage gaps',
  },
  {
    id: 'control-testing',
    label: 'Control Testing',
    section: 'workspace',
    description: 'Recurring validation cycles, sampling results, and sign-off status',
  },
  {
    id: 'evidence',
    label: 'Evidence',
    section: 'workspace',
    description: 'Collected artifacts, policy attestations, and audit verification files',
  },
  {
    id: 'data-checks',
    label: 'Data Checks',
    section: 'workspace',
    description: 'Client-side CSV upload, column mapping, check preview, and sample promotion',
  },
  {
    id: 'issues-actions',
    label: 'Issues & Actions',
    section: 'workspace',
    description: 'Remediation backlog, corrective action plans, and owner deadlines',
  },
  {
    id: 'reports-analytics',
    label: 'Reports & Analytics',
    section: 'workspace',
    description: 'Framework readiness summaries and exportable governance reports',
  },
  {
    id: 'history',
    label: 'History',
    section: 'workspace',
    description: 'Chronological demo activity timeline across workspace records and settings',
  },
  {
    id: 'team-management',
    label: 'Team Management',
    section: 'administration',
    description: 'Directory of compliance leads, control owners, and reviewer permissions',
  },
  {
    id: 'project-settings',
    label: 'Project Types & Settings',
    section: 'administration',
    description: 'Configure audit frameworks, workflow templates, and SLA thresholds',
  },
  {
    id: 'search',
    label: 'Global Search',
    section: 'workspace',
    description: 'Search across your accessible workspace records',
  },
];

export type RiskSeverity = 'High' | 'Medium' | 'Low';
export type TreatmentStatus = 'In Progress' | 'Completed' | 'Not Started' | 'Scheduled';

export interface RiskItem {
  id: string;
  projectId: string;
  title: string;
  category: string;
  owner: string;
  severity: RiskSeverity;
  likelihood: number; // 1–5 (inherent)
  impact: number; // 1–5 (inherent)
  treatment: TreatmentStatus;
  dueDate: string;
  mitigation: string;
  linkedControl: string;
  objectiveId?: string;
}

export interface ProjectItem {
  id: string;
  name: string;
  framework: string;
  type: string;
  owner: string;
  progress: number;
  status: 'Active' | 'In Review' | 'Completed';
  startDate?: string;
  targetDate: string;
  completedDate?: string;
  lastTransitionReason?: string;
  lastTransitionAt?: string;
  lastTransitionBy?: string;
  lastTransitionAction?: 'forward' | 'backward' | 'close' | 'reopen';
  controlsCount: number;
  description?: string;
  objectives?: string[];
  illustrativeSummary?: {
    risks: number;
    controlTests: number;
    evidence: number;
    openIssues: number;
  };
}

export type ObjectiveStatus =
  | 'Not Started'
  | 'In Progress'
  | 'Completed'
  | 'At Risk';

export interface ProjectObjectiveItem {
  id: string;
  projectId: string;
  title: string;
  description?: string;
  owner: string;
  status: ObjectiveStatus;
  progress: number; // 0–100
  targetDate: string;
  deleted?: boolean;
  deletedAt?: string;
  deletedBy?: string;
}

export type ControlEffectiveness =
  | 'Effective'
  | 'Partially Effective'
  | 'Ineffective'
  | 'Pending Review';

export type ControlFrequency =
  | 'Continuous'
  | 'Monthly'
  | 'Quarterly'
  | 'Semi-Annual'
  | 'Annual';

export type ControlType = 'Preventive' | 'Detective' | 'Corrective';

export interface ControlItem {
  id: string;
  code: string;
  name: string;
  description?: string;
  domain: string;
  frameworks: string;
  projectIds: string[];
  controlType: ControlType;
  owner: string;
  frequency: ControlFrequency;
  effectiveness: ControlEffectiveness;
  lastTested: string;
  objectiveIds?: string[];
}

export type ControlTestResult =
  | 'Pass'
  | 'Fail'
  | 'Partial'
  | 'In Review'
  | 'Not Tested';

export type ControlTestReviewNoteStatus = 'Open' | 'Resolved';

export interface ControlTestReviewNote {
  id: string;
  author: string;
  date: string;
  body: string;
  status: ControlTestReviewNoteStatus;
}

export type ControlTestSampleStatus =
  | 'Pending'
  | 'Pass'
  | 'Exception'
  | 'N/A';

export interface ControlTestSampleRow {
  id: string;
  label: string;
  reference?: string;
  attributeChecked?: string;
  status: ControlTestSampleStatus;
  note?: string;
}

export interface ControlTestSignOff {
  signedBy: string;
  signedAt: string;
}

export interface ControlTestItem {
  id: string;
  controlId: string;
  controlCode: string;
  controlName: string;
  projectIds: string[];
  cycle: string;
  testingRound: number;
  tester: string;
  reviewer?: string;
  sampleSize: number;
  sampleDetails?: string;
  dueDate?: string;
  result: ControlTestResult;
  testedDate?: string;
  reviewedDate?: string;
  notes?: string;
  exceptionSummary?: string;
  evidenceIds: string[];
  reviewNotes?: ControlTestReviewNote[];
  published?: boolean;
  effectiveWithExceptions?: boolean;
  effectiveWithExceptionsJustification?: string;
  samples?: ControlTestSampleRow[];
  preparerSignOff?: ControlTestSignOff;
  reviewerSignOff?: ControlTestSignOff;
  signOffClearedNotice?: string;
  lastEditReason?: string;
  lastEditAt?: string;
  lastEditBy?: string;
}

export type EvidenceArtifactType =
  | 'Policy PDF'
  | 'System Export'
  | 'Access Log'
  | 'Attestation'
  | 'Screenshot';

export type EvidenceStatus =
  | 'Pending'
  | 'Submitted'
  | 'Under Review'
  | 'Accepted'
  | 'Rejected';

export interface EvidenceItem {
  id: string;
  title: string;
  controlId: string;
  controlCode: string;
  projectIds: string[];
  artifactType: EvidenceArtifactType;
  uploadedBy?: string;
  uploadedDate?: string;
  requestedBy?: string;
  requestedDate?: string;
  dueDate?: string;
  fileName?: string;
  fileSize?: string;
  submissionNote?: string;
  reviewedBy?: string;
  reviewedDate?: string;
  reviewNote?: string;
  status: EvidenceStatus;
}

export interface AssignedTaskItem {
  id: string;
  referenceCode: string;
  title: string;
  relatedProject: string;
  controlId?: string;
  controlCode: string;
  evidenceId?: string;
  taskType: 'Evidence Submission' | 'Action Item' | 'Evidence Review';
  dueDate: string;
  priority: 'High' | 'Medium' | 'Low';
  status: 'Pending' | 'In Progress' | 'Under Review' | 'Submitted';
}

export type IssuePriority = 'High' | 'Medium' | 'Low';
export type IssueStatus = 'Draft' | 'Open' | 'Overdue' | 'Resolved';

export interface IssueActionItem {
  id: string;
  title: string;
  source: string;
  projectId: string;
  controlId?: string;
  controlCode?: string;
  linkedRecordId?: string;
  owner: string;
  priority: IssuePriority;
  status: IssueStatus;
  dueDate: string;
  observation?: string;
  resolutionNote?: string;
  createdAt?: string;
  updatedAt?: string;
  publishedAt?: string;
  publishedBy?: string;
  resolvedDate?: string;
  reviewedBy?: string;
  reviewedDate?: string;
}

export type TeamMemberRole =
  | 'Admin'
  | 'Project Manager'
  | 'Auditor'
  | 'Viewer'
  | 'Business User';

export type TeamMemberStatus =
  | 'Active'
  | 'Pending Invitation'
  | 'Deactivated';

export interface TeamMemberItem {
  id: string;
  name: string;
  initials: string;
  email: string;
  role: TeamMemberRole;
  department: string;
  assignedItems: number;
  assignedProjectIds: string[];
  status: TeamMemberStatus;
  invitedDate?: string;
  lastActiveDate?: string;
  notes?: string;
}

export interface RiskScaleOverride {
  likelihoodLabels: Record<number, string>;
  impactLabels: Record<number, string>;
  mediumThreshold: number;
  highThreshold: number;
}

export interface ProjectTypeConfig {
  id: string;
  name: string;
  defaultFramework: string;
  slaDays: number;
  requireEvidence: boolean;
  activeProjects: number;
  description?: string;
  archived?: boolean;
  riskScaleOverride?: RiskScaleOverride;
  updatedAt?: string;
  updatedBy?: string;
}

export interface RiskScaleConfig {
  likelihoodLabels: Record<number, string>;
  impactLabels: Record<number, string>;
  mediumThreshold: number; // score >= mediumThreshold and < highThreshold => Medium
  highThreshold: number; // score >= highThreshold => High
  updatedAt?: string;
  updatedBy?: string;
}

export type CustomFieldEntity = 'Project' | 'Risk' | 'Control';
export type CustomFieldType = 'Text' | 'Number' | 'Select' | 'Date' | 'Boolean';

export interface CustomFieldConfig {
  id: string;
  entity: CustomFieldEntity;
  name: string;
  type: CustomFieldType;
  required: boolean;
  options?: string[];
  description?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface WorkspaceSettings {
  digestEnabled: boolean;
  digestDay: 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday';
  digestTime: string;
  autoEscalation: boolean;
  escalationThresholdHours: number;
  escalationMinSeverity: 'High' | 'Medium';
  defaultReviewCycle: 'Quarterly' | 'Semi-Annual' | 'Annual';
  organizationName: string;
  primaryComplianceContact: string;
  dataRetentionNote: string;
  aiHumanReviewRequired: boolean;
  aiDraftApprovalRequired: boolean;
  aiDraftScope: 'Disabled' | 'Draft Summaries Only' | 'Drafts + Control Mappings';
  updatedAt?: string;
  updatedBy?: string;
}

export interface SettingsAuditEntry {
  section: string;
  summary: string;
  updatedAt: string;
  updatedBy: string;
}

export type HistoryEntityType =
  | 'project'
  | 'risk'
  | 'control'
  | 'control-test'
  | 'issue'
  | 'evidence'
  | 'project-type'
  | 'settings';

export type HistoryEventSource = 'demo-seed' | 'metadata' | 'session';

export type HistoryEventTone =
  | 'success'
  | 'info'
  | 'warning'
  | 'danger'
  | 'neutral'
  | 'indigo';

export interface HistoryEntry {
  id: string;
  entityType: HistoryEntityType;
  entityId: string;
  entityLabel: string;
  action: string;
  summary: string;
  actor: string;
  timestamp: string;
  projectIds?: string[];
  reason?: string;
  source: HistoryEventSource;
  tone?: HistoryEventTone;
}

