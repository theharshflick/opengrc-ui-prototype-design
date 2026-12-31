import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BarChart3,
  ClipboardCheck,
  Download,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  FlaskConical,
  Info,
  Printer,
  ShieldAlert,
} from 'lucide-react';
import type {
  ControlItem,
  ControlTestItem,
  EvidenceItem,
  IssueActionItem,
  NavItemId,
  ProjectItem,
  ProjectTypeConfig,
  RiskItem,
  RiskScaleConfig,
  RiskSeverity,
} from '../types/grc';
import { parseControlFrameworks } from '../utils/control';
import { downloadCsvFile, downloadIssuesCsv } from '../utils/issues';
import {
  PROTOTYPE_TODAY_ISO,
  addSeverityToCellSummary,
  calculateRiskScore,
  createEmptyCellSummary,
  downloadRiskCsv,
  formatCellBreakdownLabel,
  formatCellBreakdownTitle,
  formatShortDate,
  getRiskSeverityFromScore,
  hasMixedRiskThresholds,
  resolveRiskScaleForProject,
} from '../utils/risk';
import type { RiskMatrixCellSummary } from '../utils/risk';
import { CompactStatCard } from './ui/CompactFilterToolbar';
import { EmptyState, StatusBadge } from './ui/DesignSystem';

interface ReportsAnalyticsViewProps {
  projects: ProjectItem[];
  risks: RiskItem[];
  controls: ControlItem[];
  controlTests: ControlTestItem[];
  evidence: EvidenceItem[];
  issues: IssueActionItem[];
  projectNameById: Map<string, string>;
  projectTypes?: ProjectTypeConfig[];
  riskScaleConfig: RiskScaleConfig;
  canExportRiskCsv: boolean;
  allowedViewIds: Set<NavItemId>;
  scopeLabel?: string;
  onNavigate: (view: NavItemId) => void;
  onNotify: (msg: string) => void;
}

type ReportTab =
  | 'executive'
  | 'risks'
  | 'testing'
  | 'evidence'
  | 'issues';

type DateRangeFilter =
  | 'all'
  | 'q4-2026'
  | 'last-30'
  | 'next-30';

const REPORT_TABS: {
  id: ReportTab;
  label: string;
  icon: typeof BarChart3;
}[] = [
  { id: 'executive', label: 'Executive Summary', icon: BarChart3 },
  { id: 'risks', label: 'Risk Posture', icon: ShieldAlert },
  { id: 'testing', label: 'Control Testing', icon: FlaskConical },
  { id: 'evidence', label: 'Evidence Readiness', icon: FileCheck2 },
  { id: 'issues', label: 'Issues & Remediation', icon: ClipboardCheck },
];

const DATE_RANGES: { id: DateRangeFilter; label: string }[] = [
  { id: 'all', label: 'All Time' },
  { id: 'q4-2026', label: 'Q4 2026 (Oct–Dec)' },
  { id: 'last-30', label: 'Last 30 Days' },
  { id: 'next-30', label: 'Due Next 30 Days' },
];

function isDateInRange(iso: string | undefined, range: DateRangeFilter): boolean {
  if (range === 'all') return true;
  if (!iso) return false;
  switch (range) {
    case 'q4-2026':
      return iso >= '2026-10-01' && iso <= '2026-12-31';
    case 'last-30':
      return iso >= '2026-11-29' && iso <= PROTOTYPE_TODAY_ISO;
    case 'next-30':
      return iso >= PROTOTYPE_TODAY_ISO && iso <= '2027-01-28';
    default:
      return true;
  }
}

function HorizontalBarRow({
  label,
  value,
  total,
  color = '#118253',
  meta,
}: {
  label: string;
  value: number;
  total: number;
  color?: string;
  meta?: string;
}) {
  const pct = total > 0 ? Math.round((value / total) * 100) : 0;
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-2 text-[12.5px]">
        <span className="truncate font-medium text-[#141F1A]">{label}</span>
        <span className="shrink-0 font-mono text-[11.5px] text-[#52615A] tabular-nums">
          {meta ?? `${value} (${pct}%)`}
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-[#EDF2EF]">
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{ width: `${pct}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
}

function DrilldownLink({
  label,
  targetView,
  allowedViewIds,
  onNavigate,
}: {
  label: string;
  targetView: NavItemId;
  allowedViewIds: Set<NavItemId>;
  onNavigate: (view: NavItemId) => void;
}) {
  if (!allowedViewIds.has(targetView)) return null;
  return (
    <button
      type="button"
      onClick={() => onNavigate(targetView)}
      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[12px] font-semibold text-[#118253] transition-colors hover:bg-[#ECF7F1] print:hidden"
    >
      <span>{label}</span>
      <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2.2} />
    </button>
  );
}

export function ReportsAnalyticsView({
  projects,
  risks,
  controls,
  controlTests,
  evidence,
  issues,
  projectNameById,
  projectTypes,
  riskScaleConfig,
  canExportRiskCsv,
  allowedViewIds,
  scopeLabel,
  onNavigate,
  onNotify,
}: ReportsAnalyticsViewProps) {
  const scaleByProjectId = useMemo(() => {
    const map = new Map<string, ReturnType<typeof resolveRiskScaleForProject>>();
    for (const p of projects) {
      map.set(p.id, resolveRiskScaleForProject(p, projectTypes, riskScaleConfig));
    }
    return map;
  }, [projectTypes, projects, riskScaleConfig]);
  const [activeTab, setActiveTab] = useState<ReportTab>('executive');
  const [projectFilter, setProjectFilter] = useState<string>('All');
  const [dateRange, setDateRange] = useState<DateRangeFilter>('all');

  const canShowTesting = allowedViewIds.has('control-testing');
  const canShowEvidence = allowedViewIds.has('evidence');
  const canShowIssues = allowedViewIds.has('issues-actions');

  const visibleTabs = useMemo(
    () =>
      REPORT_TABS.filter((tab) => {
        if (tab.id === 'testing') return canShowTesting;
        if (tab.id === 'evidence') return canShowEvidence;
        if (tab.id === 'issues') return canShowIssues;
        return true;
      }),
    [canShowEvidence, canShowIssues, canShowTesting],
  );

  const effectiveTab: ReportTab = useMemo(
    () =>
      visibleTabs.some((tab) => tab.id === activeTab)
        ? activeTab
        : 'executive',
    [activeTab, visibleTabs],
  );

  useEffect(() => {
    if (!visibleTabs.some((tab) => tab.id === activeTab)) {
      setActiveTab('executive');
    }
  }, [activeTab, visibleTabs]);

  // Scoped + Filtered datasets
  const filteredProjects = useMemo(
    () =>
      projectFilter === 'All'
        ? projects
        : projects.filter((p) => p.id === projectFilter),
    [projectFilter, projects],
  );

  const filteredRisks = useMemo(
    () =>
      risks.filter(
        (r) =>
          (projectFilter === 'All' || r.projectId === projectFilter) &&
          isDateInRange(r.dueDate, dateRange),
      ),
    [dateRange, projectFilter, risks],
  );

  const activeMatrixResolved = useMemo(() => {
    if (projectFilter !== 'All') {
      return (
        scaleByProjectId.get(projectFilter) ?? {
          config: riskScaleConfig,
          source: 'global' as const,
        }
      );
    }
    return { config: riskScaleConfig, source: 'global' as const };
  }, [projectFilter, riskScaleConfig, scaleByProjectId]);

  const hasMixedScales = useMemo(() => {
    if (projectFilter !== 'All') return false;
    const activeScales = filteredProjects.map(
      (p) =>
        scaleByProjectId.get(p.id) ?? {
          config: riskScaleConfig,
          source: 'global' as const,
        },
    );
    return hasMixedRiskThresholds(activeScales);
  }, [filteredProjects, projectFilter, riskScaleConfig, scaleByProjectId]);

  const activeMatrixScale = activeMatrixResolved.config;

  const filteredControls = useMemo(
    () =>
      controls.filter(
        (c) =>
          (projectFilter === 'All' || c.projectIds.includes(projectFilter)) &&
          (dateRange === 'next-30' ? true : isDateInRange(c.lastTested, dateRange)),
      ),
    [controls, dateRange, projectFilter],
  );

  const filteredTests = useMemo(
    () =>
      controlTests.filter(
        (t) =>
          (projectFilter === 'All' || t.projectIds.includes(projectFilter)) &&
          (dateRange === 'next-30' ? true : isDateInRange(t.testedDate, dateRange)),
      ),
    [controlTests, dateRange, projectFilter],
  );

  const filteredEvidence = useMemo(
    () =>
      evidence.filter(
        (e) =>
          (projectFilter === 'All' || e.projectIds.includes(projectFilter)) &&
          isDateInRange(
            dateRange === 'next-30' ? e.dueDate : e.uploadedDate ?? e.requestedDate ?? e.dueDate,
            dateRange,
          ),
      ),
    [dateRange, evidence, projectFilter],
  );

  const filteredIssues = useMemo(
    () =>
      issues.filter(
        (i) =>
          (projectFilter === 'All' || i.projectId === projectFilter) &&
          isDateInRange(
            dateRange === 'next-30' ? i.dueDate : i.updatedAt ?? i.dueDate,
            dateRange,
          ),
      ),
    [dateRange, issues, projectFilter],
  );

  // Dynamic Framework Readiness computed strictly from scoped records
  const frameworkReadiness = useMemo(() => {
    const fwSet = new Set<string>();
    filteredControls.forEach((c) => {
      parseControlFrameworks(c.frameworks).forEach((fw) => fwSet.add(fw));
    });
    filteredProjects.forEach((p) => {
      if (p.framework) fwSet.add(p.framework);
    });

    return Array.from(fwSet)
      .sort((a, b) => a.localeCompare(b))
      .map((fw) => {
        const fwControls = filteredControls.filter((c) =>
          parseControlFrameworks(c.frameworks).includes(fw),
        );
        const fwControlIds = new Set(fwControls.map((c) => c.id));
        const fwTests = filteredTests.filter((t) => fwControlIds.has(t.controlId));
        const fwEvidence = filteredEvidence.filter((e) => fwControlIds.has(e.controlId));

        const effectiveCount = fwControls.filter(
          (c) => c.effectiveness === 'Effective',
        ).length;
        const testedControlsCount = fwControls.filter((c) =>
          fwTests.some(
            (t) => t.controlId === c.id && (t.result === 'Pass' || t.result === 'Partial' || t.result === 'Fail'),
          ),
        ).length;
        const passedTests = fwTests.filter((t) => t.result === 'Pass').length;
        const acceptedEvidence = fwEvidence.filter((e) => e.status === 'Accepted').length;

        const effectivePct =
          fwControls.length > 0
            ? Math.round((effectiveCount / fwControls.length) * 100)
            : null;
        const testedPct =
          fwControls.length > 0
            ? Math.round((testedControlsCount / fwControls.length) * 100)
            : null;
        const evidencePct =
          fwEvidence.length > 0
            ? Math.round((acceptedEvidence / fwEvidence.length) * 100)
            : null;

        return {
          name: fw,
          controlsTotal: fwControls.length,
          effectiveCount,
          effectivePct,
          testedControlsCount,
          testedPct,
          testsTotal: fwTests.length,
          passedTests,
          evidenceTotal: fwEvidence.length,
          acceptedEvidence,
          evidencePct,
        };
      });
  }, [filteredControls, filteredEvidence, filteredProjects, filteredTests]);

  // Aggregate KPI calculations
  const summaryStats = useMemo(() => {
    const avgProjectProgress =
      filteredProjects.length > 0
        ? Math.round(
            filteredProjects.reduce((sum, p) => sum + p.progress, 0) /
              filteredProjects.length,
          )
        : 0;

    const effectiveControls = filteredControls.filter(
      (c) => c.effectiveness === 'Effective',
    ).length;
    const effectiveRate =
      filteredControls.length > 0
        ? Math.round((effectiveControls / filteredControls.length) * 100)
        : 0;

    const highRisks = filteredRisks.filter(
      (r) =>
        getRiskSeverityFromScore(
          calculateRiskScore(r.likelihood, r.impact),
          scaleByProjectId.get(r.projectId)?.config ?? riskScaleConfig,
        ) === 'High',
    ).length;

    const completedTests = filteredTests.filter(
      (t) => t.result === 'Pass' || t.result === 'Partial' || t.result === 'Fail',
    ).length;
    const passedTests = filteredTests.filter((t) => t.result === 'Pass').length;
    const passRate =
      completedTests > 0 ? Math.round((passedTests / completedTests) * 100) : 0;

    const acceptedEvd = filteredEvidence.filter((e) => e.status === 'Accepted').length;
    const evdRate =
      filteredEvidence.length > 0
        ? Math.round((acceptedEvd / filteredEvidence.length) * 100)
        : 0;

    const openIssues = filteredIssues.filter(
      (i) => i.status !== 'Resolved' && i.status !== 'Draft',
    ).length;
    const overdueIssues = filteredIssues.filter((i) => i.status === 'Overdue').length;

    return {
      avgProjectProgress,
      effectiveControls,
      effectiveRate,
      highRisks,
      completedTests,
      passedTests,
      passRate,
      acceptedEvd,
      evdRate,
      openIssues,
      overdueIssues,
    };
  }, [
    filteredControls,
    filteredEvidence,
    filteredIssues,
    filteredProjects,
    filteredRisks,
    filteredTests,
    riskScaleConfig,
    scaleByProjectId,
  ]);

  // Risk breakdowns
  const riskAnalytics = useMemo(() => {
    const severityCounts: Record<RiskSeverity, number> = {
      High: 0,
      Medium: 0,
      Low: 0,
    };
    const treatmentCounts: Record<RiskItem['treatment'], number> = {
      'In Progress': 0,
      Scheduled: 0,
      'Not Started': 0,
      Completed: 0,
    };
    const categoryMap = new Map<string, number>();
    const matrixMap = new Map<string, RiskMatrixCellSummary>();

    filteredRisks.forEach((r) => {
      const score = calculateRiskScore(r.likelihood, r.impact);
      const sev = getRiskSeverityFromScore(
        score,
        scaleByProjectId.get(r.projectId)?.config ?? riskScaleConfig,
      );
      severityCounts[sev] += 1;
      treatmentCounts[r.treatment] += 1;
      categoryMap.set(r.category, (categoryMap.get(r.category) ?? 0) + 1);
      const key = `${r.likelihood}-${r.impact}`;
      const existing = matrixMap.get(key) ?? createEmptyCellSummary();
      addSeverityToCellSummary(existing, sev);
      matrixMap.set(key, existing);
    });

    const categories = Array.from(categoryMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    return { severityCounts, treatmentCounts, categories, matrixMap };
  }, [filteredRisks, riskScaleConfig, scaleByProjectId]);

  // Testing breakdowns
  const testingAnalytics = useMemo(() => {
    const results: Record<ControlTestItem['result'], number> = {
      Pass: 0,
      Partial: 0,
      Fail: 0,
      'In Review': 0,
      'Not Tested': 0,
    };
    let totalSamples = 0;
    filteredTests.forEach((t) => {
      results[t.result] += 1;
      totalSamples += t.sampleSize;
    });
    return { results, totalSamples };
  }, [filteredTests]);

  // Evidence breakdowns
  const evidenceAnalytics = useMemo(() => {
    const byStatus: Record<EvidenceItem['status'], number> = {
      Accepted: 0,
      'Under Review': 0,
      Submitted: 0,
      Pending: 0,
      Rejected: 0,
    };
    const byType = new Map<string, number>();
    filteredEvidence.forEach((e) => {
      byStatus[e.status] += 1;
      byType.set(e.artifactType, (byType.get(e.artifactType) ?? 0) + 1);
    });
    const types = Array.from(byType.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
    return { byStatus, types };
  }, [filteredEvidence]);

  // Issues breakdowns
  const issueAnalytics = useMemo(() => {
    const byStatus: Record<IssueActionItem['status'], number> = {
      Draft: 0,
      Overdue: 0,
      Open: 0,
      Resolved: 0,
    };
    const byPriority: Record<IssueActionItem['priority'], number> = {
      High: 0,
      Medium: 0,
      Low: 0,
    };
    filteredIssues.forEach((i) => {
      byStatus[i.status] += 1;
      byPriority[i.priority] += 1;
    });
    const resolutionPct =
      filteredIssues.length > 0
        ? Math.round((byStatus.Resolved / filteredIssues.length) * 100)
        : 0;
    return { byStatus, byPriority, resolutionPct };
  }, [filteredIssues]);

  // Contextual CSV Exports (gated uniformly by export permission)
  const handleExportCurrentCsv = () => {
    if (!canExportRiskCsv) {
      onNotify('CSV export is restricted in this role');
      return;
    }
    if (effectiveTab === 'risks') {
      downloadRiskCsv(filteredRisks, projectNameById, 'opengrc-risk-register.csv', {
        projects,
        projectTypes,
        riskScaleConfig,
      });
      onNotify(`Exported ${filteredRisks.length} scoped risk records to CSV`);
      return;
    }
    if (effectiveTab === 'testing') {
      if (!canShowTesting) {
        onNotify('Control testing report export is restricted in this role');
        return;
      }
      downloadCsvFile(
        'opengrc-control-testing-report.csv',
        ['TestID', 'ControlCode', 'ControlName', 'Cycle', 'Tester', 'Reviewer', 'SampleSize', 'Result', 'TestedDate'],
        filteredTests.map((t) => [
          t.id,
          t.controlCode,
          t.controlName,
          t.cycle,
          t.tester,
          t.reviewer ?? '',
          t.sampleSize,
          t.result,
          t.testedDate ?? '',
        ]),
      );
      onNotify(`Exported ${filteredTests.length} control tests to CSV`);
      return;
    }
    if (effectiveTab === 'evidence') {
      if (!canShowEvidence) {
        onNotify('Evidence report export is restricted in this role');
        return;
      }
      downloadCsvFile(
        'opengrc-evidence-readiness-report.csv',
        ['EvidenceID', 'Title', 'ControlCode', 'ArtifactType', 'Status', 'UploadedBy', 'UploadedDate', 'ReviewedBy'],
        filteredEvidence.map((e) => [
          e.id,
          e.title,
          e.controlCode,
          e.artifactType,
          e.status,
          e.uploadedBy ?? '',
          e.uploadedDate ?? '',
          e.reviewedBy ?? '',
        ]),
      );
      onNotify(`Exported ${filteredEvidence.length} evidence items to CSV`);
      return;
    }
    if (effectiveTab === 'issues') {
      if (!canShowIssues) {
        onNotify('Issues report export is restricted in this role');
        return;
      }
      downloadIssuesCsv(filteredIssues, projectNameById);
      onNotify(`Exported ${filteredIssues.length} issues to CSV`);
      return;
    }

    // Executive Summary CSV
    downloadCsvFile(
      'opengrc-executive-framework-summary.csv',
      [
        'Framework',
        'ControlsInScope',
        'EffectiveControls',
        'EffectiveRatePct',
        'TestedControls',
        'TestedCoveragePct',
        'TestsInScope',
        'PassedTests',
        'EvidenceInScope',
        'AcceptedEvidence',
        'AcceptedEvidencePct',
        'Note',
      ],
      frameworkReadiness.map((fw) => [
        fw.name,
        fw.controlsTotal,
        fw.effectiveCount,
        fw.effectivePct ?? 'N/A',
        fw.testedControlsCount,
        fw.testedPct ?? 'N/A',
        fw.testsTotal,
        fw.passedTests,
        fw.evidenceTotal,
        fw.acceptedEvidence,
        fw.evidencePct ?? 'N/A',
        'Simulated prototype records — not certified compliance',
      ]),
    );
    onNotify('Exported executive framework summary CSV');
  };

  const handlePrint = () => {
    window.print();
    onNotify('Opened print-friendly executive summary view');
  };

  const handleSimulatedWordExport = () => {
    if (!canExportRiskCsv) return;
    onNotify(
      'Prototype notice: Word (.docx) full report generation is backend-owned in Django 5.2 and is not generated in this static preview. No file was downloaded.',
    );
  };

  const handleSimulatedExcelExport = () => {
    if (!canExportRiskCsv) return;
    onNotify(
      'Prototype notice: Excel (.xlsx) Issues & Actions export generation is backend-owned in Django 5.2 and is not generated in this static preview. No file was downloaded.',
    );
  };

  const exportButtonLabel =
    effectiveTab === 'risks'
      ? 'Export Risk CSV'
      : effectiveTab === 'testing'
        ? 'Export Tests CSV'
        : effectiveTab === 'evidence'
          ? 'Export Evidence CSV'
          : effectiveTab === 'issues'
            ? 'Export Issues CSV'
            : 'Export Summary CSV';

  const canExportActiveTab = canExportRiskCsv;

  return (
    <div className="space-y-4">
      {/* Print-only executive header */}
      <div className="hidden border-b border-[#D2DAD5] pb-3 print:block">
        <h2 className="text-[20px] font-bold text-[#141F1A]">
          OpenGRC — Executive Governance Summary
        </h2>
        <p className="mt-0.5 text-[12px] text-[#52615A]">
          Generated from prototype session state · Reference date: {formatShortDate(PROTOTYPE_TODAY_ISO)} · Scope: {scopeLabel ?? 'Visible scope'}
        </p>
        <p className="mt-1 text-[11px] font-semibold text-[#9A5B06]">
          Simulated / Prototype Data — Not an external audit report or compliance certification.
        </p>
      </div>

      {/* Simulated Data Notice */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#DCE8E1] bg-[#F4FAF6] px-4 py-2.5 text-[12.5px] text-[#2A3831] print:hidden">
        <div className="flex items-start gap-2">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#118253]" strokeWidth={2} />
          <p>
            <strong className="font-semibold text-[#141F1A]">
              Live scoped prototype metrics:
            </strong>{' '}
            All charts and framework percentages below are calculated directly from your visible session records and do not represent certified compliance or external assurance.
          </p>
        </div>
        <StatusBadge label="Simulated Data" tone="info" />
      </div>

      {/* Top Executive KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <CompactStatCard
          label="Avg. Program Progress"
          value={`${summaryStats.avgProjectProgress}%`}
          sublabel={`${filteredProjects.length} projects in view`}
          accent="green"
        />
        <CompactStatCard
          label="Effective Controls"
          value={`${summaryStats.effectiveRate}%`}
          sublabel={`${summaryStats.effectiveControls} of ${filteredControls.length} controls`}
        />
        <CompactStatCard
          label="High-Severity Risks"
          value={summaryStats.highRisks}
          sublabel={`${filteredRisks.length} risks in filter`}
        />
        <CompactStatCard
          label={canShowTesting ? 'Test Pass Rate' : 'Open Actions'}
          value={
            canShowTesting
              ? `${summaryStats.passRate}%`
              : summaryStats.openIssues
          }
          sublabel={
            canShowTesting
              ? `${summaryStats.passedTests} of ${summaryStats.completedTests} completed`
              : `${summaryStats.overdueIssues} overdue`
          }
        />
      </div>

      {/* Report Navigation (zero horizontal scroll) and Filters & Actions */}
      <div className="space-y-2.5 print:hidden">
        {/* Category Navigation */}
        <nav
          aria-label="Report categories"
          className="rounded-2xl border border-[#E5EAE7] bg-white p-1.5 shadow-[var(--shadow-panel)]"
        >
          <div className="no-scrollbar flex flex-nowrap items-center gap-1 overflow-x-auto sm:flex-wrap sm:gap-1.5">
            {visibleTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = effectiveTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-center text-[12px] font-semibold leading-tight transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#118253] sm:flex-1 sm:basis-auto sm:text-[12.5px] ${
                    isActive
                      ? 'bg-[#118253] text-white shadow-[0_1px_2px_rgba(17,130,83,0.2)]'
                      : 'text-[#4A5B53] hover:bg-[#F2F6F4] hover:text-[#141F1A]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Filters and Actions */}
        <section
          aria-label="Report filters and actions"
          className="rounded-2xl border border-[#E5EAE7] bg-white px-3.5 py-3 shadow-[var(--shadow-panel)] sm:px-4"
        >
          <div className="flex flex-col gap-3 2xl:flex-row 2xl:items-center 2xl:justify-between">
            {/* Filters */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] 2xl:flex 2xl:shrink-0 2xl:items-center">
              <div className="min-w-0 2xl:w-[225px]">
                <label htmlFor="report-project-filter" className="sr-only">
                  Filter report by project
                </label>
                <select
                  id="report-project-filter"
                  aria-label="Filter report by project"
                  value={projectFilter}
                  onChange={(e) => setProjectFilter(e.target.value)}
                  className="h-9 w-full min-w-0 truncate rounded-xl border border-[#DFE6E2] bg-[#FAFBFB] px-3 pr-8 text-[12.5px] font-medium text-[#2A3831] transition-colors focus:border-[#118253] focus:bg-white focus:outline-none"
                >
                  <option value="All">All Visible Projects</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.id} · {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="min-w-0 2xl:w-[155px]">
                <label htmlFor="report-date-filter" className="sr-only">
                  Filter report by date range
                </label>
                <select
                  id="report-date-filter"
                  aria-label="Filter report by date range"
                  value={dateRange}
                  onChange={(e) => setDateRange(e.target.value as DateRangeFilter)}
                  className="h-9 w-full min-w-0 truncate rounded-xl border border-[#DFE6E2] bg-[#FAFBFB] px-3 pr-8 text-[12.5px] font-medium text-[#2A3831] transition-colors focus:border-[#118253] focus:bg-white focus:outline-none"
                >
                  {DATE_RANGES.map((dr) => (
                    <option key={dr.id} value={dr.id}>
                      {dr.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Actions */}
            <div
              className={`border-t border-[#EEF2F0] pt-3 2xl:shrink-0 2xl:border-t-0 2xl:pt-0 ${
                canExportActiveTab
                  ? 'grid grid-cols-1 gap-2 sm:grid-cols-2 xl:flex xl:flex-wrap xl:items-center xl:justify-end'
                  : 'flex items-center justify-end'
              }`}
            >
              <button
                type="button"
                onClick={handlePrint}
                className={`inline-flex min-h-9 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#DFE6E2] bg-white px-3 py-1.5 text-[12.5px] font-medium text-[#2A3831] transition-colors hover:border-[#118253]/40 hover:bg-[#ECF7F1] hover:text-[#0C6842] sm:px-3.5 ${
                  canExportActiveTab
                    ? 'xl:mr-auto xl:w-auto xl:shrink-0 2xl:mr-0'
                    : 'sm:w-auto sm:shrink-0'
                }`}
              >
                <Printer className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                <span>Print</span>
              </button>

              {canExportActiveTab && (
                <>
                  <button
                    type="button"
                    onClick={handleSimulatedWordExport}
                    title="Backend-owned in Django 5.2 — no .docx file is generated in this static prototype"
                    className="inline-flex min-h-9 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#DFE6E2] bg-white px-3 py-1.5 text-[12px] font-medium text-[#2A3831] transition-colors hover:border-[#118253]/40 hover:bg-[#ECF7F1] hover:text-[#0C6842] sm:px-3.5 sm:text-[12.5px] xl:w-auto xl:shrink-0"
                  >
                    <FileText className="h-3.5 w-3.5 shrink-0 text-[#118253]" strokeWidth={2} />
                    <span>Export Word Report (.docx)</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSimulatedExcelExport}
                    title="Backend-owned in Django 5.2 — no .xlsx file is generated in this static prototype"
                    className="inline-flex min-h-9 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#DFE6E2] bg-white px-3 py-1.5 text-[12px] font-medium text-[#2A3831] transition-colors hover:border-[#118253]/40 hover:bg-[#ECF7F1] hover:text-[#0C6842] sm:px-3.5 sm:text-[12.5px] xl:w-auto xl:shrink-0"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 shrink-0 text-[#118253]" strokeWidth={2} />
                    <span>Export Issues &amp; Actions (.xlsx)</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleExportCurrentCsv}
                    className="inline-flex min-h-9 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#118253] px-3 py-1.5 text-[12px] font-semibold text-white transition-colors hover:bg-[#0C6842] sm:px-3.5 sm:text-[12.5px] xl:w-auto xl:shrink-0"
                  >
                    <Download className="h-3.5 w-3.5 shrink-0" strokeWidth={2.2} />
                    <span className="truncate">{exportButtonLabel}</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* ---------------- TAB CONTENT ---------------- */}
      <div key={effectiveTab} className="animate-tab-enter">
      {/* ---------------- TAB: EXECUTIVE SUMMARY ---------------- */}
      {effectiveTab === 'executive' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            {/* Framework Readiness Breakdown */}
            <section className="rounded-2xl border border-[#E5EAE7] bg-white p-5 shadow-[var(--shadow-panel)] xl:col-span-7">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#EEF2F0] pb-3">
                <div>
                  <h2 className="text-[16px] font-semibold text-[#141F1A]">
                    Framework Coverage (Scoped Prototype Records)
                  </h2>
                  <p className="mt-0.5 text-[12px] text-[#6C7B74]">
                    Calculated live from mapped controls, test cycles, and accepted evidence.
                  </p>
                </div>
                <DrilldownLink
                  label="Inspect Controls"
                  targetView="controls"
                  allowedViewIds={allowedViewIds}
                  onNavigate={onNavigate}
                />
              </div>

              {frameworkReadiness.length === 0 ? (
                <EmptyState
                  icon={BarChart3}
                  title="No framework records match"
                  description="Adjust the project or date range filter to evaluate mapped frameworks."
                />
              ) : (
                <div className="mt-4 space-y-4">
                  {frameworkReadiness.map((fw) => (
                    <div
                      key={fw.name}
                      className="rounded-xl border border-[#ECEFED] bg-[#FAFBFB] p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[14px] font-semibold text-[#141F1A]">
                          {fw.name}
                        </span>
                        <span className="font-mono text-[11.5px] text-[#52615A] tabular-nums">
                          {fw.controlsTotal} controls · {fw.testsTotal} tests · {fw.evidenceTotal} evidence
                        </span>
                      </div>

                      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <HorizontalBarRow
                          label="Effective Controls"
                          value={fw.effectiveCount}
                          total={fw.controlsTotal}
                          color="#118253"
                          meta={
                            fw.effectivePct === null
                              ? 'N/A'
                              : `${fw.effectiveCount}/${fw.controlsTotal} (${fw.effectivePct}%)`
                          }
                        />
                        <HorizontalBarRow
                          label="Testing Coverage"
                          value={fw.testedControlsCount}
                          total={fw.controlsTotal}
                          color="#3BB86E"
                          meta={
                            fw.testedPct === null
                              ? 'N/A'
                              : `${fw.testedControlsCount}/${fw.controlsTotal} (${fw.testedPct}%)`
                          }
                        />
                        <HorizontalBarRow
                          label="Accepted Evidence"
                          value={fw.acceptedEvidence}
                          total={fw.evidenceTotal}
                          color="#6CC490"
                          meta={
                            fw.evidencePct === null
                              ? 'N/A'
                              : `${fw.acceptedEvidence}/${fw.evidenceTotal} (${fw.evidencePct}%)`
                          }
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Program Status & Cross-Module Snapshot */}
            <div className="flex flex-col gap-4 xl:col-span-5">
              <section className="rounded-2xl border border-[#E5EAE7] bg-white p-5 shadow-[var(--shadow-panel)]">
                <div className="flex items-center justify-between gap-2 border-b border-[#EEF2F0] pb-3">
                  <h2 className="text-[16px] font-semibold text-[#141F1A]">
                    Program Progress
                  </h2>
                  <DrilldownLink
                    label="Projects"
                    targetView="projects"
                    allowedViewIds={allowedViewIds}
                    onNavigate={onNavigate}
                  />
                </div>
                {filteredProjects.length === 0 ? (
                  <p className="py-6 text-center text-[13px] text-[#6C7B74]">
                    No projects in the current filter.
                  </p>
                ) : (
                  <div className="mt-4 space-y-3.5">
                    {filteredProjects.map((project) => (
                      <div key={project.id}>
                        <div className="mb-1 flex items-center justify-between gap-2 text-[12.5px]">
                          <span className="truncate font-medium text-[#141F1A]">
                            <span className="mr-1.5 font-mono text-[11px] font-semibold text-[#118253]">
                              {project.id}
                            </span>
                            {project.name}
                          </span>
                          <span className="shrink-0 font-mono text-[12px] font-semibold text-[#0C6842] tabular-nums">
                            {project.progress}%
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[#EDF2EF]">
                          <div
                            className="h-full rounded-full bg-[#1CA063] transition-all duration-300"
                            style={{ width: `${project.progress}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="rounded-2xl border border-[#E5EAE7] bg-white p-5 shadow-[var(--shadow-panel)]">
                <h2 className="border-b border-[#EEF2F0] pb-3 text-[16px] font-semibold text-[#141F1A]">
                  Operational Snapshot
                </h2>
                <div className="mt-3.5 grid grid-cols-2 gap-3 text-[12.5px]">
                  <div className="rounded-xl border border-[#ECEFED] bg-[#FAFBFB] p-3">
                    <p className="text-[#6C7B74]">Evidence Acceptance</p>
                    <p className="mt-1 font-mono text-[20px] font-bold text-[#141F1A] tabular-nums">
                      {summaryStats.evdRate}%
                    </p>
                    <p className="text-[11px] text-[#6C7B74]">
                      {summaryStats.acceptedEvd} of {filteredEvidence.length} accepted
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#ECEFED] bg-[#FAFBFB] p-3">
                    <p className="text-[#6C7B74]">Open Remediation</p>
                    <p className="mt-1 font-mono text-[20px] font-bold text-[#141F1A] tabular-nums">
                      {summaryStats.openIssues}
                    </p>
                    <p className="text-[11px] text-[#B42318]">
                      {summaryStats.overdueIssues} overdue
                    </p>
                  </div>
                </div>
              </section>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- TAB: RISK POSTURE ---------------- */}
      {effectiveTab === 'risks' && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <section className="rounded-2xl border border-[#E5EAE7] bg-white p-5 shadow-[var(--shadow-panel)] xl:col-span-6">
            <div className="flex items-center justify-between gap-2 border-b border-[#EEF2F0] pb-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-[16px] font-semibold text-[#141F1A]">
                    Live 5×5 Inherent Risk Distribution
                  </h2>
                  {activeMatrixResolved.source === 'project-type' && (
                    <span className="rounded-md border border-[#D4DCF5] bg-[#EEF2FF] px-2 py-0.5 text-[10.5px] font-semibold text-[#374EA2]">
                      {activeMatrixResolved.projectTypeName} scale ({activeMatrixScale.mediumThreshold}/{activeMatrixScale.highThreshold})
                    </span>
                  )}
                  {hasMixedScales && (
                    <span
                      title={`Multiple risk scales apply across projects (global fallback ${riskScaleConfig.mediumThreshold}/${riskScaleConfig.highThreshold} plus project-type overrides). Occupied cells show highest resolved severity.`}
                      className="rounded-md border border-[#D4DCF5] bg-[#EEF2FF] px-2 py-0.5 text-[10.5px] font-semibold text-[#374EA2]"
                    >
                      Mixed project scales
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[12px] text-[#6C7B74]">
                  {hasMixedScales
                    ? 'Occupied cells reflect highest resolved severity across projects; select a project for exact single-scale thresholds.'
                    : `Thresholds: High ≥${activeMatrixScale.highThreshold} · Medium ≥${activeMatrixScale.mediumThreshold} · Low 1–${activeMatrixScale.mediumThreshold - 1}`}
                </p>
              </div>
              <DrilldownLink
                label="Risk Assessment"
                targetView="risk-assessment"
                allowedViewIds={allowedViewIds}
                onNavigate={onNavigate}
              />
            </div>

            <div className="mt-4 space-y-1.5">
              {[5, 4, 3, 2, 1].map((l) => (
                <div key={l} className="grid grid-cols-[28px_repeat(5,minmax(0,1fr))] gap-1.5">
                  <span className="flex items-center justify-end pr-1 font-mono text-[11px] font-semibold text-[#52615A]">
                    L{l}
                  </span>
                  {[1, 2, 3, 4, 5].map((i) => {
                    const score = calculateRiskScore(l, i);
                    const baseSev = getRiskSeverityFromScore(score, activeMatrixScale);
                    const summary = riskAnalytics.matrixMap.get(`${l}-${i}`);
                    const count = summary?.total ?? 0;
                    const displaySev =
                      hasMixedScales && summary?.highestSeverity
                        ? summary.highestSeverity
                        : baseSev;
                    const hasScaleDiff =
                      hasMixedScales &&
                      summary !== undefined &&
                      summary.highestSeverity !== baseSev;
                    const cellTone =
                      displaySev === 'High'
                        ? count > 0
                          ? 'bg-[#FEECEB] border-[#F2B8B3] text-[#B42318]'
                          : 'bg-[#FFF8F7] border-[#F5E0DE] text-[#A9918F]'
                        : displaySev === 'Medium'
                          ? count > 0
                            ? 'bg-[#FEF3DD] border-[#F2CF8C] text-[#9A5B06]'
                            : 'bg-[#FFFBF2] border-[#F4E6C9] text-[#9E9177]'
                          : count > 0
                            ? 'bg-[#E5F7EC] border-[#AEE2C2] text-[#0B6B42]'
                            : 'bg-[#F8FBF9] border-[#DDECE3] text-[#8A9991]';
                    const tooltip =
                      hasMixedScales && summary
                        ? `L${l} × I${i} = ${score}: ${count} ${count === 1 ? 'risk' : 'risks'} (${formatCellBreakdownTitle(summary)}${hasScaleDiff ? '; includes project-type scale override' : ''})`
                        : `L${l} × I${i} = ${score} (${baseSev}): ${count} ${count === 1 ? 'risk' : 'risks'}`;
                    return (
                      <div
                        key={`${l}-${i}`}
                        title={tooltip}
                        aria-label={tooltip}
                        className={`flex h-11 flex-col items-center justify-center rounded-xl border font-mono tabular-nums ${cellTone} ${
                          summary?.isMixed ? 'ring-1 ring-[#374EA2]/35' : ''
                        }`}
                      >
                        <span className={count > 0 ? 'text-[14px] font-bold leading-none' : 'text-[11px] leading-none'}>
                          {count}
                        </span>
                        <span className="mt-0.5 text-[9px] leading-none opacity-80">
                          {summary?.isMixed
                            ? formatCellBreakdownLabel(summary)
                            : score}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ))}
              <div className="grid grid-cols-[28px_repeat(5,minmax(0,1fr))] gap-1.5 pt-1 text-center font-mono text-[11px] font-semibold text-[#52615A]">
                <span />
                {[1, 2, 3, 4, 5].map((i) => (
                  <span key={i}>I{i}</span>
                ))}
              </div>
            </div>
          </section>

          <div className="flex flex-col gap-4 xl:col-span-6">
            <section className="rounded-2xl border border-[#E5EAE7] bg-white p-5 shadow-[var(--shadow-panel)]">
              <div className="flex items-center justify-between gap-2 border-b border-[#EEF2F0] pb-3">
                <h2 className="text-[16px] font-semibold text-[#141F1A]">
                  Severity &amp; Treatment Mix
                </h2>
                <DrilldownLink
                  label="Risk Register"
                  targetView="risk-register"
                  allowedViewIds={allowedViewIds}
                  onNavigate={onNavigate}
                />
              </div>
              <div className="mt-4 space-y-3">
                <HorizontalBarRow
                  label={hasMixedScales ? 'High (project scale)' : `High (${activeMatrixScale.highThreshold}–25)`}
                  value={riskAnalytics.severityCounts.High}
                  total={filteredRisks.length}
                  color="#B42318"
                />
                <HorizontalBarRow
                  label={
                    hasMixedScales
                      ? 'Medium (project scale)'
                      : `Medium (${activeMatrixScale.mediumThreshold}–${activeMatrixScale.highThreshold - 1})`
                  }
                  value={riskAnalytics.severityCounts.Medium}
                  total={filteredRisks.length}
                  color="#D99B26"
                />
                <HorizontalBarRow
                  label={
                    hasMixedScales
                      ? 'Low (project scale)'
                      : `Low (1–${activeMatrixScale.mediumThreshold - 1})`
                  }
                  value={riskAnalytics.severityCounts.Low}
                  total={filteredRisks.length}
                  color="#1CA063"
                />
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-[#F0F4F2] pt-3.5 text-[12px]">
                {Object.entries(riskAnalytics.treatmentCounts).map(([status, count]) => (
                  <div
                    key={status}
                    className="flex items-center justify-between rounded-lg border border-[#ECEFED] bg-[#FAFBFB] px-3 py-2"
                  >
                    <span className="text-[#52615A]">{status}</span>
                    <span className="font-mono font-semibold text-[#141F1A] tabular-nums">
                      {count}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-2xl border border-[#E5EAE7] bg-white p-5 shadow-[var(--shadow-panel)]">
              <h2 className="border-b border-[#EEF2F0] pb-3 text-[16px] font-semibold text-[#141F1A]">
                Risks by Category
              </h2>
              {riskAnalytics.categories.length === 0 ? (
                <p className="py-5 text-center text-[13px] text-[#6C7B74]">
                  No risks match the active filters.
                </p>
              ) : (
                <div className="mt-3.5 space-y-2.5">
                  {riskAnalytics.categories.map((cat) => (
                    <HorizontalBarRow
                      key={cat.name}
                      label={cat.name}
                      value={cat.count}
                      total={filteredRisks.length}
                      color="#118253"
                    />
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* ---------------- TAB: CONTROL TESTING ---------------- */}
      {effectiveTab === 'testing' && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <section className="rounded-2xl border border-[#E5EAE7] bg-white p-5 shadow-[var(--shadow-panel)] xl:col-span-5">
            <div className="flex items-center justify-between gap-2 border-b border-[#EEF2F0] pb-3">
              <div>
                <h2 className="text-[16px] font-semibold text-[#141F1A]">
                  Test Outcome Breakdown
                </h2>
                <p className="mt-0.5 text-[12px] text-[#6C7B74]">
                  {testingAnalytics.totalSamples} total sample items across {filteredTests.length} tests
                </p>
              </div>
              <DrilldownLink
                label="Control Testing"
                targetView="control-testing"
                allowedViewIds={allowedViewIds}
                onNavigate={onNavigate}
              />
            </div>
            <div className="mt-4 space-y-3">
              <HorizontalBarRow label="Pass" value={testingAnalytics.results.Pass} total={filteredTests.length} color="#118253" />
              <HorizontalBarRow label="Partial" value={testingAnalytics.results.Partial} total={filteredTests.length} color="#D99B26" />
              <HorizontalBarRow label="Fail" value={testingAnalytics.results.Fail} total={filteredTests.length} color="#B42318" />
              <HorizontalBarRow label="In Review" value={testingAnalytics.results['In Review']} total={filteredTests.length} color="#4E5F9E" />
              <HorizontalBarRow label="Not Tested" value={testingAnalytics.results['Not Tested']} total={filteredTests.length} color="#9BA7A1" />
            </div>
          </section>

          <section className="rounded-2xl border border-[#E5EAE7] bg-white p-5 shadow-[var(--shadow-panel)] xl:col-span-7">
            <h2 className="border-b border-[#EEF2F0] pb-3 text-[16px] font-semibold text-[#141F1A]">
              Recent Scoped Test Runs
            </h2>
            {filteredTests.length === 0 ? (
              <EmptyState
                icon={FlaskConical}
                title="No control tests match"
                description="No testing records fall inside the selected project or date filter."
              />
            ) : (
              <div className="mt-3 divide-y divide-[#EEF2F0]">
                {filteredTests.slice(0, 8).map((t) => (
                  <div
                    key={t.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[12.5px]"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-[#141F1A]">
                        <span className="mr-2 font-mono text-[11.5px] font-semibold text-[#118253]">
                          {t.id}
                        </span>
                        {t.controlCode} · {t.controlName}
                      </p>
                      <p className="mt-0.5 text-[11.5px] text-[#6C7B74]">
                        {t.cycle} · Tester: {t.tester} · Sample: {t.sampleSize}
                      </p>
                    </div>
                    <StatusBadge
                      label={t.result}
                      tone={
                        t.result === 'Pass'
                          ? 'success'
                          : t.result === 'Fail'
                            ? 'danger'
                            : t.result === 'Partial'
                              ? 'warning'
                              : t.result === 'In Review'
                                ? 'indigo'
                                : 'neutral'
                      }
                    />
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ---------------- TAB: EVIDENCE READINESS ---------------- */}
      {effectiveTab === 'evidence' && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <section className="rounded-2xl border border-[#E5EAE7] bg-white p-5 shadow-[var(--shadow-panel)] xl:col-span-6">
            <div className="flex items-center justify-between gap-2 border-b border-[#EEF2F0] pb-3">
              <h2 className="text-[16px] font-semibold text-[#141F1A]">
                Evidence Verification Pipeline
              </h2>
              <DrilldownLink
                label="Evidence Vault"
                targetView="evidence"
                allowedViewIds={allowedViewIds}
                onNavigate={onNavigate}
              />
            </div>
            <div className="mt-4 space-y-3">
              <HorizontalBarRow label="Accepted" value={evidenceAnalytics.byStatus.Accepted} total={filteredEvidence.length} color="#118253" />
              <HorizontalBarRow label="Under Review" value={evidenceAnalytics.byStatus['Under Review']} total={filteredEvidence.length} color="#4E5F9E" />
              <HorizontalBarRow label="Submitted" value={evidenceAnalytics.byStatus.Submitted} total={filteredEvidence.length} color="#3BB86E" />
              <HorizontalBarRow label="Pending" value={evidenceAnalytics.byStatus.Pending} total={filteredEvidence.length} color="#D99B26" />
              <HorizontalBarRow label="Revision Requested" value={evidenceAnalytics.byStatus.Rejected} total={filteredEvidence.length} color="#B42318" />
            </div>
          </section>

          <section className="rounded-2xl border border-[#E5EAE7] bg-white p-5 shadow-[var(--shadow-panel)] xl:col-span-6">
            <h2 className="border-b border-[#EEF2F0] pb-3 text-[16px] font-semibold text-[#141F1A]">
              Artifacts by Type
            </h2>
            {evidenceAnalytics.types.length === 0 ? (
              <EmptyState
                icon={FileCheck2}
                title="No evidence items match"
                description="Try expanding your project or date range filter."
              />
            ) : (
              <div className="mt-4 space-y-3">
                {evidenceAnalytics.types.map((t) => (
                  <HorizontalBarRow
                    key={t.name}
                    label={t.name}
                    value={t.count}
                    total={filteredEvidence.length}
                    color="#2FA66A"
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ---------------- TAB: ISSUES & REMEDIATION ---------------- */}
      {effectiveTab === 'issues' && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <section className="rounded-2xl border border-[#E5EAE7] bg-white p-5 shadow-[var(--shadow-panel)] xl:col-span-5">
            <div className="flex items-center justify-between gap-2 border-b border-[#EEF2F0] pb-3">
              <div>
                <h2 className="text-[16px] font-semibold text-[#141F1A]">
                  Remediation Health
                </h2>
                <p className="mt-0.5 text-[12px] text-[#6C7B74]">
                  {issueAnalytics.resolutionPct}% resolved across {filteredIssues.length} scoped issues
                </p>
              </div>
              <DrilldownLink
                label="Issues & Actions"
                targetView="issues-actions"
                allowedViewIds={allowedViewIds}
                onNavigate={onNavigate}
              />
            </div>

            <div className="mt-4 space-y-3">
              <HorizontalBarRow label="Overdue" value={issueAnalytics.byStatus.Overdue} total={filteredIssues.length} color="#B42318" />
              <HorizontalBarRow label="Open" value={issueAnalytics.byStatus.Open} total={filteredIssues.length} color="#3B7DDD" />
              <HorizontalBarRow label="Resolved" value={issueAnalytics.byStatus.Resolved} total={filteredIssues.length} color="#118253" />
            </div>

            <div className="mt-4 border-t border-[#F0F4F2] pt-3.5">
              <p className="mb-2 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[#52615A]">
                By Priority
              </p>
              <div className="grid grid-cols-3 gap-2 text-center text-[12px]">
                {(['High', 'Medium', 'Low'] as const).map((p) => (
                  <div
                    key={p}
                    className="rounded-xl border border-[#ECEFED] bg-[#FAFBFB] p-2.5"
                  >
                    <p className="text-[#6C7B74]">{p}</p>
                    <p className="mt-0.5 font-mono text-[18px] font-bold text-[#141F1A] tabular-nums">
                      {issueAnalytics.byPriority[p]}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-[#E5EAE7] bg-white p-5 shadow-[var(--shadow-panel)] xl:col-span-7">
            <h2 className="border-b border-[#EEF2F0] pb-3 text-[16px] font-semibold text-[#141F1A]">
              Scoped Issues Summary
            </h2>
            {filteredIssues.length === 0 ? (
              <EmptyState
                icon={ClipboardCheck}
                title="No issues match"
                description="No issues or action items match the selected project and date range."
              />
            ) : (
              <div className="mt-3 divide-y divide-[#EEF2F0]">
                {filteredIssues.map((issue) => (
                  <div
                    key={issue.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[12.5px]"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-[#141F1A]">
                        <span className="mr-2 font-mono text-[11.5px] font-semibold text-[#118253]">
                          {issue.id}
                        </span>
                        {issue.title}
                      </p>
                      <p className="mt-0.5 text-[11.5px] text-[#6C7B74]">
                        {issue.projectId} · {issue.owner} · Due {formatShortDate(issue.dueDate)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <StatusBadge
                        label={issue.priority}
                        tone={
                          issue.priority === 'High'
                            ? 'danger'
                            : issue.priority === 'Medium'
                              ? 'warning'
                              : 'success'
                        }
                      />
                      <StatusBadge
                        label={issue.status}
                        tone={
                          issue.status === 'Overdue'
                            ? 'danger'
                            : issue.status === 'Resolved'
                              ? 'success'
                              : issue.status === 'Draft'
                                ? 'neutral'
                                : 'info'
                        }
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
      </div>
    </div>
  );
}
