import { useMemo } from 'react';
import { ArrowRight } from 'lucide-react';
import type {
  RoleActivityItem,
  RolePreviewConfig,
  RoleQueueItem,
  RoleQuickAction,
} from '../config/roles';

type ProgressEntry = NonNullable<RolePreviewConfig['progressItems']>[number];
import type {
  AssignedTaskItem,
  ControlItem,
  ControlTestItem,
  EvidenceItem,
  IssueActionItem,
  NavItemId,
  ProjectItem,
  ProjectTypeConfig,
  RiskItem,
  RiskScaleConfig,
} from '../types/grc';
import {
  DEFAULT_RISK_SCALE_CONFIG,
  calculateRiskScore,
  formatShortDate,
  getRiskSeverityFromScore,
  resolveRiskScaleForProject,
} from '../utils/risk';
import { getProjectStatusLabel } from '../utils/projectLifecycle';
import { StatusBadge, SummaryCard } from './ui/DesignSystem';

interface RoleDashboardViewProps {
  roleConfig: RolePreviewConfig;
  projects: ProjectItem[];
  risks: RiskItem[];
  controls: ControlItem[];
  controlTests: ControlTestItem[];
  evidence: EvidenceItem[];
  assignedTasks: AssignedTaskItem[];
  issues: IssueActionItem[];
  projectTypes?: ProjectTypeConfig[];
  riskScaleConfig?: RiskScaleConfig;
  onNavigate: (view: NavItemId) => void;
  onNotify: (message: string) => void;
  onCreateProject?: () => void;
  onRecordFinding?: () => void;
}

const CARD_CLASS =
  'rounded-2xl border border-[#E5EAE7] bg-white p-4 shadow-[var(--shadow-panel)]';

interface DistributionSegment {
  label: string;
  count: number;
  color: string;
}

function CardEmptyState({ message }: { message: string }) {
  return (
    <div className="mt-2.5 rounded-xl border border-dashed border-[#D8E1DC] bg-[#FAFBFB] px-3.5 py-4 text-center text-[12.5px] text-[#65756E]">
      {message}
    </div>
  );
}

function DistributionBar({
  title,
  segments,
  subtitle,
}: {
  title: string;
  segments: DistributionSegment[];
  subtitle?: string;
}) {
  const total = segments.reduce((sum, s) => sum + s.count, 0);

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-[12.5px] font-semibold text-[#141F1A]">{title}</span>
        {subtitle ? (
          <span className="text-[11.5px] text-[#6C7B74]">{subtitle}</span>
        ) : (
          <span className="font-mono text-[11.5px] text-[#6C7B74] tabular-nums">
            {total} total
          </span>
        )}
      </div>

      <div
        className="mt-1.5 flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-[#EDF2EF]"
        role="img"
        aria-label={`${title}: ${segments.map((s) => `${s.label} ${s.count}`).join(', ')}`}
      >
        {total > 0 &&
          segments
            .filter((s) => s.count > 0)
            .map((seg) => (
              <div
                key={seg.label}
                style={{
                  width: `${(seg.count / total) * 100}%`,
                  backgroundColor: seg.color,
                }}
                title={`${seg.label}: ${seg.count}`}
                className="h-full first:rounded-l-full last:rounded-r-full transition-all duration-300"
              />
            ))}
      </div>

      <div className="mt-1.5 flex flex-wrap gap-x-3.5 gap-y-1 text-[11.5px] text-[#52615A]">
        {segments.map((seg) => (
          <span key={seg.label} className="inline-flex items-center gap-1.5">
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: seg.color }}
              aria-hidden="true"
            />
            <span>{seg.label}</span>
            <span className="font-mono font-semibold text-[#141F1A] tabular-nums">
              {seg.count}
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}

export function RoleDashboardView({
  roleConfig,
  projects,
  risks,
  controls,
  controlTests,
  evidence,
  assignedTasks,
  issues,
  projectTypes,
  riskScaleConfig = DEFAULT_RISK_SCALE_CONFIG,
  onNavigate,
  onNotify,
  onCreateProject,
  onRecordFinding,
}: RoleDashboardViewProps) {
  const scaleByProjectId = useMemo(() => {
    const map = new Map<string, ReturnType<typeof resolveRiskScaleForProject>>();
    for (const p of projects) {
      map.set(p.id, resolveRiskScaleForProject(p, projectTypes, riskScaleConfig));
    }
    return map;
  }, [projectTypes, projects, riskScaleConfig]);

  // Compute role-scoped live KPI values directly from centralized session state
  const dynamicMetrics = useMemo(() => {
    const avgProgress =
      projects.length > 0
        ? Math.round(
            projects.reduce((sum, p) => sum + p.progress, 0) / projects.length,
          )
        : 0;

    const unresolvedIssues = issues.filter(
      (i) => i.status !== 'Resolved' && i.status !== 'Draft',
    ).length;
    const pendingTests = controlTests.filter(
      (t) => t.result === 'In Review' || t.result === 'Not Tested',
    ).length;
    const awaitingEvidence = evidence.filter(
      (e) => e.status === 'Submitted' || e.status === 'Under Review',
    ).length;
    const effectiveControls = controls.filter(
      (c) => c.effectiveness === 'Effective',
    ).length;
    const controlHealthPct =
      controls.length > 0
        ? Math.round((effectiveControls / controls.length) * 100)
        : 0;

    const buPendingEvidence = evidence.filter(
      (e) => e.status === 'Pending' || e.status === 'Rejected',
    ).length;

    return roleConfig.metrics.map((m) => {
      switch (m.id) {
        case 'pm-projects':
        case 'aud-projects':
        case 'vw-projects':
          return { ...m, value: String(projects.length) };
        case 'pm-progress':
          return { ...m, value: `${avgProgress}%` };
        case 'pm-risks':
          return {
            ...m,
            value: String(
              risks.filter(
                (r) =>
                  getRiskSeverityFromScore(
                    calculateRiskScore(r.likelihood, r.impact),
                    scaleByProjectId.get(r.projectId)?.config ?? riskScaleConfig,
                  ) === 'High',
              ).length,
            ),
          };
        case 'pm-actions':
        case 'aud-findings':
          return { ...m, value: String(unresolvedIssues) };
        case 'aud-tests':
          return { ...m, value: String(pendingTests) };
        case 'aud-evd':
          return { ...m, value: String(awaitingEvidence) };
        case 'vw-risks':
          return { ...m, value: String(risks.length) };
        case 'vw-controls':
          return {
            ...m,
            value: `${controlHealthPct}%`,
            period: `${effectiveControls} of ${controls.length} effective`,
          };
        case 'bu-tasks':
          return { ...m, value: String(assignedTasks.length) };
        case 'bu-evd':
          return { ...m, value: String(buPendingEvidence) };
        case 'bu-ctl':
          return { ...m, value: String(controls.length) };
        case 'bu-iss':
          return { ...m, value: String(unresolvedIssues) };
        default:
          return m;
      }
    });
  }, [
    assignedTasks.length,
    controlTests,
    controls,
    evidence,
    issues,
    projects,
    riskScaleConfig,
    risks,
    roleConfig,
    scaleByProjectId,
  ]);

  // Role-specific compact visual summary data
  const pmSummary = useMemo(() => {
    const sev = { High: 0, Medium: 0, Low: 0 };
    const trt = {
      'In Progress': 0,
      Completed: 0,
      Scheduled: 0,
      'Not Started': 0,
    };
    risks.forEach((r) => {
      const dynamicSev = getRiskSeverityFromScore(
        calculateRiskScore(r.likelihood, r.impact),
        scaleByProjectId.get(r.projectId)?.config ?? riskScaleConfig,
      );
      sev[dynamicSev] += 1;
      trt[r.treatment] += 1;
    });
    const upcomingCount = risks.filter(
      (r) => r.treatment !== 'Completed' && r.dueDate <= '2027-01-31',
    ).length;
    return { sev, trt, upcomingCount };
  }, [riskScaleConfig, risks, scaleByProjectId]);

  const auditorSummary = useMemo(() => {
    const tests = { Pass: 0, 'In Review': 0, Fail: 0 };
    controlTests.forEach((t) => {
      if (t.result === 'Pass') tests.Pass += 1;
      else if (t.result === 'Fail' || t.result === 'Partial') tests.Fail += 1;
      else tests['In Review'] += 1;
    });
    const evdCounts = { Accepted: 0, 'Under Review': 0, Submitted: 0, Pending: 0 };
    evidence.forEach((e) => {
      if (e.status === 'Rejected') evdCounts.Pending += 1;
      else evdCounts[e.status] += 1;
    });
    return { tests, evidence: evdCounts };
  }, [controlTests, evidence]);

  const viewerControlHealth = useMemo(() => {
    const counts = {
      Effective: 0,
      'Partially Effective': 0,
      Ineffective: 0,
      'Pending Review': 0,
    };
    controls.forEach((c) => {
      counts[c.effectiveness] += 1;
    });
    return counts;
  }, [controls]);

  const businessUserSummary = useMemo(() => {
    const taskCounts = { Pending: 0, 'In Progress': 0, 'Under Review': 0 };
    assignedTasks.forEach((t) => {
      if (t.status in taskCounts) {
        taskCounts[t.status as keyof typeof taskCounts] += 1;
      }
    });
    const evdCounts = { Accepted: 0, 'Under Review': 0, Submitted: 0, Pending: 0 };
    evidence.forEach((e) => {
      if (e.status === 'Rejected') evdCounts.Pending += 1;
      else evdCounts[e.status] += 1;
    });
    return { taskCounts, evdCounts, evdTotal: evidence.length };
  }, [assignedTasks, evidence]);

  const handleQuickAction = (action: RoleQuickAction) => {
    if (action.actionType === 'create-project') {
      onCreateProject?.();
      return;
    }
    if (action.actionType === 'record-finding') {
      onRecordFinding?.();
      return;
    }
    if (action.targetView) {
      onNavigate(action.targetView);
    }
    if (action.toastMessage) {
      onNotify(action.toastMessage);
    }
  };

  // Live derived dashboard progress, queues, and activity feeds
  const liveProgressItems = useMemo<ProgressEntry[] | null>(() => {
    if (!roleConfig.progressItems) return null;
    return projects.slice(0, 4).map((p) => {
      const targetStr = p.targetDate
        ? `Target ${formatShortDate(p.targetDate)}`
        : p.status;
      return {
        id: p.id,
        label: p.name,
        detail:
          roleConfig.id === 'project_manager'
            ? `${controls.filter((c) => c.projectIds.includes(p.id)).length} controls · ${targetStr}`
            : `${getProjectStatusLabel(p.status)} · ${
                p.status === 'Completed' && p.completedDate
                  ? formatShortDate(p.completedDate)
                  : targetStr
              }`,
        pct: p.progress,
        targetView: 'projects',
      };
    });
  }, [controls, projects, roleConfig.id, roleConfig.progressItems]);

  const livePrimaryItems = useMemo<RoleQueueItem[]>(() => {
    const sevTone = (sev: 'High' | 'Medium' | 'Low') =>
      sev === 'High'
        ? ('danger' as const)
        : sev === 'Medium'
          ? ('warning' as const)
          : ('success' as const);

    if (roleConfig.id === 'project_manager') {
      const ranked = [...risks]
        .map((r) => {
          const score = calculateRiskScore(r.likelihood, r.impact);
          const severity = getRiskSeverityFromScore(
            score,
            scaleByProjectId.get(r.projectId)?.config ?? riskScaleConfig,
          );
          return { r, score, severity };
        })
        .sort((a, b) => b.score - a.score || a.r.dueDate.localeCompare(b.r.dueDate));
      const highOnly = ranked.filter((item) => item.severity === 'High');
      const selected = (highOnly.length > 0 ? highOnly : ranked).slice(0, 4);
      return selected.map(({ r, severity }) => ({
        id: r.id,
        code: r.id,
        title: r.title,
        meta: `${r.owner} · Due ${formatShortDate(r.dueDate)}`,
        status: severity,
        tone: sevTone(severity),
        targetView: 'risk-register',
      }));
    }

    if (roleConfig.id === 'auditor') {
      const rank: Record<ControlTestItem['result'], number> = {
        Fail: 1,
        'In Review': 2,
        Partial: 3,
        'Not Tested': 4,
        Pass: 5,
      };
      const candidates = [...controlTests]
        .filter((t) => t.result !== 'Pass')
        .sort(
          (a, b) =>
            rank[a.result] - rank[b.result] ||
            (b.testedDate ?? '').localeCompare(a.testedDate ?? ''),
        )
        .slice(0, 4);
      return candidates.map((t) => ({
        id: t.id,
        code: t.id,
        title: t.controlName,
        meta: `${t.controlCode} · Sample size ${t.sampleSize} · ${t.tester}`,
        status: t.result,
        tone:
          t.result === 'Fail'
            ? ('danger' as const)
            : t.result === 'In Review'
              ? ('indigo' as const)
              : t.result === 'Partial'
                ? ('warning' as const)
                : ('neutral' as const),
        targetView: 'control-testing',
      }));
    }

    if (roleConfig.id === 'viewer') {
      return [...risks]
        .map((r) => {
          const score = calculateRiskScore(r.likelihood, r.impact);
          const severity = getRiskSeverityFromScore(
            score,
            scaleByProjectId.get(r.projectId)?.config ?? riskScaleConfig,
          );
          return { r, score, severity };
        })
        .sort((a, b) => b.score - a.score || a.r.dueDate.localeCompare(b.r.dueDate))
        .slice(0, 4)
        .map(({ r, severity }) => ({
          id: r.id,
          code: r.id,
          title: r.title,
          meta: `${r.category} · ${r.owner}`,
          status: severity,
          tone: sevTone(severity),
          targetView: 'risk-register',
        }));
    }

    // business_user: upcoming due dates across evidence + assigned tasks
    const combined: { sortKey: string; item: RoleQueueItem }[] = [];
    evidence
      .filter((e) => e.status !== 'Accepted')
      .forEach((e) => {
        combined.push({
          sortKey: e.dueDate ?? '9999-12-31',
          item: {
            id: `ev-${e.id}`,
            code: e.id,
            title: e.title,
            meta: `${e.controlCode} · ${
              e.dueDate ? `Due ${formatShortDate(e.dueDate)}` : e.artifactType
            }`,
            status: e.status,
            tone:
              e.status === 'Rejected'
                ? 'danger'
                : e.status === 'Pending'
                  ? 'warning'
                  : e.status === 'Under Review'
                    ? 'indigo'
                    : 'info',
            targetView: 'evidence',
          },
        });
      });
    assignedTasks
      .filter((t) => t.status !== 'Submitted')
      .forEach((t) => {
        combined.push({
          sortKey: t.dueDate || '9999-12-31',
          item: {
            id: `tsk-${t.id}`,
            code: t.referenceCode,
            title: t.title,
            meta: `${t.controlCode} · Due ${t.dueDate}`,
            status: t.status,
            tone:
              t.status === 'Pending'
                ? 'warning'
                : t.status === 'Under Review'
                  ? 'indigo'
                  : 'info',
            targetView: 'my-tasks',
          },
        });
      });
    return combined
      .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
      .slice(0, 4)
      .map((entry) => entry.item);
  }, [assignedTasks, controlTests, evidence, riskScaleConfig, risks, roleConfig.id, scaleByProjectId]);

  const liveSecondaryItems = useMemo<RoleQueueItem[]>(() => {
    const effTone = (eff: ControlItem['effectiveness']) =>
      eff === 'Effective'
        ? ('success' as const)
        : eff === 'Ineffective'
          ? ('danger' as const)
          : eff === 'Partially Effective'
            ? ('warning' as const)
            : ('neutral' as const);

    if (roleConfig.id === 'auditor') {
      const rank: Record<EvidenceItem['status'], number> = {
        'Under Review': 1,
        Submitted: 2,
        Pending: 3,
        Rejected: 4,
        Accepted: 5,
      };
      return [...evidence]
        .filter((e) => e.status !== 'Accepted')
        .sort(
          (a, b) =>
            rank[a.status] - rank[b.status] ||
            (b.uploadedDate ?? b.requestedDate ?? '').localeCompare(
              a.uploadedDate ?? a.requestedDate ?? '',
            ),
        )
        .slice(0, 4)
        .map((e) => ({
          id: e.id,
          code: e.id,
          title: e.title,
          meta: `${e.controlCode} · ${e.artifactType}${
            e.uploadedDate ? ` · ${formatShortDate(e.uploadedDate)}` : ''
          }`,
          status: e.status,
          tone:
            e.status === 'Rejected'
              ? 'danger'
              : e.status === 'Under Review'
                ? 'indigo'
                : e.status === 'Submitted'
                  ? 'info'
                  : 'warning',
          targetView: 'evidence',
        }));
    }

    const rank: Record<ControlItem['effectiveness'], number> = {
      Ineffective: 1,
      'Partially Effective': 2,
      'Pending Review': 3,
      Effective: 4,
    };
    return [...controls]
      .sort((a, b) => rank[a.effectiveness] - rank[b.effectiveness])
      .slice(0, 4)
      .map((c) => ({
        id: c.id,
        code: c.code,
        title: c.name,
        meta:
          roleConfig.id === 'business_user'
            ? `${c.frequency} · ${c.domain}`
            : `${c.frequency} · ${c.owner}`,
        status: c.effectiveness,
        tone: effTone(c.effectiveness),
        targetView: 'controls',
      }));
  }, [controls, evidence, roleConfig.id]);

  const liveRecentActivity = useMemo<RoleActivityItem[]>(() => {
    const entries: { dateKey: string; item: RoleActivityItem }[] = [];

    if (roleConfig.id === 'project_manager') {
      issues.forEach((iss) => {
        const d = iss.updatedAt ?? iss.createdAt ?? iss.dueDate;
        entries.push({
          dateKey: d,
          item: {
            id: `act-iss-${iss.id}`,
            title: `${iss.id}: ${iss.title} (${iss.status})`,
            meta: `${iss.owner} · ${iss.projectId}`,
            time: formatShortDate(d),
            targetView: 'issues-actions',
          },
        });
      });
      evidence.forEach((evd) => {
        const d = evd.uploadedDate ?? evd.requestedDate ?? evd.dueDate ?? '';
        if (!d) return;
        entries.push({
          dateKey: d,
          item: {
            id: `act-evd-${evd.id}`,
            title: `${evd.id} ${evd.status.toLowerCase()} for ${evd.controlCode}`,
            meta: evd.title,
            time: formatShortDate(d),
            targetView: 'evidence',
          },
        });
      });
      controlTests.forEach((t) => {
        const d = t.reviewedDate ?? t.testedDate ?? '';
        if (!d) return;
        entries.push({
          dateKey: d,
          item: {
            id: `act-tst-${t.id}`,
            title: `${t.id} (${t.controlCode}) marked ${t.result}`,
            meta: `${t.cycle} · ${t.tester}`,
            time: formatShortDate(d),
            targetView: 'control-testing',
          },
        });
      });
    } else if (roleConfig.id === 'auditor') {
      controlTests.forEach((t) => {
        const d = t.reviewedDate ?? t.testedDate ?? '';
        if (!d) return;
        entries.push({
          dateKey: d,
          item: {
            id: `act-tst-${t.id}`,
            title: `${t.id} on ${t.controlCode} — ${t.result}`,
            meta: `${t.cycle} · Sample ${t.sampleSize}`,
            time: formatShortDate(d),
            targetView: 'control-testing',
          },
        });
      });
      evidence.forEach((evd) => {
        const d = evd.reviewedDate ?? evd.uploadedDate ?? evd.requestedDate ?? '';
        if (!d) return;
        entries.push({
          dateKey: d,
          item: {
            id: `act-evd-${evd.id}`,
            title: `${evd.id} (${evd.status}) for ${evd.controlCode}`,
            meta: evd.title,
            time: formatShortDate(d),
            targetView: 'evidence',
          },
        });
      });
      issues.forEach((iss) => {
        const d = iss.updatedAt ?? iss.createdAt ?? '';
        if (!d) return;
        entries.push({
          dateKey: d,
          item: {
            id: `act-iss-${iss.id}`,
            title: `${iss.id} logged (${iss.priority}): ${iss.title}`,
            meta: iss.source,
            time: formatShortDate(d),
            targetView: 'issues-actions',
          },
        });
      });
    } else if (roleConfig.id === 'viewer') {
      projects.forEach((p) => {
        const d = p.completedDate ?? p.startDate ?? '';
        if (!d) return;
        entries.push({
          dateKey: d,
          item: {
            id: `act-prj-${p.id}`,
            title: `${p.name} (${getProjectStatusLabel(p.status)} · ${p.progress}%)`,
            meta: `${p.id} · ${p.framework}`,
            time: formatShortDate(d),
            targetView: 'projects',
          },
        });
      });
      controls.forEach((c) => {
        if (!c.lastTested) return;
        entries.push({
          dateKey: c.lastTested,
          item: {
            id: `act-ctl-${c.id}`,
            title: `${c.code} assessed as ${c.effectiveness}`,
            meta: c.domain,
            time: formatShortDate(c.lastTested),
            targetView: 'controls',
          },
        });
      });
    } else {
      // business_user
      evidence.forEach((evd) => {
        const d = evd.reviewedDate ?? evd.uploadedDate ?? evd.dueDate ?? '';
        if (!d) return;
        entries.push({
          dateKey: d,
          item: {
            id: `act-evd-${evd.id}`,
            title: `${evd.id} (${evd.status}) — ${evd.title}`,
            meta: `Control ${evd.controlCode}`,
            time: formatShortDate(d),
            targetView: 'evidence',
          },
        });
      });
      issues.forEach((iss) => {
        const d = iss.updatedAt ?? iss.dueDate;
        entries.push({
          dateKey: d,
          item: {
            id: `act-iss-${iss.id}`,
            title: `${iss.id} (${iss.status}) — ${iss.title}`,
            meta: iss.source,
            time: formatShortDate(d),
            targetView: 'issues-actions',
          },
        });
      });
    }

    return entries
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey))
      .slice(0, 4)
      .map((entry) => entry.item);
  }, [controlTests, controls, evidence, issues, projects, roleConfig.id]);

  const quickActionsGridClass =
    roleConfig.quickActions.length === 1
      ? 'sm:grid-cols-1'
      : roleConfig.quickActions.length === 2
        ? 'sm:grid-cols-2'
        : 'sm:grid-cols-2 lg:grid-cols-3';

  const progressGridClass =
    (liveProgressItems?.length ?? 0) === 3
      ? 'sm:grid-cols-3'
      : 'sm:grid-cols-2 xl:grid-cols-4';

  const isViewer = roleConfig.id === 'viewer';

  const renderPrimaryQueueCard = () => (
    <section className={`min-w-0 ${CARD_CLASS} ${isViewer ? '' : 'lg:col-span-7'}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#EEF2F0] pb-2.5">
        <h2 className="text-[15.5px] font-semibold tracking-[-0.01em] text-[#141F1A]">
          {roleConfig.primaryListTitle}
        </h2>
        <span className="text-[12px] text-[#6C7B74]">
          {roleConfig.primaryListSubtitle}
        </span>
      </div>

      {livePrimaryItems.length === 0 ? (
        <CardEmptyState message="No items currently in this queue." />
      ) : (
        <ul className="divide-y divide-[#EEF2F0]">
          {livePrimaryItems.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => onNavigate(item.targetView)}
                className="-mx-2 flex w-[calc(100%+1rem)] items-center justify-between gap-3 rounded-xl px-2 py-2.5 text-left transition-colors hover:bg-[#F7FAF8] focus-visible:outline-2 focus-visible:outline-[#118253]"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="shrink-0 font-mono text-[11.5px] font-semibold text-[#118253] tabular-nums">
                      {item.code}
                    </span>
                    <span className="truncate text-[13px] font-medium text-[#141F1A]">
                      {item.title}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[11.5px] text-[#65756E]">
                    {item.meta}
                  </p>
                </div>
                <StatusBadge label={item.status} tone={item.tone} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  const renderSecondaryCard = () => (
    <section className={`min-w-0 ${CARD_CLASS}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#EEF2F0] pb-2.5">
        <h2 className="text-[15.5px] font-semibold tracking-[-0.01em] text-[#141F1A]">
          {roleConfig.secondaryListTitle}
        </h2>
        {isViewer && (
          <span className="text-[11.5px] text-[#6C7B74]">Read-only snapshot</span>
        )}
      </div>

      {liveSecondaryItems.length === 0 ? (
        <CardEmptyState message="No items currently available to review." />
      ) : (
        <ul className="divide-y divide-[#EEF2F0]">
          {liveSecondaryItems.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => onNavigate(item.targetView)}
                className="-mx-2 flex w-[calc(100%+1rem)] items-center justify-between gap-3 rounded-xl px-2 py-2.5 text-left transition-colors hover:bg-[#F7FAF8] focus-visible:outline-2 focus-visible:outline-[#118253]"
              >
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-medium text-[#141F1A]">
                    {item.title}
                  </p>
                  <p className="mt-0.5 truncate text-[11.5px] text-[#65756E]">
                    <span className="font-mono">{item.code}</span>
                    <span className="mx-1.5 text-[#C1CCC6]" aria-hidden="true">
                      ·
                    </span>
                    {item.meta}
                  </p>
                </div>
                <StatusBadge label={item.status} tone={item.tone} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  const renderActivityCard = () => (
    <section className={CARD_CLASS}>
      <h2 className="border-b border-[#EEF2F0] pb-2.5 text-[15.5px] font-semibold tracking-[-0.01em] text-[#141F1A]">
        {roleConfig.recentActivityTitle}
      </h2>
      {liveRecentActivity.length === 0 ? (
        <CardEmptyState message="No recent updates to show." />
      ) : (
        <ul className="divide-y divide-[#EEF2F0]">
          {liveRecentActivity.map((act) => (
            <li key={act.id}>
              {act.targetView ? (
                <button
                  type="button"
                  onClick={() => onNavigate(act.targetView!)}
                  className="-mx-2 block w-[calc(100%+1rem)] rounded-xl px-2 py-2 text-left transition-colors hover:bg-[#F7FAF8] focus-visible:outline-2 focus-visible:outline-[#118253]"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <p className="text-[12.5px] font-medium leading-snug text-[#141F1A]">
                      {act.title}
                    </p>
                    <span className="shrink-0 font-mono text-[11px] text-[#788780] tabular-nums">
                      {act.time}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11.5px] text-[#65756E]">{act.meta}</p>
                </button>
              ) : (
                <div className="py-2">
                  <div className="flex items-start justify-between gap-2.5">
                    <p className="text-[12.5px] font-medium leading-snug text-[#141F1A]">
                      {act.title}
                    </p>
                    <span className="shrink-0 font-mono text-[11px] text-[#788780] tabular-nums">
                      {act.time}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11.5px] text-[#65756E]">{act.meta}</p>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  return (
    <div className="space-y-4">
      {/* Compact Summary KPI Row */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {dynamicMetrics.map((metric) => (
          <SummaryCard
            key={metric.id}
            period={metric.period}
            value={metric.value}
            label={metric.label}
            tone={metric.tone}
            onClick={
              metric.targetView ? () => onNavigate(metric.targetView!) : undefined
            }
          />
        ))}
      </div>

      {/* Role-Specific Quick Actions Strip */}
      <section className={CARD_CLASS}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <h2 className="text-[15.5px] font-semibold tracking-[-0.01em] text-[#141F1A]">
              Quick Actions
            </h2>
            <p className="text-[12px] text-[#6C7B74]">
              {roleConfig.readOnly
                ? 'Read-only actions for your assigned scope.'
                : `Common workflows for ${roleConfig.label}.`}
            </p>
          </div>
          {roleConfig.readOnly && (
            <StatusBadge label="Read-only" tone="neutral" />
          )}
        </div>

        <div className={`mt-3 grid grid-cols-1 gap-2.5 ${quickActionsGridClass}`}>
          {roleConfig.quickActions.map((action) => {
            const isPrimary = action.variant === 'primary';
            return (
              <button
                key={action.id}
                type="button"
                onClick={() => handleQuickAction(action)}
                className={`group flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-all duration-150 active:scale-[0.995] focus-visible:outline-2 focus-visible:outline-[#118253] ${
                  isPrimary
                    ? 'border-[#118253] bg-[#118253] text-white hover:bg-[#0C6842] hover:shadow-[0_4px_12px_-4px_rgba(17,130,83,0.4)]'
                    : 'border-[#E5EAE7] bg-[#FAFBFB] text-[#141F1A] hover:border-[#118253]/40 hover:bg-[#ECF7F1] hover:shadow-[0_4px_12px_-8px_rgba(17,130,83,0.22)]'
                }`}
              >
                <div className="min-w-0">
                  <p className="truncate text-[13.5px] font-semibold">
                    {action.label}
                  </p>
                  <p
                    className={`mt-0.5 truncate text-[11.5px] ${
                      isPrimary ? 'text-[#D6F3E2]' : 'text-[#65756E]'
                    }`}
                  >
                    {action.description}
                  </p>
                </div>
                <ArrowRight
                  className={`h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5 ${
                    isPrimary ? 'text-white' : 'text-[#118253]'
                  }`}
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </div>
      </section>

      {/* Role-Specific Compact Visual Summary Panel */}
      {roleConfig.id === 'project_manager' && (
        <section className={CARD_CLASS}>
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#EEF2F0] pb-2.5">
            <h2 className="text-[15.5px] font-semibold tracking-[-0.01em] text-[#141F1A]">
              Risk Status &amp; Deadlines
            </h2>
            <span className="font-mono text-[11.5px] font-medium text-[#118253] tabular-nums">
              {pmSummary.upcomingCount} due in Jan 2027
            </span>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2">
            <DistributionBar
              title="Severity Breakdown"
              segments={[
                { label: 'High', count: pmSummary.sev.High, color: '#0C7C4B' },
                { label: 'Medium', count: pmSummary.sev.Medium, color: '#3BB86E' },
                { label: 'Low', count: pmSummary.sev.Low, color: '#AEE4A8' },
              ]}
            />
            <DistributionBar
              title="Treatment Progress"
              segments={[
                { label: 'In Progress', count: pmSummary.trt['In Progress'], color: '#0C7C4B' },
                { label: 'Completed', count: pmSummary.trt.Completed, color: '#45BF71' },
                { label: 'Scheduled', count: pmSummary.trt.Scheduled, color: '#B8CBE8' },
                { label: 'Not Started', count: pmSummary.trt['Not Started'], color: '#B7E5A8' },
              ]}
            />
          </div>
        </section>
      )}

      {roleConfig.id === 'auditor' && (
        <section className={CARD_CLASS}>
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#EEF2F0] pb-2.5">
            <h2 className="text-[15.5px] font-semibold tracking-[-0.01em] text-[#141F1A]">
              Testing &amp; Evidence Status
            </h2>
            <span className="text-[11.5px] text-[#6C7B74]">
              Q4 2026 audit verification progress
            </span>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2">
            <DistributionBar
              title="Control Testing Results"
              segments={[
                { label: 'Pass', count: auditorSummary.tests.Pass, color: '#22A861' },
                { label: 'In Review', count: auditorSummary.tests['In Review'], color: '#D99B26' },
                { label: 'Fail', count: auditorSummary.tests.Fail, color: '#C94A4A' },
              ]}
            />
            <DistributionBar
              title="Evidence Repository Status"
              segments={[
                { label: 'Accepted', count: auditorSummary.evidence.Accepted, color: '#22A861' },
                { label: 'Under Review', count: auditorSummary.evidence['Under Review'], color: '#6E7FB5' },
                { label: 'Submitted', count: auditorSummary.evidence.Submitted, color: '#3BB86E' },
                { label: 'Pending', count: auditorSummary.evidence.Pending, color: '#D99B26' },
              ]}
            />
          </div>
        </section>
      )}

      {roleConfig.id === 'business_user' && (
        <section className={CARD_CLASS}>
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#EEF2F0] pb-2.5">
            <h2 className="text-[15.5px] font-semibold tracking-[-0.01em] text-[#141F1A]">
              Task &amp; Evidence Completion
            </h2>
            <span className="text-[11.5px] text-[#6C7B74]">
              Scoped to your assigned items
            </span>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2">
            <DistributionBar
              title="Assigned Task Status"
              segments={[
                { label: 'Pending', count: businessUserSummary.taskCounts.Pending, color: '#D99B26' },
                { label: 'In Progress', count: businessUserSummary.taskCounts['In Progress'], color: '#3BB86E' },
                { label: 'Under Review', count: businessUserSummary.taskCounts['Under Review'], color: '#6E7FB5' },
              ]}
            />
            <DistributionBar
              title="Your Evidence Submissions"
              subtitle={`${businessUserSummary.evdCounts.Accepted} of ${businessUserSummary.evdTotal} accepted`}
              segments={[
                { label: 'Accepted', count: businessUserSummary.evdCounts.Accepted, color: '#22A861' },
                { label: 'Under Review', count: businessUserSummary.evdCounts['Under Review'], color: '#6E7FB5' },
                { label: 'Submitted', count: businessUserSummary.evdCounts.Submitted, color: '#3BB86E' },
                { label: 'Pending', count: businessUserSummary.evdCounts.Pending, color: '#D99B26' },
              ]}
            />
          </div>
        </section>
      )}

      {/* Optional Project Progress Panel (Project Manager / Viewer) */}
      {liveProgressItems && (
        <section className={CARD_CLASS}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[15.5px] font-semibold tracking-[-0.01em] text-[#141F1A]">
              {roleConfig.progressTitle ?? 'Project Progress'}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('projects')}
              className="rounded-md px-1.5 py-0.5 text-[12px] font-semibold text-[#118253] hover:underline focus-visible:outline-2 focus-visible:outline-[#118253]"
            >
              View all
            </button>
          </div>
          {liveProgressItems.length === 0 ? (
            <CardEmptyState message="No projects assigned in this scope." />
          ) : (
            <div className={`mt-3 grid grid-cols-1 gap-3 ${progressGridClass}`}>
              {liveProgressItems.map((item) => {
                const inner = (
                  <>
                    <div className="flex items-baseline justify-between gap-2.5">
                      <span className="truncate text-[13px] font-medium text-[#141F1A]">
                        {item.label}
                      </span>
                      <span className="shrink-0 font-mono text-[12px] font-semibold text-[#118253] tabular-nums">
                        {item.pct}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#EDF2EF]">
                      <div
                        className="h-full rounded-full bg-[#1CA063] transition-all duration-300"
                        style={{ width: `${item.pct}%` }}
                      />
                    </div>
                    <p className="mt-1 truncate text-[11.5px] text-[#6C7B74]">
                      {item.detail}
                    </p>
                  </>
                );
                return item.targetView ? (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigate(item.targetView!)}
                    className="card-interactive rounded-xl border border-[#ECEFED] bg-[#FAFBFB] p-3 text-left hover:bg-[#F5FAF7] focus-visible:outline-2 focus-visible:outline-[#118253]"
                  >
                    {inner}
                  </button>
                ) : (
                  <div
                    key={item.id}
                    className="rounded-xl border border-[#ECEFED] bg-[#FAFBFB] p-3"
                  >
                    {inner}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Main Content Layout: Viewer gets side-by-side separated Risk vs Control cards */}
      {isViewer ? (
        <>
          <section className={CARD_CLASS}>
            <DistributionBar
              title="Control Health Distribution"
              subtitle={`${viewerControlHealth.Effective} of ${controls.length} controls effective`}
              segments={[
                { label: 'Effective', count: viewerControlHealth.Effective, color: '#22A861' },
                { label: 'Partially Effective', count: viewerControlHealth['Partially Effective'], color: '#D99B26' },
                { label: 'Ineffective', count: viewerControlHealth.Ineffective, color: '#C94A4A' },
                { label: 'Pending Review', count: viewerControlHealth['Pending Review'], color: '#9DB0C4' },
              ]}
            />
          </section>

          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
            {renderPrimaryQueueCard()}
            {renderSecondaryCard()}
          </div>

          {renderActivityCard()}
        </>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
          {renderPrimaryQueueCard()}
          <div className="flex min-w-0 flex-col gap-3.5 lg:col-span-5">
            {renderSecondaryCard()}
            {renderActivityCard()}
          </div>
        </div>
      )}
    </div>
  );
}
