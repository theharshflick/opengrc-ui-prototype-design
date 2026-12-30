import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Download,
  Grid2x2,
  Link2,
  Lock,
  Plus,
  Search,
  Upload,
  X,
} from 'lucide-react';
import type {
  ControlEffectiveness,
  ControlItem,
  NavItemId,
  ProjectItem,
  ProjectTypeConfig,
  RiskItem,
  RiskScaleConfig,
  RiskSeverity,
} from '../types/grc';
import { parseControlFrameworks } from '../utils/control';
import {
  calculateRiskScore,
  getRiskSeverityFromScore,
  getShortScaleLabel,
  resolveRiskScaleForProject,
} from '../utils/risk';
import { RcmImportModal } from './RcmImportModal';
import {
  CompactFilterToolbar,
  ToolbarSelect,
} from './ui/CompactFilterToolbar';
import type { ActiveFilterChip } from './ui/CompactFilterToolbar';
import {
  EmptyState,
  StatusBadge,
  SummaryCard,
  TableLoadingSkeleton,
} from './ui/DesignSystem';
import type { BadgeTone } from './ui/DesignSystem';

export type RcmMappingMap = Record<string, string[]>;

export interface RcmExportContext {
  visibleRisksCount: number;
  visibleControlsCount: number;
  projectLabel: string;
  frameworkLabel: string;
  severityLabel: string;
  mappingLabel: string;
}

export interface RiskControlMatrixViewProps {
  risks: RiskItem[];
  controls: ControlItem[];
  projects: ProjectItem[];
  projectTypes?: ProjectTypeConfig[];
  projectNameById: Map<string, string>;
  riskScaleConfig: RiskScaleConfig;
  rcmMappings: RcmMappingMap;
  allowedViewIds: Set<NavItemId>;
  canEditMappings: boolean;
  canImport?: boolean;
  canExport: boolean;
  scopeLabel?: string;
  onToggleMapping: (riskId: string, controlId: string) => void;
  onApplyImport?: (
    mappingsToAdd: RcmMappingMap,
    meta: { scenarioLabel: string; rowCount: number; fileName?: string },
  ) => void;
  onDownloadTemplatePreview?: () => void;
  onSimulateExport: (context: RcmExportContext) => void;
  onNavigate: (view: NavItemId) => void;
}

const SEVERITY_TONE: Record<RiskSeverity, BadgeTone> = {
  High: 'danger',
  Medium: 'warning',
  Low: 'success',
};

const EFFECTIVENESS_DOT: Record<ControlEffectiveness, string> = {
  Effective: 'bg-[#118253]',
  'Partially Effective': 'bg-[#D99B26]',
  Ineffective: 'bg-[#D92D20]',
  'Pending Review': 'bg-[#6E7FB5]',
};

const EFFECTIVENESS_TONE: Record<ControlEffectiveness, BadgeTone> = {
  Effective: 'success',
  'Partially Effective': 'warning',
  Ineffective: 'danger',
  'Pending Review': 'indigo',
};

/**
 * Seeds the isolated local RCM mapping overlay from existing `RiskItem.linkedControl`
 * relationships without modifying shared risk or control records.
 */
export function buildInitialRcmMappings(
  risks: RiskItem[],
  controls: ControlItem[],
): RcmMappingMap {
  const controlIdByCode = new Map<string, string>();
  for (const control of controls) {
    controlIdByCode.set(control.code, control.id);
  }
  const mappings: RcmMappingMap = {};
  for (const risk of risks) {
    const matchedControlId = controlIdByCode.get(risk.linkedControl);
    mappings[risk.id] = matchedControlId ? [matchedControlId] : [];
  }
  return mappings;
}

/**
 * Resolves the visible control IDs linked to a given risk strictly within
 * the currently scoped controls list.
 */
export function getEffectiveLinkedControlIds(
  risk: RiskItem,
  scopedControls: ControlItem[],
  rcmMappings: RcmMappingMap,
): string[] {
  const scopedControlIdSet = new Set(scopedControls.map((c) => c.id));
  if (Object.prototype.hasOwnProperty.call(rcmMappings, risk.id)) {
    return (rcmMappings[risk.id] ?? []).filter((cid) =>
      scopedControlIdSet.has(cid),
    );
  }
  const fallback = scopedControls.find((c) => c.code === risk.linkedControl);
  return fallback ? [fallback.id] : [];
}

export interface RcmDerivedSummary {
  totalRisks: number;
  mappedRisks: number;
  unmappedRisks: number;
  controlsInScope: number;
  linkedControlIdsByRisk: Map<string, Set<string>>;
}

export function deriveRcmSummary(
  risks: RiskItem[],
  controls: ControlItem[],
  rcmMappings: RcmMappingMap,
): RcmDerivedSummary {
  const linkedControlIdsByRisk = new Map<string, Set<string>>();
  let mappedRisks = 0;

  for (const risk of risks) {
    const ids = getEffectiveLinkedControlIds(risk, controls, rcmMappings);
    linkedControlIdsByRisk.set(risk.id, new Set(ids));
    if (ids.length > 0) {
      mappedRisks += 1;
    }
  }

  return {
    totalRisks: risks.length,
    mappedRisks,
    unmappedRisks: risks.length - mappedRisks,
    controlsInScope: controls.length,
    linkedControlIdsByRisk,
  };
}

function includesNeedle(
  needle: string,
  values: (string | undefined)[],
): boolean {
  return values.some((value) => value?.toLowerCase().includes(needle));
}

export function RiskControlMatrixView({
  risks,
  controls,
  projects,
  projectTypes,
  projectNameById,
  riskScaleConfig,
  rcmMappings,
  allowedViewIds,
  canEditMappings,
  canImport = false,
  canExport,
  scopeLabel,
  onToggleMapping,
  onApplyImport,
  onDownloadTemplatePreview,
  onSimulateExport,
  onNavigate,
}: RiskControlMatrixViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [projectFilter, setProjectFilter] = useState('All');
  const [severityFilter, setSeverityFilter] = useState('All');
  const [frameworkFilter, setFrameworkFilter] = useState('All');
  const [mappingStatusFilter, setMappingStatusFilter] = useState('All');
  const [mobileAddControlByRisk, setMobileAddControlByRisk] = useState<
    Record<string, string>
  >({});
  const [isLoading, setIsLoading] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  const scaleByProjectId = useMemo(() => {
    const map = new Map<
      string,
      ReturnType<typeof resolveRiskScaleForProject>
    >();
    for (const project of projects) {
      map.set(
        project.id,
        resolveRiskScaleForProject(project, projectTypes, riskScaleConfig),
      );
    }
    return map;
  }, [projectTypes, projects, riskScaleConfig]);

  const getScaleForRisk = (projectId: string) =>
    scaleByProjectId.get(projectId) ?? {
      config: riskScaleConfig,
      source: 'global' as const,
    };

  const activeProjectOverride =
    projectFilter !== 'All' ? scaleByProjectId.get(projectFilter) : undefined;

  // Brief simulated loading state when role scope changes
  useEffect(() => {
    setIsLoading(true);
    const timer = window.setTimeout(() => setIsLoading(false), 140);
    return () => window.clearTimeout(timer);
  }, [risks.length, controls.length, canEditMappings]);

  // Reset filter selections that fall outside newly switched role scope
  useEffect(() => {
    if (
      projectFilter !== 'All' &&
      !projects.some((p) => p.id === projectFilter)
    ) {
      setProjectFilter('All');
    }
  }, [projectFilter, projects]);

  const frameworkOptions = useMemo(() => {
    const unique = new Set<string>();
    for (const control of controls) {
      for (const fw of parseControlFrameworks(control.frameworks)) {
        unique.add(fw);
      }
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [controls]);

  useEffect(() => {
    if (
      frameworkFilter !== 'All' &&
      !frameworkOptions.includes(frameworkFilter)
    ) {
      setFrameworkFilter('All');
    }
  }, [frameworkFilter, frameworkOptions]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  // Controls visible after Project & Framework filters (matrix columns)
  const visibleControls = useMemo(() => {
    return controls.filter((control) => {
      if (
        projectFilter !== 'All' &&
        !control.projectIds.includes(projectFilter)
      ) {
        return false;
      }
      if (frameworkFilter !== 'All') {
        const fws = parseControlFrameworks(control.frameworks);
        if (!fws.includes(frameworkFilter)) return false;
      }
      return true;
    });
  }, [controls, frameworkFilter, projectFilter]);

  const controlById = useMemo(() => {
    const map = new Map<string, ControlItem>();
    for (const control of controls) {
      map.set(control.id, control);
    }
    return map;
  }, [controls]);

  // Risks matching Project, Severity, Framework, and Search (before Mapping Status filter)
  const contextRisks = useMemo(() => {
    return risks
      .filter((risk) => {
        if (projectFilter !== 'All' && risk.projectId !== projectFilter) {
          return false;
        }
        const score = calculateRiskScore(risk.likelihood, risk.impact);
        const riskScale = scaleByProjectId.get(risk.projectId)?.config ?? riskScaleConfig;
        const derivedSeverity = getRiskSeverityFromScore(score, riskScale);
        if (severityFilter !== 'All' && derivedSeverity !== severityFilter) {
          return false;
        }
        if (frameworkFilter !== 'All') {
          const linkedIds = getEffectiveLinkedControlIds(
            risk,
            controls,
            rcmMappings,
          );
          const matchesFramework = linkedIds.some((cid) => {
            const control = controlById.get(cid);
            if (!control) return false;
            return parseControlFrameworks(control.frameworks).includes(
              frameworkFilter,
            );
          });
          if (!matchesFramework) return false;
        }
        if (!normalizedQuery) return true;
        const projectName = projectNameById.get(risk.projectId) ?? risk.projectId;
        const linkedControlLabels = getEffectiveLinkedControlIds(
          risk,
          controls,
          rcmMappings,
        )
          .map((cid) => {
            const c = controlById.get(cid);
            return c ? `${c.code} ${c.name}` : '';
          })
          .join(' ');
        return includesNeedle(normalizedQuery, [
          risk.id,
          risk.title,
          risk.category,
          risk.owner,
          risk.projectId,
          projectName,
          linkedControlLabels,
        ]);
      })
      .sort((a, b) => {
        const scoreDiff =
          calculateRiskScore(b.likelihood, b.impact) -
          calculateRiskScore(a.likelihood, a.impact);
        if (scoreDiff !== 0) return scoreDiff;
        return a.id.localeCompare(b.id);
      });
  }, [
    controlById,
    controls,
    frameworkFilter,
    normalizedQuery,
    projectFilter,
    projectNameById,
    rcmMappings,
    riskScaleConfig,
    risks,
    scaleByProjectId,
    severityFilter,
  ]);

  // Summary metrics always reflect visible role-scoped data (with Project/Severity/Framework/Search applied)
  const summary = useMemo(
    () => deriveRcmSummary(contextRisks, visibleControls, rcmMappings),
    [contextRisks, rcmMappings, visibleControls],
  );

  // Matrix rows after applying Mapping Status filter
  const visibleRisks = useMemo(() => {
    if (mappingStatusFilter === 'All') return contextRisks;
    return contextRisks.filter((risk) => {
      const linkedSet = summary.linkedControlIdsByRisk.get(risk.id);
      const isMapped = Boolean(linkedSet && linkedSet.size > 0);
      return mappingStatusFilter === 'Mapped' ? isMapped : !isMapped;
    });
  }, [contextRisks, mappingStatusFilter, summary.linkedControlIdsByRisk]);

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    projectFilter !== 'All' ||
    severityFilter !== 'All' ||
    frameworkFilter !== 'All' ||
    mappingStatusFilter !== 'All';

  const handleResetFilters = () => {
    setSearchQuery('');
    setProjectFilter('All');
    setSeverityFilter('All');
    setFrameworkFilter('All');
    setMappingStatusFilter('All');
  };

  const clearSecondaryFilters = () => {
    setFrameworkFilter('All');
    setMappingStatusFilter('All');
  };

  const projectOptions = useMemo(
    () => [
      { value: 'All', label: 'All Projects' },
      ...projects.map((p) => ({
        value: p.id,
        label: `${p.id} · ${p.name}`,
      })),
    ],
    [projects],
  );

  const severityOptions = useMemo(
    () => [
      { value: 'All', label: 'All Severities' },
      { value: 'High', label: 'High' },
      { value: 'Medium', label: 'Medium' },
      { value: 'Low', label: 'Low' },
    ],
    [],
  );

  const frameworkSelectOptions = useMemo(
    () => [
      { value: 'All', label: 'All Frameworks' },
      ...frameworkOptions.map((fw) => ({ value: fw, label: fw })),
    ],
    [frameworkOptions],
  );

  const mappingStatusOptions = useMemo(
    () => [
      { value: 'All', label: 'All Mapping Statuses' },
      { value: 'Mapped', label: 'Mapped' },
      { value: 'Unmapped', label: 'Unmapped' },
    ],
    [],
  );

  const activeSecondaryChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (frameworkFilter !== 'All') {
      chips.push({
        key: 'framework',
        label: `Framework: ${frameworkFilter}`,
        onClear: () => setFrameworkFilter('All'),
      });
    }
    if (mappingStatusFilter !== 'All') {
      chips.push({
        key: 'mapping',
        label: `Mapping: ${mappingStatusFilter}`,
        onClear: () => setMappingStatusFilter('All'),
      });
    }
    return chips;
  }, [frameworkFilter, mappingStatusFilter]);

  const mobileActiveFilterCount =
    (projectFilter !== 'All' ? 1 : 0) +
    (severityFilter !== 'All' ? 1 : 0) +
    activeSecondaryChips.length;

  const canNavigateRisks = allowedViewIds.has('risk-register');
  const canNavigateControls = allowedViewIds.has('controls');

  const handleMobileAddLink = (riskId: string) => {
    if (!canEditMappings) return;
    const controlId = mobileAddControlByRisk[riskId];
    if (!controlId) return;
    onToggleMapping(riskId, controlId);
    setMobileAddControlByRisk((prev) => ({ ...prev, [riskId]: '' }));
  };

  return (
    <div className="space-y-4">
      {/* Compact KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <SummaryCard
          period={scopeLabel ?? 'Visible role scope'}
          value={summary.totalRisks}
          label="Total Risks"
          tone="default"
          onClick={() => setMappingStatusFilter('All')}
        />
        <SummaryCard
          period="Linked to ≥ 1 control"
          value={summary.mappedRisks}
          label="Mapped Risks"
          tone="soft-green"
          onClick={() => setMappingStatusFilter('Mapped')}
        />
        <SummaryCard
          period="Coverage gap"
          value={summary.unmappedRisks}
          label="Unmapped Risks"
          tone="soft-indigo"
          onClick={() => setMappingStatusFilter('Unmapped')}
        />
        <SummaryCard
          period="Matrix columns"
          value={summary.controlsInScope}
          label="Controls in Scope"
          tone="default"
        />
      </div>

      {/* Compact RCM Filter Toolbar (matches Controls, Risks, Testing pages) */}
      <div className="relative z-10">
        <CompactFilterToolbar
          searchValue={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder="Search risks, controls, owners..."
          searchAriaLabel="Search risk control matrix"
          primaryFilters={
            <>
              {projects.length > 0 && (
                <ToolbarSelect
                  inline
                  ariaLabel="Filter by project"
                  value={projectFilter}
                  onChange={setProjectFilter}
                  className="max-w-[190px]"
                  options={projectOptions}
                />
              )}
              <ToolbarSelect
                inline
                ariaLabel="Filter by risk severity"
                value={severityFilter}
                onChange={setSeverityFilter}
                className="max-w-[155px]"
                options={severityOptions}
              />
            </>
          }
          mobilePrimaryFilters={
            <>
              {projects.length > 0 && (
                <ToolbarSelect
                  id="rcm-mobile-project"
                  label="Project"
                  value={projectFilter}
                  onChange={setProjectFilter}
                  options={projectOptions}
                />
              )}
              <ToolbarSelect
                id="rcm-mobile-severity"
                label="Risk Severity"
                value={severityFilter}
                onChange={setSeverityFilter}
                options={severityOptions}
              />
            </>
          }
          secondaryFilters={
            <>
              <ToolbarSelect
                id="rcm-filter-framework"
                label="Framework"
                value={frameworkFilter}
                onChange={setFrameworkFilter}
                options={frameworkSelectOptions}
              />
              <ToolbarSelect
                id="rcm-filter-mapping"
                label="Mapping Status"
                value={mappingStatusFilter}
                onChange={setMappingStatusFilter}
                options={mappingStatusOptions}
              />
            </>
          }
          activeSecondaryChips={activeSecondaryChips}
          mobileActiveFilterCount={mobileActiveFilterCount}
          hasActiveFilters={hasActiveFilters}
          onClearSecondary={clearSecondaryFilters}
          onResetAll={handleResetFilters}
        />
      </div>

      {/* Matrix Panel (isolated stacking context keeps sticky headers below header dropdowns & modals) */}
      <section className="relative z-0 isolate overflow-hidden rounded-2xl border border-[#E5EAE7] bg-white shadow-[var(--shadow-panel)]">
        {/* Matrix toolbar: legend + mode + simulated Excel export */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECEFED] px-4 py-3 sm:px-5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-[#5C6B64]">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#141F1A]">
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-[#118253] text-white">
                <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
              </span>
              Mapped
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-md border border-dashed border-[#C7D2CC] bg-[#FAFBFB] text-[#9BA7A1]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#C7D2CC]" />
              </span>
              Unmapped
            </span>
            <span className="hidden h-3.5 w-px bg-[#E1E7E3] sm:inline-block" aria-hidden="true" />
            <span className="hidden items-center gap-3 text-[11.5px] sm:inline-flex">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#118253]" />
                Effective
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#D99B26]" />
                Partial
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#D92D20]" />
                Ineffective
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#6E7FB5]" />
                Pending
              </span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeProjectOverride?.source === 'project-type' && (
              <span
                title={`Using custom risk scale override from ${activeProjectOverride.projectTypeName} (Medium ≥ ${activeProjectOverride.config.mediumThreshold}, High ≥ ${activeProjectOverride.config.highThreshold})`}
                className="inline-flex items-center gap-1 rounded-lg border border-[#D4DCF5] bg-[#EEF2FF] px-2.5 py-1 text-[11px] font-medium text-[#374EA2]"
              >
                {activeProjectOverride.projectTypeName} scale ({activeProjectOverride.config.mediumThreshold}/{activeProjectOverride.config.highThreshold})
              </span>
            )}
            {!canEditMappings && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-[#F3F6F4] px-2.5 py-1 text-[11.5px] font-medium text-[#52615A]">
                <Lock className="h-3 w-3" strokeWidth={2.2} />
                Read-only view
              </span>
            )}
            {canImport && onApplyImport && (
              <button
                type="button"
                onClick={() => setIsImportModalOpen(true)}
                title="Simulated RCM Excel import preview (no real .xlsx parsed)"
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#118253]/35 bg-[#ECF7F1] px-3 py-1.5 text-[12.5px] font-semibold text-[#0C6842] transition-colors hover:border-[#118253] hover:bg-[#DCF2E5]"
              >
                <Upload className="h-3.5 w-3.5" strokeWidth={2.2} />
                <span>Import Excel</span>
              </button>
            )}
            {canExport && (
              <button
                type="button"
                onClick={() =>
                  onSimulateExport({
                    visibleRisksCount: visibleRisks.length,
                    visibleControlsCount: visibleControls.length,
                    projectLabel:
                      projectFilter === 'All'
                        ? 'All Projects'
                        : projectNameById.get(projectFilter) ?? projectFilter,
                    frameworkLabel:
                      frameworkFilter === 'All'
                        ? 'All Frameworks'
                        : frameworkFilter,
                    severityLabel:
                      severityFilter === 'All'
                        ? 'All Severities'
                        : severityFilter,
                    mappingLabel:
                      mappingStatusFilter === 'All'
                        ? 'All Statuses'
                        : mappingStatusFilter,
                  })
                }
                title="Simulated Excel export preview (no real .xlsx file generated)"
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#DCE4DF] bg-white px-3 py-1.5 text-[12.5px] font-semibold text-[#1F2C26] transition-colors hover:border-[#118253]/45 hover:bg-[#ECF7F1] hover:text-[#0C6842]"
              >
                <Download className="h-3.5 w-3.5" strokeWidth={2.2} />
                <span>Export Excel</span>
              </button>
            )}
          </div>
        </div>

        {isLoading ? (
          <TableLoadingSkeleton rows={6} />
        ) : risks.length === 0 || controls.length === 0 ? (
          <EmptyState
            icon={Grid2x2}
            title="No matrix records in scope"
            description="There are no visible risks or controls assigned to your current role scope."
          />
        ) : visibleRisks.length === 0 || visibleControls.length === 0 ? (
          <EmptyState
            icon={Search}
            title="No matching risk-control entries"
            description="No risks or controls matched your active filters. Try clearing one or more filters to view the matrix."
            actionLabel="Clear filters"
            onAction={handleResetFilters}
          />
        ) : (
          <>
            {/* Desktop & Tablet Bounded-Scroll Matrix (zero page-level overflow) */}
            <div className="relative z-0 hidden max-h-[64vh] overflow-auto md:block">
              <table className="w-max min-w-full border-separate border-spacing-0 text-left">
                <thead>
                  <tr>
                    <th
                      scope="col"
                      className="sticky left-0 top-0 z-30 w-[290px] min-w-[270px] border-b border-r border-[#DCE4DF] bg-[#F7F9F8] px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#52615A] lg:w-[320px] lg:min-w-[300px]"
                    >
                      Risk · Rating · Severity
                    </th>
                    {visibleControls.map((control) => (
                      <th
                        key={control.id}
                        scope="col"
                        title={`${control.code} · ${control.name} (${control.effectiveness})`}
                        className="sticky top-0 z-20 w-[108px] min-w-[100px] border-b border-r border-[#E8EEEA] bg-[#F7F9F8] px-2 py-2.5 text-center align-bottom last:border-r-0"
                      >
                        <div className="flex flex-col items-center gap-1">
                          <span className="inline-flex items-center gap-1.5 font-mono text-[11.5px] font-bold text-[#141F1A]">
                            <span
                              className={`h-2 w-2 shrink-0 rounded-full ${EFFECTIVENESS_DOT[control.effectiveness]}`}
                              aria-label={control.effectiveness}
                            />
                            {canNavigateControls ? (
                              <button
                                type="button"
                                onClick={() => onNavigate('controls')}
                                className="hover:text-[#118253] hover:underline"
                              >
                                {control.code}
                              </button>
                            ) : (
                              <span>{control.code}</span>
                            )}
                          </span>
                          <span className="line-clamp-2 max-w-[92px] text-[10.5px] font-normal leading-tight text-[#6C7B74]">
                            {control.name}
                          </span>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visibleRisks.map((risk) => {
                    const score = calculateRiskScore(
                      risk.likelihood,
                      risk.impact,
                    );
                    const resolvedScale = getScaleForRisk(risk.projectId);
                    const effectiveScale = resolvedScale.config;
                    const severity = getRiskSeverityFromScore(
                      score,
                      effectiveScale,
                    );
                    const likelihoodLabel = getShortScaleLabel(
                      risk.likelihood,
                      effectiveScale.likelihoodLabels,
                    );
                    const impactLabel = getShortScaleLabel(
                      risk.impact,
                      effectiveScale.impactLabels,
                    );
                    const linkedSet =
                      summary.linkedControlIdsByRisk.get(risk.id) ??
                      new Set<string>();
                    const projectName =
                      projectNameById.get(risk.projectId) ?? risk.projectId;
                    const isUnmapped = linkedSet.size === 0;

                    return (
                      <tr key={risk.id} className="group">
                        <th
                          scope="row"
                          className="sticky left-0 z-10 w-[290px] min-w-[270px] border-b border-r border-[#DCE4DF] bg-white px-4 py-3 text-left align-top font-normal transition-colors group-hover:bg-[#F6FAF8] lg:w-[320px] lg:min-w-[300px]"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {canNavigateRisks ? (
                                  <button
                                    type="button"
                                    onClick={() => onNavigate('risk-register')}
                                    className="font-mono text-[11.5px] font-semibold text-[#118253] tabular-nums hover:underline"
                                  >
                                    {risk.id}
                                  </button>
                                ) : (
                                  <span className="font-mono text-[11.5px] font-semibold text-[#118253] tabular-nums">
                                    {risk.id}
                                  </span>
                                )}
                                <span
                                  className="truncate text-[10.5px] text-[#6C7B74]"
                                  title={projectName}
                                >
                                  · {risk.projectId}
                                </span>
                                {isUnmapped && (
                                  <StatusBadge label="Unmapped" tone="neutral" />
                                )}
                              </div>
                              <p
                                title={risk.title}
                                className="mt-1 truncate text-[12.5px] font-medium leading-snug text-[#141F1A]"
                              >
                                {risk.title}
                              </p>
                              <p
                                title={`Likelihood: ${risk.likelihood} (${likelihoodLabel}) · Impact: ${risk.impact} (${impactLabel}) · ${resolvedScale.source === 'project-type' ? `${resolvedScale.projectTypeName} scale override (${effectiveScale.mediumThreshold}/${effectiveScale.highThreshold})` : `Global scale (${effectiveScale.mediumThreshold}/${effectiveScale.highThreshold})`}`}
                                className="mt-1 font-mono text-[11px] text-[#5C6B64] tabular-nums"
                              >
                                L{risk.likelihood} × I{risk.impact} ={' '}
                                <strong className="text-[#141F1A]">
                                  {score}
                                </strong>
                                <span className="ml-1.5 font-sans text-[10.5px] text-[#6C7B74]">
                                  ({likelihoodLabel} / {impactLabel})
                                </span>
                                {resolvedScale.source === 'project-type' && (
                                  <span className="ml-1.5 rounded bg-[#EEF2FF] px-1 py-0.5 font-sans text-[9.5px] font-semibold text-[#374EA2]">
                                    {resolvedScale.projectTypeName} scale
                                  </span>
                                )}
                              </p>
                            </div>
                            <div className="shrink-0 pt-0.5">
                              <StatusBadge
                                label={severity}
                                tone={SEVERITY_TONE[severity]}
                              />
                            </div>
                          </div>
                        </th>

                        {visibleControls.map((control) => {
                          const isLinked = linkedSet.has(control.id);
                          const cellLabel = isLinked
                            ? `${risk.id} is mapped to ${control.code}`
                            : `${risk.id} is not mapped to ${control.code}`;

                          return (
                            <td
                              key={`${risk.id}-${control.id}`}
                              className={`border-b border-r border-[#EEF2F0] px-2 py-3 text-center align-middle transition-colors last:border-r-0 ${
                                isLinked
                                  ? 'bg-[#F1FBF5] group-hover:bg-[#E7F6ED]'
                                  : 'bg-white group-hover:bg-[#F9FBFA]'
                              }`}
                            >
                              {canEditMappings ? (
                                <button
                                  type="button"
                                  aria-pressed={isLinked}
                                  aria-label={`${cellLabel}. Click to ${isLinked ? 'unlink' : 'link'} (local demo state).`}
                                  title={`${cellLabel} · Click to ${isLinked ? 'unlink' : 'link'}`}
                                  onClick={() =>
                                    onToggleMapping(risk.id, control.id)
                                  }
                                  className={`mx-auto inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#118253] ${
                                    isLinked
                                      ? 'bg-[#118253] text-white shadow-sm hover:bg-[#0C6842]'
                                      : 'border border-dashed border-[#CBD5D0] bg-[#FAFBFB] text-transparent hover:border-[#118253] hover:bg-[#ECF7F1] hover:text-[#118253]'
                                  }`}
                                >
                                  {isLinked ? (
                                    <Check
                                      className="h-4 w-4"
                                      strokeWidth={2.5}
                                    />
                                  ) : (
                                    <Plus
                                      className="h-3.5 w-3.5"
                                      strokeWidth={2.2}
                                    />
                                  )}
                                </button>
                              ) : (
                                <span
                                  aria-label={cellLabel}
                                  title={cellLabel}
                                  className={`mx-auto inline-flex h-8 w-8 items-center justify-center rounded-lg ${
                                    isLinked
                                      ? 'bg-[#118253] text-white'
                                      : 'border border-dashed border-[#D6DDD9] bg-[#FAFBFB]'
                                  }`}
                                >
                                  {isLinked ? (
                                    <Check
                                      className="h-4 w-4"
                                      strokeWidth={2.5}
                                    />
                                  ) : (
                                    <span className="h-1.5 w-1.5 rounded-full bg-[#C7D2CC]" />
                                  )}
                                </span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Stacked Risk-to-Control Cards (zero horizontal overflow) */}
            <div className="divide-y divide-[#EEF2F0] md:hidden">
              {visibleRisks.map((risk) => {
                const score = calculateRiskScore(risk.likelihood, risk.impact);
                const resolvedScale = getScaleForRisk(risk.projectId);
                const severity = getRiskSeverityFromScore(
                  score,
                  resolvedScale.config,
                );
                const linkedSet =
                  summary.linkedControlIdsByRisk.get(risk.id) ??
                  new Set<string>();
                const linkedControls = visibleControls.filter((c) =>
                  linkedSet.has(c.id),
                );
                const unlinkedControls = visibleControls.filter(
                  (c) => !linkedSet.has(c.id),
                );
                const projectName =
                  projectNameById.get(risk.projectId) ?? risk.projectId;
                const selectedToAdd = mobileAddControlByRisk[risk.id] ?? '';

                return (
                  <article key={risk.id} className="space-y-2.5 px-4 py-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[12px] font-semibold text-[#118253] tabular-nums">
                        {risk.id}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[11px] text-[#5C6B64] tabular-nums">
                          L{risk.likelihood}×I{risk.impact}={score}
                        </span>
                        <StatusBadge
                          label={severity}
                          tone={SEVERITY_TONE[severity]}
                        />
                      </div>
                    </div>

                    <div className="min-w-0">
                      <p className="text-[13.5px] font-medium leading-snug text-[#141F1A]">
                        {risk.title}
                      </p>
                      <p className="mt-0.5 text-[11.5px] text-[#6C7B74]">
                        {projectName}
                      </p>
                    </div>

                    <div className="space-y-1.5 pt-0.5">
                      <p className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#5C6B64]">
                        <Link2 className="h-3 w-3" strokeWidth={2.2} />
                        Mapped Controls ({linkedControls.length})
                      </p>

                      {linkedControls.length === 0 ? (
                        <p className="rounded-lg bg-[#F5F7F6] px-2.5 py-1.5 text-[12px] text-[#6C7B74]">
                          Unmapped — no linked control in the current filter.
                        </p>
                      ) : (
                        <div className="space-y-1.5">
                          {linkedControls.map((control) => (
                            <div
                              key={control.id}
                              className="flex items-center justify-between gap-2 rounded-lg border border-[#E5EAE7] bg-[#F6FAF8] px-2.5 py-2"
                            >
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-mono text-[11.5px] font-bold text-[#141F1A]">
                                    {control.code}
                                  </span>
                                  <StatusBadge
                                    label={control.effectiveness}
                                    tone={
                                      EFFECTIVENESS_TONE[control.effectiveness]
                                    }
                                  />
                                </div>
                                <p className="mt-0.5 truncate text-[11.5px] text-[#5C6B64]">
                                  {control.name}
                                </p>
                              </div>
                              {canEditMappings && (
                                <button
                                  type="button"
                                  aria-label={`Unlink ${control.code} from ${risk.id}`}
                                  onClick={() =>
                                    onToggleMapping(risk.id, control.id)
                                  }
                                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#DCE4DF] bg-white text-[#5C6B64] hover:border-[#D92D20]/40 hover:bg-[#FEECEB] hover:text-[#B42318]"
                                >
                                  <X className="h-3.5 w-3.5" strokeWidth={2.2} />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {canEditMappings && unlinkedControls.length > 0 && (
                        <div className="flex items-center gap-2 pt-1">
                          <select
                            aria-label={`Select control to link to ${risk.id}`}
                            value={selectedToAdd}
                            onChange={(e) =>
                              setMobileAddControlByRisk((prev) => ({
                                ...prev,
                                [risk.id]: e.target.value,
                              }))
                            }
                            className="h-9 min-w-0 flex-1 rounded-lg border border-[#DCE4DF] bg-white px-2.5 text-[12px] text-[#141F1A] focus:border-[#118253] focus:outline-none"
                          >
                            <option value="">Link another control...</option>
                            {unlinkedControls.map((control) => (
                              <option key={control.id} value={control.id}>
                                {control.code} — {control.name}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={!selectedToAdd}
                            onClick={() => handleMobileAddLink(risk.id)}
                            className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg bg-[#118253] px-3 text-[12px] font-semibold text-white transition-colors hover:bg-[#0C6842] disabled:cursor-not-allowed disabled:bg-[#B8C4BE]"
                          >
                            <Plus className="h-3.5 w-3.5" strokeWidth={2.2} />
                            Link
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}
      </section>

      <p className="text-[11.5px] text-[#6C7B74]">
        Prototype preview: matrix link/unlink and simulated Excel import apply to
        an isolated local RCM demo state only without modifying Risk Register,
        Controls, or any backend database. Excel template download and export are
        simulated (no real .xlsx file is parsed or generated).
      </p>

      {canImport && onApplyImport && (
        <RcmImportModal
          isOpen={isImportModalOpen}
          projects={projects}
          risks={risks}
          controls={controls}
          onClose={() => setIsImportModalOpen(false)}
          onConfirmImport={onApplyImport}
          onDownloadTemplatePreview={() =>
            onDownloadTemplatePreview?.()
          }
        />
      )}
    </div>
  );
}
