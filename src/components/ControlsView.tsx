import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Lock,
  Pencil,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import type {
  ControlEffectiveness,
  ControlFrequency,
  ControlItem,
  ControlTestItem,
  ControlTestResult,
  EvidenceItem,
  EvidenceStatus,
  HistoryEntry,
  NavItemId,
  ProjectItem,
  ProjectTypeConfig,
  RiskItem,
  RiskScaleConfig,
  RiskSeverity,
} from '../types/grc';
import { getRecordHistory } from '../data/historyData';
import { HistoryTimeline, RecordDetailTabs } from './HistoryTimeline';
import type { RecordDetailTabId } from './HistoryTimeline';
import {
  CONTROL_EFFECTIVENESS_OPTIONS,
  CONTROL_FREQUENCIES,
  parseControlFrameworks,
} from '../utils/control';
import {
  DEFAULT_RISK_SCALE_CONFIG,
  calculateRiskScore,
  formatShortDate,
  getRiskSeverityFromScore,
  resolveRiskScaleForProject,
} from '../utils/risk';
import { EmptyState, StatusBadge } from './ui/DesignSystem';
import type { BadgeTone } from './ui/DesignSystem';
import {
  CompactFilterToolbar,
  CompactStatCard,
  ToolbarSelect,
} from './ui/CompactFilterToolbar';
import type { ActiveFilterChip } from './ui/CompactFilterToolbar';

interface ControlsViewProps {
  controls: ControlItem[];
  controlTests: ControlTestItem[];
  evidence: EvidenceItem[];
  projects: ProjectItem[];
  projectNameById: Map<string, string>;
  risks: RiskItem[];
  projectTypes?: ProjectTypeConfig[];
  riskScaleConfig?: RiskScaleConfig;
  historyEntries?: HistoryEntry[];
  allowedViewIds: Set<NavItemId>;
  scopeLabel?: string;
  canManageControls: boolean;
  canEditControlTests: boolean;
  canSubmitEvidence: boolean;
  onNavigate: (view: NavItemId) => void;
  onEditControl: (control: ControlItem) => void;
  onUpdateEffectiveness: (id: string, effectiveness: ControlEffectiveness) => void;
}

type SortOption =
  | 'code-asc'
  | 'name-asc'
  | 'tested-desc'
  | 'tested-asc'
  | 'effectiveness';

const PAGE_SIZE_OPTIONS = [5, 10, 20] as const;

const EFFECTIVENESS_TONE: Record<ControlEffectiveness, BadgeTone> = {
  Effective: 'success',
  'Partially Effective': 'warning',
  Ineffective: 'danger',
  'Pending Review': 'neutral',
};

const EFFECTIVENESS_RANK: Record<ControlEffectiveness, number> = {
  Ineffective: 1,
  'Partially Effective': 2,
  'Pending Review': 3,
  Effective: 4,
};

const RISK_SEVERITY_TONE: Record<RiskSeverity, BadgeTone> = {
  High: 'danger',
  Medium: 'warning',
  Low: 'success',
};

const TEST_RESULT_TONE: Record<ControlTestResult, BadgeTone> = {
  Pass: 'success',
  Fail: 'danger',
  Partial: 'warning',
  'In Review': 'indigo',
  'Not Tested': 'neutral',
};

const EVIDENCE_STATUS_TONE: Record<EvidenceStatus, BadgeTone> = {
  Pending: 'warning',
  Submitted: 'info',
  'Under Review': 'indigo',
  Accepted: 'success',
  Rejected: 'danger',
};


export function ControlsView({
  controls,
  controlTests,
  evidence,
  projects,
  projectNameById,
  risks,
  projectTypes,
  riskScaleConfig = DEFAULT_RISK_SCALE_CONFIG,
  historyEntries = [],
  allowedViewIds,
  scopeLabel,
  canManageControls,
  canEditControlTests,
  canSubmitEvidence,
  onNavigate,
  onEditControl,
  onUpdateEffectiveness,
}: ControlsViewProps) {
  const scaleByProjectId = useMemo(() => {
    const map = new Map<string, ReturnType<typeof resolveRiskScaleForProject>>();
    for (const p of projects) {
      map.set(p.id, resolveRiskScaleForProject(p, projectTypes, riskScaleConfig));
    }
    return map;
  }, [projectTypes, projects, riskScaleConfig]);
  const [query, setQuery] = useState('');
  const [projectFilter, setProjectFilter] = useState<string>('All');
  const [domainFilter, setDomainFilter] = useState<string>('All');
  const [frameworkFilter, setFrameworkFilter] = useState<string>('All');
  const [frequencyFilter, setFrequencyFilter] = useState<'All' | ControlFrequency>('All');
  const [effectivenessFilter, setEffectivenessFilter] = useState<
    'All' | ControlEffectiveness
  >('All');
  const [sortBy, setSortBy] = useState<SortOption>('code-asc');
  const [pageSize, setPageSize] = useState<number>(5);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [selectedControlId, setSelectedControlId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<RecordDetailTabId>('details');

  const selectedControl = useMemo(
    () => controls.find((c) => c.id === selectedControlId) ?? null,
    [controls, selectedControlId],
  );

  const selectedControlHistory = useMemo(
    () =>
      selectedControl
        ? getRecordHistory(historyEntries, 'control', selectedControl.id)
        : [],
    [historyEntries, selectedControl],
  );

  useEffect(() => {
    setDetailTab('details');
  }, [selectedControlId]);

  useEffect(() => {
    if (!selectedControlId) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSelectedControlId(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedControlId]);

  // Clear selection if role/scope removes the active control
  useEffect(() => {
    if (selectedControlId && !controls.some((c) => c.id === selectedControlId)) {
      setSelectedControlId(null);
    }
  }, [controls, selectedControlId]);

  const kpiSummary = useMemo(() => {
    const total = controls.length;
    const effective = controls.filter((c) => c.effectiveness === 'Effective').length;
    const partiallyEffective = controls.filter(
      (c) => c.effectiveness === 'Partially Effective',
    ).length;
    const ineffective = controls.filter(
      (c) => c.effectiveness === 'Ineffective',
    ).length;
    const pendingReview = controls.filter(
      (c) => c.effectiveness === 'Pending Review',
    ).length;
    return {
      total,
      effective,
      partiallyEffective,
      ineffective,
      pendingReview,
    };
  }, [controls]);

  const domainOptions = useMemo(() => {
    const unique = Array.from(new Set(controls.map((c) => c.domain))).sort();
    return [
      { value: 'All', label: 'All Domains' },
      ...unique.map((d) => ({ value: d, label: d })),
    ];
  }, [controls]);

  const frameworkOptions = useMemo(() => {
    const set = new Set<string>();
    controls.forEach((c) => {
      parseControlFrameworks(c.frameworks).forEach((fw) => set.add(fw));
    });
    const unique = Array.from(set).sort();
    return [
      { value: 'All', label: 'All Frameworks' },
      ...unique.map((fw) => ({ value: fw, label: fw })),
    ];
  }, [controls]);

  const projectOptions = useMemo(
    () => [
      { value: 'All', label: 'All Projects' },
      ...projects.map((p) => ({ value: p.id, label: `${p.id} · ${p.name}` })),
    ],
    [projects],
  );

  const sortLabels: Record<SortOption, string> = {
    'code-asc': 'Code A–Z',
    'name-asc': 'Name A–Z',
    'tested-desc': 'Last Tested ↓',
    'tested-asc': 'Last Tested ↑',
    effectiveness: 'Effectiveness',
  };

  const activeSecondaryChips = useMemo<ActiveFilterChip[]>(() => {
    const items: ActiveFilterChip[] = [];
    if (frameworkFilter !== 'All') {
      items.push({
        key: 'framework',
        label: `Framework: ${frameworkFilter}`,
        onClear: () => setFrameworkFilter('All'),
      });
    }
    if (frequencyFilter !== 'All') {
      items.push({
        key: 'frequency',
        label: `Frequency: ${frequencyFilter}`,
        onClear: () => setFrequencyFilter('All'),
      });
    }
    if (effectivenessFilter !== 'All') {
      items.push({
        key: 'effectiveness',
        label: `Effectiveness: ${effectivenessFilter}`,
        onClear: () => setEffectivenessFilter('All'),
      });
    }
    if (sortBy !== 'code-asc') {
      items.push({
        key: 'sort',
        label: `Sort: ${sortLabels[sortBy]}`,
        onClear: () => setSortBy('code-asc'),
      });
    }
    return items;
  }, [effectivenessFilter, frameworkFilter, frequencyFilter, sortBy]);

  const mobileActiveFilterCount =
    activeSecondaryChips.length +
    (projectFilter !== 'All' ? 1 : 0) +
    (domainFilter !== 'All' ? 1 : 0);

  const hasActiveFilters =
    query.trim().length > 0 ||
    projectFilter !== 'All' ||
    domainFilter !== 'All' ||
    activeSecondaryChips.length > 0;

  const clearSecondaryFilters = () => {
    setFrameworkFilter('All');
    setFrequencyFilter('All');
    setEffectivenessFilter('All');
    setSortBy('code-asc');
    setCurrentPage(1);
  };

  const resetFilters = () => {
    setQuery('');
    setProjectFilter('All');
    setDomainFilter('All');
    setFrameworkFilter('All');
    setFrequencyFilter('All');
    setEffectivenessFilter('All');
    setSortBy('code-asc');
    setCurrentPage(1);
  };

  const filteredControls = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = controls.filter((c) => {
      if (projectFilter !== 'All' && !c.projectIds.includes(projectFilter)) {
        return false;
      }
      if (domainFilter !== 'All' && c.domain !== domainFilter) return false;
      if (
        frameworkFilter !== 'All' &&
        !parseControlFrameworks(c.frameworks).includes(frameworkFilter)
      ) {
        return false;
      }
      if (frequencyFilter !== 'All' && c.frequency !== frequencyFilter) {
        return false;
      }
      if (
        effectivenessFilter !== 'All' &&
        c.effectiveness !== effectivenessFilter
      ) {
        return false;
      }
      if (!q) return true;
      const projectMatches = c.projectIds.some((pid) => {
        const pname = (projectNameById.get(pid) ?? '').toLowerCase();
        return pid.toLowerCase().includes(q) || pname.includes(q);
      });
      return (
        c.id.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        (c.description ?? '').toLowerCase().includes(q) ||
        c.domain.toLowerCase().includes(q) ||
        c.frameworks.toLowerCase().includes(q) ||
        c.owner.toLowerCase().includes(q) ||
        c.controlType.toLowerCase().includes(q) ||
        projectMatches
      );
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      switch (sortBy) {
        case 'code-asc':
          return a.code.localeCompare(b.code, undefined, { numeric: true });
        case 'name-asc':
          return a.name.localeCompare(b.name);
        case 'tested-desc':
          return b.lastTested.localeCompare(a.lastTested);
        case 'tested-asc':
          return a.lastTested.localeCompare(b.lastTested);
        case 'effectiveness': {
          const diff =
            EFFECTIVENESS_RANK[a.effectiveness] -
            EFFECTIVENESS_RANK[b.effectiveness];
          if (diff !== 0) return diff;
          return a.code.localeCompare(b.code, undefined, { numeric: true });
        }
        default:
          return 0;
      }
    });
    return sorted;
  }, [
    controls,
    domainFilter,
    effectivenessFilter,
    frameworkFilter,
    frequencyFilter,
    projectFilter,
    projectNameById,
    query,
    sortBy,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredControls.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  useEffect(() => {
    setCurrentPage(1);
  }, [
    query,
    projectFilter,
    domainFilter,
    frameworkFilter,
    frequencyFilter,
    effectivenessFilter,
    sortBy,
    pageSize,
  ]);

  const paginatedControls = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredControls.slice(start, start + pageSize);
  }, [filteredControls, safePage, pageSize]);

  const rangeStart =
    filteredControls.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const rangeEnd = Math.min(safePage * pageSize, filteredControls.length);
  const pageNumbers = useMemo(
    () => Array.from({ length: totalPages }, (_, idx) => idx + 1),
    [totalPages],
  );

  const handleRowKeyDown = (
    event: React.KeyboardEvent<HTMLTableRowElement>,
    controlId: string,
  ) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      setSelectedControlId(controlId);
    }
  };

  const canViewTesting = allowedViewIds.has('control-testing');
  const canViewEvidence = allowedViewIds.has('evidence');
  const canViewRisks = allowedViewIds.has('risk-register');

  const scopedEvidenceList = evidence;

  const formatProjectSummary = (projectIds: string[]) => {
    if (projectIds.length === 0) return 'Unassigned';
    if (projectIds.length === 1) return projectIds[0];
    return `${projectIds[0]} +${projectIds.length - 1}`;
  };

  const formatProjectTooltip = (projectIds: string[]) => {
    if (projectIds.length === 0) return 'No linked projects';
    return projectIds
      .map((pid) => {
        const pname = projectNameById.get(pid);
        return pname ? `${pid} · ${pname}` : pid;
      })
      .join('\n');
  };

  return (
    <div className="space-y-4">
      {/* 4-Card Control Library KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <CompactStatCard
          label="Total Controls"
          value={kpiSummary.total}
          sublabel={scopeLabel ?? 'Visible control library'}
        />
        <CompactStatCard
          label="Effective"
          value={kpiSummary.effective}
          sublabel="Operating as designed"
          accent="green"
        />
        <CompactStatCard
          label="Needs Attention"
          value={kpiSummary.ineffective + kpiSummary.partiallyEffective}
          sublabel={`${kpiSummary.ineffective} ineffective · ${kpiSummary.partiallyEffective} partial`}
        />
        <CompactStatCard
          label="Pending Review"
          value={kpiSummary.pendingReview}
          sublabel="Awaiting verification"
        />
      </div>

      {/* Compact Control Library Filter Toolbar */}
      <CompactFilterToolbar
        searchValue={query}
        onSearchChange={setQuery}
        searchPlaceholder="Search code, name, domain, or owner..."
        searchAriaLabel="Search controls"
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
              ariaLabel="Filter by domain"
              value={domainFilter}
              onChange={setDomainFilter}
              className="max-w-[175px]"
              options={domainOptions}
            />
          </>
        }
        mobilePrimaryFilters={
          <>
            {projects.length > 0 && (
              <ToolbarSelect
                id="ctl-mobile-project"
                label="Project"
                value={projectFilter}
                onChange={setProjectFilter}
                options={projectOptions}
              />
            )}
            <ToolbarSelect
              id="ctl-mobile-domain"
              label="Domain"
              value={domainFilter}
              onChange={setDomainFilter}
              options={domainOptions}
            />
          </>
        }
        secondaryFilters={
          <>
            <ToolbarSelect
              id="ctl-filter-framework"
              label="Framework"
              value={frameworkFilter}
              onChange={setFrameworkFilter}
              options={frameworkOptions}
            />
            <ToolbarSelect
              id="ctl-filter-frequency"
              label="Frequency"
              value={frequencyFilter}
              onChange={(v) =>
                setFrequencyFilter(v as 'All' | ControlFrequency)
              }
              options={[
                { value: 'All', label: 'All Frequencies' },
                ...CONTROL_FREQUENCIES.map((freq) => ({
                  value: freq,
                  label: freq,
                })),
              ]}
            />
            <ToolbarSelect
              id="ctl-filter-effectiveness"
              label="Effectiveness"
              value={effectivenessFilter}
              onChange={(v) =>
                setEffectivenessFilter(v as 'All' | ControlEffectiveness)
              }
              options={[
                { value: 'All', label: 'All Effectiveness' },
                ...CONTROL_EFFECTIVENESS_OPTIONS.map((eff) => ({
                  value: eff,
                  label: eff,
                })),
              ]}
            />
            <ToolbarSelect
              id="ctl-filter-sort"
              label="Sort"
              value={sortBy}
              onChange={(v) => setSortBy(v as SortOption)}
              options={[
                { value: 'code-asc', label: 'Code A–Z' },
                { value: 'name-asc', label: 'Name A–Z' },
                { value: 'tested-desc', label: 'Last Tested ↓' },
                { value: 'tested-asc', label: 'Last Tested ↑' },
                { value: 'effectiveness', label: 'Effectiveness' },
              ]}
            />
          </>
        }
        activeSecondaryChips={activeSecondaryChips}
        mobileActiveFilterCount={mobileActiveFilterCount}
        hasActiveFilters={hasActiveFilters}
        onClearSecondary={clearSecondaryFilters}
        onResetAll={resetFilters}
      />

      {/* Results Scope & Count Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[12.5px] text-[#5E6E66]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-[#141F1A] tabular-nums">
            Showing {rangeStart}–{rangeEnd} of {filteredControls.length} controls
          </span>
          {scopeLabel && (
            <>
              <span className="text-[#C5D0CA]" aria-hidden="true">
                ·
              </span>
              <span>{scopeLabel}</span>
            </>
          )}
        </div>
        {!canManageControls && <StatusBadge label="Read-only" tone="neutral" />}
      </div>

      {/* Controls Table Card */}
      <section className="overflow-hidden rounded-2xl border border-[#E5EAE7] bg-white shadow-[var(--shadow-panel)]">
        {filteredControls.length === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title={
              controls.length === 0
                ? 'No controls assigned'
                : 'No matching controls'
            }
            description={
              controls.length === 0
                ? 'There are currently no controls assigned to your role scope.'
                : 'Adjust your search term or reset active filters to view controls in your scope.'
            }
            actionLabel={
              controls.length > 0 && hasActiveFilters
                ? 'Reset Filters'
                : undefined
            }
            onAction={
              controls.length > 0 && hasActiveFilters ? resetFilters : undefined
            }
          />
        ) : (
          <>
            {/* Tablet & Desktop Table — fixed layout fitting cleanly with zero horizontal scroll */}
            <div className="hidden overflow-x-auto subtle-scroll md:block">
              <table className="w-full table-fixed border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#ECEFED] bg-[#F7F9F8] text-[11.5px] font-semibold text-[#5C6B64]">
                    <th className="w-[14%] py-2.5 pl-3.5 pr-2 xl:w-[11%] xl:pl-5">
                      Code
                    </th>
                    <th className="w-[38%] px-2.5 py-2.5 xl:w-[27%]">
                      Control
                    </th>
                    <th className="hidden px-2.5 py-2.5 xl:table-cell xl:w-[14%]">
                      Frameworks
                    </th>
                    <th className="hidden px-2.5 py-2.5 xl:table-cell xl:w-[12%]">
                      Owner
                    </th>
                    <th className="w-[13%] px-2 py-2.5 xl:w-[10%]">
                      Frequency
                    </th>
                    <th className="w-[19%] px-2 py-2.5 xl:w-[14%]">
                      Effectiveness
                    </th>
                    <th className="w-[16%] py-2.5 pl-1.5 pr-3.5 text-right xl:w-[12%] xl:pr-5">
                      Last Tested
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F0] text-[12.5px]">
                  {paginatedControls.map((ctl) => (
                    <tr
                      key={ctl.id}
                      tabIndex={0}
                      role="button"
                      aria-label={`View details for ${ctl.code}: ${ctl.name}`}
                      onClick={() => setSelectedControlId(ctl.id)}
                      onKeyDown={(e) => handleRowKeyDown(e, ctl.id)}
                      className="cursor-pointer align-middle transition-colors hover:bg-[#F6FAF8] focus-visible:bg-[#ECF7F1] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#118253]"
                    >
                      <td className="py-2.5 pl-3.5 pr-2 xl:pl-5">
                        <p className="truncate font-mono text-[12px] font-semibold text-[#118253] tabular-nums">
                          {ctl.code}
                        </p>
                        <p
                          title={formatProjectTooltip(ctl.projectIds)}
                          className="mt-0.5 truncate font-mono text-[11px] text-[#6C7B74] tabular-nums"
                        >
                          {formatProjectSummary(ctl.projectIds)}
                        </p>
                      </td>

                      <td className="min-w-0 px-2.5 py-2.5">
                        <p
                          title={ctl.name}
                          className="truncate font-medium text-[#141F1A]"
                        >
                          {ctl.name}
                        </p>
                        <p
                          title={`${ctl.domain} · ${ctl.controlType} · ${ctl.owner} · ${ctl.frameworks}`}
                          className="mt-0.5 truncate text-[11.5px] text-[#6C7B74]"
                        >
                          {ctl.domain}
                          <span className="mx-1 text-[#C1CCC6]" aria-hidden="true">
                            ·
                          </span>
                          <span>{ctl.controlType}</span>
                          <span className="xl:hidden">
                            <span className="mx-1 text-[#C1CCC6]" aria-hidden="true">
                              ·
                            </span>
                            {ctl.owner}
                            <span className="mx-1 text-[#C1CCC6]" aria-hidden="true">
                              ·
                            </span>
                            {ctl.frameworks}
                          </span>
                        </p>
                      </td>

                      <td className="hidden px-2.5 py-2.5 xl:table-cell">
                        <p
                          title={ctl.frameworks}
                          className="truncate text-[12px] text-[#52615A]"
                        >
                          {ctl.frameworks}
                        </p>
                      </td>

                      <td className="hidden px-2.5 py-2.5 xl:table-cell">
                        <p
                          title={ctl.owner}
                          className="truncate text-[#37463F]"
                        >
                          {ctl.owner}
                        </p>
                      </td>

                      <td className="px-2 py-2.5">
                        <p
                          title={ctl.frequency}
                          className="truncate text-[#52615A]"
                        >
                          {ctl.frequency}
                        </p>
                      </td>

                      <td className="px-2 py-2.5">
                        <StatusBadge
                          label={ctl.effectiveness}
                          tone={EFFECTIVENESS_TONE[ctl.effectiveness]}
                          className="max-w-full truncate px-2 py-0.5 text-[11px] leading-[18px]"
                        />
                      </td>

                      <td className="py-2.5 pl-1.5 pr-3.5 text-right xl:pr-5">
                        <p
                          title={formatShortDate(ctl.lastTested)}
                          className="whitespace-nowrap font-mono text-[11.5px] text-[#52615A] tabular-nums"
                        >
                          {formatShortDate(ctl.lastTested)}
                        </p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Compact Card List */}
            <div className="divide-y divide-[#EEF2F0] md:hidden">
              {paginatedControls.map((ctl) => (
                <button
                  key={ctl.id}
                  type="button"
                  onClick={() => setSelectedControlId(ctl.id)}
                  className="flex w-full flex-col gap-2 px-4 py-3.5 text-left transition-colors hover:bg-[#F6FAF8] focus-visible:bg-[#ECF7F1] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#118253]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[12px] font-semibold text-[#118253]">
                          {ctl.code}
                        </span>
                        <span className="text-[#C5D0CA]" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono text-[11px] text-[#6C7B74]">
                          {formatProjectSummary(ctl.projectIds)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[13.5px] font-medium leading-snug text-[#141F1A]">
                        {ctl.name}
                      </p>
                    </div>
                    <StatusBadge
                      label={ctl.effectiveness}
                      tone={EFFECTIVENESS_TONE[ctl.effectiveness]}
                      className="shrink-0 px-2 py-0 text-[11px] leading-[18px]"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11.5px] text-[#5C6B64]">
                    <span className="truncate">
                      {ctl.domain} · {ctl.owner}
                    </span>
                    <span className="font-mono tabular-nums">
                      {ctl.frequency} · {formatShortDate(ctl.lastTested)}
                    </span>
                  </div>
                </button>
              ))}
            </div>

            {/* Client-Side Pagination Footer */}
            <nav
              aria-label="Controls pagination"
              className="flex flex-wrap items-center justify-between gap-3 border-t border-[#ECEFED] bg-[#FAFBFB] px-4 py-3 sm:px-5"
            >
              <div className="flex items-center gap-2 text-[12px] text-[#5C6B64]">
                <label htmlFor="controls-page-size" className="whitespace-nowrap">
                  Rows per page
                </label>
                <select
                  id="controls-page-size"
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

      {/* Control Details Centered Modal */}
      {selectedControl && (() => {
        const linkedRisks = canViewRisks
          ? risks.filter((r) => r.linkedControl === selectedControl.code)
          : [];
        const linkedTests = canViewTesting
          ? controlTests.filter(
              (t) =>
                t.controlId === selectedControl.id ||
                (!t.controlId && t.controlCode === selectedControl.code),
            )
          : [];
        const linkedEvidence = canViewEvidence
          ? scopedEvidenceList.filter(
              (e) =>
                e.controlId === selectedControl.id ||
                (!e.controlId && e.controlCode === selectedControl.code),
            )
          : [];
        const hasPendingEvidence = linkedEvidence.some(
          (e) => e.status === 'Pending' || e.status === 'Rejected',
        );
        const frameworks = parseControlFrameworks(selectedControl.frameworks);

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="control-detail-title"
          >
            <button
              type="button"
              className="animate-backdrop-enter fixed inset-0 bg-[#141F1A]/35 backdrop-blur-[1px]"
              onClick={() => setSelectedControlId(null)}
              aria-label="Close control details backdrop"
            />
            <div className="animate-modal-enter relative z-10 flex max-h-[90dvh] w-full max-w-[600px] flex-col overflow-hidden rounded-2xl border border-[#E5EAE7] bg-white shadow-xl">
              {/* Fixed Header */}
              <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#E5EAE7] px-5 py-4 sm:px-6">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[12px] font-semibold text-[#118253] tabular-nums">
                      {selectedControl.code}
                    </span>
                    <span className="rounded-md bg-[#F3F6F4] px-2 py-0.5 font-mono text-[11px] font-medium text-[#52615A] tabular-nums">
                      {selectedControl.id}
                    </span>
                    <span className="rounded-md border border-[#E5EAE7] bg-[#FAFBFB] px-2 py-0.5 text-[11px] font-medium text-[#4C5B54]">
                      {selectedControl.controlType}
                    </span>
                  </div>
                  <h2
                    id="control-detail-title"
                    className="mt-1.5 text-[17px] font-semibold leading-snug text-[#141F1A]"
                  >
                    {selectedControl.name}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedControlId(null)}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#52615A] transition-colors hover:bg-[#F3F6F4] hover:text-[#141F1A] focus-visible:outline-2 focus-visible:outline-[#118253]"
                  aria-label="Close modal"
                >
                  <X className="h-5 w-5" strokeWidth={1.85} />
                </button>
              </div>

              <RecordDetailTabs
                activeTab={detailTab}
                onTabChange={setDetailTab}
                historyCount={selectedControlHistory.length}
                idPrefix="control-detail"
              />

              {/* Scrollable Body */}
              <div className="subtle-scroll flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
                {detailTab === 'history' ? (
                  <div
                    id="control-detail-panel-history"
                    role="tabpanel"
                    aria-labelledby="control-detail-tab-history"
                    className="animate-content-enter"
                  >
                    <HistoryTimeline
                      entries={selectedControlHistory}
                      variant="compact"
                      showCoverageNote
                      emptyTitle={`No demo history for ${selectedControl.code}`}
                      emptyDescription="No demo sample events have been seeded for this control record yet. Full change-log persistence is not implemented in this prototype."
                    />
                  </div>
                ) : (
                <div
                  id="control-detail-panel-details"
                  role="tabpanel"
                  aria-labelledby="control-detail-tab-details"
                  className="animate-content-enter space-y-4"
                >
                {/* Description */}
                <div>
                  <h3 className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#6C7B74]">
                    Control Overview
                  </h3>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#2A3831]">
                    {selectedControl.description ||
                      'No detailed description recorded for this control yet.'}
                  </p>
                </div>

                {/* Metadata Grid */}
                <dl className="grid grid-cols-2 gap-3.5 rounded-xl border border-[#ECEFED] bg-[#FAFBFB] p-3.5 text-[13px] sm:grid-cols-3">
                  <div>
                    <dt className="text-[11.5px] text-[#6C7B74]">Domain</dt>
                    <dd className="mt-0.5 font-medium text-[#141F1A]">
                      {selectedControl.domain}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11.5px] text-[#6C7B74]">Owner</dt>
                    <dd className="mt-0.5 font-medium text-[#141F1A]">
                      {selectedControl.owner}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11.5px] text-[#6C7B74]">Type</dt>
                    <dd className="mt-0.5 font-medium text-[#141F1A]">
                      {selectedControl.controlType}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11.5px] text-[#6C7B74]">Frequency</dt>
                    <dd className="mt-0.5 font-medium text-[#141F1A]">
                      {selectedControl.frequency}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11.5px] text-[#6C7B74]">Last Tested</dt>
                    <dd className="mt-0.5 font-mono text-[12.5px] font-medium text-[#141F1A] tabular-nums">
                      {formatShortDate(selectedControl.lastTested)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11.5px] text-[#6C7B74]">Frameworks</dt>
                    <dd className="mt-0.5 flex flex-wrap gap-1">
                      {frameworks.map((fw) => (
                        <span
                          key={fw}
                          className="rounded bg-white px-1.5 py-0.5 text-[11px] font-medium text-[#37463F] ring-1 ring-[#DCE3DF]"
                        >
                          {fw}
                        </span>
                      ))}
                    </dd>
                  </div>
                </dl>

                {/* Linked Projects */}
                <div>
                  <h3 className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#6C7B74]">
                    Linked Projects
                  </h3>
                  {selectedControl.projectIds.length === 0 ? (
                    <p className="mt-1.5 rounded-xl bg-[#F6F8F7] px-3.5 py-2.5 text-[12.5px] text-[#6C7B74]">
                      Not linked to any projects.
                    </p>
                  ) : (
                    <div className="mt-1.5 flex flex-wrap gap-2">
                      {selectedControl.projectIds.map((pid) => {
                        const pname = projectNameById.get(pid);
                        return (
                          <div
                            key={pid}
                            className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-[#E5EAE7] bg-[#FAFBFB] px-2.5 py-1.5 text-[12px]"
                          >
                            <span className="font-mono font-semibold text-[#118253]">
                              {pid}
                            </span>
                            {pname && (
                              <>
                                <span className="text-[#C5D0CA]" aria-hidden="true">
                                  ·
                                </span>
                                <span className="truncate text-[#2A3831]">
                                  {pname}
                                </span>
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Effectiveness Control */}
                <div>
                  {canManageControls ? (
                    <>
                      <label
                        htmlFor="control-detail-effectiveness"
                        className="mb-1.5 block text-[13px] font-medium text-[#2A3831]"
                      >
                        Update effectiveness rating
                      </label>
                      <select
                        id="control-detail-effectiveness"
                        value={selectedControl.effectiveness}
                        onChange={(e) =>
                          onUpdateEffectiveness(
                            selectedControl.id,
                            e.target.value as ControlEffectiveness,
                          )
                        }
                        className="h-10 w-full rounded-xl border border-[#DFE6E2] bg-white px-3 text-[13.5px] text-[#141F1A] focus:border-[#118253] focus:outline-none"
                      >
                        {CONTROL_EFFECTIVENESS_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </>
                  ) : (
                    <>
                      <h3 className="mb-1.5 text-[13px] text-[#6C7B74]">
                        Effectiveness rating
                      </h3>
                      <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E5EAE7] bg-[#F6F8F7] px-3.5 py-2.5">
                        <StatusBadge
                          label={selectedControl.effectiveness}
                          tone={EFFECTIVENESS_TONE[selectedControl.effectiveness]}
                        />
                        <span className="text-[12px] text-[#6C7B74]">
                          Read-only in this role
                        </span>
                      </div>
                    </>
                  )}
                </div>

                {/* Linked Risks (visible when role can access Risk Register) */}
                {canViewRisks && (
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#6C7B74]">
                        Linked Risks ({linkedRisks.length})
                      </h3>
                      {linkedRisks.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedControlId(null);
                            onNavigate('risk-register');
                          }}
                          className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#118253] hover:text-[#0C6842]"
                        >
                          Risk Register
                          <ArrowRight className="h-3 w-3" strokeWidth={2.3} />
                        </button>
                      )}
                    </div>
                    {linkedRisks.length === 0 ? (
                      <p className="mt-1.5 rounded-xl bg-[#F6F8F7] px-3.5 py-2.5 text-[12.5px] text-[#6C7B74]">
                        No risks currently mapped to {selectedControl.code} in your scope.
                      </p>
                    ) : (
                      <div className="mt-1.5 divide-y divide-[#EEF2F0] rounded-xl border border-[#E5EAE7] bg-white">
                        {linkedRisks.map((risk) => {
                          const resolvedSeverity = getRiskSeverityFromScore(
                            calculateRiskScore(risk.likelihood, risk.impact),
                            scaleByProjectId.get(risk.projectId)?.config ?? riskScaleConfig,
                          );
                          return (
                            <div
                              key={risk.id}
                              className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-[12.5px]"
                            >
                              <div className="min-w-0">
                                <span className="font-mono text-[11.5px] font-semibold text-[#118253]">
                                  {risk.id}
                                </span>
                                <p className="truncate font-medium text-[#141F1A]">
                                  {risk.title}
                                </p>
                              </div>
                              <StatusBadge
                                label={resolvedSeverity}
                                tone={RISK_SEVERITY_TONE[resolvedSeverity]}
                                className="shrink-0 px-2 py-0 text-[11px] leading-[18px]"
                              />
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Linked Control Tests */}
                {canViewTesting && (
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#6C7B74]">
                        Control Tests ({linkedTests.length})
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedControlId(null);
                          onNavigate('control-testing');
                        }}
                        className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#118253] hover:text-[#0C6842]"
                      >
                        Control Testing
                        <ArrowRight className="h-3 w-3" strokeWidth={2.3} />
                      </button>
                    </div>
                    {linkedTests.length === 0 ? (
                      <p className="mt-1.5 rounded-xl bg-[#F6F8F7] px-3.5 py-2.5 text-[12.5px] text-[#6C7B74]">
                        No recorded test cycles for {selectedControl.code} yet.
                      </p>
                    ) : (
                      <div className="mt-1.5 divide-y divide-[#EEF2F0] rounded-xl border border-[#E5EAE7] bg-white">
                        {linkedTests.map((tst) => (
                          <div
                            key={tst.id}
                            className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-[12.5px]"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-[11.5px] font-semibold text-[#118253]">
                                  {tst.id}
                                </span>
                                <span className="text-[11.5px] text-[#6C7B74]">
                                  {tst.cycle} · Sample {tst.sampleSize}
                                </span>
                              </div>
                              <p className="mt-0.5 text-[11.5px] text-[#5C6B64]">
                                {tst.tester} · Tested {formatShortDate(tst.testedDate)}
                              </p>
                            </div>
                            <StatusBadge
                              label={tst.result}
                              tone={TEST_RESULT_TONE[tst.result]}
                              className="shrink-0 px-2 py-0 text-[11px] leading-[18px]"
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Linked Evidence */}
                {canViewEvidence && (
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#6C7B74]">
                        Evidence ({linkedEvidence.length})
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedControlId(null);
                          onNavigate('evidence');
                        }}
                        className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#118253] hover:text-[#0C6842]"
                      >
                        Evidence Queue
                        <ArrowRight className="h-3 w-3" strokeWidth={2.3} />
                      </button>
                    </div>
                    {linkedEvidence.length === 0 ? (
                      <p className="mt-1.5 rounded-xl bg-[#F6F8F7] px-3.5 py-2.5 text-[12.5px] text-[#6C7B74]">
                        No evidence artifacts linked to {selectedControl.code} in your scope.
                      </p>
                    ) : (
                      <div className="mt-1.5 divide-y divide-[#EEF2F0] rounded-xl border border-[#E5EAE7] bg-white">
                        {linkedEvidence.map((evd) => (
                          <div
                            key={evd.id}
                            className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-[12.5px]"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-[11.5px] font-semibold text-[#118253]">
                                  {evd.id}
                                </span>
                                <span className="text-[11.5px] text-[#6C7B74]">
                                  {evd.artifactType}
                                </span>
                              </div>
                              <p className="truncate font-medium text-[#141F1A]">
                                {evd.title}
                              </p>
                            </div>
                            <StatusBadge
                              label={evd.status}
                              tone={EVIDENCE_STATUS_TONE[evd.status]}
                              className="shrink-0 px-2 py-0 text-[11px] leading-[18px]"
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                </div>
                )}
              </div>

              {/* Fixed Footer */}
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[#E5EAE7] bg-[#FAFBFB] px-5 py-3.5 sm:px-6">
                {canManageControls ? (
                  <>
                    <span className="text-[12px] text-[#65756E]">
                      Demo edit updates session state only.
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const target = selectedControl;
                          setSelectedControlId(null);
                          onEditControl(target);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#118253] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#0C6842] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#118253]"
                      >
                        <Pencil className="h-3.5 w-3.5" strokeWidth={2.2} />
                        Edit Control
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedControlId(null)}
                        className="rounded-xl border border-[#DFE6E2] bg-white px-4 py-2 text-[13px] font-medium text-[#141F1A] transition-colors hover:bg-[#F3F6F4]"
                      >
                        Close
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="inline-flex items-center gap-2 text-[12px] font-medium text-[#52615A]">
                      <Lock
                        className="h-3.5 w-3.5 text-[#788780]"
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                      <span>Read-only control metadata</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {canEditControlTests && canViewTesting && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedControlId(null);
                            onNavigate('control-testing');
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#118253] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#0C6842]"
                        >
                          Open Testing
                          <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.2} />
                        </button>
                      )}
                      {canSubmitEvidence && hasPendingEvidence && canViewEvidence && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedControlId(null);
                            onNavigate('evidence');
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#118253] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#0C6842]"
                        >
                          <Upload className="h-3.5 w-3.5" strokeWidth={2.2} />
                          Submit Evidence
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedControlId(null)}
                        className="rounded-xl border border-[#DFE6E2] bg-white px-4 py-2 text-[13px] font-medium text-[#141F1A] transition-colors hover:bg-[#F3F6F4]"
                      >
                        Close
                      </button>
                    </div>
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
