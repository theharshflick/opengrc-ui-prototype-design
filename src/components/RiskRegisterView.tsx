import { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Lock,
  ShieldAlert,
  X,
} from 'lucide-react';
import type {
  HistoryEntry,
  ProjectItem,
  ProjectTypeConfig,
  RiskItem,
  RiskScaleConfig,
  RiskSeverity,
  TreatmentStatus,
} from '../types/grc';
import { getRecordHistory } from '../data/historyData';
import { HistoryTimeline, RecordDetailTabs } from './HistoryTimeline';
import type { RecordDetailTabId } from './HistoryTimeline';
import {
  DEFAULT_RISK_SCALE_CONFIG,
  IMPACT_LABELS,
  LIKELIHOOD_LABELS,
  RISK_CATEGORIES,
  RISK_OWNERS,
  calculateRiskScore,
  formatShortDate,
  getRiskSeverityFromScore,
  getShortScaleLabel,
  isRiskOverdue,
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

interface RiskRegisterViewProps {
  risks: RiskItem[];
  projects?: ProjectItem[];
  projectTypes?: ProjectTypeConfig[];
  projectNameById: Map<string, string>;
  scopeLabel?: string;
  readOnly?: boolean;
  canEditRiskTreatment: boolean;
  ownerOptions?: string[];
  riskScaleConfig?: RiskScaleConfig;
  historyEntries?: HistoryEntry[];
  onUpdateTreatment: (id: string, treatment: TreatmentStatus) => void;
}

type SortOption =
  | 'due-asc'
  | 'due-desc'
  | 'score-desc'
  | 'score-asc'
  | 'id-desc'
  | 'title-asc';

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


export function RiskRegisterView({
  risks,
  projects = [],
  projectTypes,
  projectNameById,
  scopeLabel,
  readOnly = false,
  canEditRiskTreatment,
  ownerOptions: ownerOptionsProp,
  riskScaleConfig = DEFAULT_RISK_SCALE_CONFIG,
  historyEntries = [],
  onUpdateTreatment,
}: RiskRegisterViewProps) {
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
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | TreatmentStatus>('All');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [ownerFilter, setOwnerFilter] = useState<string>('All');
  const [sortBy, setSortBy] = useState<SortOption>('due-asc');
  const [pageSize, setPageSize] = useState<number>(5);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [selectedRiskId, setSelectedRiskId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<RecordDetailTabId>('details');

  const selectedRisk = useMemo(
    () => risks.find((r) => r.id === selectedRiskId) ?? null,
    [risks, selectedRiskId],
  );

  const selectedRiskHistory = useMemo(
    () =>
      selectedRisk
        ? getRecordHistory(historyEntries, 'risk', selectedRisk.id)
        : [],
    [historyEntries, selectedRisk],
  );

  useEffect(() => {
    setDetailTab('details');
  }, [selectedRiskId]);

  // Close Risk Detail modal cleanly on Escape
  useEffect(() => {
    if (!selectedRisk) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedRiskId(null);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [selectedRisk]);

  // Clear selection if visible risk scope changes and hides the selected risk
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
    const base =
      ownerOptionsProp && ownerOptionsProp.length > 0
        ? ownerOptionsProp
        : RISK_OWNERS;
    const merged = new Set<string>(base);
    risks.forEach((r) => merged.add(r.owner));
    return Array.from(merged).sort((a, b) => a.localeCompare(b));
  }, [ownerOptionsProp, risks]);

  const kpiSummary = useMemo(() => {
    const total = risks.length;
    const high = risks.filter(
      (r) =>
        getRiskSeverityFromScore(
          calculateRiskScore(r.likelihood, r.impact),
          (scaleByProjectId.get(r.projectId)?.config ?? riskScaleConfig),
        ) === 'High',
    ).length;
    const inProgress = risks.filter((r) => r.treatment === 'In Progress').length;
    const completed = risks.filter((r) => r.treatment === 'Completed').length;
    const overdue = risks.filter((r) => isRiskOverdue(r)).length;
    return { total, high, inProgress, completed, overdue };
  }, [riskScaleConfig, risks, scaleByProjectId]);

  const sortLabels: Record<SortOption, string> = {
    'due-asc': 'Due Date ↑',
    'due-desc': 'Due Date ↓',
    'score-desc': 'Score High',
    'score-asc': 'Score Low',
    'id-desc': 'Risk ID ↓',
    'title-asc': 'Title A–Z',
  };

  const activeSecondaryChips = useMemo<ActiveFilterChip[]>(() => {
    const items: ActiveFilterChip[] = [];
    if (ownerFilter !== 'All') {
      items.push({
        key: 'owner',
        label: `Owner: ${ownerFilter}`,
        onClear: () => setOwnerFilter('All'),
      });
    }
    if (sortBy !== 'due-asc') {
      items.push({
        key: 'sort',
        label: `Sort: ${sortLabels[sortBy]}`,
        onClear: () => setSortBy('due-asc'),
      });
    }
    return items;
  }, [ownerFilter, sortBy]);

  const mobileActiveFilterCount =
    activeSecondaryChips.length +
    (statusFilter !== 'All' ? 1 : 0) +
    (categoryFilter !== 'All' ? 1 : 0);

  const hasActiveFilters =
    query.trim().length > 0 ||
    statusFilter !== 'All' ||
    categoryFilter !== 'All' ||
    activeSecondaryChips.length > 0;

  const clearSecondaryFilters = () => {
    setOwnerFilter('All');
    setSortBy('due-asc');
    setCurrentPage(1);
  };

  const resetFilters = () => {
    setQuery('');
    setStatusFilter('All');
    setCategoryFilter('All');
    setOwnerFilter('All');
    setSortBy('due-asc');
    setCurrentPage(1);
  };

  const filteredRisks = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = risks.filter((r) => {
      if (statusFilter !== 'All' && r.treatment !== statusFilter) return false;
      if (categoryFilter !== 'All' && r.category !== categoryFilter) return false;
      if (ownerFilter !== 'All' && r.owner !== ownerFilter) return false;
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

    const sorted = [...list];
    sorted.sort((a, b) => {
      switch (sortBy) {
        case 'due-asc':
          return a.dueDate.localeCompare(b.dueDate);
        case 'due-desc':
          return b.dueDate.localeCompare(a.dueDate);
        case 'score-desc':
          return (
            calculateRiskScore(b.likelihood, b.impact) -
            calculateRiskScore(a.likelihood, a.impact)
          );
        case 'score-asc':
          return (
            calculateRiskScore(a.likelihood, a.impact) -
            calculateRiskScore(b.likelihood, b.impact)
          );
        case 'id-desc':
          return b.id.localeCompare(a.id, undefined, { numeric: true });
        case 'title-asc':
          return a.title.localeCompare(b.title);
        default:
          return 0;
      }
    });
    return sorted;
  }, [
    risks,
    query,
    statusFilter,
    categoryFilter,
    ownerFilter,
    sortBy,
    projectNameById,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredRisks.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  useEffect(() => {
    setCurrentPage(1);
  }, [query, statusFilter, categoryFilter, ownerFilter, sortBy, pageSize]);

  const paginatedRisks = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredRisks.slice(start, start + pageSize);
  }, [filteredRisks, safePage, pageSize]);

  const rangeStart = filteredRisks.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const rangeEnd = Math.min(safePage * pageSize, filteredRisks.length);

  const pageNumbers = useMemo(() => {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }, [totalPages]);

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
      {/* 4-Card Risk Inventory KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <CompactStatCard
          label="Total Risks"
          value={kpiSummary.total}
          sublabel={scopeLabel ?? 'Visible scope'}
        />
        <CompactStatCard
          label="High Severity"
          value={kpiSummary.high}
          sublabel={`Inherent score ${riskScaleConfig.highThreshold}–25`}
        />
        <CompactStatCard
          label="In Progress"
          value={kpiSummary.inProgress}
          sublabel={`${kpiSummary.completed} completed`}
          accent="green"
        />
        <CompactStatCard
          label="Overdue"
          value={kpiSummary.overdue}
          sublabel="Open past due date"
        />
      </div>

      {/* Compact Search, Status, Category & More Filters Toolbar */}
      <div className="space-y-2">
        <CompactFilterToolbar
          searchValue={query}
          onSearchChange={setQuery}
          searchPlaceholder="Search ID, title, project, or owner..."
          searchAriaLabel="Search risks"
          primaryFilters={
            <>
              <ToolbarSelect
                inline
                ariaLabel="Filter by treatment status"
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
              <ToolbarSelect
                inline
                ariaLabel="Filter by category"
                value={categoryFilter}
                onChange={setCategoryFilter}
                className="max-w-[180px]"
                options={[
                  { value: 'All', label: 'All Categories' },
                  ...categoryOptions.map((cat) => ({ value: cat, label: cat })),
                ]}
              />
            </>
          }
          mobilePrimaryFilters={
            <>
              <ToolbarSelect
                id="rsk-mobile-status"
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
              <ToolbarSelect
                id="rsk-mobile-category"
                label="Category"
                value={categoryFilter}
                onChange={setCategoryFilter}
                options={[
                  { value: 'All', label: 'All Categories' },
                  ...categoryOptions.map((cat) => ({ value: cat, label: cat })),
                ]}
              />
            </>
          }
          secondaryFilters={
            <>
              <ToolbarSelect
                id="rsk-filter-owner"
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
                id="rsk-filter-sort"
                label="Sort"
                value={sortBy}
                onChange={(v) => setSortBy(v as SortOption)}
                options={[
                  { value: 'due-asc', label: 'Due Date ↑' },
                  { value: 'due-desc', label: 'Due Date ↓' },
                  { value: 'score-desc', label: 'Score High' },
                  { value: 'score-asc', label: 'Score Low' },
                  { value: 'id-desc', label: 'Risk ID ↓' },
                  { value: 'title-asc', label: 'Title A–Z' },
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

        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[12px] text-[#6C7B74]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-[#141F1A] tabular-nums">
              {filteredRisks.length} of {risks.length} risks shown
            </span>
            {scopeLabel && (
              <>
                <span className="text-[#D2DAD5]" aria-hidden="true">
                  ·
                </span>
                <span>{scopeLabel}</span>
              </>
            )}
          </div>
          {isReadOnlyMode && <StatusBadge label="Read-only" tone="neutral" />}
        </div>
      </div>

      {/* Risk Register Container */}
      <section className="overflow-hidden rounded-2xl border border-[#E5EAE7] bg-white shadow-[var(--shadow-panel)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECEFED] px-4 py-3 sm:px-5">
          <h2 className="text-[15.5px] font-semibold tracking-[-0.01em] text-[#141F1A]">
            Risk Entries
          </h2>
          <p className="text-[12px] text-[#6C7B74] tabular-nums">
            {filteredRisks.length === 0
              ? '0 entries'
              : `Showing ${rangeStart}–${rangeEnd} of ${filteredRisks.length}`}
          </p>
        </div>

        {filteredRisks.length === 0 ? (
          <EmptyState
            icon={ShieldAlert}
            title={
              risks.length === 0
                ? 'No risks in your current scope'
                : 'No matching risks found'
            }
            description={
              risks.length === 0
                ? 'There are currently no risk records assigned to your visible projects.'
                : 'Adjust your search term or reset active filters to see risks in your scope.'
            }
            actionLabel={
              risks.length > 0 && hasActiveFilters ? 'Reset Filters' : undefined
            }
            onAction={
              risks.length > 0 && hasActiveFilters ? resetFilters : undefined
            }
          />
        ) : (
          <>
            {/* Tablet & Desktop Table — fixed layout fitting cleanly with zero horizontal scroll */}
            <div className="hidden overflow-x-auto subtle-scroll md:block">
              <table className="w-full table-fixed border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#ECEFED] bg-[#F7F9F8] text-[11.5px] font-semibold text-[#5C6B64]">
                    <th className="w-[14%] py-2.5 pl-3.5 pr-2 lg:w-[12%] lg:pl-5">
                      Risk / Project
                    </th>
                    <th className="w-[38%] px-2.5 py-2.5 lg:w-[28%]">
                      Description
                    </th>
                    <th className="hidden px-2.5 py-2.5 lg:table-cell lg:w-[13%]">
                      Owner
                    </th>
                    <th className="w-[18%] px-2 py-2.5 lg:w-[16%]">
                      Inherent
                    </th>
                    <th className="w-[15%] px-2 py-2.5 lg:w-[15%]">
                      Treatment
                    </th>
                    <th className="w-[15%] py-2.5 pl-1.5 pr-3.5 text-right lg:w-[16%] lg:pr-5">
                      Due Date
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F0] text-[12.5px]">
                  {paginatedRisks.map((risk) => {
                    const score = calculateRiskScore(risk.likelihood, risk.impact);
                    const resolvedScale = getScaleForRisk(risk.projectId);
                    const severity = getRiskSeverityFromScore(
                      score,
                      resolvedScale.config,
                    );
                    const overdue = isRiskOverdue(risk);
                    const projectName =
                      projectNameById.get(risk.projectId) ?? risk.projectId;

                    return (
                      <tr
                        key={risk.id}
                        tabIndex={0}
                        role="button"
                        aria-label={`View details for ${risk.id}: ${risk.title}`}
                        onClick={() => setSelectedRiskId(risk.id)}
                        onKeyDown={(e) => handleRowKeyDown(e, risk.id)}
                        className="cursor-pointer align-middle transition-colors hover:bg-[#F6FAF8] focus-visible:bg-[#ECF7F1] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#118253]"
                      >
                        <td className="py-2.5 pl-3.5 pr-2 lg:pl-5">
                          <p className="truncate font-mono text-[12px] font-semibold text-[#118253] tabular-nums">
                            {risk.id}
                          </p>
                          <p
                            title={`${risk.projectId} · ${projectName}`}
                            className="mt-0.5 truncate font-mono text-[11px] text-[#6C7B74] tabular-nums"
                          >
                            {risk.projectId}
                          </p>
                        </td>

                        <td className="min-w-0 px-2.5 py-2.5">
                          <p
                            title={risk.title}
                            className="truncate font-medium text-[#141F1A]"
                          >
                            {risk.title}
                          </p>
                          <p
                            title={`${risk.category} · ${risk.linkedControl} · ${risk.owner}`}
                            className="mt-0.5 truncate text-[11.5px] text-[#6C7B74]"
                          >
                            {risk.category}
                            <span className="mx-1 text-[#C1CCC6]" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-mono">{risk.linkedControl}</span>
                            <span className="lg:hidden">
                              <span className="mx-1 text-[#C1CCC6]" aria-hidden="true">
                                ·
                              </span>
                              {risk.owner}
                            </span>
                          </p>
                        </td>

                        <td className="hidden px-2.5 py-2.5 lg:table-cell">
                          <p
                            title={risk.owner}
                            className="truncate text-[#37463F]"
                          >
                            {risk.owner}
                          </p>
                        </td>

                        <td className="px-2 py-2.5">
                          <div
                            title={`Inherent Risk: Likelihood L${risk.likelihood} × Impact I${risk.impact} = ${score}/25`}
                            className="flex flex-col items-start gap-0.5"
                          >
                            <StatusBadge
                              label={severity}
                              tone={SEVERITY_TONE[severity]}
                              className="px-2 py-0 text-[11px] leading-[18px]"
                            />
                            <span className="whitespace-nowrap font-mono text-[11px] text-[#5C6B64] tabular-nums">
                              {score}/25 · L{risk.likelihood}×I{risk.impact}
                            </span>
                          </div>
                        </td>

                        <td className="px-2 py-2.5">
                          <StatusBadge
                            label={risk.treatment}
                            tone={TREATMENT_TONE[risk.treatment]}
                            className="px-2 py-0.5 text-[11px] leading-[18px]"
                          />
                        </td>

                        <td className="py-2.5 pl-1.5 pr-3.5 text-right lg:pr-5">
                          <p
                            title={formatShortDate(risk.dueDate)}
                            className={`whitespace-nowrap font-mono text-[11.5px] tabular-nums ${
                              overdue
                                ? 'font-semibold text-[#B42318]'
                                : 'text-[#52615A]'
                            }`}
                          >
                            {formatShortDate(risk.dueDate)}
                          </p>
                          {overdue && (
                            <p className="mt-0.5 text-[10.5px] font-semibold text-[#B42318]">
                              Overdue
                            </p>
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
                const severity = getRiskSeverityFromScore(
                  score,
                  resolvedScale.config,
                );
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
                        <span
                          title={projectName}
                          className="truncate text-[#6C7B74]"
                        >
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
                      {risk.category} ·{' '}
                      <span className="font-mono">{risk.linkedControl}</span> ·{' '}
                      {risk.owner}
                    </p>

                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                      <StatusBadge
                        label={risk.treatment}
                        tone={TREATMENT_TONE[risk.treatment]}
                        className="px-2 py-0 text-[11px] leading-[18px]"
                      />
                      <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
                        <span className="text-[#5C6B64]">
                          L{risk.likelihood}×I{risk.impact} ({score}/25)
                        </span>
                        <span className="text-[#D2DAD5]" aria-hidden="true">
                          ·
                        </span>
                        <span
                          className={
                            overdue
                              ? 'font-semibold text-[#B42318]'
                              : 'text-[#52615A]'
                          }
                        >
                          {formatShortDate(risk.dueDate)}
                          {overdue ? ' (Overdue)' : ''}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Client-Side Pagination Footer (structured for future server-side pagination) */}
            <nav
              aria-label="Risk register pagination"
              className="flex flex-wrap items-center justify-between gap-3 border-t border-[#ECEFED] bg-[#FAFBFB] px-4 py-3 sm:px-5"
            >
              <div className="flex items-center gap-2 text-[12px] text-[#5C6B64]">
                <label htmlFor="risk-page-size" className="whitespace-nowrap">
                  Rows per page
                </label>
                <select
                  id="risk-page-size"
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
        const inherentSeverity = getRiskSeverityFromScore(
          inherentScore,
          resolvedScale.config,
        );
        const overdue = isRiskOverdue(selectedRisk);
        const projectName =
          projectNameById.get(selectedRisk.projectId) ?? selectedRisk.projectId;

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="risk-detail-title"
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
                    id="risk-detail-title"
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

              <RecordDetailTabs
                activeTab={detailTab}
                onTabChange={setDetailTab}
                historyCount={selectedRiskHistory.length}
                idPrefix="risk-detail"
              />

              <div className="subtle-scroll flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
                {detailTab === 'history' ? (
                  <div
                    id="risk-detail-panel-history"
                    role="tabpanel"
                    aria-labelledby="risk-detail-tab-history"
                    className="animate-content-enter"
                  >
                    <HistoryTimeline
                      entries={selectedRiskHistory}
                      variant="compact"
                      showCoverageNote
                      emptyTitle={`No demo history for ${selectedRisk.id}`}
                      emptyDescription="No demo sample events have been seeded for this risk record yet. Real risk-scoring audit history is not stored in this static prototype."
                    />
                  </div>
                ) : (
                <div
                  id="risk-detail-panel-details"
                  role="tabpanel"
                  aria-labelledby="risk-detail-tab-details"
                  className="animate-content-enter space-y-4"
                >
                {/* Inherent Risk Rating */}
                <section className="rounded-xl border border-[#ECEFED] bg-[#FAFBFB] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#52615A]">
                        Inherent Risk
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
                        htmlFor="drawer-treatment"
                        className="mb-1.5 block text-[13px] font-medium text-[#2A3831]"
                      >
                        Update treatment status
                      </label>
                      <select
                        id="drawer-treatment"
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
                )}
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
