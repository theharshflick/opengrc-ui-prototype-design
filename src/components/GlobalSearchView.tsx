import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Search } from 'lucide-react';
import type {
  ControlItem,
  ControlTestItem,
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
  getRiskSeverityFromScore,
  resolveRiskScaleForProject,
} from '../utils/risk';
import {
  getProjectStatusLabel,
  getProjectStatusTone,
} from '../utils/projectLifecycle';
import {
  EmptyState,
  FilterSearchInput,
  StatusBadge,
  TableLoadingSkeleton,
} from './ui/DesignSystem';
import type { BadgeTone } from './ui/DesignSystem';

export type SearchCategory =
  | 'All'
  | 'Projects'
  | 'Risks'
  | 'Controls'
  | 'Tests'
  | 'Issues & Actions';

interface SearchResultItem {
  key: string;
  category: Exclude<SearchCategory, 'All'>;
  code: string;
  title: string;
  project: string;
  status: string;
  statusTone: BadgeTone;
  targetView: NavItemId;
}

interface GlobalSearchViewProps {
  query: string;
  onQueryChange: (nextQuery: string) => void;
  onSubmitQuery: (nextQuery: string) => void;
  onClearQuery: () => void;
  projects: ProjectItem[];
  risks: RiskItem[];
  controls: ControlItem[];
  controlTests: ControlTestItem[];
  issues: IssueActionItem[];
  projectNameById: Map<string, string>;
  projectTypes?: ProjectTypeConfig[];
  riskScaleConfig?: RiskScaleConfig;
  allowedViewIds: Set<NavItemId>;
  scopeLabel?: string;
  onNavigate: (view: NavItemId) => void;
  onRestrictedNavigate?: () => void;
}

const CATEGORIES: {
  id: SearchCategory;
  label: string;
}[] = [
  { id: 'All', label: 'All' },
  { id: 'Projects', label: 'Projects' },
  { id: 'Risks', label: 'Risks' },
  { id: 'Controls', label: 'Controls' },
  { id: 'Tests', label: 'Tests' },
  { id: 'Issues & Actions', label: 'Issues & Actions' },
];

const CATEGORY_TONE: Record<Exclude<SearchCategory, 'All'>, BadgeTone> = {
  Projects: 'info',
  Risks: 'warning',
  Controls: 'success',
  Tests: 'indigo',
  'Issues & Actions': 'danger',
};

function projectStatusTone(status: ProjectItem['status']): BadgeTone {
  return getProjectStatusTone(status);
}

function riskStatusTone(severity: RiskItem['severity']): BadgeTone {
  if (severity === 'High') return 'danger';
  if (severity === 'Medium') return 'warning';
  return 'success';
}

function controlStatusTone(
  effectiveness: ControlItem['effectiveness'],
): BadgeTone {
  if (effectiveness === 'Effective') return 'success';
  if (effectiveness === 'Ineffective') return 'danger';
  if (effectiveness === 'Partially Effective') return 'warning';
  return 'neutral';
}

function testStatusTone(result: ControlTestItem['result']): BadgeTone {
  if (result === 'Pass') return 'success';
  if (result === 'Fail') return 'danger';
  if (result === 'Partial') return 'warning';
  if (result === 'In Review') return 'indigo';
  return 'neutral';
}

function issueStatusTone(status: IssueActionItem['status']): BadgeTone {
  if (status === 'Resolved') return 'success';
  if (status === 'Overdue') return 'danger';
  return 'warning';
}

function includesQuery(needle: string, fields: (string | undefined)[]): boolean {
  return fields.some((field) => field?.toLowerCase().includes(needle));
}

export function GlobalSearchView({
  query,
  onQueryChange,
  onSubmitQuery,
  onClearQuery,
  projects,
  risks,
  controls,
  controlTests,
  issues,
  projectNameById,
  projectTypes,
  riskScaleConfig = DEFAULT_RISK_SCALE_CONFIG,
  allowedViewIds,
  scopeLabel,
  onNavigate,
  onRestrictedNavigate,
}: GlobalSearchViewProps) {
  const scaleByProjectId = useMemo(() => {
    const map = new Map<string, ReturnType<typeof resolveRiskScaleForProject>>();
    for (const p of projects) {
      map.set(p.id, resolveRiskScaleForProject(p, projectTypes, riskScaleConfig));
    }
    return map;
  }, [projectTypes, projects, riskScaleConfig]);
  const [selectedCategory, setSelectedCategory] =
    useState<SearchCategory>('All');
  const [isLoading, setIsLoading] = useState(false);

  const normalizedQuery = query.trim().toLowerCase();

  // Brief simulated loading state on query submission
  useEffect(() => {
    if (!normalizedQuery) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    const timer = window.setTimeout(() => setIsLoading(false), 160);
    return () => window.clearTimeout(timer);
  }, [normalizedQuery]);

  // Reset category to All when query is cleared
  useEffect(() => {
    if (!normalizedQuery && selectedCategory !== 'All') {
      setSelectedCategory('All');
    }
  }, [normalizedQuery, selectedCategory]);

  const allResults = useMemo<SearchResultItem[]>(() => {
    if (!normalizedQuery) return [];
    const items: SearchResultItem[] = [];

    if (allowedViewIds.has('projects')) {
      for (const project of projects) {
        if (
          includesQuery(normalizedQuery, [
            project.id,
            project.name,
            project.framework,
            project.type,
            project.owner,
            project.status,
            getProjectStatusLabel(project.status),
          ])
        ) {
          items.push({
            key: `project-${project.id}`,
            category: 'Projects',
            code: project.id,
            title: project.name,
            project: project.framework,
            status: getProjectStatusLabel(project.status),
            statusTone: projectStatusTone(project.status),
            targetView: 'projects',
          });
        }
      }
    }

    if (allowedViewIds.has('risk-register')) {
      for (const risk of risks) {
        const projectName =
          projectNameById.get(risk.projectId) ?? risk.projectId;
        const resolvedScale =
          scaleByProjectId.get(risk.projectId)?.config ?? riskScaleConfig;
        const severity = getRiskSeverityFromScore(
          calculateRiskScore(risk.likelihood, risk.impact),
          resolvedScale,
        );
        if (
          includesQuery(normalizedQuery, [
            risk.id,
            risk.title,
            risk.category,
            risk.owner,
            risk.projectId,
            projectName,
            risk.linkedControl,
            severity,
            risk.treatment,
          ])
        ) {
          items.push({
            key: `risk-${risk.id}`,
            category: 'Risks',
            code: risk.id,
            title: risk.title,
            project: projectName,
            status: severity,
            statusTone: riskStatusTone(severity),
            targetView: 'risk-register',
          });
        }
      }
    }

    if (allowedViewIds.has('controls')) {
      for (const control of controls) {
        const projectNames = control.projectIds
          .map((pid) => projectNameById.get(pid) ?? pid)
          .join(', ');
        if (
          includesQuery(normalizedQuery, [
            control.id,
            control.code,
            control.name,
            control.domain,
            control.frameworks,
            control.owner,
            control.effectiveness,
            ...control.projectIds,
            projectNames,
          ])
        ) {
          items.push({
            key: `control-${control.id}`,
            category: 'Controls',
            code: control.code,
            title: control.name,
            project: projectNames || control.domain,
            status: control.effectiveness,
            statusTone: controlStatusTone(control.effectiveness),
            targetView: 'controls',
          });
        }
      }
    }

    if (allowedViewIds.has('control-testing')) {
      for (const test of controlTests) {
        const projectNames = test.projectIds
          .map((pid) => projectNameById.get(pid) ?? pid)
          .join(', ');
        if (
          includesQuery(normalizedQuery, [
            test.id,
            test.controlCode,
            test.controlName,
            test.cycle,
            test.tester,
            test.reviewer,
            test.result,
            ...test.projectIds,
            projectNames,
          ])
        ) {
          items.push({
            key: `test-${test.id}`,
            category: 'Tests',
            code: test.id,
            title: `${test.controlCode} · ${test.controlName}`,
            project: projectNames || test.cycle,
            status: test.result,
            statusTone: testStatusTone(test.result),
            targetView: 'control-testing',
          });
        }
      }
    }

    if (allowedViewIds.has('issues-actions')) {
      for (const issue of issues) {
        const projectName =
          projectNameById.get(issue.projectId) ?? issue.projectId;
        if (
          includesQuery(normalizedQuery, [
            issue.id,
            issue.title,
            issue.source,
            issue.owner,
            issue.projectId,
            projectName,
            issue.controlCode,
            issue.priority,
            issue.status,
          ])
        ) {
          items.push({
            key: `issue-${issue.id}`,
            category: 'Issues & Actions',
            code: issue.id,
            title: issue.title,
            project: projectName,
            status: issue.status,
            statusTone: issueStatusTone(issue.status),
            targetView: 'issues-actions',
          });
        }
      }
    }

    return items;
  }, [
    allowedViewIds,
    controlTests,
    controls,
    issues,
    normalizedQuery,
    projectNameById,
    projects,
    riskScaleConfig,
    risks,
    scaleByProjectId,
  ]);

  const countsByCategory = useMemo(() => {
    const counts: Record<SearchCategory, number> = {
      All: allResults.length,
      Projects: 0,
      Risks: 0,
      Controls: 0,
      Tests: 0,
      'Issues & Actions': 0,
    };
    for (const item of allResults) {
      counts[item.category] += 1;
    }
    return counts;
  }, [allResults]);

  const visibleResults = useMemo(() => {
    if (selectedCategory === 'All') return allResults;
    return allResults.filter((item) => item.category === selectedCategory);
  }, [allResults, selectedCategory]);

  const handleOpenResult = (item: SearchResultItem) => {
    if (!allowedViewIds.has(item.targetView)) {
      onRestrictedNavigate?.();
      return;
    }
    onNavigate(item.targetView);
  };

  return (
    <div className="space-y-4">
      {/* Search bar & query summary */}
      <section className="rounded-2xl border border-[#E5EAE7] bg-white p-4 shadow-[var(--shadow-panel)] sm:p-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSubmitQuery(query);
          }}
          className="flex flex-col gap-2.5 sm:flex-row sm:items-center"
        >
          <FilterSearchInput
            value={query}
            onChange={onQueryChange}
            placeholder="Search records..."
            ariaLabel="Search accessible workspace records"
            className="relative flex min-w-0 flex-1 items-center rounded-xl border border-[#DFE6E2] bg-[#F6F8F7] transition-colors focus-within:border-[#118253] focus-within:bg-white"
            inputClassName="h-10 w-full rounded-xl bg-transparent pl-9 pr-8 text-[13.5px] text-[#141F1A] placeholder-[#65756E] focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#118253] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#0C6842]"
          >
            <Search className="h-3.5 w-3.5" strokeWidth={2.2} />
            <span>Search</span>
          </button>
        </form>

        {normalizedQuery && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-[#5C6B64]">
            <p>
              Showing{' '}
              <span className="font-mono font-semibold text-[#141F1A] tabular-nums">
                {visibleResults.length}
              </span>{' '}
              {visibleResults.length === 1 ? 'result' : 'results'} for{' '}
              <span className="font-semibold text-[#141F1A]">
                &ldquo;{query.trim()}&rdquo;
              </span>
              {selectedCategory !== 'All' && (
                <span> in {selectedCategory}</span>
              )}
            </p>
            {scopeLabel && (
              <span className="text-[11.5px] text-[#6C7B74]">{scopeLabel}</span>
            )}
          </div>
        )}
      </section>

      {/* Category filter tabs (shown when a query is active) */}
      {normalizedQuery && (
        <div
          role="tablist"
          aria-label="Filter search results by category"
          className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[#E5EAE7] bg-white p-2 shadow-[var(--shadow-panel)] sm:flex sm:flex-wrap sm:items-center"
        >
          {CATEGORIES.map((category) => {
            const isActive = selectedCategory === category.id;
            const count = countsByCategory[category.id];
            return (
              <button
                key={category.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setSelectedCategory(category.id)}
                className={`inline-flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-[12.5px] font-medium transition-colors sm:justify-center ${
                  isActive
                    ? 'bg-[#118253] text-white shadow-sm'
                    : 'bg-[#F5F7F6] text-[#37463F] hover:bg-[#ECF7F1] hover:text-[#0C6842]'
                }`}
              >
                <span className="truncate">{category.label}</span>
                <span
                  className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-white text-[#5C6B64]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Results panel */}
      <section className="overflow-hidden rounded-2xl border border-[#E5EAE7] bg-white shadow-[var(--shadow-panel)]">
        {!normalizedQuery ? (
          <EmptyState
            icon={Search}
            title="Search across your accessible workspace records."
            description="Enter a project, risk, control, test cycle, or issue ID, title, owner, or framework to search records in your current role scope."
          />
        ) : isLoading ? (
          <TableLoadingSkeleton rows={5} />
        ) : visibleResults.length === 0 ? (
          <EmptyState
            icon={Search}
            title="No records found"
            description={
              selectedCategory === 'All'
                ? `No accessible records matched "${query.trim()}". Try a different keyword or clear the search.`
                : `No ${selectedCategory.toLowerCase()} matched "${query.trim()}". Switch to All categories or clear the search.`
            }
            actionLabel="Clear search"
            onAction={() => {
              setSelectedCategory('All');
              onClearQuery();
            }}
          />
        ) : (
          <div key={selectedCategory} className="animate-tab-enter">
            {/* Desktop & Tablet Table — zero horizontal scroll */}
            <div className="hidden overflow-x-auto subtle-scroll md:block">
              <table className="w-full table-fixed border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#ECEFED] bg-[#F7F9F8] text-[11px] font-semibold text-[#5C6B64]">
                    <th className="w-[22%] py-2.5 pl-4 pr-2 lg:w-[19%] xl:w-[17%]">
                      Category
                    </th>
                    <th className="w-[13%] px-2 py-2.5 lg:w-[11%] xl:w-[10%]">
                      ID / Code
                    </th>
                    <th className="w-[33%] px-2 py-2.5 lg:w-[27%] xl:w-[30%]">
                      Title
                    </th>
                    <th className="hidden px-2 py-2.5 lg:table-cell lg:w-[18%] xl:w-[20%]">
                      Project
                    </th>
                    <th className="w-[17%] px-2 py-2.5 lg:w-[14%] xl:w-[13%]">
                      Status
                    </th>
                    <th className="w-[15%] py-2.5 pl-1.5 pr-4 text-right lg:w-[11%] xl:w-[10%]">
                      Open
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F0] text-[12.5px]">
                  {visibleResults.map((item) => (
                    <tr
                      key={item.key}
                      onClick={() => handleOpenResult(item)}
                      className="cursor-pointer align-middle transition-colors hover:bg-[#F6FAF8]"
                    >
                      <td className="overflow-hidden py-3 pl-4 pr-2">
                        <StatusBadge
                          label={item.category}
                          tone={CATEGORY_TONE[item.category]}
                        />
                      </td>
                      <td className="overflow-hidden px-2 py-3 font-mono text-[11.5px] font-semibold text-[#118253] tabular-nums">
                        <span className="block truncate">{item.code}</span>
                      </td>
                      <td className="min-w-0 overflow-hidden px-2 py-3">
                        <p
                          title={item.title}
                          className="truncate font-medium text-[#141F1A]"
                        >
                            {item.title}
                          </p>
                          <p className="mt-0.5 truncate text-[11px] text-[#6C7B74] lg:hidden">
                            {item.project}
                          </p>
                        </td>
                        <td className="hidden min-w-0 overflow-hidden px-2 py-3 text-[#37463F] lg:table-cell">
                          <span
                            title={item.project}
                            className="block truncate"
                          >
                            {item.project}
                          </span>
                        </td>
                        <td className="overflow-hidden px-2 py-3">
                          <StatusBadge
                            label={item.status}
                            tone={item.statusTone}
                          />
                        </td>
                        <td
                          className="py-3 pl-1.5 pr-4 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => handleOpenResult(item)}
                            className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-[#DCE4DF] bg-white px-2.5 py-1 text-[11.5px] font-semibold text-[#2A3831] transition-colors hover:border-[#118253]/45 hover:bg-[#ECF7F1] hover:text-[#0C6842]"
                          >
                            <span>Open</span>
                            <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2.2} />
                          </button>
                        </td>
                      </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Stacked Cards */}
            <div className="divide-y divide-[#EEF2F0] md:hidden">
              {visibleResults.map((item) => (
                <article key={item.key} className="space-y-2 px-4 py-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <StatusBadge
                      label={item.category}
                      tone={CATEGORY_TONE[item.category]}
                    />
                    <StatusBadge
                      label={item.status}
                      tone={item.statusTone}
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="font-mono text-[11.5px] font-semibold text-[#118253] tabular-nums">
                      {item.code}
                    </p>
                    <p className="mt-0.5 text-[13.5px] font-medium leading-snug text-[#141F1A]">
                      {item.title}
                    </p>
                    <p className="mt-1 text-[11.5px] text-[#6C7B74]">
                      {item.project}
                    </p>
                  </div>
                  <div className="flex justify-end pt-0.5">
                    <button
                      type="button"
                      onClick={() => handleOpenResult(item)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#DCE4DF] bg-white px-3 py-1.5 text-[12px] font-semibold text-[#2A3831] transition-colors hover:border-[#118253]/45 hover:bg-[#ECF7F1] hover:text-[#0C6842]"
                    >
                      <span>Open</span>
                      <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2.2} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
