import { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Lock,
  ShieldAlert,
  X,
} from 'lucide-react';
import type {
  ProjectItem,
  ProjectTypeConfig,
  RiskItem,
  RiskScaleConfig,
  RiskSeverity,
  TreatmentStatus,
} from '../types/grc';
import {
  DEFAULT_RISK_SCALE_CONFIG,
  IMPACT_LABELS,
  LIKELIHOOD_LABELS,
  RISK_CATEGORIES,
  RISK_OWNERS,
  addSeverityToCellSummary,
  calculateRiskScore,
  createEmptyCellSummary,
  formatCellBreakdownLabel,
  formatCellBreakdownTitle,
  formatScaleOptionLabel,
  formatShortDate,
  getRiskSeverityFromScore,
  getShortScaleLabel,
  hasMixedRiskThresholds,
  isRiskOverdue,
  resolveRiskScaleForProject,
} from '../utils/risk';
import type { RiskMatrixCellSummary } from '../utils/risk';
import { EmptyState, StatusBadge } from './ui/DesignSystem';
import type { BadgeTone } from './ui/DesignSystem';
import {
  CompactFilterToolbar,
  CompactStatCard,
  ToolbarSelect,
} from './ui/CompactFilterToolbar';
import type { ActiveFilterChip } from './ui/CompactFilterToolbar';

interface RiskAssessmentViewProps {
  risks: RiskItem[];
  projects: ProjectItem[];
  projectTypes?: ProjectTypeConfig[];
  projectNameById: Map<string, string>;
  scopeLabel?: string;
  readOnly?: boolean;
  canEditRiskTreatment: boolean;
  ownerOptions?: string[];
  riskScaleConfig?: RiskScaleConfig;
  onUpdateTreatment: (id: string, treatment: TreatmentStatus) => void;
}

const PAGE_SIZE_OPTIONS = [5, 10, 20] as const;

const SEVERITY_TONE: Record<RiskSeverity, BadgeTone> = {
  High: 'danger',
  Medium: 'warning',
  Low: 'success',
};

const TREATMENT_TONE: Record<TreatmentStatus, BadgeTone> = {
  'In Progress': 'indigo',
  Completed: 'success',
  Scheduled: 'info',
  'Not Started': 'neutral',
};

const LIKELIHOOD_SHORT: Record<number, string> = {
  5: 'Almost Certain',
  4: 'Likely',
  3: 'Possible',
  2: 'Unlikely',
  1: 'Rare',
};

const IMPACT_SHORT: Record<number, string> = {
  1: 'Negligible',
  2: 'Minor',
  3: 'Moderate',
  4: 'Major',
  5: 'Severe',
};

const ACTIVE_CELL_STYLE: Record<RiskSeverity, string> = {
  High: 'border-[#F2B8B3] bg-[#FEECEB] text-[#B42318]',
  Medium: 'border-[#F2CF8C] bg-[#FEF3DD] text-[#9A5B06]',
  Low: 'border-[#AEE2C2] bg-[#E5F7EC] text-[#0B6B42]',
};

const EMPTY_CELL_STYLE: Record<RiskSeverity, string> = {
  High: 'border-[#F5DADA] bg-[#FFF8F7] text-[#9A7F7D]',
  Medium: 'border-[#F4E6C9] bg-[#FFFBF2] text-[#968A73]',
  Low: 'border-[#DDECE3] bg-[#F8FBF9] text-[#7F8E86]',
};


export function RiskAssessmentView({
  risks,
  projects,
  projectTypes,
  projectNameById,
  scopeLabel,
  readOnly = false,
  canEditRiskTreatment,
  ownerOptions: ownerOptionsProp,
  riskScaleConfig = DEFAULT_RISK_SCALE_CONFIG,
  onUpdateTreatment,
}: RiskAssessmentViewProps) {
  const [query, setQuery] = useState('');
  const [projectFilter, setProjectFilter] = useState<string>('All');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [ownerFilter, setOwnerFilter] = useState<string>('All');
  const [severityFilter, setSeverityFilter] = useState<'All' | RiskSeverity>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | TreatmentStatus>('All');
  const [selectedCell, setSelectedCell] = useState<{ l: number; i: number } | null>(null);
  const [pageSize, setPageSize] = useState<number>(5);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [selectedRiskId, setSelectedRiskId] = useState<string | null>(null);

  const scaleByProjectId = useMemo(() => {
    const map = new Map<string, ReturnType<typeof resolveRiskScaleForProject>>();
    for (const p of projects) {
      map.set(p.id, resolveRiskScaleForProject(p, projectTypes, riskScaleConfig));
    }
    return map;
  }, [projectTypes, projects, riskScaleConfig]);

  const getScaleForRisk = (projectId: string) =>
    scaleByProjectId.get(projectId) ?? {
      config: riskScaleConfig,
      source: 'global' as const,
    };

  const activeMatrixResolved =
    projectFilter !== 'All'
      ? scaleByProjectId.get(projectFilter) ?? {
          config: riskScaleConfig,
          source: 'global' as const,
        }
      : { config: riskScaleConfig, source: 'global' as const };
  const activeMatrixScale = activeMatrixResolved.config;

  const hasMixedScales = useMemo(() => {
    if (projectFilter !== 'All') return false;
    const allScales = projects.map(
      (p) =>
        scaleByProjectId.get(p.id) ?? {
          config: riskScaleConfig,
          source: 'global' as const,
        },
    );
    return hasMixedRiskThresholds(allScales);
  }, [projectFilter, projects, riskScaleConfig, scaleByProjectId]);

  const highRangeLabel = hasMixedScales
    ? 'project scale'
    : `${activeMatrixScale.highThreshold}–25`;
  const mediumRangeLabel = hasMixedScales
    ? 'project scale'
    : `${activeMatrixScale.mediumThreshold}–${activeMatrixScale.highThreshold - 1}`;
  const lowRangeLabel = hasMixedScales
    ? 'project scale'
    : `1–${activeMatrixScale.mediumThreshold - 1}`;
  const likelihoodShort = (lvl: number) =>
    getShortScaleLabel(lvl, activeMatrixScale.likelihoodLabels, LIKELIHOOD_LABELS);
  const impactShort = (lvl: number) =>
    getShortScaleLabel(lvl, activeMatrixScale.impactLabels, IMPACT_LABELS);

  const selectedRisk = useMemo(
    () => risks.find((r) => r.id === selectedRiskId) ?? null,
    [risks, selectedRiskId],
  );

  // Close Risk Detail modal cleanly on Escape
  useEffect(() => {
    if (!selectedRisk) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedRiskId(null);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [selectedRisk]);

  // Clear modal selection if role scope changes and hides the risk
  useEffect(() => {
    if (selectedRiskId && !risks.some((r) => r.id === selectedRiskId)) {
      setSelectedRiskId(null);
    }
  }, [risks, selectedRiskId]);

  const categoryOptions = useMemo(() => {
    const merged = new Set<string>(RISK_CATEGORIES);
    risks.forEach((r) => merged.add(r.category));
    return Array.from(merged).sort((a, b) => a.localeCompare(b));
  }, [risks]);

  const ownerOptions = useMemo(() => {
    const merged = new Set<string>(
      ownerOptionsProp && ownerOptionsProp.length > 0 ? ownerOptionsProp : RISK_OWNERS,
    );
    risks.forEach((r) => merged.add(r.owner));
    return Array.from(merged).sort((a, b) => a.localeCompare(b));
  }, [risks, ownerOptionsProp]);

  const activeSecondaryChips = useMemo<ActiveFilterChip[]>(() => {
    const items: ActiveFilterChip[] = [];
    if (categoryFilter !== 'All') {
      items.push({
        key: 'category',
        label: `Category: ${categoryFilter}`,
        onClear: () => setCategoryFilter('All'),
      });
    }
    if (ownerFilter !== 'All') {
      items.push({
        key: 'owner',
        label: `Owner: ${ownerFilter}`,
        onClear: () => setOwnerFilter('All'),
      });
    }
    if (statusFilter !== 'All') {
      items.push({
        key: 'status',
        label: `Status: ${statusFilter}`,
        onClear: () => setStatusFilter('All'),
      });
    }
    return items;
  }, [categoryFilter, ownerFilter, statusFilter]);

  const mobileActiveFilterCount =
    activeSecondaryChips.length +
    (severityFilter !== 'All' ? 1 : 0) +
    (projectFilter !== 'All' ? 1 : 0);

  const hasActiveFilters =
    query.trim().length > 0 ||
    projectFilter !== 'All' ||
    severityFilter !== 'All' ||
    activeSecondaryChips.length > 0 ||
    selectedCell !== null;

  const clearSecondaryFilters = () => {
    setCategoryFilter('All');
    setOwnerFilter('All');
    setStatusFilter('All');
    setCurrentPage(1);
  };

  const resetAllFilters = () => {
    setQuery('');
    setProjectFilter('All');
    setCategoryFilter('All');
    setOwnerFilter('All');
    setSeverityFilter('All');
    setStatusFilter('All');
    setSelectedCell(null);
    setCurrentPage(1);
  };

  // Apply toolbar filters first so Matrix, Posture Breakdown, and KPIs stay synchronized
  const filteredRisks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return risks.filter((r) => {
      const score = calculateRiskScore(r.likelihood, r.impact);
      const rScale = scaleByProjectId.get(r.projectId)?.config ?? riskScaleConfig;
      const severity = getRiskSeverityFromScore(score, rScale);

      if (projectFilter !== 'All' && r.projectId !== projectFilter) return false;
      if (categoryFilter !== 'All' && r.category !== categoryFilter) return false;
      if (ownerFilter !== 'All' && r.owner !== ownerFilter) return false;
      if (severityFilter !== 'All' && severity !== severityFilter) return false;
      if (statusFilter !== 'All' && r.treatment !== statusFilter) return false;
      if (!q) return true;

      const projectName = (projectNameById.get(r.projectId) ?? '').toLowerCase();
      return (
        r.id.toLowerCase().includes(q) ||
        r.projectId.toLowerCase().includes(q) ||
        projectName.includes(q) ||
        r.title.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.owner.toLowerCase().includes(q) ||
        r.linkedControl.toLowerCase().includes(q)
      );
    });
  }, [
    risks,
    query,
    projectFilter,
    categoryFilter,
    ownerFilter,
    severityFilter,
    statusFilter,
    projectNameById,
    riskScaleConfig,
    scaleByProjectId,
  ]);

  // Pre-aggregate 5×5 matrix cell counts and resolved severity breakdowns via Map
  const cellMetaMap = useMemo(() => {
    const map = new Map<string, RiskMatrixCellSummary>();
    filteredRisks.forEach((r) => {
      const key = `${r.likelihood}-${r.impact}`;
      const rScale = scaleByProjectId.get(r.projectId)?.config ?? riskScaleConfig;
      const severity = getRiskSeverityFromScore(
        calculateRiskScore(r.likelihood, r.impact),
        rScale,
      );
      const summary = map.get(key) ?? createEmptyCellSummary();
      addSeverityToCellSummary(summary, severity);
      map.set(key, summary);
    });
    return map;
  }, [filteredRisks, riskScaleConfig, scaleByProjectId]);

  // Table rows honor the optional selected matrix cell and sort by inherent score ↓ then due date ↑
  const tableRisks = useMemo(() => {
    const base = selectedCell
      ? filteredRisks.filter(
          (r) =>
            r.likelihood === selectedCell.l && r.impact === selectedCell.i,
        )
      : filteredRisks;

    return [...base].sort((a, b) => {
      const scoreDiff =
        calculateRiskScore(b.likelihood, b.impact) -
        calculateRiskScore(a.likelihood, a.impact);
      if (scoreDiff !== 0) return scoreDiff;
      return a.dueDate.localeCompare(b.dueDate);
    });
  }, [filteredRisks, selectedCell]);

  // Dynamic KPIs & distribution bars reflect the active assessment dataset (filtered + selected cell)
  const kpiStats = useMemo(() => {
    const source = tableRisks;
    let high = 0;
    let medium = 0;
    let low = 0;
    let scoreSum = 0;

    source.forEach((r) => {
      const score = calculateRiskScore(r.likelihood, r.impact);
      scoreSum += score;
      const rScale = scaleByProjectId.get(r.projectId)?.config ?? riskScaleConfig;
      const sev = getRiskSeverityFromScore(score, rScale);
      if (sev === 'High') high += 1;
      else if (sev === 'Medium') medium += 1;
      else low += 1;
    });

    const avgScore = source.length > 0 ? scoreSum / source.length : 0;
    return {
      total: source.length,
      high,
      medium,
      low,
      avgScore: avgScore.toFixed(1),
    };
  }, [tableRisks, riskScaleConfig, scaleByProjectId]);

  const matrixPosture = useMemo(() => {
    const severity = { High: 0, Medium: 0, Low: 0 };
    const treatment: Record<TreatmentStatus, number> = {
      'In Progress': 0,
      Scheduled: 0,
      'Not Started': 0,
      Completed: 0,
    };

    filteredRisks.forEach((r) => {
      const rScale = scaleByProjectId.get(r.projectId)?.config ?? riskScaleConfig;
      const sev = getRiskSeverityFromScore(
        calculateRiskScore(r.likelihood, r.impact),
        rScale,
      );
      severity[sev] += 1;
      treatment[r.treatment] += 1;
    });

    return { severity, treatment, total: filteredRisks.length };
  }, [filteredRisks, riskScaleConfig, scaleByProjectId]);

  const totalPages = Math.max(1, Math.ceil(tableRisks.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  useEffect(() => {
    setCurrentPage(1);
  }, [
    query,
    projectFilter,
    categoryFilter,
    ownerFilter,
    severityFilter,
    statusFilter,
    selectedCell,
    pageSize,
  ]);

  const paginatedRisks = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return tableRisks.slice(start, start + pageSize);
  }, [tableRisks, safePage, pageSize]);

  const rangeStart = tableRisks.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const rangeEnd = Math.min(safePage * pageSize, tableRisks.length);
  const pageNumbers = useMemo(
    () => Array.from({ length: totalPages }, (_, idx) => idx + 1),
    [totalPages],
  );

  const handleRowKeyDown = (
    event: React.KeyboardEvent<HTMLTableRowElement>,
    riskId: string,
  ) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      setSelectedRiskId(riskId);
    }
  };

  const isReadOnlyMode = readOnly || !canEditRiskTreatment;

  return (
    <div className="space-y-4">
      {/* 1. 3-Card Analytical KPI Strip (Matrix below breaks down High/Med/Low visually) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <CompactStatCard
          label="Risks in View"
          value={kpiStats.total}
          sublabel={
            hasActiveFilters
              ? `Filtered of ${risks.length} in scope`
              : scopeLabel ?? 'Visible scope'
          }
        />
        <CompactStatCard
          label="High Severity"
          value={kpiStats.high}
          sublabel={`${kpiStats.medium} medium · ${kpiStats.low} low`}
        />
        <CompactStatCard
          label="Avg. Inherent Score"
          value={`${kpiStats.avgScore} / 25`}
          sublabel="Mean L × I across shown"
          accent="green"
        />
      </div>

      {/* 2. Compact Assessment Filter Toolbar */}
      <div className="space-y-2">
        <CompactFilterToolbar
          searchValue={query}
          onSearchChange={setQuery}
          searchPlaceholder="Search ID, title, project, or owner..."
          searchAriaLabel="Search assessed risks"
          primaryFilters={
            <>
              <ToolbarSelect
                inline
                ariaLabel="Filter by severity band"
                value={severityFilter}
                onChange={(v) => setSeverityFilter(v as 'All' | RiskSeverity)}
                options={[
                  { value: 'All', label: 'All Severities' },
                  { value: 'High', label: `High (${highRangeLabel})` },
                  { value: 'Medium', label: `Medium (${mediumRangeLabel})` },
                  { value: 'Low', label: `Low (${lowRangeLabel})` },
                ]}
              />
              {projects.length > 0 && (
                <ToolbarSelect
                  inline
                  ariaLabel="Filter by project"
                  value={projectFilter}
                  onChange={setProjectFilter}
                  className="max-w-[190px]"
                  options={[
                    { value: 'All', label: 'All Projects' },
                    ...projects.map((p) => ({
                      value: p.id,
                      label: `${p.id} · ${p.name}`,
                    })),
                  ]}
                />
              )}
            </>
          }
          mobilePrimaryFilters={
            <>
              <ToolbarSelect
                id="ra-mobile-severity"
                label="Severity Band"
                value={severityFilter}
                onChange={(v) => setSeverityFilter(v as 'All' | RiskSeverity)}
                options={[
                  { value: 'All', label: 'All Severities' },
                  { value: 'High', label: `High (${highRangeLabel})` },
                  { value: 'Medium', label: `Medium (${mediumRangeLabel})` },
                  { value: 'Low', label: `Low (${lowRangeLabel})` },
                ]}
              />
              {projects.length > 0 && (
                <ToolbarSelect
                  id="ra-mobile-project"
                  label="Project"
                  value={projectFilter}
                  onChange={setProjectFilter}
                  options={[
                    { value: 'All', label: 'All Projects' },
                    ...projects.map((p) => ({
                      value: p.id,
                      label: `${p.id} · ${p.name}`,
                    })),
                  ]}
                />
              )}
            </>
          }
          secondaryFilters={
            <>
              <ToolbarSelect
                id="ra-filter-category"
                label="Category"
                value={categoryFilter}
                onChange={setCategoryFilter}
                options={[
                  { value: 'All', label: 'All Categories' },
                  ...categoryOptions.map((cat) => ({ value: cat, label: cat })),
                ]}
              />
              <ToolbarSelect
                id="ra-filter-owner"
                label="Owner"
                value={ownerFilter}
                onChange={setOwnerFilter}
                options={[
                  { value: 'All', label: 'All Owners' },
                  ...ownerOptions.map((owner) => ({
                    value: owner,
                    label: owner,
                  })),
                ]}
              />
              <ToolbarSelect
                id="ra-filter-status"
                label="Treatment Status"
                value={statusFilter}
                onChange={(v) => setStatusFilter(v as 'All' | TreatmentStatus)}
                options={[
                  { value: 'All', label: 'All Statuses' },
                  { value: 'In Progress', label: 'In Progress' },
                  { value: 'Scheduled', label: 'Scheduled' },
                  { value: 'Not Started', label: 'Not Started' },
                  { value: 'Completed', label: 'Completed' },
                ]}
              />
            </>
          }
          activeSecondaryChips={activeSecondaryChips}
          mobileActiveFilterCount={mobileActiveFilterCount}
          hasActiveFilters={hasActiveFilters}
          onClearSecondary={clearSecondaryFilters}
          onResetAll={resetAllFilters}
        />

        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[12px] text-[#6C7B74]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-[#141F1A] tabular-nums">
              {tableRisks.length} of {risks.length} risks shown
            </span>
            {scopeLabel && (
              <>
                <span className="text-[#D2DAD5]" aria-hidden="true">
                  ·
                </span>
                <span>{scopeLabel}</span>
              </>
            )}
            {selectedCell && (
              <button
                type="button"
                onClick={() => setSelectedCell(null)}
                className="inline-flex items-center gap-1 rounded-md border border-[#CBE3D5] bg-[#ECF7F1] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0C6842] transition-colors hover:bg-[#DCF2E5] focus-visible:outline-2 focus-visible:outline-[#118253]"
              >
                <span>
                  Cell L{selectedCell.l} × I{selectedCell.i} ({calculateRiskScore(selectedCell.l, selectedCell.i)}/25)
                </span>
                <X className="h-3 w-3" strokeWidth={2.4} aria-hidden="true" />
                <span className="sr-only">Clear selected matrix cell</span>
              </button>
            )}
          </div>
          {isReadOnlyMode && <StatusBadge label="Read-only" tone="neutral" />}
        </div>
      </div>

      {/* 3. Risk Assessment Matrix + Compact Posture Snapshot */}
      <div className="grid grid-cols-1 gap-3.5 xl:grid-cols-12">
        <section className="min-w-0 rounded-2xl border border-[#E5EAE7] bg-white p-4 shadow-[var(--shadow-panel)] sm:p-5 xl:col-span-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-[#141F1A]">
                  5×5 Likelihood &amp; Impact Matrix
                </h2>
                <span className="rounded-md border border-[#DCE3DF] bg-[#F4F6F5] px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.04em] text-[#4C5B54]">
                  Inherent Risk Assessment Only
                </span>
                {activeMatrixResolved.source === 'project-type' && (
                  <span
                    title={`Active project uses custom risk scale override from ${activeMatrixResolved.projectTypeName} (Medium ≥ ${activeMatrixScale.mediumThreshold}, High ≥ ${activeMatrixScale.highThreshold})`}
                    className="rounded-md border border-[#D4DCF5] bg-[#EEF2FF] px-2 py-0.5 text-[10.5px] font-semibold text-[#374EA2]"
                  >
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
              <p className="mt-1 text-[12px] text-[#6C7B74]">
                {hasMixedScales
                  ? 'Occupied cells reflect each risk’s highest resolved severity across project scales. Select a project for exact single-scale thresholds. Residual risk is not currently modelled.'
                  : 'Scores reflect inherent risk (Likelihood × Impact) prior to control mitigation. Residual risk is not currently modelled in this prototype.'}
              </p>
            </div>

            {selectedCell && (
              <button
                type="button"
                onClick={() => setSelectedCell(null)}
                className="shrink-0 rounded-lg px-2 py-1 text-[12px] font-semibold text-[#118253] transition-colors hover:bg-[#ECF7F1] focus-visible:outline-2 focus-visible:outline-[#118253]"
              >
                Clear cell
              </button>
            )}
          </div>

          {/* Severity Legend */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#F0F4F2] pt-3 text-[11.5px] text-[#52615A]">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-[3px] border border-[#F2B8B3] bg-[#FEECEB]"
                  aria-hidden="true"
                />
                <span>High ({highRangeLabel})</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-[3px] border border-[#F2CF8C] bg-[#FEF3DD]"
                  aria-hidden="true"
                />
                <span>Medium ({mediumRangeLabel})</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-[3px] border border-[#AEE2C2] bg-[#E5F7EC]"
                  aria-hidden="true"
                />
                <span>Low ({lowRangeLabel})</span>
              </span>
            </div>
            <span className="text-[11px] text-[#6C7B74]">
              Click or press Enter on a cell to filter risks below
            </span>
          </div>

          {/* Responsive 5×5 Matrix (fits comfortably from 375px mobile up to desktop) */}
          <div className="mt-3.5 flex gap-1.5 sm:gap-2.5">
            {/* Y-axis label */}
            <div className="flex w-4 shrink-0 items-center justify-center sm:w-5">
              <span className="-rotate-90 whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.06em] text-[#52615A]">
                Likelihood
              </span>
            </div>

            <div className="min-w-0 flex-1">
              <div
                role="grid"
                aria-label="5 by 5 inherent risk assessment matrix"
                className="space-y-1.5 sm:space-y-2"
              >
                {[5, 4, 3, 2, 1].map((likelihood) => (
                  <div
                    key={likelihood}
                    role="row"
                    className="grid grid-cols-[26px_repeat(5,minmax(0,1fr))] gap-1 sm:grid-cols-[88px_repeat(5,minmax(0,1fr))] sm:gap-2"
                  >
                    <div
                      role="rowheader"
                      className="flex flex-col items-end justify-center pr-1 text-right"
                    >
                      <span className="font-mono text-[11.5px] font-semibold leading-none text-[#2A3831] tabular-nums">
                        L{likelihood}
                      </span>
                      <span className="mt-0.5 hidden truncate text-[10.5px] text-[#6C7B74] sm:block">
                        {likelihoodShort(likelihood)}
                      </span>
                    </div>

                    {[1, 2, 3, 4, 5].map((impact) => {
                      const score = calculateRiskScore(likelihood, impact);
                      const baseSeverity = getRiskSeverityFromScore(score, activeMatrixScale);
                      const summary = cellMetaMap.get(`${likelihood}-${impact}`);
                      const count = summary?.total ?? 0;
                      const displaySeverity =
                        hasMixedScales && summary?.highestSeverity
                          ? summary.highestSeverity
                          : baseSeverity;
                      const hasScaleDiff =
                        hasMixedScales &&
                        summary !== undefined &&
                        summary.highestSeverity !== baseSeverity;
                      const isSelected =
                        selectedCell?.l === likelihood && selectedCell?.i === impact;
                      const cellTooltip =
                        hasMixedScales && summary
                          ? `Likelihood L${likelihood} (${likelihoodShort(likelihood)}) × Impact I${impact} (${impactShort(impact)}) = Inherent Score ${score}/25 · ${count} ${count === 1 ? 'risk' : 'risks'} (${formatCellBreakdownTitle(summary)}${hasScaleDiff ? '; includes project-type scale override' : ''})`
                          : `Likelihood L${likelihood} (${likelihoodShort(likelihood)}) × Impact I${impact} (${impactShort(impact)}) = Inherent Score ${score}/25 (${baseSeverity}) · ${count} ${count === 1 ? 'risk' : 'risks'}`;

                      return (
                        <button
                          key={`${likelihood}-${impact}`}
                          type="button"
                          role="gridcell"
                          aria-pressed={isSelected}
                          aria-label={cellTooltip}
                          title={cellTooltip}
                          onClick={() =>
                            setSelectedCell(
                              isSelected ? null : { l: likelihood, i: impact },
                            )
                          }
                          className={`group flex h-12 min-w-0 flex-col items-center justify-center rounded-xl border transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#118253] sm:h-14 ${
                            count > 0
                              ? `${ACTIVE_CELL_STYLE[displaySeverity]} shadow-[0_1px_2px_rgba(20,31,26,0.05)] hover:brightness-[0.97]`
                              : `${EMPTY_CELL_STYLE[displaySeverity]} opacity-75 hover:opacity-100`
                          } ${
                            summary?.isMixed && !isSelected
                              ? 'ring-1 ring-[#374EA2]/35'
                              : ''
                          } ${
                            isSelected
                              ? 'ring-2 ring-[#118253] ring-offset-1 opacity-100'
                              : ''
                          }`}
                        >
                          <span
                            className={`font-mono leading-none tabular-nums ${
                              count > 0
                                ? 'text-[15px] font-bold sm:text-[17px]'
                                : 'text-[12px] font-medium opacity-70 sm:text-[13px]'
                            }`}
                          >
                            {count}
                          </span>
                          <span className="mt-0.5 font-mono text-[9.5px] leading-none opacity-80 tabular-nums sm:mt-1 sm:text-[10.5px]">
                            {summary?.isMixed ? (
                              formatCellBreakdownLabel(summary)
                            ) : (
                              <>
                                <span className="hidden sm:inline">S</span>
                                {score}
                              </>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ))}

                {/* X-axis tick labels */}
                <div className="grid grid-cols-[26px_repeat(5,minmax(0,1fr))] gap-1 pt-0.5 sm:grid-cols-[88px_repeat(5,minmax(0,1fr))] sm:gap-2">
                  <span />
                  {[1, 2, 3, 4, 5].map((impact) => (
                    <div key={impact} className="min-w-0 text-center">
                      <span className="block font-mono text-[11.5px] font-semibold leading-none text-[#2A3831] tabular-nums">
                        I{impact}
                      </span>
                      <span className="mt-0.5 hidden truncate text-[10.5px] text-[#6C7B74] sm:block">
                        {impactShort(impact)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <p className="mt-2 pl-[26px] text-center text-[11px] font-semibold uppercase tracking-[0.06em] text-[#52615A] sm:pl-[88px]">
                Impact
              </p>
            </div>
          </div>
        </section>

        {/* Compact Inherent Posture Snapshot */}
        <section className="flex min-w-0 flex-col justify-between gap-4 rounded-2xl border border-[#E5EAE7] bg-white p-4 shadow-[var(--shadow-panel)] sm:p-5 xl:col-span-4">
          <div>
            <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-[#141F1A]">
              Inherent Risk Posture
            </h2>
            <p className="mt-0.5 text-[12px] text-[#6C7B74]">
              Breakdown of {matrixPosture.total} matching{' '}
              {matrixPosture.total === 1 ? 'risk' : 'risks'} across active filters.
            </p>

            <div className="mt-4 space-y-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#5E6E66]">
                Severity Bands (Click to Filter)
              </p>
              {(
                [
                  {
                    band: 'High' as const,
                    range: highRangeLabel,
                    count: matrixPosture.severity.High,
                    barColor: 'bg-[#D9534F]',
                  },
                  {
                    band: 'Medium' as const,
                    range: mediumRangeLabel,
                    count: matrixPosture.severity.Medium,
                    barColor: 'bg-[#D99B26]',
                  },
                  {
                    band: 'Low' as const,
                    range: lowRangeLabel,
                    count: matrixPosture.severity.Low,
                    barColor: 'bg-[#22A861]',
                  },
                ]
              ).map((item) => {
                const pct =
                  matrixPosture.total > 0
                    ? (item.count / matrixPosture.total) * 100
                    : 0;
                const isActive = severityFilter === item.band;
                return (
                  <button
                    key={item.band}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => {
                      setSelectedCell(null);
                      setSeverityFilter(isActive ? 'All' : item.band);
                    }}
                    className={`block w-full rounded-xl border p-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#118253] ${
                      isActive
                        ? 'border-[#118253] bg-[#ECF7F1]'
                        : 'border-[#ECEFED] bg-[#FAFBFB] hover:border-[#CBE3D5]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[12.5px]">
                      <span className="font-semibold text-[#141F1A]">
                        {item.band}{' '}
                        <span className="font-mono text-[11px] font-normal text-[#6C7B74]">
                          ({item.range})
                        </span>
                      </span>
                      <span className="font-mono text-[12px] font-semibold text-[#141F1A] tabular-nums">
                        {item.count} ({Math.round(pct)}%)
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E8EEEC]">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${item.barColor}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t border-[#F0F4F2] pt-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#5E6E66]">
              Treatment Status
            </p>
            <div className="mt-2.5 flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-[#EDF2EF]">
              {(
                [
                  { status: 'In Progress' as const, color: '#4E5F9E' },
                  { status: 'Completed' as const, color: '#1CA063' },
                  { status: 'Scheduled' as const, color: '#4A89DC' },
                  { status: 'Not Started' as const, color: '#BFCAC4' },
                ]
              ).map((seg) => {
                const count = matrixPosture.treatment[seg.status];
                if (count === 0 || matrixPosture.total === 0) return null;
                return (
                  <div
                    key={seg.status}
                    style={{
                      width: `${(count / matrixPosture.total) * 100}%`,
                      backgroundColor: seg.color,
                    }}
                    title={`${seg.status}: ${count}`}
                    className="h-full transition-all duration-300"
                  />
                );
              })}
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11.5px] text-[#52615A]">
              {(
                [
                  { status: 'In Progress' as const, dot: '#4E5F9E' },
                  { status: 'Completed' as const, dot: '#1CA063' },
                  { status: 'Scheduled' as const, dot: '#4A89DC' },
                  { status: 'Not Started' as const, dot: '#BFCAC4' },
                ]
              ).map((seg) => (
                <div
                  key={seg.status}
                  className="flex items-center justify-between gap-1.5"
                >
                  <span className="inline-flex min-w-0 items-center gap-1.5">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: seg.dot }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{seg.status}</span>
                  </span>
                  <span className="font-mono font-semibold text-[#141F1A] tabular-nums">
                    {matrixPosture.treatment[seg.status]}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* 4. Full-Width Assessed Risks Table (No slice(0, 8) truncation!) */}
      <section className="overflow-hidden rounded-2xl border border-[#E5EAE7] bg-white shadow-[var(--shadow-panel)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECEFED] px-4 py-3 sm:px-5">
          <div className="flex flex-wrap items-baseline gap-2">
            <h2 className="text-[15.5px] font-semibold tracking-[-0.01em] text-[#141F1A]">
              {selectedCell
                ? `Assessed Risks at L${selectedCell.l} × I${selectedCell.i}`
                : 'Assessed Risks'}
            </h2>
            <span className="text-[12px] text-[#6C7B74]">
              Sorted by inherent score, then due date
            </span>
          </div>
          <p className="text-[12px] text-[#6C7B74] tabular-nums">
            {tableRisks.length === 0
              ? '0 entries'
              : `Showing ${rangeStart}–${rangeEnd} of ${tableRisks.length}`}
          </p>
        </div>

        {tableRisks.length === 0 ? (
          risks.length === 0 ? (
            <EmptyState
              icon={ShieldAlert}
              title="No risks in your current scope"
              description="There are currently no risk records assigned to your visible projects."
            />
          ) : selectedCell && filteredRisks.length > 0 ? (
            <EmptyState
              icon={ShieldAlert}
              title={`No risks scored at L${selectedCell.l} × I${selectedCell.i}`}
              description="No matching risks fall inside the selected matrix cell. Clear the cell selection to view all filtered risks."
              actionLabel="Clear Cell Selection"
              onAction={() => setSelectedCell(null)}
            />
          ) : (
            <EmptyState
              icon={ShieldAlert}
              title="No matching risks found"
              description="Adjust your search term or reset active filters to display risks in your scope."
              actionLabel="Reset Filters"
              onAction={resetAllFilters}
            />
          )
        ) : (
          <>
            {/* Tablet & Desktop Table — zero horizontal scroll at md, lg, and xl+ */}
            <div className="hidden overflow-x-auto subtle-scroll md:block">
              <table className="w-full table-fixed border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#ECEFED] bg-[#F7F9F8] text-[11px] font-semibold text-[#5C6B64]">
                    <th className="w-[12%] py-2.5 pl-3.5 pr-1.5 xl:w-[8.5%] xl:pl-4">
                      Risk ID
                    </th>
                    <th className="w-[26%] px-2 py-2.5 xl:w-[19.5%]">
                      Risk Name
                    </th>
                    <th className="w-[9%] px-1.5 py-2.5 xl:w-[7.5%]">
                      Project
                    </th>
                    <th className="hidden px-1 py-2.5 text-center xl:table-cell xl:w-[7%]">
                      Likelihood
                    </th>
                    <th className="hidden px-1 py-2.5 text-center xl:table-cell xl:w-[6%]">
                      Impact
                    </th>
                    <th className="w-[10%] px-1.5 py-2.5 text-center xl:w-[7.5%]">
                      <span className="leading-tight">
                        Inherent
                        <br className="hidden xl:inline" />
                        <span className="xl:hidden"> </span>
                        Score
                      </span>
                    </th>
                    <th className="w-[11%] px-1.5 py-2.5 xl:w-[8.5%]">
                      Severity
                    </th>
                    <th className="hidden px-2 py-2.5 xl:table-cell xl:w-[10.5%]">
                      Owner
                    </th>
                    <th className="w-[15%] px-1.5 py-2.5 xl:w-[11.5%]">
                      Treatment
                    </th>
                    <th className="w-[17%] py-2.5 pl-1.5 pr-3.5 text-right xl:w-[13.5%] xl:pr-4">
                      Due Date
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F0] text-[12px]">
                  {paginatedRisks.map((risk) => {
                    const score = calculateRiskScore(risk.likelihood, risk.impact);
                    const resolvedScale = getScaleForRisk(risk.projectId);
                    const severity = getRiskSeverityFromScore(score, resolvedScale.config);
                    const overdue = isRiskOverdue(risk);
                    const projectName =
                      projectNameById.get(risk.projectId) ?? risk.projectId;

                    return (
                      <tr
                        key={risk.id}
                        tabIndex={0}
                        role="button"
                        aria-label={`View assessment details for ${risk.id}: ${risk.title}`}
                        onClick={() => setSelectedRiskId(risk.id)}
                        onKeyDown={(e) => handleRowKeyDown(e, risk.id)}
                        className="cursor-pointer align-middle transition-colors hover:bg-[#F6FAF8] focus-visible:bg-[#ECF7F1] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#118253]"
                      >
                        <td className="py-2.5 pl-3.5 pr-1.5 xl:pl-4">
                          <span className="block truncate font-mono text-[11.5px] font-semibold text-[#118253] tabular-nums">
                            {risk.id}
                          </span>
                        </td>

                        <td className="min-w-0 px-2 py-2.5">
                          <p
                            title={risk.title}
                            className="truncate font-medium text-[#141F1A]"
                          >
                            {risk.title}
                          </p>
                          <p
                            title={`${risk.category} · ${risk.owner}`}
                            className="mt-0.5 truncate text-[11px] text-[#6C7B74] xl:hidden"
                          >
                            {risk.category} · {risk.owner}
                          </p>
                        </td>

                        <td className="px-1.5 py-2.5">
                          <span
                            title={`${risk.projectId} · ${projectName}`}
                            className="block truncate font-mono text-[11.5px] text-[#52615A] tabular-nums"
                          >
                            {risk.projectId}
                          </span>
                        </td>

                        <td className="hidden px-1 py-2.5 text-center xl:table-cell">
                          <span
                            title={formatScaleOptionLabel(
                              risk.likelihood,
                              resolvedScale.config.likelihoodLabels,
                              LIKELIHOOD_LABELS,
                            )}
                            className="font-mono text-[11.5px] font-medium text-[#37463F] tabular-nums"
                          >
                            L{risk.likelihood}
                          </span>
                        </td>

                        <td className="hidden px-1 py-2.5 text-center xl:table-cell">
                          <span
                            title={formatScaleOptionLabel(
                              risk.impact,
                              resolvedScale.config.impactLabels,
                              IMPACT_LABELS,
                            )}
                            className="font-mono text-[11.5px] font-medium text-[#37463F] tabular-nums"
                          >
                            I{risk.impact}
                          </span>
                        </td>

                        <td className="px-1.5 py-2.5 text-center">
                          <span
                            title={`Inherent Risk: L${risk.likelihood} × I${risk.impact} = ${score}/25`}
                            className="font-mono text-[12px] font-semibold text-[#141F1A] tabular-nums"
                          >
                            {score}/25
                          </span>
                          <span className="block font-mono text-[10.5px] text-[#6C7B74] tabular-nums xl:hidden">
                            L{risk.likelihood}×I{risk.impact}
                          </span>
                        </td>

                        <td className="px-1.5 py-2.5">
                          <StatusBadge
                            label={severity}
                            tone={SEVERITY_TONE[severity]}
                            className="px-2 py-0 text-[11px] leading-[18px]"
                          />
                        </td>

                        <td className="hidden px-2 py-2.5 xl:table-cell">
                          <p
                            title={risk.owner}
                            className="truncate text-[#37463F]"
                          >
                            {risk.owner}
                          </p>
                        </td>

                        <td className="px-1.5 py-2.5">
                          <StatusBadge
                            label={risk.treatment}
                            tone={TREATMENT_TONE[risk.treatment]}
                            className="px-2 py-0 text-[11px] leading-[18px]"
                          />
                        </td>

                        <td className="py-2.5 pl-1.5 pr-3.5 text-right xl:pr-4">
                          <span
                            title={formatShortDate(risk.dueDate)}
                            className={`block whitespace-nowrap font-mono text-[11px] tabular-nums ${
                              overdue
                                ? 'font-semibold text-[#B42318]'
                                : 'text-[#52615A]'
                            }`}
                          >
                            {formatShortDate(risk.dueDate)}
                          </span>
                          {overdue && (
                            <span className="mt-0.5 block text-[10px] font-semibold text-[#B42318]">
                              Overdue
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Compact Card Layout */}
            <div className="divide-y divide-[#EEF2F0] md:hidden">
              {paginatedRisks.map((risk) => {
                const score = calculateRiskScore(risk.likelihood, risk.impact);
                const resolvedScale = getScaleForRisk(risk.projectId);
                const severity = getRiskSeverityFromScore(score, resolvedScale.config);
                const overdue = isRiskOverdue(risk);
                const projectName =
                  projectNameById.get(risk.projectId) ?? risk.projectId;

                return (
                  <button
                    key={risk.id}
                    type="button"
                    onClick={() => setSelectedRiskId(risk.id)}
                    className="block w-full px-4 py-3.5 text-left transition-colors hover:bg-[#F6FAF8] focus-visible:bg-[#ECF7F1] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#118253]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5 font-mono text-[11.5px] tabular-nums">
                        <span className="font-semibold text-[#118253]">
                          {risk.id}
                        </span>
                        <span className="text-[#C5D0CA]" aria-hidden="true">
                          ·
                        </span>
                        <span title={projectName} className="truncate text-[#6C7B74]">
                          {risk.projectId}
                        </span>
                      </div>
                      <StatusBadge
                        label={severity}
                        tone={SEVERITY_TONE[severity]}
                        className="px-2 py-0 text-[11px] leading-[18px]"
                      />
                    </div>

                    <p className="mt-1.5 line-clamp-2 text-[13.5px] font-medium leading-snug text-[#141F1A]">
                      {risk.title}
                    </p>

                    <p className="mt-1 truncate text-[11.5px] text-[#6C7B74]">
                      {risk.owner} ·{' '}
                      <span className="font-mono">
                        L{risk.likelihood} × I{risk.impact} = {score}/25
                      </span>
                    </p>

                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                      <StatusBadge
                        label={risk.treatment}
                        tone={TREATMENT_TONE[risk.treatment]}
                        className="px-2 py-0 text-[11px] leading-[18px]"
                      />
                      <span
                        className={`font-mono text-[11px] tabular-nums ${
                          overdue ? 'font-semibold text-[#B42318]' : 'text-[#52615A]'
                        }`}
                      >
                        {formatShortDate(risk.dueDate)}
                        {overdue ? ' (Overdue)' : ''}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Client-Side Pagination Footer */}
            <nav
              aria-label="Assessed risks pagination"
              className="flex flex-wrap items-center justify-between gap-3 border-t border-[#ECEFED] bg-[#FAFBFB] px-4 py-3 sm:px-5"
            >
              <div className="flex items-center gap-2 text-[12px] text-[#5C6B64]">
                <label htmlFor="assessment-page-size" className="whitespace-nowrap">
                  Rows per page
                </label>
                <select
                  id="assessment-page-size"
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className="h-8 rounded-lg border border-[#DCE3DF] bg-white px-2 text-[12px] font-medium text-[#141F1A] focus:border-[#118253] focus:outline-none"
                >
                  {PAGE_SIZE_OPTIONS.map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>
                <span className="hidden text-[#C5D0CA] sm:inline" aria-hidden="true">
                  |
                </span>
                <span className="hidden tabular-nums sm:inline">
                  Page {safePage} of {totalPages}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={safePage <= 1}
                  aria-label="Previous page"
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#DCE3DF] bg-white px-2.5 text-[12px] font-medium text-[#2A3831] transition-colors hover:bg-[#F3F6F4] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <ChevronLeft className="h-3.5 w-3.5" strokeWidth={2.2} />
                  <span className="hidden sm:inline">Previous</span>
                </button>

                {pageNumbers.map((page) => (
                  <button
                    key={page}
                    type="button"
                    onClick={() => setCurrentPage(page)}
                    aria-label={`Page ${page}`}
                    aria-current={page === safePage ? 'page' : undefined}
                    className={`flex h-8 min-w-8 items-center justify-center rounded-lg border px-2 font-mono text-[12px] font-semibold tabular-nums transition-colors ${
                      page === safePage
                        ? 'border-[#118253] bg-[#118253] text-white'
                        : 'border-[#DCE3DF] bg-white text-[#2A3831] hover:bg-[#F3F6F4]'
                    }`}
                  >
                    {page}
                  </button>
                ))}

                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={safePage >= totalPages}
                  aria-label="Next page"
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#DCE3DF] bg-white px-2.5 text-[12px] font-medium text-[#2A3831] transition-colors hover:bg-[#F3F6F4] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <span className="hidden sm:inline">Next</span>
                  <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.2} />
                </button>
              </div>
            </nav>
          </>
        )}
      </section>

      {/* Risk Detail Centered Modal */}
      {selectedRisk && (() => {
        const inherentScore = calculateRiskScore(
          selectedRisk.likelihood,
          selectedRisk.impact,
        );
        const resolvedScale = getScaleForRisk(selectedRisk.projectId);
        const inherentSeverity = getRiskSeverityFromScore(inherentScore, resolvedScale.config);
        const overdue = isRiskOverdue(selectedRisk);
        const projectName =
          projectNameById.get(selectedRisk.projectId) ?? selectedRisk.projectId;

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="assessment-risk-detail-title"
          >
            <button
              type="button"
              className="animate-backdrop-enter fixed inset-0 bg-[#141F1A]/35 backdrop-blur-[1px]"
              onClick={() => setSelectedRiskId(null)}
              aria-label="Close risk details backdrop"
            />
            <div className="animate-modal-enter relative z-10 flex max-h-[90dvh] w-full max-w-[560px] flex-col overflow-hidden rounded-2xl border border-[#E5EAE7] bg-white shadow-xl">
              <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#E5EAE7] px-5 py-4 sm:px-6">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[12px] font-semibold text-[#118253] tabular-nums">
                      {selectedRisk.id}
                    </span>
                    <span className="rounded-md bg-[#F3F6F4] px-2 py-0.5 font-mono text-[11px] font-medium text-[#52615A] tabular-nums">
                      {selectedRisk.projectId}
                    </span>
                    {overdue && <StatusBadge label="Overdue" tone="danger" />}
                  </div>
                  <h2
                    id="assessment-risk-detail-title"
                    className="mt-1.5 text-[17px] font-semibold leading-snug text-[#141F1A]"
                  >
                    {selectedRisk.title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedRiskId(null)}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#52615A] transition-colors hover:bg-[#F3F6F4] hover:text-[#141F1A] focus-visible:outline-2 focus-visible:outline-[#118253]"
                  aria-label="Close modal"
                >
                  <X className="h-5 w-5" strokeWidth={1.85} />
                </button>
              </div>

              <div className="subtle-scroll flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
                {/* Inherent Risk Rating */}
                <section className="rounded-xl border border-[#ECEFED] bg-[#FAFBFB] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#52615A]">
                          Inherent Risk Rating
                        </h3>
                        {resolvedScale.source === 'project-type' && (
                          <span
                            title={`Uses custom risk scale override from ${resolvedScale.projectTypeName} (Medium ≥ ${resolvedScale.config.mediumThreshold}, High ≥ ${resolvedScale.config.highThreshold})`}
                            className="rounded-md border border-[#D4DCF5] bg-[#EEF2FF] px-1.5 py-0.5 text-[10px] font-semibold text-[#374EA2]"
                          >
                            {resolvedScale.projectTypeName} scale ({resolvedScale.config.mediumThreshold}/{resolvedScale.config.highThreshold})
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#6C7B74]">
                        Inherent Risk Assessment Only — residual risk not modelled.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge
                        label={inherentSeverity}
                        tone={SEVERITY_TONE[inherentSeverity]}
                      />
                      <span className="font-mono text-[12.5px] font-semibold text-[#141F1A] tabular-nums">
                        {inherentScore}/25
                      </span>
                    </div>
                  </div>
                  <dl className="mt-3 grid grid-cols-3 gap-3 text-[12.5px]">
                    <div>
                      <dt className="text-[#6C7B74]">Likelihood</dt>
                      <dd className="mt-0.5 font-medium text-[#141F1A]">
                        L{selectedRisk.likelihood} / 5
                      </dd>
                      <dd className="text-[11px] text-[#6C7B74]">
                        {getShortScaleLabel(
                          selectedRisk.likelihood,
                          resolvedScale.config.likelihoodLabels,
                          LIKELIHOOD_LABELS,
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#6C7B74]">Impact</dt>
                      <dd className="mt-0.5 font-medium text-[#141F1A]">
                        I{selectedRisk.impact} / 5
                      </dd>
                      <dd className="text-[11px] text-[#6C7B74]">
                        {getShortScaleLabel(
                          selectedRisk.impact,
                          resolvedScale.config.impactLabels,
                          IMPACT_LABELS,
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#6C7B74]">L × I Score</dt>
                      <dd className="mt-0.5 font-mono font-semibold text-[#141F1A] tabular-nums">
                        {selectedRisk.likelihood} × {selectedRisk.impact} = {inherentScore}
                      </dd>
                      <dd className="text-[11px] text-[#6C7B74]">
                        Out of 25
                      </dd>
                    </div>
                  </dl>
                </section>

                {/* Core Metadata */}
                <dl className="grid grid-cols-2 gap-4 text-[13px]">
                  <div className="col-span-2">
                    <dt className="text-[#6C7B74]">Project</dt>
                    <dd className="mt-0.5 font-medium text-[#141F1A]">
                      <span className="font-mono text-[#118253]">
                        {selectedRisk.projectId}
                      </span>
                      <span className="mx-1.5 text-[#C5D0CA]" aria-hidden="true">
                        ·
                      </span>
                      {projectName}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#6C7B74]">Category</dt>
                    <dd className="mt-0.5 font-medium text-[#141F1A]">
                      {selectedRisk.category}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#6C7B74]">Owner</dt>
                    <dd className="mt-0.5 font-medium text-[#141F1A]">
                      {selectedRisk.owner}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#6C7B74]">Due Date</dt>
                    <dd
                      className={`mt-0.5 font-mono font-medium tabular-nums ${
                        overdue ? 'text-[#B42318]' : 'text-[#141F1A]'
                      }`}
                    >
                      {formatShortDate(selectedRisk.dueDate)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#6C7B74]">Linked control</dt>
                    <dd className="mt-0.5 font-mono font-medium text-[#141F1A]">
                      {selectedRisk.linkedControl}
                    </dd>
                  </div>
                </dl>

                <div>
                  <h3 className="text-[13px] text-[#6C7B74]">Mitigation plan</h3>
                  <p className="mt-1.5 rounded-xl bg-[#F6F8F7] p-3.5 text-[13.5px] leading-relaxed text-[#2A3831]">
                    {selectedRisk.mitigation}
                  </p>
                </div>

                <div>
                  {canEditRiskTreatment ? (
                    <>
                      <label
                        htmlFor="assessment-drawer-treatment"
                        className="mb-1.5 block text-[13px] font-medium text-[#2A3831]"
                      >
                        Update treatment status
                      </label>
                      <select
                        id="assessment-drawer-treatment"
                        value={selectedRisk.treatment}
                        onChange={(e) =>
                          onUpdateTreatment(
                            selectedRisk.id,
                            e.target.value as TreatmentStatus,
                          )
                        }
                        className="h-10 w-full rounded-xl border border-[#DFE6E2] bg-white px-3 text-[13.5px] text-[#141F1A] focus:border-[#118253] focus:outline-none"
                      >
                        <option value="In Progress">In Progress</option>
                        <option value="Scheduled">Scheduled</option>
                        <option value="Not Started">Not Started</option>
                        <option value="Completed">Completed</option>
                      </select>
                    </>
                  ) : (
                    <>
                      <h3 className="mb-1.5 text-[13px] text-[#6C7B74]">
                        Treatment status
                      </h3>
                      <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E5EAE7] bg-[#F6F8F7] px-3.5 py-2.5">
                        <StatusBadge
                          label={selectedRisk.treatment}
                          tone={TREATMENT_TONE[selectedRisk.treatment]}
                        />
                        <span className="text-[12px] text-[#6C7B74]">
                          Read-only access
                        </span>
                      </div>
                    </>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[#E5EAE7] bg-[#FAFBFB] px-5 py-3.5 sm:px-6">
                {canEditRiskTreatment ? (
                  <>
                    <span className="text-[12px] text-[#65756E]">
                      Demo edit updates session state only.
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedRiskId(null)}
                      className="rounded-xl bg-[#118253] px-5 py-2 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#0C6842] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#118253]"
                    >
                      Done
                    </button>
                  </>
                ) : (
                  <>
                    <div className="inline-flex items-center gap-2 text-[12px] font-medium text-[#52615A]">
                      <Lock
                        className="h-3.5 w-3.5 text-[#788780]"
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                      <span>Read-only access in this role</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedRiskId(null)}
                      className="rounded-xl border border-[#DFE6E2] bg-white px-4 py-2 text-[13px] font-medium text-[#141F1A] transition-colors hover:bg-[#F3F6F4] focus-visible:outline-2 focus-visible:outline-[#118253]"
                    >
                      Close
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
