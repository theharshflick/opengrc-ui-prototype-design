import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Download,
  Lock,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Upload,
} from 'lucide-react';
import { AddControlModal } from './components/AddControlModal';
import { AddRiskModal } from './components/AddRiskModal';
import { ControlsView } from './components/ControlsView';
import { ControlTestingView } from './components/ControlTestingView';
import {
  CreateProjectDemoModal,
  RecordFindingDemoModal,
} from './components/DashboardDemoModals';
import { AcceptInvitationView } from './components/AcceptInvitationView';
import type { InvitationState } from './components/AcceptInvitationView';
import { DashboardView } from './components/DashboardView';
import { EvidenceView } from './components/EvidenceView';
import { GlobalSearchView } from './components/GlobalSearchView';
import { DEMO_LOGIN_EMAIL, LoginView } from './components/LoginView';
import {
  IssuesActionsView,
  ProjectSettingsView,
  ReportsAnalyticsView,
  TeamManagementView,
} from './components/ModuleViews';
import { MyAssignedTasksView } from './components/MyAssignedTasksView';
import { MyWorkView } from './components/MyWorkView';
import { ProfileRoleMenu } from './components/ProfileRoleMenu';
import { ProjectsView, getObjectiveDependencies } from './components/ProjectsView';
import { RiskAssessmentView } from './components/RiskAssessmentView';
import {
  RiskControlMatrixView,
  buildInitialRcmMappings,
} from './components/RiskControlMatrixView';
import type {
  RcmExportContext,
  RcmMappingMap,
} from './components/RiskControlMatrixView';
import { RiskRegisterView } from './components/RiskRegisterView';
import { RoleDashboardView } from './components/RoleDashboardView';
import { Sidebar } from './components/Sidebar';
import {
  ConfirmDialog,
  EmptyState,
  FilterSearchInput,
  PageHeader,
  ToastBanner,
} from './components/ui/DesignSystem';
import type { ActionMenuItem, ToastTone } from './components/ui/DesignSystem';
import { ROLE_CONFIGS, ROLE_ORDER } from './config/roles';
import {
  INITIAL_ASSIGNED_TASKS,
  INITIAL_CONTROLS,
  INITIAL_CONTROL_TESTS,
  INITIAL_CUSTOM_FIELDS,
  INITIAL_EVIDENCE,
  INITIAL_ISSUES,
  INITIAL_OBJECTIVES,
  INITIAL_PROJECTS,
  INITIAL_PROJECT_TYPES,
  INITIAL_RISKS,
  INITIAL_RISK_SCALE_CONFIG,
  INITIAL_SETTINGS_AUDIT,
  INITIAL_TEAM,
  INITIAL_WORKSPACE_SETTINGS,
} from './data/mockData';
import { NAV_ITEMS, NAV_SECTIONS } from './types/grc';
import type {
  AssignedTaskItem,
  ControlEffectiveness,
  ControlItem,
  ControlTestItem,
  ControlTestResult,
  CustomFieldConfig,
  EvidenceItem,
  IssueActionItem,
  NavItemId,
  ObjectiveStatus,
  PreviewRole,
  ProjectItem,
  ProjectObjectiveItem,
  ProjectTypeConfig,
  RiskItem,
  RiskScaleConfig,
  SettingsAuditEntry,
  TeamMemberItem,
  TreatmentStatus,
  WorkspaceSettings,
} from './types/grc';
import { filterControlsByScope } from './utils/control';
import {
  deriveOpenOrOverdueStatus,
  filterIssuesByScope,
  isIssueInProjectScope,
} from './utils/issues';
import {
  PROTOTYPE_TODAY_ISO,
  buildProjectNameMap,
  downloadRiskCsv,
  filterRisksByScope,
} from './utils/risk';
import {
  computeMemberAssignmentBreakdown,
  getActiveMemberNames,
} from './utils/team';
import {
  COMPLETED_TEST_RESULTS,
  canTransitionEvidenceStatus,
  filterControlTestsByScope,
  filterEvidenceByScope,
  isRecordInProjectScope,
  mapTestResultToEffectiveness,
} from './utils/testing';

const INITIAL_REVIEWED_ISSUE_IDS = INITIAL_ISSUES.filter((i) =>
  Boolean(i.reviewedBy),
).map((i) => i.id);

const ACTOR_NAME_BY_ROLE: Record<PreviewRole, string> = {
  admin: 'Elena Vance',
  project_manager: 'Hannah Lindqvist',
  auditor: 'Claire Dubois',
  viewer: 'Executive Viewer',
  business_user: 'Business Contributor',
};

const SIDEBAR_STORAGE_KEY = 'opengrc_sidebar_collapsed';
const ROLE_STORAGE_KEY = 'opengrc_preview_role';

function readInitialRole(): PreviewRole {
  try {
    const stored = window.localStorage.getItem(ROLE_STORAGE_KEY);
    if (stored && ROLE_ORDER.includes(stored as PreviewRole)) {
      return stored as PreviewRole;
    }
  } catch {
    // Ignore storage restrictions
  }
  return 'admin';
}

export default function App() {
  const [previewRole, setPreviewRole] = useState<PreviewRole>(readInitialRole);
  const [activeView, setActiveView] = useState<NavItemId>(
    () => ROLE_CONFIGS[readInitialRole()].navigation[0]?.id ?? 'dashboard',
  );
  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isSignedOut, setIsSignedOut] = useState<boolean>(() => {
    try {
      const h = window.location.hash;
      if (h === '#invite' || h.startsWith('#invite?')) {
        return false;
      }
    } catch {
      // Ignore hash restrictions
    }
    return true;
  });
  const [inviteRoute, setInviteRoute] = useState<InvitationState | null>(() => {
    try {
      const h = window.location.hash;
      if (h === '#invite' || h.startsWith('#invite?')) {
        if (h.includes('state=expired')) return 'expired';
        if (h.includes('state=invalid')) return 'invalid';
        return 'valid';
      }
    } catch {
      // Ignore hash restrictions
    }
    return null;
  });

  useEffect(() => {
    const syncHash = () => {
      const h = window.location.hash;
      if (h === '#invite' || h.startsWith('#invite?')) {
        setInviteRoute(
          h.includes('state=expired')
            ? 'expired'
            : h.includes('state=invalid')
              ? 'invalid'
              : 'valid',
        );
        setIsSignedOut(false);
      } else if (h === '#login' || h === '') {
        setInviteRoute(null);
        setIsSignedOut(true);
      }
    };
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  }, []);
  const [risks, setRisks] = useState<RiskItem[]>(INITIAL_RISKS);
  const [projects, setProjects] = useState<ProjectItem[]>(INITIAL_PROJECTS);
  const [objectives, setObjectives] =
    useState<ProjectObjectiveItem[]>(INITIAL_OBJECTIVES);
  const [controls, setControls] = useState<ControlItem[]>(INITIAL_CONTROLS);
  const [rcmMappings, setRcmMappings] = useState<RcmMappingMap>(() =>
    buildInitialRcmMappings(INITIAL_RISKS, INITIAL_CONTROLS),
  );
  const [controlTests, setControlTests] =
    useState<ControlTestItem[]>(INITIAL_CONTROL_TESTS);
  const [evidence, setEvidence] = useState<EvidenceItem[]>(INITIAL_EVIDENCE);
  const [assignedTasks, setAssignedTasks] =
    useState<AssignedTaskItem[]>(INITIAL_ASSIGNED_TASKS);
  const [issues, setIssues] = useState<IssueActionItem[]>(INITIAL_ISSUES);
  const [reviewedIssueIds, setReviewedIssueIds] = useState<string[]>(
    INITIAL_REVIEWED_ISSUE_IDS,
  );
  const [teamMembers, setTeamMembers] = useState<TeamMemberItem[]>(INITIAL_TEAM);
  const [projectTypes, setProjectTypes] = useState<ProjectTypeConfig[]>(
    INITIAL_PROJECT_TYPES,
  );
  const [riskScaleConfig, setRiskScaleConfig] = useState<RiskScaleConfig>(
    INITIAL_RISK_SCALE_CONFIG,
  );
  const [customFields, setCustomFields] = useState<CustomFieldConfig[]>(
    INITIAL_CUSTOM_FIELDS,
  );
  const [workspaceSettings, setWorkspaceSettings] = useState<WorkspaceSettings>(
    INITIAL_WORKSPACE_SETTINGS,
  );
  const [settingsAudit, setSettingsAudit] = useState<SettingsAuditEntry[]>(
    INITIAL_SETTINGS_AUDIT,
  );
  const [createdByPmIds, setCreatedByPmIds] = useState<string[]>([]);
  const [isAddRiskOpen, setIsAddRiskOpen] = useState(false);
  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectItem | null>(null);
  const [isControlModalOpen, setIsControlModalOpen] = useState(false);
  const [editingControl, setEditingControl] = useState<ControlItem | null>(null);
  const [isCreateTestOpen, setIsCreateTestOpen] = useState(false);
  const [isUploadEvidenceOpen, setIsUploadEvidenceOpen] = useState(false);
  const [preselectedEvidenceSubmitId, setPreselectedEvidenceSubmitId] =
    useState<string | null>(null);
  const [isRecordFindingOpen, setIsRecordFindingOpen] = useState(false);
  const [isCreateIssueOpen, setIsCreateIssueOpen] = useState(false);
  const [isInviteMemberOpen, setIsInviteMemberOpen] = useState(false);
  const [isCreateProjectTypeOpen, setIsCreateProjectTypeOpen] = useState(false);
  const [isLogoutDialogOpen, setIsLogoutDialogOpen] = useState(false);
  const [isResetDialogOpen, setIsResetDialogOpen] = useState(false);
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');
  const [submittedSearchQuery, setSubmittedSearchQuery] = useState('');
  const [toast, setToast] = useState<{ message: string; tone: ToastTone } | null>(
    null,
  );

  const roleConfig = ROLE_CONFIGS[previewRole];
  const currentActorName = ACTOR_NAME_BY_ROLE[previewRole];

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(isCollapsed));
    } catch {
      // Ignore storage restrictions
    }
  }, [isCollapsed]);

  useEffect(() => {
    try {
      window.localStorage.setItem(ROLE_STORAGE_KEY, previewRole);
    } catch {
      // Ignore storage restrictions
    }
  }, [previewRole]);

  const showToast = useCallback(
    (message: string, tone: ToastTone = 'success') => {
      setToast({ message, tone });
    },
    [],
  );

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const handleSelectRole = useCallback(
    (nextRole: PreviewRole) => {
      if (nextRole === previewRole) return;
      const nextConfig = ROLE_CONFIGS[nextRole];
      setPreviewRole(nextRole);
      setIsAddRiskOpen(false);
      setIsProjectModalOpen(false);
      setEditingProject(null);
      setIsControlModalOpen(false);
      setEditingControl(null);
      setIsCreateTestOpen(false);
      setIsUploadEvidenceOpen(false);
      setPreselectedEvidenceSubmitId(null);
      setIsRecordFindingOpen(false);
      setIsCreateIssueOpen(false);
      setIsInviteMemberOpen(false);
      setIsCreateProjectTypeOpen(false);
      setGlobalSearchQuery('');
      setSubmittedSearchQuery('');

      const nextAllowedIds = new Set<NavItemId>(
        nextConfig.navigation.map((n) => n.id),
      );
      if (nextRole !== 'business_user') {
        nextAllowedIds.add('search');
      }
      if (!nextAllowedIds.has(activeView)) {
        setActiveView(nextConfig.navigation[0]?.id ?? 'dashboard');
      }

      showToast(`Switched role to ${nextConfig.label}`, 'info');
    },
    [activeView, previewRole, showToast],
  );

  const canUseGlobalSearch = previewRole !== 'business_user';

  const allowedViewIds = useMemo(() => {
    const ids = new Set<NavItemId>(
      roleConfig.navigation.map((entry) => entry.id),
    );
    if (canUseGlobalSearch) {
      ids.add('search');
    }
    return ids;
  }, [canUseGlobalSearch, roleConfig.navigation]);

  const defaultViewEntry = roleConfig.navigation[0];
  const defaultViewId: NavItemId = defaultViewEntry?.id ?? 'dashboard';
  const defaultViewLabel =
    defaultViewEntry?.label ??
    NAV_ITEMS.find((item) => item.id === defaultViewId)?.label ??
    'Home';

  useEffect(() => {
    if (!allowedViewIds.has(activeView)) {
      setActiveView(defaultViewId);
    }
  }, [activeView, allowedViewIds, defaultViewId]);

  const activeNavEntry = useMemo(
    () => roleConfig.navigation.find((entry) => entry.id === activeView),
    [roleConfig.navigation, activeView],
  );

  const currentNavBase = useMemo(
    () => NAV_ITEMS.find((item) => item.id === activeView) ?? NAV_ITEMS[0],
    [activeView],
  );

  const currentTitle = activeNavEntry?.label ?? currentNavBase.label;

  const currentSection = useMemo(
    () =>
      NAV_SECTIONS.find(
        (sec) => sec.id === (activeNavEntry?.section ?? currentNavBase.section),
      )?.label ?? 'Workspace',
    [activeNavEntry, currentNavBase],
  );

  const nextSequenceNumber = useMemo(() => {
    const nums = risks
      .map((r) => parseInt(r.id.replace('RSK-', ''), 10))
      .filter((n) => Number.isFinite(n));
    return (nums.length > 0 ? Math.max(...nums) : 1042) + 1;
  }, [risks]);

  const nextProjectSequenceNumber = useMemo(() => {
    const nums = projects
      .map((p) => parseInt(p.id.replace('PRJ-', ''), 10))
      .filter((n) => Number.isFinite(n));
    return (nums.length > 0 ? Math.max(...nums) : 205) + 1;
  }, [projects]);

  const nextControlSequenceNumber = useMemo(() => {
    const nums = controls
      .map((c) => parseInt(c.id.replace('CTL-', ''), 10))
      .filter((n) => Number.isFinite(n));
    return (nums.length > 0 ? Math.max(...nums) : 10) + 1;
  }, [controls]);

  const nextTestSequenceNumber = useMemo(() => {
    const nums = controlTests
      .map((t) => parseInt(t.id.replace('TST-', ''), 10))
      .filter((n) => Number.isFinite(n));
    return (nums.length > 0 ? Math.max(...nums) : 510) + 1;
  }, [controlTests]);

  const nextEvidenceSequenceNumber = useMemo(() => {
    const nums = evidence
      .map((e) => parseInt(e.id.replace('EVD-', ''), 10))
      .filter((n) => Number.isFinite(n));
    return (nums.length > 0 ? Math.max(...nums) : 810) + 1;
  }, [evidence]);

  const nextIssueSequenceNumber = useMemo(() => {
    const nums = issues
      .map((i) => parseInt(i.id.replace('ISS-', ''), 10))
      .filter((n) => Number.isFinite(n));
    return (nums.length > 0 ? Math.max(...nums) : 311) + 1;
  }, [issues]);

  const nextTeamSequenceNumber = useMemo(() => {
    const nums = teamMembers
      .map((m) => parseInt(m.id.replace('TM-', ''), 10))
      .filter((n) => Number.isFinite(n));
    return (nums.length > 0 ? Math.max(...nums) : 11) + 1;
  }, [teamMembers]);

  const effectiveVisibleProjectIds = useMemo<'all' | string[]>(() => {
    if (roleConfig.visibleProjectIds === 'all') return 'all';
    if (previewRole === 'project_manager' && createdByPmIds.length > 0) {
      return [...roleConfig.visibleProjectIds, ...createdByPmIds];
    }
    return roleConfig.visibleProjectIds;
  }, [createdByPmIds, previewRole, roleConfig.visibleProjectIds]);

  const projectNameById = useMemo(
    () => buildProjectNameMap(projects),
    [projects],
  );

  const scopedProjectsForRole = useMemo(() => {
    if (effectiveVisibleProjectIds === 'all') return projects;
    const allowed = new Set(effectiveVisibleProjectIds);
    return projects.filter((p) => allowed.has(p.id));
  }, [effectiveVisibleProjectIds, projects]);

  const scopedRisks = useMemo(
    () =>
      filterRisksByScope(
        risks,
        roleConfig.visibleRiskIds,
        effectiveVisibleProjectIds,
      ),
    [risks, roleConfig.visibleRiskIds, effectiveVisibleProjectIds],
  );

  const scopedControls = useMemo(
    () =>
      filterControlsByScope(
        controls,
        roleConfig.visibleControlCodes,
        effectiveVisibleProjectIds,
      ),
    [controls, roleConfig.visibleControlCodes, effectiveVisibleProjectIds],
  );

  const scopedControlTests = useMemo(
    () =>
      filterControlTestsByScope(
        controlTests,
        controls,
        roleConfig.visibleControlTestIds,
        effectiveVisibleProjectIds,
      ),
    [
      controlTests,
      controls,
      roleConfig.visibleControlTestIds,
      effectiveVisibleProjectIds,
    ],
  );

  const scopedEvidence = useMemo(
    () =>
      filterEvidenceByScope(
        evidence,
        controls,
        roleConfig.visibleEvidenceIds,
        effectiveVisibleProjectIds,
      ),
    [
      evidence,
      controls,
      roleConfig.visibleEvidenceIds,
      effectiveVisibleProjectIds,
    ],
  );

  const scopedIssues = useMemo(
    () =>
      filterIssuesByScope(
        issues,
        roleConfig.issueAccess,
        roleConfig.assignedIssueIds,
        effectiveVisibleProjectIds,
      ),
    [
      issues,
      roleConfig.issueAccess,
      roleConfig.assignedIssueIds,
      effectiveVisibleProjectIds,
    ],
  );

  const memberAssignedCounts = useMemo(() => {
    const map = new Map<string, number>();
    const records = { projects, risks, controls, controlTests, evidence, issues };
    teamMembers.forEach((m) => {
      map.set(m.id, computeMemberAssignmentBreakdown(m.name, records).total);
    });
    return map;
  }, [teamMembers, projects, risks, controls, controlTests, evidence, issues]);

  const activeOwnerOptions = useMemo(
    () => getActiveMemberNames(teamMembers, { excludeAuditors: true }),
    [teamMembers],
  );

  const activeAllOwnerOptions = useMemo(
    () => getActiveMemberNames(teamMembers),
    [teamMembers],
  );

  const activeProjectTypeNames = useMemo(
    () => projectTypes.filter((pt) => !pt.archived).map((pt) => pt.name),
    [projectTypes],
  );

  const existingControlCodes = useMemo(
    () => controls.map((c) => c.code),
    [controls],
  );

  const handleOpenCreateProject = useCallback(() => {
    if (!roleConfig.canManageProjects) {
      showToast('Project creation is restricted in this role', 'warning');
      return;
    }
    setEditingProject(null);
    setIsProjectModalOpen(true);
  }, [roleConfig.canManageProjects, showToast]);

  const handleOpenEditProject = useCallback(
    (project: ProjectItem) => {
      if (!roleConfig.canManageProjects) {
        showToast('Project editing is restricted in this role', 'warning');
        return;
      }
      if (
        effectiveVisibleProjectIds !== 'all' &&
        !effectiveVisibleProjectIds.includes(project.id)
      ) {
        showToast('Cannot edit a project outside your visible scope', 'warning');
        return;
      }
      setEditingProject(project);
      setIsProjectModalOpen(true);
    },
    [effectiveVisibleProjectIds, roleConfig.canManageProjects, showToast],
  );

  const handleSaveProject = useCallback(
    (saved: ProjectItem, mode: 'create' | 'edit') => {
      if (!roleConfig.canManageProjects) {
        showToast('Project updates are restricted in this role', 'warning');
        return;
      }
      if (mode === 'edit') {
        if (
          effectiveVisibleProjectIds !== 'all' &&
          !effectiveVisibleProjectIds.includes(saved.id)
        ) {
          showToast(
            'Cannot update a project outside your visible scope',
            'warning',
          );
          return;
        }
        if (!projects.some((p) => p.id === saved.id)) {
          showToast('Project not found in workspace state', 'warning');
          return;
        }
        setProjects((prev) => prev.map((p) => (p.id === saved.id ? saved : p)));
        showToast(`${saved.id} updated`, 'success');
      } else {
        setProjects((prev) => [saved, ...prev]);
        if (previewRole === 'project_manager') {
          setCreatedByPmIds((prev) => [...prev, saved.id]);
        }
        showToast(`${saved.id} created`, 'success');
      }
    },
    [
      effectiveVisibleProjectIds,
      previewRole,
      projects,
      roleConfig.canManageProjects,
      showToast,
    ],
  );

  const handleSaveObjective = useCallback(
    (saved: ProjectObjectiveItem, mode: 'create' | 'edit') => {
      if (!roleConfig.canManageProjects || roleConfig.readOnly) {
        showToast('Objective updates are restricted in this role', 'warning');
        return;
      }
      if (
        effectiveVisibleProjectIds !== 'all' &&
        !effectiveVisibleProjectIds.includes(saved.projectId)
      ) {
        showToast(
          'Cannot modify objectives outside your assigned projects',
          'warning',
        );
        return;
      }
      const normalized: ProjectObjectiveItem = {
        ...saved,
        progress: Math.max(0, Math.min(100, Math.round(saved.progress))),
      };
      if (mode === 'edit') {
        setObjectives((prev) =>
          prev.map((obj) =>
            obj.id === normalized.id && !obj.deleted ? normalized : obj,
          ),
        );
        showToast(`Objective ${normalized.id} updated`, 'success');
      } else {
        setObjectives((prev) => [...prev, normalized]);
        showToast(
          `Objective added to ${normalized.projectId} (demo state)`,
          'success',
        );
      }
    },
    [
      effectiveVisibleProjectIds,
      roleConfig.canManageProjects,
      roleConfig.readOnly,
      showToast,
    ],
  );

  const handleUpdateObjectiveProgress = useCallback(
    (id: string, status: ObjectiveStatus, progress: number) => {
      if (!roleConfig.canManageProjects || roleConfig.readOnly) {
        showToast('Objective updates are restricted in this role', 'warning');
        return;
      }
      const target = objectives.find((obj) => obj.id === id && !obj.deleted);
      if (!target) return;
      if (
        effectiveVisibleProjectIds !== 'all' &&
        !effectiveVisibleProjectIds.includes(target.projectId)
      ) {
        showToast(
          'Cannot update objectives outside your assigned projects',
          'warning',
        );
        return;
      }
      const clamped = Math.max(0, Math.min(100, Math.round(progress)));
      setObjectives((prev) =>
        prev.map((obj) =>
          obj.id === id && !obj.deleted
            ? { ...obj, status, progress: clamped }
            : obj,
        ),
      );
      showToast(`${id} marked ${status} (${clamped}%)`, 'success');
    },
    [
      effectiveVisibleProjectIds,
      objectives,
      roleConfig.canManageProjects,
      roleConfig.readOnly,
      showToast,
    ],
  );

  const handleDeleteObjective = useCallback(
    (id: string): { ok: boolean; reason?: string } => {
      if (!roleConfig.canManageProjects || roleConfig.readOnly) {
        const reason = 'Objective deletion is restricted in this role';
        showToast(reason, 'warning');
        return { ok: false, reason };
      }
      const target = objectives.find((obj) => obj.id === id && !obj.deleted);
      if (!target) {
        return { ok: false, reason: 'Objective not found' };
      }
      if (
        effectiveVisibleProjectIds !== 'all' &&
        !effectiveVisibleProjectIds.includes(target.projectId)
      ) {
        const reason =
          'Cannot delete objectives outside your assigned projects';
        showToast(reason, 'warning');
        return { ok: false, reason };
      }
      // Enforce dependency check against ALL risks and controls, never scoped subsets
      const deps = getObjectiveDependencies(target.id, risks, controls);
      if (!deps.canDelete) {
        const parts: string[] = [];
        if (deps.linkedRisks.length > 0) {
          parts.push(
            `${deps.linkedRisks.length} linked risk${deps.linkedRisks.length === 1 ? '' : 's'}`,
          );
        }
        if (deps.linkedControls.length > 0) {
          parts.push(
            `${deps.linkedControls.length} linked control${deps.linkedControls.length === 1 ? '' : 's'}`,
          );
        }
        const reason = `Cannot delete ${target.id}: move or delete ${parts.join(' and ')} first.`;
        showToast(reason, 'warning');
        return { ok: false, reason };
      }
      setObjectives((prev) =>
        prev.map((obj) =>
          obj.id === target.id
            ? {
                ...obj,
                deleted: true,
                deletedAt: PROTOTYPE_TODAY_ISO,
                deletedBy: currentActorName,
              }
            : obj,
        ),
      );
      showToast(
        `Objective ${target.id} removed from active project views (soft-deleted in demo state)`,
        'success',
      );
      return { ok: true };
    },
    [
      controls,
      currentActorName,
      effectiveVisibleProjectIds,
      objectives,
      risks,
      roleConfig.canManageProjects,
      roleConfig.readOnly,
      showToast,
    ],
  );

  const handleCreateRisk = useCallback(
    (newRisk: RiskItem) => {
      if (!roleConfig.canCreateRisk) {
        showToast('Risk creation is restricted in this role', 'warning');
        return;
      }
      if (
        effectiveVisibleProjectIds !== 'all' &&
        !effectiveVisibleProjectIds.includes(newRisk.projectId)
      ) {
        showToast('Cannot add a risk outside your assigned projects', 'warning');
        return;
      }
      if (
        scopedControls.length > 0 &&
        newRisk.linkedControl !== 'Unassigned' &&
        !scopedControls.some((c) => c.code === newRisk.linkedControl)
      ) {
        showToast(
          'Cannot link a risk to a control outside your visible scope',
          'warning',
        );
        return;
      }
      setRisks((prev) => [newRisk, ...prev]);
      showToast(`${newRisk.id} added to Risk Register`, 'success');
    },
    [
      effectiveVisibleProjectIds,
      roleConfig.canCreateRisk,
      scopedControls,
      showToast,
    ],
  );

  const handleUpdateTreatment = useCallback(
    (id: string, treatment: TreatmentStatus) => {
      if (!roleConfig.canEditRiskTreatment) {
        showToast('Treatment updates are restricted in this role', 'warning');
        return;
      }
      if (!scopedRisks.some((r) => r.id === id)) {
        showToast('Cannot update a risk outside your visible scope', 'warning');
        return;
      }
      setRisks((prev) =>
        prev.map((r) => (r.id === id ? { ...r, treatment } : r)),
      );
      showToast(`${id} treatment updated to ${treatment}`, 'success');
    },
    [roleConfig.canEditRiskTreatment, scopedRisks, showToast],
  );

  const handleOpenCreateControl = useCallback(() => {
    if (!roleConfig.canManageControls) {
      showToast('Control creation is restricted in this role', 'warning');
      return;
    }
    setEditingControl(null);
    setIsControlModalOpen(true);
  }, [roleConfig.canManageControls, showToast]);

  const handleOpenEditControl = useCallback(
    (control: ControlItem) => {
      if (!roleConfig.canManageControls) {
        showToast('Control editing is restricted in this role', 'warning');
        return;
      }
      if (!scopedControls.some((c) => c.id === control.id)) {
        showToast('Cannot edit a control outside your visible scope', 'warning');
        return;
      }
      setEditingControl(control);
      setIsControlModalOpen(true);
    },
    [roleConfig.canManageControls, scopedControls, showToast],
  );

  const handleSaveControl = useCallback(
    (saved: ControlItem, mode: 'create' | 'edit') => {
      if (!roleConfig.canManageControls) {
        showToast('Control updates are restricted in this role', 'warning');
        return;
      }
      if (effectiveVisibleProjectIds !== 'all') {
        const allowed = new Set(effectiveVisibleProjectIds);
        const existingProjectIds =
          mode === 'edit'
            ? new Set(controls.find((c) => c.id === saved.id)?.projectIds ?? [])
            : new Set<string>();
        const hasUnauthorizedProject = saved.projectIds.some(
          (pid) => !allowed.has(pid) && !existingProjectIds.has(pid),
        );
        if (hasUnauthorizedProject) {
          showToast(
            'Cannot link a control to projects outside your scope',
            'warning',
          );
          return;
        }
      }
      if (mode === 'edit') {
        const previousControl = controls.find((c) => c.id === saved.id);
        setControls((prev) =>
          prev.map((c) => (c.id === saved.id ? saved : c)),
        );
        if (
          previousControl &&
          (previousControl.code !== saved.code ||
            previousControl.name !== saved.name)
        ) {
          setControlTests((prev) =>
            prev.map((t) =>
              t.controlId === saved.id
                ? { ...t, controlCode: saved.code, controlName: saved.name }
                : t,
            ),
          );
          setEvidence((prev) =>
            prev.map((evd) =>
              evd.controlId === saved.id
                ? { ...evd, controlCode: saved.code }
                : evd,
            ),
          );
          setAssignedTasks((prev) =>
            prev.map((task) =>
              task.controlId === saved.id
                ? { ...task, controlCode: saved.code }
                : task,
            ),
          );
          if (previousControl.code !== saved.code) {
            setRisks((prev) =>
              prev.map((risk) =>
                risk.linkedControl === previousControl.code
                  ? { ...risk, linkedControl: saved.code }
                  : risk,
              ),
            );
          }
          setIssues((prev) =>
            prev.map((issue) => {
              if (issue.controlId !== saved.id) return issue;
              const nextSource =
                previousControl.code !== saved.code &&
                issue.source.startsWith(`${previousControl.code} ·`)
                  ? `${saved.code}${issue.source.slice(previousControl.code.length)}`
                  : issue.source;
              return {
                ...issue,
                controlCode: saved.code,
                source: nextSource,
                linkedRecordId:
                  issue.linkedRecordId === previousControl.code
                    ? saved.code
                    : issue.linkedRecordId,
              };
            }),
          );
        }
        showToast(`${saved.code} updated`, 'success');
      } else {
        setControls((prev) => [saved, ...prev]);
        showToast(`${saved.code} added to Controls library`, 'success');
      }
    },
    [
      controls,
      effectiveVisibleProjectIds,
      roleConfig.canManageControls,
      showToast,
    ],
  );

  const handleUpdateControlEffectiveness = useCallback(
    (id: string, effectiveness: ControlEffectiveness) => {
      if (!roleConfig.canManageControls) {
        showToast(
          'Control effectiveness updates are restricted in this role',
          'warning',
        );
        return;
      }
      const target = scopedControls.find((c) => c.id === id);
      if (!target) {
        showToast(
          'Cannot update a control outside your visible scope',
          'warning',
        );
        return;
      }
      setControls((prev) =>
        prev.map((c) => (c.id === id ? { ...c, effectiveness } : c)),
      );
      showToast(
        `${target.code} effectiveness updated to ${effectiveness}`,
        'success',
      );
    },
    [roleConfig.canManageControls, scopedControls, showToast],
  );

  const handleSaveTest = useCallback(
    (saved: ControlTestItem, mode: 'create' | 'edit') => {
      if (mode === 'create' && !roleConfig.canCreateControlTests) {
        showToast('Creating control tests is restricted in this role', 'warning');
        return;
      }
      if (mode === 'edit' && !roleConfig.canEditControlTests) {
        showToast('Editing control tests is restricted in this role', 'warning');
        return;
      }

      const existing =
        mode === 'edit'
          ? controlTests.find((t) => t.id === saved.id)
          : undefined;
      if (mode === 'edit' && !existing) {
        showToast('Control test record could not be found', 'warning');
        return;
      }
      if (
        mode === 'edit' &&
        !scopedControlTests.some((t) => t.id === saved.id)
      ) {
        showToast(
          'Cannot update a control test outside your visible scope',
          'warning',
        );
        return;
      }

      if (effectiveVisibleProjectIds !== 'all') {
        const allowed = new Set(effectiveVisibleProjectIds);
        const existingProjectIds = new Set(existing?.projectIds ?? []);
        const hasUnauthorizedProject = saved.projectIds.some(
          (pid) => !allowed.has(pid) && !existingProjectIds.has(pid),
        );
        if (
          hasUnauthorizedProject ||
          !isRecordInProjectScope(saved.projectIds, effectiveVisibleProjectIds)
        ) {
          showToast(
            'Cannot link a control test to projects outside your scope',
            'warning',
          );
          return;
        }
      }

      if (
        (saved.result === 'Fail' || saved.result === 'Partial') &&
        (!saved.exceptionSummary || saved.exceptionSummary.trim().length < 8)
      ) {
        showToast(
          'Exception summary is required for Fail or Partial outcomes',
          'warning',
        );
        return;
      }

      const parentControl = controls.find((c) => c.id === saved.controlId);
      const isCompleted = COMPLETED_TEST_RESULTS.has(saved.result);
      const normalizedTest: ControlTestItem = {
        ...saved,
        controlCode: parentControl?.code ?? saved.controlCode,
        controlName: parentControl?.name ?? saved.controlName,
        testedDate: isCompleted
          ? saved.testedDate || PROTOTYPE_TODAY_ISO
          : saved.testedDate,
      };

      if (mode === 'edit') {
        setControlTests((prev) =>
          prev.map((t) => (t.id === normalizedTest.id ? normalizedTest : t)),
        );
        showToast(`${normalizedTest.id} updated`, 'success');
      } else {
        setControlTests((prev) => [normalizedTest, ...prev]);
        showToast(`${normalizedTest.id} added to Control Testing`, 'success');
      }

      if (parentControl && isCompleted) {
        const nextEffectiveness = mapTestResultToEffectiveness(
          normalizedTest.result,
        );
        setControls((prev) =>
          prev.map((c) =>
            c.id === parentControl.id
              ? {
                  ...c,
                  effectiveness: nextEffectiveness,
                  lastTested: normalizedTest.testedDate ?? PROTOTYPE_TODAY_ISO,
                }
              : c,
          ),
        );
      }
    },
    [
      controlTests,
      controls,
      effectiveVisibleProjectIds,
      roleConfig.canCreateControlTests,
      roleConfig.canEditControlTests,
      scopedControlTests,
      showToast,
    ],
  );

  const handleUpdateTestOutcome = useCallback(
    (
      testId: string,
      result: ControlTestResult,
      details: { notes?: string; exceptionSummary?: string; reviewer?: string },
    ) => {
      if (!roleConfig.canEditControlTests) {
        showToast('Updating test outcomes is restricted in this role', 'warning');
        return;
      }
      const target = scopedControlTests.find((t) => t.id === testId);
      if (!target) {
        showToast(
          'Cannot update a control test outside your visible scope',
          'warning',
        );
        return;
      }
      if (
        (result === 'Fail' || result === 'Partial') &&
        (!details.exceptionSummary ||
          details.exceptionSummary.trim().length < 8)
      ) {
        showToast(
          'Please provide an exception summary (at least 8 characters)',
          'warning',
        );
        return;
      }

      const isCompleted = COMPLETED_TEST_RESULTS.has(result);
      const nextTestedDate = isCompleted
        ? PROTOTYPE_TODAY_ISO
        : target.testedDate;
      const nextReviewedDate =
        result !== 'Not Tested' ? PROTOTYPE_TODAY_ISO : target.reviewedDate;

      setControlTests((prev) =>
        prev.map((t) =>
          t.id === testId
            ? {
                ...t,
                result,
                testedDate: nextTestedDate,
                reviewedDate: nextReviewedDate,
                reviewer: details.reviewer?.trim() || currentActorName,
                notes:
                  details.notes !== undefined ? details.notes.trim() : t.notes,
                exceptionSummary:
                  result === 'Fail' || result === 'Partial'
                    ? details.exceptionSummary?.trim()
                    : details.exceptionSummary?.trim() || t.exceptionSummary,
              }
            : t,
        ),
      );

      if (isCompleted) {
        const nextEffectiveness = mapTestResultToEffectiveness(result);
        setControls((prev) =>
          prev.map((c) =>
            c.id === target.controlId
              ? {
                  ...c,
                  effectiveness: nextEffectiveness,
                  lastTested: PROTOTYPE_TODAY_ISO,
                }
              : c,
          ),
        );
        showToast(
          `${target.id} marked ${result} · ${target.controlCode} synced to ${nextEffectiveness}`,
          'success',
        );
      } else {
        showToast(`${target.id} moved to ${result}`, 'success');
      }
    },
    [
      currentActorName,
      roleConfig.canEditControlTests,
      scopedControlTests,
      showToast,
    ],
  );

  const handleToggleReviewNoteStatus = useCallback(
    (testId: string, noteId: string) => {
      if (!allowedViewIds.has('my-work')) {
        showToast('My Work is not accessible in this role', 'warning');
        return;
      }
      const targetTest = scopedControlTests.find((t) => t.id === testId);
      if (!targetTest) {
        showToast(
          'Cannot update review notes outside your visible scope',
          'warning',
        );
        return;
      }
      const targetNote = targetTest.reviewNotes?.find((n) => n.id === noteId);
      if (!targetNote) return;

      const nextStatus = targetNote.status === 'Open' ? 'Resolved' : 'Open';
      setControlTests((prev) =>
        prev.map((test) =>
          test.id === testId
            ? {
                ...test,
                reviewNotes: test.reviewNotes?.map((note) =>
                  note.id === noteId ? { ...note, status: nextStatus } : note,
                ),
              }
            : test,
        ),
      );
      showToast(
        nextStatus === 'Resolved'
          ? `Review note ${noteId} marked addressed (demo state)`
          : `Review note ${noteId} reopened (demo state)`,
        'success',
      );
    },
    [allowedViewIds, scopedControlTests, showToast],
  );

  const handleToggleRcmMapping = useCallback(
    (riskId: string, controlId: string) => {
      if (!allowedViewIds.has('rcm') || roleConfig.readOnly) {
        showToast('Editing RCM mappings is restricted in this role', 'warning');
        return;
      }
      const targetRisk = scopedRisks.find((r) => r.id === riskId);
      const targetControl = scopedControls.find((c) => c.id === controlId);
      if (!targetRisk || !targetControl) {
        showToast(
          'Cannot modify mappings outside your visible project scope',
          'warning',
        );
        return;
      }
      let nextLinked = false;
      setRcmMappings((prev) => {
        const currentIds = Object.prototype.hasOwnProperty.call(prev, riskId)
          ? prev[riskId] ?? []
          : (() => {
              const fallback = controls.find(
                (c) => c.code === targetRisk.linkedControl,
              );
              return fallback ? [fallback.id] : [];
            })();
        const alreadyLinked = currentIds.includes(controlId);
        nextLinked = !alreadyLinked;
        const updatedIds = alreadyLinked
          ? currentIds.filter((id) => id !== controlId)
          : [...currentIds, controlId];
        return {
          ...prev,
          [riskId]: updatedIds,
        };
      });
      showToast(
        nextLinked
          ? `Linked ${targetRisk.id} to ${targetControl.code} (local RCM demo state)`
          : `Unlinked ${targetRisk.id} from ${targetControl.code} (local RCM demo state)`,
        'success',
      );
    },
    [
      allowedViewIds,
      controls,
      roleConfig.readOnly,
      scopedControls,
      scopedRisks,
      showToast,
    ],
  );

  const handleApplyRcmImport = useCallback(
    (
      mappingsToAdd: RcmMappingMap,
      meta: { scenarioLabel: string; rowCount: number; fileName?: string },
    ) => {
      const canImportRcm =
        allowedViewIds.has('rcm') &&
        !roleConfig.readOnly &&
        (roleConfig.canManageAdmin || roleConfig.canManageProjects);
      if (!canImportRcm) {
        showToast('Bulk RCM import is restricted in this role', 'warning');
        return;
      }

      const scopedRiskSet = new Set(scopedRisks.map((r) => r.id));
      const scopedControlSet = new Set(scopedControls.map((c) => c.id));
      const entries = Object.entries(mappingsToAdd);

      // All-or-nothing scope validation
      for (const [riskId, controlIds] of entries) {
        if (!scopedRiskSet.has(riskId)) {
          showToast('Import blocked: risk outside your visible scope', 'warning');
          return;
        }
        for (const controlId of controlIds) {
          if (!scopedControlSet.has(controlId)) {
            showToast(
              'Import blocked: control outside your visible scope',
              'warning',
            );
            return;
          }
        }
      }

      setRcmMappings((prev) => {
        const next: RcmMappingMap = { ...prev };
        for (const [riskId, controlIds] of entries) {
          const risk = scopedRisks.find((r) => r.id === riskId);
          const existing = Object.prototype.hasOwnProperty.call(next, riskId)
            ? [...(next[riskId] ?? [])]
            : (() => {
                const fallback = risk
                  ? controls.find((c) => c.code === risk.linkedControl)
                  : undefined;
                return fallback ? [fallback.id] : [];
              })();
          for (const cid of controlIds) {
            if (!existing.includes(cid)) existing.push(cid);
          }
          next[riskId] = existing;
        }
        return next;
      });

      const fileSuffix = meta.fileName ? ` · ${meta.fileName}` : '';
      showToast(
        `Applied ${meta.rowCount} validated mapping(s) from ${meta.scenarioLabel}${fileSuffix} (local RCM demo state only)`,
        'success',
      );
    },
    [
      allowedViewIds,
      controls,
      roleConfig.canManageAdmin,
      roleConfig.canManageProjects,
      roleConfig.readOnly,
      scopedControls,
      scopedRisks,
      showToast,
    ],
  );

  const handleDownloadRcmTemplatePreview = useCallback(() => {
    showToast(
      'Simulated template download preview (expected columns shown — no real .xlsx file generated; confirm final backend schema)',
      'info',
    );
  }, [showToast]);

  const handleSimulateRcmExport = useCallback(
    (context: RcmExportContext) => {
      if (!allowedViewIds.has('rcm') || !roleConfig.canExportRiskCsv) {
        showToast('Exporting RCM data is restricted in this role', 'warning');
        return;
      }
      showToast(
        `Simulated RCM export (${roleConfig.label}): ${context.visibleRisksCount} risks × ${context.visibleControlsCount} controls · ${context.projectLabel} · ${context.frameworkLabel} · ${context.severityLabel} · ${context.mappingLabel} (no real .xlsx file generated)`,
        'info',
      );
    },
    [allowedViewIds, roleConfig.canExportRiskCsv, roleConfig.label, showToast],
  );

  const handleCreateEvidence = useCallback(
    (item: EvidenceItem) => {
      if (!roleConfig.canUploadEvidence) {
        showToast('Uploading evidence is restricted in this role', 'warning');
        return;
      }
      if (
        !isRecordInProjectScope(item.projectIds, effectiveVisibleProjectIds)
      ) {
        showToast(
          'Cannot upload evidence for projects outside your scope',
          'warning',
        );
        return;
      }
      const parentControl = controls.find((c) => c.id === item.controlId);
      const normalizedItem: EvidenceItem = {
        ...item,
        controlCode: parentControl?.code ?? item.controlCode,
        uploadedBy: item.uploadedBy || currentActorName,
        uploadedDate: item.uploadedDate || PROTOTYPE_TODAY_ISO,
      };
      setEvidence((prev) => [normalizedItem, ...prev]);
      showToast(`${normalizedItem.id} added to Evidence repository`, 'success');
    },
    [
      controls,
      currentActorName,
      effectiveVisibleProjectIds,
      roleConfig.canUploadEvidence,
      showToast,
    ],
  );

  const handleSubmitEvidence = useCallback(
    (
      evidenceId: string,
      payload: { fileName: string; fileSize: string; submissionNote: string },
    ) => {
      if (!roleConfig.canSubmitEvidence && !roleConfig.canUploadEvidence) {
        showToast('Evidence submission is restricted in this role', 'warning');
        return;
      }
      const target = scopedEvidence.find((e) => e.id === evidenceId);
      if (!target) {
        showToast(
          'Cannot submit evidence outside your assigned scope',
          'warning',
        );
        return;
      }
      if (!canTransitionEvidenceStatus(target.status, 'Submitted')) {
        showToast(
          `${target.id} cannot be submitted while ${target.status}`,
          'warning',
        );
        return;
      }

      setEvidence((prev) =>
        prev.map((e) =>
          e.id === evidenceId
            ? {
                ...e,
                status: 'Submitted',
                uploadedBy: currentActorName,
                uploadedDate: PROTOTYPE_TODAY_ISO,
                fileName: payload.fileName,
                fileSize: payload.fileSize,
                submissionNote: payload.submissionNote.trim(),
                reviewNote: undefined,
                reviewedBy: undefined,
                reviewedDate: undefined,
              }
            : e,
        ),
      );

      setAssignedTasks((prev) =>
        prev.map((task) =>
          task.evidenceId === evidenceId
            ? { ...task, status: 'Submitted' }
            : task,
        ),
      );

      showToast(
        `${target.id} submitted for review (simulated local metadata)`,
        'success',
      );
    },
    [
      currentActorName,
      roleConfig.canSubmitEvidence,
      roleConfig.canUploadEvidence,
      scopedEvidence,
      showToast,
    ],
  );

  const handleReviewEvidence = useCallback(
    (
      evidenceId: string,
      nextStatus: 'Under Review' | 'Accepted' | 'Rejected',
      reviewNote?: string,
    ) => {
      if (!roleConfig.canReviewEvidence) {
        showToast('Evidence review is restricted in this role', 'warning');
        return;
      }
      const target = scopedEvidence.find((e) => e.id === evidenceId);
      if (!target) {
        showToast(
          'Cannot review evidence outside your visible scope',
          'warning',
        );
        return;
      }
      if (!canTransitionEvidenceStatus(target.status, nextStatus)) {
        showToast(
          `Cannot move ${target.id} from ${target.status} to ${nextStatus}`,
          'warning',
        );
        return;
      }
      if (
        nextStatus === 'Rejected' &&
        (!reviewNote || reviewNote.trim().length < 5)
      ) {
        showToast(
          'A revision note is required when requesting revisions',
          'warning',
        );
        return;
      }

      setEvidence((prev) =>
        prev.map((e) =>
          e.id === evidenceId
            ? {
                ...e,
                status: nextStatus,
                reviewedBy: currentActorName,
                reviewedDate: PROTOTYPE_TODAY_ISO,
                reviewNote: reviewNote?.trim() || e.reviewNote,
              }
            : e,
        ),
      );

      setAssignedTasks((prev) =>
        prev.map((task) => {
          if (task.evidenceId !== evidenceId) return task;
          if (nextStatus === 'Rejected') return { ...task, status: 'Pending' };
          if (nextStatus === 'Under Review') {
            return { ...task, status: 'Under Review' };
          }
          return { ...task, status: 'Submitted' };
        }),
      );

      showToast(
        nextStatus === 'Rejected'
          ? `${target.id} returned for revision`
          : `${target.id} marked ${nextStatus}`,
        'success',
      );
    },
    [currentActorName, roleConfig.canReviewEvidence, scopedEvidence, showToast],
  );

  const handleSubmitTask = useCallback(
    (taskId: string) => {
      const target = assignedTasks.find((t) => t.id === taskId);
      if (!target) return;
      if (target.status !== 'Pending' && target.status !== 'In Progress') return;
      setAssignedTasks((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, status: 'Submitted' } : t)),
      );
      if (target.id === 'TSK-102' || target.referenceCode === 'ISS-308') {
        setIssues((prev) =>
          prev.map((issue) =>
            issue.id === 'ISS-308'
              ? {
                  ...issue,
                  updatedAt: PROTOTYPE_TODAY_ISO,
                  resolutionNote:
                    'Action update submitted via My Actions (TSK-102). Awaiting reviewer verification.',
                }
              : issue,
          ),
        );
        showToast(
          'TSK-102 submitted · Update recorded for reviewer verification',
          'success',
        );
        return;
      }
      showToast(`${target.referenceCode} submitted (demo session)`, 'success');
    },
    [assignedTasks, showToast],
  );

  const handleRecordFinding = useCallback(
    (payload: {
      title: string;
      controlId: string;
      controlCode: string;
      severity: 'High' | 'Medium' | 'Low';
      observation: string;
    }) => {
      if (previewRole !== 'auditor') {
        showToast('Only auditors can record findings in this preview', 'warning');
        return;
      }
      const targetControl = scopedControls.find(
        (c) => c.id === payload.controlId,
      );
      if (!targetControl) {
        showToast(
          'Cannot log a finding against a control outside your audit scope',
          'warning',
        );
        return;
      }
      const targetProjectId =
        targetControl.projectIds.find((pid) =>
          effectiveVisibleProjectIds === 'all'
            ? true
            : effectiveVisibleProjectIds.includes(pid),
        ) ??
        targetControl.projectIds[0] ??
        'PRJ-201';
      const newIssue: IssueActionItem = {
        id: `ISS-${nextIssueSequenceNumber}`,
        title: payload.title,
        source: `${targetControl.code} · Audit Finding`,
        projectId: targetProjectId,
        controlId: targetControl.id,
        controlCode: targetControl.code,
        linkedRecordId: targetControl.code,
        owner: targetControl.owner,
        priority: payload.severity,
        status: 'Open',
        dueDate: '2027-01-31',
        observation: payload.observation.trim() || undefined,
        createdAt: PROTOTYPE_TODAY_ISO,
        updatedAt: PROTOTYPE_TODAY_ISO,
      };
      setIssues((prev) => [newIssue, ...prev]);
      showToast(
        `${newIssue.id} logged for ${targetControl.code} (${payload.severity})`,
        'success',
      );
    },
    [
      effectiveVisibleProjectIds,
      nextIssueSequenceNumber,
      previewRole,
      scopedControls,
      showToast,
    ],
  );

  const handleSaveIssue = useCallback(
    (saved: IssueActionItem, mode: 'create' | 'edit') => {
      if (roleConfig.issueAccess !== 'manage') {
        showToast('Creating or editing issues is restricted in this role', 'warning');
        return;
      }
      if (!isIssueInProjectScope(saved, effectiveVisibleProjectIds)) {
        showToast('Cannot save an issue outside your project scope', 'warning');
        return;
      }
      if (mode === 'edit') {
        const existing = scopedIssues.find((i) => i.id === saved.id);
        if (!existing) {
          showToast('Cannot edit an issue outside your visible scope', 'warning');
          return;
        }
      }
      const normalizedStatus =
        saved.status === 'Resolved'
          ? 'Resolved'
          : deriveOpenOrOverdueStatus(saved.dueDate);
      const normalized: IssueActionItem = {
        ...saved,
        status: normalizedStatus,
        resolvedDate:
          normalizedStatus === 'Resolved'
            ? saved.resolvedDate ?? PROTOTYPE_TODAY_ISO
            : undefined,
        updatedAt: PROTOTYPE_TODAY_ISO,
        createdAt: saved.createdAt ?? PROTOTYPE_TODAY_ISO,
      };
      if (mode === 'edit') {
        setIssues((prev) =>
          prev.map((item) => (item.id === normalized.id ? normalized : item)),
        );
        if (normalized.id === 'ISS-308') {
          setAssignedTasks((prev) =>
            prev.map((task) =>
              task.id === 'TSK-102'
                ? {
                    ...task,
                    title: normalized.title,
                    dueDate: normalized.dueDate,
                    priority: normalized.priority,
                    status:
                      normalized.status === 'Resolved'
                        ? 'Submitted'
                        : task.status === 'Submitted'
                        ? 'In Progress'
                        : task.status,
                  }
                : task,
            ),
          );
        }
        showToast(`${normalized.id} updated`, 'success');
      } else {
        setIssues((prev) => [normalized, ...prev]);
        showToast(`${normalized.id} created`, 'success');
      }
    },
    [effectiveVisibleProjectIds, roleConfig.issueAccess, scopedIssues, showToast],
  );

  const handleToggleIssueStatus = useCallback(
    (id: string, resolutionNote?: string) => {
      const canResolve = roleConfig.issueAccess === 'manage';
      if (!canResolve) {
        showToast('Issue status updates are restricted in this role', 'warning');
        return;
      }
      const target = scopedIssues.find((item) => item.id === id);
      if (!target) {
        showToast('Cannot update an issue outside your visible scope', 'warning');
        return;
      }
      const nextStatus: IssueActionItem['status'] =
        target.status === 'Resolved'
          ? deriveOpenOrOverdueStatus(target.dueDate)
          : 'Resolved';
      setIssues((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                status: nextStatus,
                resolutionNote:
                  nextStatus === 'Resolved'
                    ? resolutionNote?.trim() || item.resolutionNote
                    : item.resolutionNote,
                resolvedDate:
                  nextStatus === 'Resolved' ? PROTOTYPE_TODAY_ISO : undefined,
                updatedAt: PROTOTYPE_TODAY_ISO,
              }
            : item,
        ),
      );
      if (id === 'ISS-308') {
        setAssignedTasks((prev) =>
          prev.map((task) =>
            task.id === 'TSK-102'
              ? {
                  ...task,
                  status: nextStatus === 'Resolved' ? 'Submitted' : 'In Progress',
                }
              : task,
          ),
        );
        showToast(
          `ISS-308 marked ${nextStatus} · TSK-102 synced`,
          'success',
        );
        return;
      }
      showToast(`${target.id} marked ${nextStatus}`, 'success');
    },
    [roleConfig.assignedIssueIds, roleConfig.issueAccess, scopedIssues, showToast],
  );

  const handleToggleIssueReview = useCallback(
    (id: string) => {
      if (roleConfig.issueAccess !== 'review') {
        showToast('Auditor review actions are restricted to the Auditor role', 'warning');
        return;
      }
      const target = scopedIssues.find((item) => item.id === id);
      if (!target) {
        showToast('Cannot review an issue outside your audit scope', 'warning');
        return;
      }
      const alreadyReviewed = reviewedIssueIds.includes(id);
      setReviewedIssueIds((prev) =>
        alreadyReviewed ? prev.filter((itemId) => itemId !== id) : [...prev, id],
      );
      setIssues((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                reviewedBy: alreadyReviewed ? undefined : currentActorName,
                reviewedDate: alreadyReviewed ? undefined : PROTOTYPE_TODAY_ISO,
                updatedAt: PROTOTYPE_TODAY_ISO,
              }
            : item,
        ),
      );
      showToast(
        alreadyReviewed
          ? `Removed auditor review from ${id}`
          : `${id} marked reviewed by ${currentActorName}`,
        'success',
      );
    },
    [currentActorName, reviewedIssueIds, roleConfig.issueAccess, scopedIssues, showToast],
  );

  const appendSettingsAudit = useCallback(
    (section: string, summary: string) => {
      setSettingsAudit((prev) => [
        {
          section,
          summary,
          updatedAt: PROTOTYPE_TODAY_ISO,
          updatedBy: currentActorName,
        },
        ...prev,
      ]);
    },
    [currentActorName],
  );

  const handleInviteMember = useCallback(
    (member: TeamMemberItem) => {
      if (!roleConfig.canManageAdmin) {
        showToast('Administrator access required to invite members', 'warning');
        return;
      }
      setTeamMembers((prev) => [member, ...prev]);
      showToast(`Simulated invitation sent to ${member.email}`, 'success');
    },
    [roleConfig.canManageAdmin, showToast],
  );

  const handleUpdateMember = useCallback(
    (updated: TeamMemberItem) => {
      if (!roleConfig.canManageAdmin) {
        showToast('Administrator access required to edit team members', 'warning');
        return;
      }
      setTeamMembers((prev) =>
        prev.map((m) => (m.id === updated.id ? updated : m)),
      );
      showToast(`${updated.name} updated`, 'success');
    },
    [roleConfig.canManageAdmin, showToast],
  );

  const handleResendInvite = useCallback(
    (memberId: string) => {
      if (!roleConfig.canManageAdmin) {
        showToast('Administrator access required to resend invitations', 'warning');
        return;
      }
      setTeamMembers((prev) =>
        prev.map((m) =>
          m.id === memberId && m.status === 'Pending Invitation'
            ? { ...m, invitedDate: PROTOTYPE_TODAY_ISO }
            : m,
        ),
      );
    },
    [roleConfig.canManageAdmin, showToast],
  );

  const handleRevokeInvite = useCallback(
    (memberId: string) => {
      if (!roleConfig.canManageAdmin) {
        showToast('Administrator access required to revoke invitations', 'warning');
        return;
      }
      const target = teamMembers.find((m) => m.id === memberId);
      if (!target || target.status !== 'Pending Invitation') return;
      setTeamMembers((prev) => prev.filter((m) => m.id !== memberId));
      showToast(`Invitation revoked for ${target.name}`, 'info');
    },
    [roleConfig.canManageAdmin, showToast, teamMembers],
  );

  const handleToggleMemberStatus = useCallback(
    (memberId: string) => {
      if (!roleConfig.canManageAdmin) {
        showToast('Administrator access required to change member status', 'warning');
        return;
      }
      const target = teamMembers.find((m) => m.id === memberId);
      if (!target || target.status === 'Pending Invitation') return;
      const nextStatus: TeamMemberItem['status'] =
        target.status === 'Active' ? 'Deactivated' : 'Active';
      setTeamMembers((prev) =>
        prev.map((m) =>
          m.id === memberId
            ? {
                ...m,
                status: nextStatus,
                lastActiveDate:
                  nextStatus === 'Active' ? PROTOTYPE_TODAY_ISO : m.lastActiveDate,
              }
            : m,
        ),
      );
      showToast(`${target.name} marked ${nextStatus}`, 'success');
    },
    [roleConfig.canManageAdmin, showToast, teamMembers],
  );

  const handleSaveProjectType = useCallback(
    (item: ProjectTypeConfig, mode: 'create' | 'edit') => {
      if (!roleConfig.canManageAdmin) {
        showToast('Administrator access required to modify project types', 'warning');
        return;
      }
      if (mode === 'create') {
        setProjectTypes((prev) => [...prev, item]);
        appendSettingsAudit('Project Types', `Added project type "${item.name}"`);
        showToast(`Project type "${item.name}" added`, 'success');
      } else {
        const previous = projectTypes.find((pt) => pt.id === item.id);
        setProjectTypes((prev) =>
          prev.map((pt) => (pt.id === item.id ? item : pt)),
        );
        if (previous && previous.name !== item.name) {
          setProjects((prev) =>
            prev.map((p) =>
              p.type === previous.name ? { ...p, type: item.name } : p,
            ),
          );
        }
        appendSettingsAudit('Project Types', `Updated project type "${item.name}"`);
        showToast(`Project type "${item.name}" updated`, 'success');
      }
    },
    [appendSettingsAudit, projectTypes, roleConfig.canManageAdmin, showToast],
  );

  const handleToggleArchiveProjectType = useCallback(
    (id: string) => {
      if (!roleConfig.canManageAdmin) {
        showToast('Administrator access required to archive project types', 'warning');
        return;
      }
      const target = projectTypes.find((pt) => pt.id === id);
      if (!target) return;
      const nextArchived = !target.archived;
      setProjectTypes((prev) =>
        prev.map((pt) =>
          pt.id === id
            ? {
                ...pt,
                archived: nextArchived,
                updatedAt: PROTOTYPE_TODAY_ISO,
                updatedBy: currentActorName,
              }
            : pt,
        ),
      );
      appendSettingsAudit(
        'Project Types',
        `${nextArchived ? 'Archived' : 'Restored'} "${target.name}"`,
      );
      showToast(
        `"${target.name}" ${nextArchived ? 'archived' : 'restored'}`,
        'success',
      );
    },
    [appendSettingsAudit, currentActorName, projectTypes, roleConfig.canManageAdmin, showToast],
  );

  const handleDeleteProjectType = useCallback(
    (id: string) => {
      if (!roleConfig.canManageAdmin) {
        showToast('Administrator access required to delete project types', 'warning');
        return;
      }
      const target = projectTypes.find((pt) => pt.id === id);
      if (!target) return;
      const inUseCount = projects.filter((p) => p.type === target.name).length;
      if (inUseCount > 0) {
        showToast(
          `Cannot delete "${target.name}" — ${inUseCount} project(s) currently use it`,
          'warning',
        );
        return;
      }
      setProjectTypes((prev) => prev.filter((pt) => pt.id !== id));
      appendSettingsAudit('Project Types', `Deleted unused type "${target.name}"`);
      showToast(`Deleted "${target.name}"`, 'info');
    },
    [appendSettingsAudit, projectTypes, projects, roleConfig.canManageAdmin, showToast],
  );

  const handleSaveRiskScaleConfig = useCallback(
    (config: RiskScaleConfig) => {
      if (!roleConfig.canManageAdmin) {
        showToast('Administrator access required to update risk scales', 'warning');
        return;
      }
      setRiskScaleConfig(config);
      appendSettingsAudit(
        'Risk Scales & Thresholds',
        `Updated cutoffs to Medium ≥ ${config.mediumThreshold}, High ≥ ${config.highThreshold}`,
      );
      showToast('Risk scale thresholds updated across views', 'success');
    },
    [appendSettingsAudit, roleConfig.canManageAdmin, showToast],
  );

  const handleSaveCustomField = useCallback(
    (field: CustomFieldConfig, mode: 'create' | 'edit') => {
      if (!roleConfig.canManageAdmin) {
        showToast('Administrator access required to modify custom fields', 'warning');
        return;
      }
      if (mode === 'create') {
        setCustomFields((prev) => [...prev, field]);
        appendSettingsAudit(
          'Custom Fields',
          `Added ${field.entity} field "${field.name}" (${field.type})`,
        );
        showToast(`Custom field "${field.name}" added`, 'success');
      } else {
        setCustomFields((prev) =>
          prev.map((f) => (f.id === field.id ? field : f)),
        );
        appendSettingsAudit(
          'Custom Fields',
          `Updated ${field.entity} field "${field.name}"`,
        );
        showToast(`Custom field "${field.name}" updated`, 'success');
      }
    },
    [appendSettingsAudit, roleConfig.canManageAdmin, showToast],
  );

  const handleDeleteCustomField = useCallback(
    (id: string) => {
      if (!roleConfig.canManageAdmin) {
        showToast('Administrator access required to remove custom fields', 'warning');
        return;
      }
      const target = customFields.find((f) => f.id === id);
      if (!target) return;
      setCustomFields((prev) => prev.filter((f) => f.id !== id));
      appendSettingsAudit(
        'Custom Fields',
        `Removed ${target.entity} field "${target.name}"`,
      );
      showToast(`Removed custom field "${target.name}"`, 'info');
    },
    [appendSettingsAudit, customFields, roleConfig.canManageAdmin, showToast],
  );

  const handleSaveWorkspaceSettings = useCallback(
    (settings: WorkspaceSettings, sectionLabel: string) => {
      if (!roleConfig.canManageAdmin) {
        showToast('Administrator access required to update workspace settings', 'warning');
        return;
      }
      setWorkspaceSettings(settings);
      appendSettingsAudit(sectionLabel, `Saved ${sectionLabel.toLowerCase()} (prototype only)`);
      showToast(`${sectionLabel} saved`, 'success');
    },
    [appendSettingsAudit, roleConfig.canManageAdmin, showToast],
  );

  const handleExportCsv = useCallback(() => {
    if (!roleConfig.canExportRiskCsv) {
      showToast('CSV export is not available in this role', 'warning');
      return;
    }
    downloadRiskCsv(scopedRisks, projectNameById, 'opengrc-risk-register.csv', {
      projects,
      projectTypes,
      riskScaleConfig,
    });
    showToast('Exported opengrc-risk-register.csv', 'info');
  }, [projectNameById, projectTypes, projects, riskScaleConfig, roleConfig.canExportRiskCsv, scopedRisks, showToast]);

  const headerMenuItems = useMemo<ActionMenuItem[]>(() => {
    const items: ActionMenuItem[] = [
      {
        id: 'toggle-sidebar',
        label: isCollapsed ? 'Expand sidebar' : 'Collapse sidebar',
        icon: isCollapsed ? PanelLeftOpen : PanelLeftClose,
        onSelect: () => setIsCollapsed((v) => !v),
      },
    ];

    if (roleConfig.canExportRiskCsv) {
      items.push({
        id: 'export-csv',
        label: 'Export risk CSV',
        icon: Download,
        onSelect: handleExportCsv,
      });
    }

    if (roleConfig.canManageAdmin) {
      items.push(
        {
          id: 'open-settings',
          label: 'Project settings',
          icon: Settings,
          onSelect: () => setActiveView('project-settings'),
        },
        {
          id: 'reset-demo',
          label: 'Reset sample data',
          icon: RotateCcw,
          destructive: true,
          onSelect: () => setIsResetDialogOpen(true),
        },
      );
    }

    return items;
  }, [
    isCollapsed,
    handleExportCsv,
    roleConfig.canExportRiskCsv,
    roleConfig.canManageAdmin,
  ]);

  const headerPrimaryAction = useMemo(() => {
    if (activeView === 'projects' && roleConfig.canManageProjects) {
      return {
        label: 'Create Project',
        icon: Plus,
        onClick: handleOpenCreateProject,
      };
    }

    if (activeView === 'controls' && roleConfig.canManageControls) {
      return {
        label: 'Add Control',
        icon: Plus,
        onClick: handleOpenCreateControl,
      };
    }

    if (
      activeView === 'control-testing' &&
      roleConfig.canCreateControlTests
    ) {
      return {
        label: 'Start Test',
        icon: Plus,
        onClick: () => setIsCreateTestOpen(true),
      };
    }

    if (activeView === 'evidence') {
      if (roleConfig.canUploadEvidence) {
        return {
          label: 'Upload Evidence',
          icon: Plus,
          onClick: () => setIsUploadEvidenceOpen(true),
        };
      }
      if (roleConfig.canSubmitEvidence) {
        return {
          label: 'Submit Evidence',
          icon: Upload,
          onClick: () => {
            const actionable = scopedEvidence.find(
              (item) =>
                item.status === 'Pending' || item.status === 'Rejected',
            );
            if (!actionable) {
              showToast(
                'No pending or revision-requested evidence items in your queue',
                'info',
              );
              return;
            }
            setPreselectedEvidenceSubmitId(actionable.id);
          },
        };
      }
      if (previewRole === 'auditor') {
        return undefined;
      }
    }

    if (
      (activeView === 'risk-register' || activeView === 'risk-assessment') &&
      roleConfig.canCreateRisk
    ) {
      return {
        label: 'Add New Risk',
        icon: Plus,
        onClick: () => setIsAddRiskOpen(true),
      };
    }

    if (activeView === 'issues-actions') {
      if (roleConfig.issueAccess === 'manage') {
        return {
          label: 'New Issue',
          icon: Plus,
          onClick: () => setIsCreateIssueOpen(true),
        };
      }
      return undefined;
    }

    if (activeView === 'team-management' && roleConfig.canManageAdmin) {
      return {
        label: 'Invite Member',
        icon: Plus,
        onClick: () => setIsInviteMemberOpen(true),
      };
    }

    if (
      activeView === 'reports-analytics' ||
      activeView === 'my-tasks' ||
      activeView === 'my-work' ||
      activeView === 'rcm' ||
      activeView === 'search'
    ) {
      return undefined;
    }

    if (activeView === 'project-settings' && roleConfig.canManageAdmin) {
      return {
        label: 'Add Project Type',
        icon: Plus,
        onClick: () => setIsCreateProjectTypeOpen(true),
      };
    }

    if (previewRole === 'admin') {
      return activeView === 'dashboard'
        ? {
            label: 'Export Risk CSV',
            icon: Download,
            onClick: handleExportCsv,
          }
        : {
            label: 'Add New Risk',
            icon: Plus,
            onClick: () => setIsAddRiskOpen(true),
          };
    }

    const configAction = roleConfig.headerPrimaryAction;
    if (configAction.actionType === 'add-risk' && roleConfig.canCreateRisk) {
      return {
        label: configAction.label,
        icon: Plus,
        onClick: () => setIsAddRiskOpen(true),
      };
    }
    if (
      configAction.actionType === 'create-project' &&
      roleConfig.canManageProjects
    ) {
      return {
        label: configAction.label,
        icon: Plus,
        onClick: handleOpenCreateProject,
      };
    }
    if (configAction.actionType === 'export-csv') {
      return {
        label: configAction.label,
        icon: Download,
        onClick: handleExportCsv,
      };
    }
    return {
      label: configAction.label,
      icon: ArrowRight,
      onClick: () => {
        if (configAction.targetView) setActiveView(configAction.targetView);
        if (configAction.toastMessage) showToast(configAction.toastMessage, 'info');
      },
    };
  }, [
    activeView,
    handleExportCsv,
    handleOpenCreateControl,
    handleOpenCreateProject,
    previewRole,
    roleConfig.canCreateControlTests,
    roleConfig.canCreateRisk,
    roleConfig.canManageAdmin,
    roleConfig.canManageControls,
    roleConfig.canManageProjects,
    roleConfig.canSubmitEvidence,
    roleConfig.canUploadEvidence,
    roleConfig.headerPrimaryAction,
    roleConfig.issueAccess,
    scopedEvidence,
    showToast,
  ]);

  const renderAccessRestricted = (viewLabel: string) => (
    <section className="rounded-2xl border border-[#E5EAE7] bg-white shadow-[var(--shadow-panel)]">
      <EmptyState
        icon={Lock}
        title="Access restricted"
        description={`${viewLabel} is not available for the ${roleConfig.label} role. Switch roles or return to ${defaultViewLabel}.`}
        actionLabel={`Back to ${defaultViewLabel}`}
        onAction={() => setActiveView(defaultViewId)}
      />
    </section>
  );

  const renderActiveView = () => {
    if (!allowedViewIds.has(activeView)) {
      return renderAccessRestricted(currentNavBase.label);
    }

    switch (activeView) {
      case 'dashboard':
        if (previewRole === 'admin') {
          return (
            <DashboardView
              roleConfig={roleConfig}
              projects={projects}
              risks={risks}
              controls={controls}
              issues={scopedIssues}
              teamMembers={teamMembers}
              memberAssignedCounts={memberAssignedCounts}
              onOpenAddRisk={() => {
                if (roleConfig.canCreateRisk) setIsAddRiskOpen(true);
              }}
              onNavigate={setActiveView}
            />
          );
        }
        return (
          <RoleDashboardView
            roleConfig={roleConfig}
            projects={scopedProjectsForRole}
            risks={scopedRisks}
            controls={scopedControls}
            controlTests={scopedControlTests}
            evidence={scopedEvidence}
            assignedTasks={assignedTasks}
            issues={scopedIssues}
            projectTypes={projectTypes}
            riskScaleConfig={riskScaleConfig}
            onNavigate={setActiveView}
            onNotify={(msg) => showToast(msg, 'info')}
            onCreateProject={handleOpenCreateProject}
            onRecordFinding={() => setIsRecordFindingOpen(true)}
          />
        );
      case 'my-work':
        if (!allowedViewIds.has('my-work')) {
          return renderAccessRestricted('My Work');
        }
        return (
          <MyWorkView
            controlTests={scopedControlTests}
            projectNameById={projectNameById}
            currentActorName={currentActorName}
            canReviewTests={roleConfig.canEditControlTests}
            canOpenControlTesting={allowedViewIds.has('control-testing')}
            scopeLabel={roleConfig.controlTestScopeLabel}
            onToggleReviewNoteStatus={handleToggleReviewNoteStatus}
            onOpenControlTesting={() => {
              if (allowedViewIds.has('control-testing')) {
                setActiveView('control-testing');
              }
            }}
          />
        );
      case 'projects':
        return (
          <ProjectsView
            projects={projects}
            objectives={objectives}
            risks={scopedRisks}
            controls={scopedControls}
            controlTests={scopedControlTests}
            evidence={scopedEvidence}
            issues={scopedIssues}
            visibleProjectIds={effectiveVisibleProjectIds}
            scopeLabel={roleConfig.projectScopeLabel}
            readOnly={roleConfig.readOnly}
            canManageProjects={roleConfig.canManageProjects}
            allowedViewIds={allowedViewIds}
            projectTypeOptions={activeProjectTypeNames}
            ownerOptions={activeOwnerOptions}
            onNavigate={setActiveView}
            onEditProject={handleOpenEditProject}
            onSaveObjective={handleSaveObjective}
            onUpdateObjectiveProgress={handleUpdateObjectiveProgress}
            onDeleteObjective={handleDeleteObjective}
          />
        );
      case 'my-tasks':
        return (
          <MyAssignedTasksView
            tasks={assignedTasks}
            controls={scopedControls}
            evidenceItems={scopedEvidence}
            onSubmitTask={handleSubmitTask}
            onSubmitEvidence={handleSubmitEvidence}
          />
        );
      case 'risk-register':
        return (
          <RiskRegisterView
            risks={scopedRisks}
            projects={scopedProjectsForRole}
            projectTypes={projectTypes}
            projectNameById={projectNameById}
            scopeLabel={roleConfig.riskScopeLabel}
            readOnly={roleConfig.readOnly}
            canEditRiskTreatment={roleConfig.canEditRiskTreatment}
            ownerOptions={activeOwnerOptions}
            riskScaleConfig={riskScaleConfig}
            onUpdateTreatment={handleUpdateTreatment}
          />
        );
      case 'risk-assessment':
        return (
          <RiskAssessmentView
            risks={scopedRisks}
            projects={scopedProjectsForRole}
            projectTypes={projectTypes}
            projectNameById={projectNameById}
            scopeLabel={roleConfig.riskScopeLabel}
            readOnly={roleConfig.readOnly || !roleConfig.canEditRiskTreatment}
            canEditRiskTreatment={roleConfig.canEditRiskTreatment}
            ownerOptions={activeOwnerOptions}
            riskScaleConfig={riskScaleConfig}
            onUpdateTreatment={handleUpdateTreatment}
          />
        );
      case 'controls':
        return (
          <ControlsView
            controls={scopedControls}
            controlTests={scopedControlTests}
            evidence={scopedEvidence}
            projects={scopedProjectsForRole}
            projectNameById={projectNameById}
            risks={scopedRisks}
            projectTypes={projectTypes}
            riskScaleConfig={riskScaleConfig}
            allowedViewIds={allowedViewIds}
            scopeLabel={roleConfig.controlScopeLabel}
            canManageControls={roleConfig.canManageControls}
            canEditControlTests={roleConfig.canEditControlTests}
            canSubmitEvidence={roleConfig.canSubmitEvidence}
            onNavigate={setActiveView}
            onEditControl={handleOpenEditControl}
            onUpdateEffectiveness={handleUpdateControlEffectiveness}
          />
        );
      case 'rcm':
        if (!allowedViewIds.has('rcm')) {
          return renderAccessRestricted('Risk Control Matrix');
        }
        return (
          <RiskControlMatrixView
            risks={scopedRisks}
            controls={scopedControls}
            projects={scopedProjectsForRole}
            projectTypes={projectTypes}
            projectNameById={projectNameById}
            riskScaleConfig={riskScaleConfig}
            rcmMappings={rcmMappings}
            allowedViewIds={allowedViewIds}
            canEditMappings={!roleConfig.readOnly && previewRole !== 'business_user'}
            canImport={
              !roleConfig.readOnly &&
              (roleConfig.canManageAdmin || roleConfig.canManageProjects)
            }
            canExport={roleConfig.canExportRiskCsv}
            scopeLabel={roleConfig.projectScopeLabel}
            onToggleMapping={handleToggleRcmMapping}
            onApplyImport={handleApplyRcmImport}
            onDownloadTemplatePreview={handleDownloadRcmTemplatePreview}
            onSimulateExport={handleSimulateRcmExport}
            onNavigate={(target) => {
              if (allowedViewIds.has(target)) setActiveView(target);
            }}
          />
        );
      case 'control-testing':
        return (
          <ControlTestingView
            tests={scopedControlTests}
            controls={scopedControls}
            projects={scopedProjectsForRole}
            projectNameById={projectNameById}
            evidence={scopedEvidence}
            allowedViewIds={allowedViewIds}
            scopeLabel={roleConfig.controlTestScopeLabel}
            canCreateControlTests={roleConfig.canCreateControlTests}
            canEditControlTests={roleConfig.canEditControlTests}
            currentActorName={currentActorName}
            currentRole={previewRole}
            ownerOptions={activeAllOwnerOptions}
            nextSequenceNumber={nextTestSequenceNumber}
            isCreateModalOpen={
              isCreateTestOpen && roleConfig.canCreateControlTests
            }
            onCloseCreateModal={() => setIsCreateTestOpen(false)}
            onSaveTest={handleSaveTest}
            onUpdateTestOutcome={handleUpdateTestOutcome}
            onNavigate={setActiveView}
          />
        );
      case 'evidence':
        return (
          <EvidenceView
            evidence={scopedEvidence}
            controls={scopedControls}
            controlTests={scopedControlTests}
            projects={scopedProjectsForRole}
            projectNameById={projectNameById}
            allowedViewIds={allowedViewIds}
            scopeLabel={roleConfig.evidenceScopeLabel}
            canUploadEvidence={roleConfig.canUploadEvidence}
            canSubmitEvidence={roleConfig.canSubmitEvidence}
            canReviewEvidence={roleConfig.canReviewEvidence}
            currentActorName={currentActorName}
            nextSequenceNumber={nextEvidenceSequenceNumber}
            isUploadModalOpen={
              isUploadEvidenceOpen && roleConfig.canUploadEvidence
            }
            onCloseUploadModal={() => setIsUploadEvidenceOpen(false)}
            preselectedSubmitId={preselectedEvidenceSubmitId}
            onClearPreselectedSubmit={() =>
              setPreselectedEvidenceSubmitId(null)
            }
            onCreateEvidence={handleCreateEvidence}
            onSubmitEvidence={handleSubmitEvidence}
            onReviewEvidence={handleReviewEvidence}
            onNavigate={setActiveView}
          />
        );
      case 'issues-actions':
        return (
          <IssuesActionsView
            issues={scopedIssues}
            projects={scopedProjectsForRole}
            controls={scopedControls}
            projectNameById={projectNameById}
            ownerOptions={activeAllOwnerOptions}
            reviewedIssueIds={reviewedIssueIds}
            issueAccess={roleConfig.issueAccess}
            canExportRiskCsv={roleConfig.canExportRiskCsv}
            assignedIssueIds={roleConfig.assignedIssueIds}
            scopeLabel={roleConfig.projectScopeLabel}
            currentActorName={currentActorName}
            nextSequenceNumber={nextIssueSequenceNumber}
            allowedViewIds={allowedViewIds}
            isCreateModalOpen={
              isCreateIssueOpen && roleConfig.issueAccess === 'manage'
            }
            onOpenCreateModal={() => setIsCreateIssueOpen(true)}
            onCloseCreateModal={() => setIsCreateIssueOpen(false)}
            onSaveIssue={handleSaveIssue}
            onToggleIssueStatus={handleToggleIssueStatus}
            onToggleIssueReview={handleToggleIssueReview}
            onNavigate={setActiveView}
            onNotify={(msg) => showToast(msg, 'success')}
          />
        );
      case 'reports-analytics':
        return (
          <ReportsAnalyticsView
            projects={scopedProjectsForRole}
            risks={scopedRisks}
            controls={scopedControls}
            controlTests={scopedControlTests}
            evidence={scopedEvidence}
            issues={scopedIssues}
            projectNameById={projectNameById}
            projectTypes={projectTypes}
            riskScaleConfig={riskScaleConfig}
            canExportRiskCsv={roleConfig.canExportRiskCsv}
            allowedViewIds={allowedViewIds}
            scopeLabel={roleConfig.projectScopeLabel}
            onNavigate={setActiveView}
            onNotify={(msg) => showToast(msg, 'info')}
          />
        );
      case 'team-management':
        if (!roleConfig.canManageAdmin) {
          return renderAccessRestricted('Team Management');
        }
        return (
          <TeamManagementView
            teamMembers={teamMembers}
            projects={projects}
            risks={risks}
            controls={controls}
            controlTests={controlTests}
            evidence={evidence}
            issues={issues}
            canManageAdmin={roleConfig.canManageAdmin}
            isInviteModalOpen={isInviteMemberOpen}
            onOpenInviteModal={() => setIsInviteMemberOpen(true)}
            onCloseInviteModal={() => setIsInviteMemberOpen(false)}
            onInviteMember={handleInviteMember}
            onUpdateMember={handleUpdateMember}
            onResendInvite={handleResendInvite}
            onRevokeInvite={handleRevokeInvite}
            onToggleMemberStatus={handleToggleMemberStatus}
            nextSequenceNumber={nextTeamSequenceNumber}
            onNotify={(msg) => showToast(msg, 'info')}
          />
        );
      case 'project-settings':
        if (!roleConfig.canManageAdmin) {
          return renderAccessRestricted('Project Types & Settings');
        }
        return (
          <ProjectSettingsView
            projectTypes={projectTypes}
            projects={projects}
            riskScaleConfig={riskScaleConfig}
            customFields={customFields}
            workspaceSettings={workspaceSettings}
            settingsAudit={settingsAudit}
            canManageAdmin={roleConfig.canManageAdmin}
            isCreateProjectTypeOpen={isCreateProjectTypeOpen}
            onOpenCreateProjectType={() => setIsCreateProjectTypeOpen(true)}
            onCloseCreateProjectType={() => setIsCreateProjectTypeOpen(false)}
            onSaveProjectType={handleSaveProjectType}
            onToggleArchiveProjectType={handleToggleArchiveProjectType}
            onDeleteProjectType={handleDeleteProjectType}
            onSaveRiskScaleConfig={handleSaveRiskScaleConfig}
            onSaveCustomField={handleSaveCustomField}
            onDeleteCustomField={handleDeleteCustomField}
            onSaveWorkspaceSettings={handleSaveWorkspaceSettings}
            onNotify={(msg) => showToast(msg, 'success')}
          />
        );
      case 'search':
        if (!canUseGlobalSearch) {
          return renderAccessRestricted('Global Search');
        }
        return (
          <GlobalSearchView
            query={submittedSearchQuery}
            onQueryChange={(next) => {
              setGlobalSearchQuery(next);
              setSubmittedSearchQuery(next);
            }}
            onSubmitQuery={(next) => {
              const cleaned = next.trim();
              setGlobalSearchQuery(next);
              setSubmittedSearchQuery(cleaned);
            }}
            onClearQuery={() => {
              setGlobalSearchQuery('');
              setSubmittedSearchQuery('');
            }}
            projects={scopedProjectsForRole}
            risks={scopedRisks}
            controls={scopedControls}
            controlTests={scopedControlTests}
            issues={scopedIssues}
            projectNameById={projectNameById}
            projectTypes={projectTypes}
            riskScaleConfig={riskScaleConfig}
            allowedViewIds={allowedViewIds}
            scopeLabel={roleConfig.projectScopeLabel}
            onNavigate={(target) => {
              if (!allowedViewIds.has(target)) {
                setActiveView(defaultViewId);
                return;
              }
              setActiveView(target);
            }}
            onRestrictedNavigate={() => {
              showToast('That record is not accessible in this role', 'warning');
              setActiveView(defaultViewId);
            }}
          />
        );
      default:
        return null;
    }
  };

  if (inviteRoute) {
    return (
      <>
        <AcceptInvitationView
          key={inviteRoute}
          initialState={inviteRoute}
          onAcceptInvitation={({ email, fullName }) => {
            showToast(
              `Invitation preview accepted for ${fullName} (${email}) — no real account created`,
              'info',
            );
          }}
          onGoToLogin={() => {
            try {
              window.history.replaceState(
                null,
                '',
                `${window.location.pathname}${window.location.search}#login`,
              );
            } catch {
              // Ignore history restrictions
            }
            setInviteRoute(null);
            setIsSignedOut(true);
          }}
        />
        {toast && (
          <ToastBanner
            message={toast.message}
            tone={toast.tone}
            onDismiss={() => setToast(null)}
          />
        )}
      </>
    );
  }

  if (isSignedOut) {
    return (
      <>
        <LoginView
          defaultEmail={DEMO_LOGIN_EMAIL}
          onSignIn={({ email }) => {
            try {
              if (window.location.hash === '#login') {
                window.history.replaceState(
                  null,
                  '',
                  window.location.pathname + window.location.search,
                );
              }
            } catch {
              // Ignore history restrictions
            }
            setPreviewRole('admin');
            setActiveView('dashboard');
            setIsSignedOut(false);
            showToast(
              `Signed in to Admin prototype preview as ${email} (simulated login)`,
              'info',
            );
          }}
        />
        {toast && (
          <ToastBanner
            message={toast.message}
            tone={toast.tone}
            onDismiss={() => setToast(null)}
          />
        )}
      </>
    );
  }

  return (
    <div className="flex w-full gap-4 bg-[#F4F6F5] p-3 text-[#141F1A] sm:p-4 lg:min-h-screen">
      <Sidebar
        activeView={activeView}
        onSelectView={setActiveView}
        roleConfig={roleConfig}
        isCollapsed={isCollapsed}
        onToggleCollapse={() => setIsCollapsed((v) => !v)}
        isMobileOpen={isMobileOpen}
        onCloseMobile={() => setIsMobileOpen(false)}
        onLogout={() => setIsLogoutDialogOpen(true)}
      />

      <div className="flex min-w-0 flex-1 flex-col gap-3.5">
        <PageHeader
          sectionLabel={currentSection}
          title={currentTitle}
          searchSlot={
            canUseGlobalSearch ? (
              <>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setSubmittedSearchQuery(globalSearchQuery.trim());
                    setActiveView('search');
                  }}
                  className="hidden xl:block"
                >
                  <FilterSearchInput
                    value={globalSearchQuery}
                    onChange={(next) => {
                      setGlobalSearchQuery(next);
                      if (next === '') {
                        setSubmittedSearchQuery('');
                      }
                    }}
                    placeholder="Search records..."
                    ariaLabel="Search records"
                    className="relative flex h-9 w-[220px] items-center rounded-xl border border-[#DFE6E2] bg-[#F6F8F7] transition-colors focus-within:border-[#118253] focus-within:bg-white 2xl:w-[260px]"
                    inputClassName="h-9 w-full rounded-xl bg-transparent pl-9 pr-8 text-[12.5px] text-[#141F1A] placeholder-[#788780] focus:outline-none"
                  />
                </form>
                <button
                  type="button"
                  onClick={() => {
                    setSubmittedSearchQuery(globalSearchQuery.trim());
                    setActiveView('search');
                  }}
                  aria-label="Open Global Search"
                  title="Search records..."
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E2E8E5] bg-[#F8FAF9] text-[#1F2C26] transition-colors hover:border-[#118253]/40 hover:bg-[#ECF7F1] hover:text-[#118253] focus-visible:outline-2 focus-visible:outline-[#118253] xl:hidden"
                >
                  <Search className="h-4 w-4" strokeWidth={1.9} />
                </button>
              </>
            ) : undefined
          }
          primaryAction={headerPrimaryAction}
          menuItems={headerMenuItems}
          profileSlot={
            <ProfileRoleMenu
              currentRole={previewRole}
              onSelectRole={handleSelectRole}
            />
          }
          onOpenMobileMenu={() => setIsMobileOpen(true)}
        />

        <main
          key={`${previewRole}-${activeView}`}
          className="animate-panel-enter mx-auto w-full max-w-[1440px] pb-3 sm:pb-4 lg:pb-6"
        >
          {renderActiveView()}
        </main>
      </div>

      <AddRiskModal
        isOpen={isAddRiskOpen && roleConfig.canCreateRisk}
        onClose={() => setIsAddRiskOpen(false)}
        onCreateRisk={handleCreateRisk}
        nextSequenceNumber={nextSequenceNumber}
        availableProjects={scopedProjectsForRole}
        availableControls={scopedControls}
        ownerOptions={activeOwnerOptions}
        riskScaleConfig={riskScaleConfig}
        projectTypes={projectTypes}
      />

      <CreateProjectDemoModal
        isOpen={isProjectModalOpen && roleConfig.canManageProjects}
        mode={editingProject ? 'edit' : 'create'}
        initialProject={editingProject}
        nextSequenceNumber={nextProjectSequenceNumber}
        projectTypeConfigs={projectTypes}
        ownerOptions={activeOwnerOptions}
        customFields={customFields}
        onClose={() => {
          setIsProjectModalOpen(false);
          setEditingProject(null);
        }}
        onSaveProject={handleSaveProject}
      />

      <AddControlModal
        isOpen={isControlModalOpen && roleConfig.canManageControls}
        mode={editingControl ? 'edit' : 'create'}
        initialControl={editingControl}
        nextSequenceNumber={nextControlSequenceNumber}
        availableProjects={scopedProjectsForRole}
        existingCodes={existingControlCodes}
        ownerOptions={activeOwnerOptions}
        onClose={() => {
          setIsControlModalOpen(false);
          setEditingControl(null);
        }}
        onSaveControl={handleSaveControl}
      />

      <RecordFindingDemoModal
        isOpen={isRecordFindingOpen && previewRole === 'auditor'}
        availableControls={scopedControls}
        onClose={() => setIsRecordFindingOpen(false)}
        onSubmit={handleRecordFinding}
      />

      <ConfirmDialog
        isOpen={isLogoutDialogOpen}
        title="Sign out of prototype?"
        description="This is a static frontend prototype with no live authentication session. Confirming will show the prototype Login screen."
        confirmLabel="Sign out"
        destructive
        onCancel={() => setIsLogoutDialogOpen(false)}
        onConfirm={() => {
          try {
            window.history.replaceState(
              null,
              '',
              `${window.location.pathname}${window.location.search}#login`,
            );
          } catch {
            // Ignore history restrictions
          }
          setIsLogoutDialogOpen(false);
          setInviteRoute(null);
          setGlobalSearchQuery('');
          setSubmittedSearchQuery('');
          setActiveView('dashboard');
          setIsSignedOut(true);
          showToast('Signed out of prototype preview', 'info');
        }}
      />

      <ConfirmDialog
        isOpen={isResetDialogOpen}
        title="Reset sample data?"
        description="Restore Risks, Projects, Objectives, Controls, RCM Mappings, Control Tests, Evidence, Assigned Tasks, Issues, Team Members, Project Types, Risk Scales, and Workspace Settings back to the original OpenGRC placeholder dataset."
        confirmLabel="Reset data"
        destructive
        onCancel={() => setIsResetDialogOpen(false)}
        onConfirm={() => {
          setRisks(INITIAL_RISKS);
          setProjects(INITIAL_PROJECTS);
          setObjectives(INITIAL_OBJECTIVES);
          setControls(INITIAL_CONTROLS);
          setRcmMappings(
            buildInitialRcmMappings(INITIAL_RISKS, INITIAL_CONTROLS),
          );
          setControlTests(INITIAL_CONTROL_TESTS);
          setEvidence(INITIAL_EVIDENCE);
          setAssignedTasks(INITIAL_ASSIGNED_TASKS);
          setIssues(INITIAL_ISSUES);
          setReviewedIssueIds(INITIAL_REVIEWED_ISSUE_IDS);
          setTeamMembers(INITIAL_TEAM);
          setProjectTypes(INITIAL_PROJECT_TYPES);
          setRiskScaleConfig(INITIAL_RISK_SCALE_CONFIG);
          setCustomFields(INITIAL_CUSTOM_FIELDS);
          setWorkspaceSettings(INITIAL_WORKSPACE_SETTINGS);
          setSettingsAudit(INITIAL_SETTINGS_AUDIT);
          setCreatedByPmIds([]);
          setIsCreateTestOpen(false);
          setIsUploadEvidenceOpen(false);
          setPreselectedEvidenceSubmitId(null);
          setIsRecordFindingOpen(false);
          setIsCreateIssueOpen(false);
          setIsInviteMemberOpen(false);
          setIsCreateProjectTypeOpen(false);
          setIsResetDialogOpen(false);
          showToast('Sample data restored', 'info');
        }}
      />

      {toast && (
        <ToastBanner
          message={toast.message}
          tone={toast.tone}
          onDismiss={() => setToast(null)}
        />
      )}
    </div>
  );
}

