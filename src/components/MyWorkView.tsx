import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  ClipboardCheck,
  FlaskConical,
  MessageSquareWarning,
  RotateCcw,
  Search,
} from 'lucide-react';
import type {
  ControlTestItem,
  ControlTestResult,
  ControlTestReviewNote,
  ControlTestReviewNoteStatus,
} from '../types/grc';
import {
  EmptyState,
  FilterBar,
  FilterSearchInput,
  FilterSelect,
  StatusBadge,
  SummaryCard,
  TableLoadingSkeleton,
} from './ui/DesignSystem';
import type { BadgeTone } from './ui/DesignSystem';

export type MyWorkTabId = 'assigned' | 'reviews' | 'notes';

export interface MyWorkReviewNoteRow {
  note: ControlTestReviewNote;
  test: ControlTestItem;
}

export interface MyWorkQueues {
  assignedTests: ControlTestItem[];
  reviewsWaiting: ControlTestItem[];
  reviewNotes: MyWorkReviewNoteRow[];
  openReviewNotesCount: number;
}

export interface MyWorkViewProps {
  controlTests: ControlTestItem[];
  projectNameById: Map<string, string>;
  currentActorName: string;
  canReviewTests: boolean;
  canOpenControlTesting: boolean;
  scopeLabel?: string;
  onToggleReviewNoteStatus: (testId: string, noteId: string) => void;
  onOpenControlTesting: () => void;
}

const TEST_RESULT_TONE: Record<ControlTestResult, BadgeTone> = {
  Pass: 'success',
  Fail: 'danger',
  Partial: 'warning',
  'In Review': 'indigo',
  'Not Tested': 'neutral',
};

const NOTE_STATUS_TONE: Record<ControlTestReviewNoteStatus, BadgeTone> = {
  Open: 'warning',
  Resolved: 'success',
};

function normalizeActor(value?: string): string {
  return (value ?? '').trim().toLowerCase();
}

function includesNeedle(
  needle: string,
  values: (string | undefined)[],
): boolean {
  return values.some((value) => value?.toLowerCase().includes(needle));
}

function formatShortDate(isoDate?: string): string {
  if (!isoDate) return '—';
  return isoDate;
}

function formatProjectNames(
  projectIds: string[],
  projectNameById: Map<string, string>,
): string {
  if (projectIds.length === 0) return '—';
  return projectIds.map((pid) => projectNameById.get(pid) ?? pid).join(', ');
}

/**
 * Pure queue derivation helper for My Work.
 * Expects `scopedControlTests` already filtered to the active role's project scope.
 */
export function deriveMyWorkQueues(
  scopedControlTests: ControlTestItem[],
  currentActorName: string,
  canReviewTests: boolean,
): MyWorkQueues {
  const actorKey = normalizeActor(currentActorName);

  const assignedTests = scopedControlTests.filter(
    (test) => normalizeActor(test.tester) === actorKey,
  );

  const reviewsWaiting = canReviewTests
    ? scopedControlTests.filter((test) => {
        if (test.result !== 'In Review') return false;
        // Never allow a tester to review their own test.
        if (normalizeActor(test.tester) === actorKey) return false;
        const reviewerKey = normalizeActor(test.reviewer);
        // Assigned directly to actor, or unassigned when workflow permits claiming reviews.
        return reviewerKey === '' || reviewerKey === actorKey;
      })
    : [];

  const reviewNotes: MyWorkReviewNoteRow[] = [];
  for (const test of assignedTests) {
    if (!test.reviewNotes || test.reviewNotes.length === 0) continue;
    for (const note of test.reviewNotes) {
      reviewNotes.push({ note, test });
    }
  }

  // Open notes first, then newest date first.
  reviewNotes.sort((a, b) => {
    if (a.note.status !== b.note.status) {
      return a.note.status === 'Open' ? -1 : 1;
    }
    return b.note.date.localeCompare(a.note.date);
  });

  const openReviewNotesCount = reviewNotes.filter(
    (row) => row.note.status === 'Open',
  ).length;

  return {
    assignedTests,
    reviewsWaiting,
    reviewNotes,
    openReviewNotesCount,
  };
}

export function MyWorkView({
  controlTests,
  projectNameById,
  currentActorName,
  canReviewTests,
  canOpenControlTesting,
  scopeLabel,
  onToggleReviewNoteStatus,
  onOpenControlTesting,
}: MyWorkViewProps) {
  const [activeTab, setActiveTab] = useState<MyWorkTabId>('assigned');
  const [searchQuery, setSearchQuery] = useState('');
  const [assignedResultFilter, setAssignedResultFilter] = useState('All');
  const [reviewAssignmentFilter, setReviewAssignmentFilter] = useState('All');
  const [noteStatusFilter, setNoteStatusFilter] = useState('All');
  const [isLoading, setIsLoading] = useState(false);

  // Brief simulated loading state consistent with existing workspace pages
  useEffect(() => {
    setIsLoading(true);
    const timer = window.setTimeout(() => setIsLoading(false), 150);
    return () => window.clearTimeout(timer);
  }, [activeTab, currentActorName]);

  const queues = useMemo(
    () => deriveMyWorkQueues(controlTests, currentActorName, canReviewTests),
    [canReviewTests, controlTests, currentActorName],
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredAssigned = useMemo(() => {
    return queues.assignedTests.filter((test) => {
      if (
        assignedResultFilter !== 'All' &&
        test.result !== assignedResultFilter
      ) {
        return false;
      }
      if (!normalizedQuery) return true;
      const projectLabel = formatProjectNames(test.projectIds, projectNameById);
      return includesNeedle(normalizedQuery, [
        test.id,
        test.controlCode,
        test.controlName,
        test.cycle,
        test.result,
        test.reviewer,
        projectLabel,
        ...test.projectIds,
      ]);
    });
  }, [assignedResultFilter, normalizedQuery, projectNameById, queues.assignedTests]);

  const filteredReviews = useMemo(() => {
    const actorKey = normalizeActor(currentActorName);
    return queues.reviewsWaiting.filter((test) => {
      const isDirect = normalizeActor(test.reviewer) === actorKey;
      if (reviewAssignmentFilter === 'Direct' && !isDirect) return false;
      if (reviewAssignmentFilter === 'Unassigned' && isDirect) return false;
      if (!normalizedQuery) return true;
      const projectLabel = formatProjectNames(test.projectIds, projectNameById);
      return includesNeedle(normalizedQuery, [
        test.id,
        test.controlCode,
        test.controlName,
        test.cycle,
        test.tester,
        test.reviewer,
        projectLabel,
        ...test.projectIds,
      ]);
    });
  }, [
    currentActorName,
    normalizedQuery,
    projectNameById,
    queues.reviewsWaiting,
    reviewAssignmentFilter,
  ]);

  const filteredNotes = useMemo(() => {
    return queues.reviewNotes.filter(({ note, test }) => {
      if (noteStatusFilter !== 'All' && note.status !== noteStatusFilter) {
        return false;
      }
      if (!normalizedQuery) return true;
      const projectLabel = formatProjectNames(test.projectIds, projectNameById);
      return includesNeedle(normalizedQuery, [
        note.id,
        note.body,
        note.author,
        note.status,
        test.id,
        test.controlCode,
        test.controlName,
        projectLabel,
        ...test.projectIds,
      ]);
    });
  }, [normalizedQuery, noteStatusFilter, projectNameById, queues.reviewNotes]);

  const hasActiveFilters = useMemo(() => {
    if (searchQuery.trim().length > 0) return true;
    if (activeTab === 'assigned') return assignedResultFilter !== 'All';
    if (activeTab === 'reviews') return reviewAssignmentFilter !== 'All';
    return noteStatusFilter !== 'All';
  }, [
    activeTab,
    assignedResultFilter,
    noteStatusFilter,
    reviewAssignmentFilter,
    searchQuery,
  ]);

  const handleResetFilters = () => {
    setSearchQuery('');
    if (activeTab === 'assigned') setAssignedResultFilter('All');
    if (activeTab === 'reviews') setReviewAssignmentFilter('All');
    if (activeTab === 'notes') setNoteStatusFilter('All');
  };

  const handleSwitchTab = (tab: MyWorkTabId) => {
    setActiveTab(tab);
    setSearchQuery('');
  };

  const tabs: { id: MyWorkTabId; label: string; count: number }[] = [
    {
      id: 'assigned',
      label: 'Assigned Tests',
      count: queues.assignedTests.length,
    },
    {
      id: 'reviews',
      label: 'Reviews Waiting for You',
      count: queues.reviewsWaiting.length,
    },
    {
      id: 'notes',
      label: 'Open Review Notes',
      count: queues.openReviewNotesCount,
    },
  ];

  const actorKey = normalizeActor(currentActorName);

  const renderOpenTestButton = (compact = false) =>
    canOpenControlTesting ? (
      <button
        type="button"
        onClick={onOpenControlTesting}
        className={`inline-flex shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-[#DCE4DF] bg-white font-semibold text-[#2A3831] transition-colors hover:border-[#118253]/45 hover:bg-[#ECF7F1] hover:text-[#0C6842] ${
          compact ? 'px-2 py-1 text-[11.5px]' : 'px-2.5 py-1 text-[11.5px]'
        }`}
      >
        <span>{compact ? 'Open' : 'Open Test'}</span>
        <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2.2} />
      </button>
    ) : null;

  return (
    <div className="space-y-4">
      {/* Compact KPI summary row */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
        <SummaryCard
          period={`Tester · ${currentActorName}`}
          value={queues.assignedTests.length}
          label="Assigned Tests"
          tone="default"
          onClick={() => handleSwitchTab('assigned')}
        />
        <SummaryCard
          period={scopeLabel ?? 'Pending independent review'}
          value={queues.reviewsWaiting.length}
          label="Reviews Waiting for You"
          tone="soft-indigo"
          onClick={() => handleSwitchTab('reviews')}
        />
        <div className="col-span-2 sm:col-span-1">
          <SummaryCard
            period="Unresolved notes on your tests"
            value={queues.openReviewNotesCount}
            label="Open Review Notes"
            tone="soft-green"
            onClick={() => handleSwitchTab('notes')}
          />
        </div>
      </div>

      {/* Responsive queue tabs */}
      <div
        role="tablist"
        aria-label="My Work queues"
        className="grid grid-cols-1 gap-1.5 rounded-2xl border border-[#E5EAE7] bg-white p-2 shadow-[var(--shadow-panel)] sm:flex sm:flex-wrap sm:items-center"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => handleSwitchTab(tab.id)}
              className={`inline-flex min-w-0 items-center justify-between gap-2 rounded-xl px-3 py-2 text-[12.5px] font-medium transition-colors sm:justify-center ${
                isActive
                  ? 'bg-[#118253] text-white shadow-sm'
                  : 'bg-[#F5F7F6] text-[#37463F] hover:bg-[#ECF7F1] hover:text-[#0C6842]'
              }`}
            >
              <span className="truncate">{tab.label}</span>
              <span
                className={`shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                  isActive
                    ? 'bg-white/20 text-white'
                    : 'bg-white text-[#5C6B64]'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Search & filter bar */}
      <FilterBar
        hasActiveFilters={hasActiveFilters}
        onReset={handleResetFilters}
        resetLabel="Clear filters"
      >
        <FilterSearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder={
            activeTab === 'assigned'
              ? 'Search assigned tests...'
              : activeTab === 'reviews'
                ? 'Search pending reviews...'
                : 'Search review notes...'
          }
          ariaLabel="Search within active My Work queue"
        />

        {activeTab === 'assigned' && (
          <FilterSelect
            label="Result"
            value={assignedResultFilter}
            onChange={setAssignedResultFilter}
            options={[
              { value: 'All', label: 'All Results' },
              { value: 'Not Tested', label: 'Not Tested' },
              { value: 'In Review', label: 'In Review' },
              { value: 'Pass', label: 'Pass' },
              { value: 'Partial', label: 'Partial' },
              { value: 'Fail', label: 'Fail' },
            ]}
          />
        )}

        {activeTab === 'reviews' && (
          <FilterSelect
            label="Assignment"
            value={reviewAssignmentFilter}
            onChange={setReviewAssignmentFilter}
            options={[
              { value: 'All', label: 'All Eligible' },
              { value: 'Direct', label: 'Assigned to You' },
              { value: 'Unassigned', label: 'Unassigned' },
            ]}
          />
        )}

        {activeTab === 'notes' && (
          <FilterSelect
            label="Status"
            value={noteStatusFilter}
            onChange={setNoteStatusFilter}
            options={[
              { value: 'All', label: 'All Notes' },
              { value: 'Open', label: 'Open' },
              { value: 'Resolved', label: 'Resolved' },
            ]}
          />
        )}
      </FilterBar>

      {/* Active queue panel */}
      <section className="overflow-hidden rounded-2xl border border-[#E5EAE7] bg-white shadow-[var(--shadow-panel)]">
        <div key={activeTab} className="animate-tab-enter">
        {isLoading ? (
          <TableLoadingSkeleton rows={4} />
        ) : activeTab === 'assigned' ? (
          queues.assignedTests.length === 0 ? (
            <EmptyState
              icon={FlaskConical}
              title="No assigned control tests"
              description={`There are currently no control tests assigned to ${currentActorName} within your visible project scope.`}
              actionLabel={
                canOpenControlTesting ? 'Open Control Testing' : undefined
              }
              onAction={
                canOpenControlTesting ? onOpenControlTesting : undefined
              }
            />
          ) : filteredAssigned.length === 0 ? (
            <EmptyState
              icon={Search}
              title="No matching tests found"
              description="No assigned tests matched your current search or result filter."
              actionLabel="Clear filters"
              onAction={handleResetFilters}
            />
          ) : (
            <>
              {/* Desktop & Tablet Table */}
              <div className="hidden overflow-x-auto subtle-scroll md:block">
                <table className="w-full table-fixed border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[#ECEFED] bg-[#F7F9F8] text-[11px] font-semibold text-[#5C6B64]">
                      <th className="w-[12%] py-2.5 pl-4 pr-2 lg:w-[11%]">
                        Test ID
                      </th>
                      <th className="w-[27%] px-2 py-2.5 lg:w-[20%]">
                        Control
                      </th>
                      <th className="hidden px-2 py-2.5 lg:table-cell lg:w-[16%]">
                        Project
                      </th>
                      <th className="w-[15%] px-2 py-2.5 lg:w-[14%]">
                        Cycle
                      </th>
                      <th className="w-[15%] px-2 py-2.5 lg:w-[12%]">
                        Result
                      </th>
                      <th className="w-[14%] px-2 py-2.5 lg:w-[14%]">
                        Tested
                      </th>
                      <th className="w-[17%] py-2.5 pl-1.5 pr-4 text-right lg:w-[13%]">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2F0] text-[12.5px]">
                    {filteredAssigned.map((test) => {
                      const projectText = formatProjectNames(
                        test.projectIds,
                        projectNameById,
                      );
                      return (
                        <tr
                          key={test.id}
                          className="align-middle transition-colors hover:bg-[#F6FAF8]"
                        >
                          <td className="overflow-hidden py-3 pl-4 pr-2 font-mono text-[11.5px] font-semibold text-[#118253] tabular-nums">
                            <span className="block truncate">{test.id}</span>
                          </td>
                          <td className="min-w-0 overflow-hidden px-2 py-3">
                            <p
                              title={`${test.controlCode} · ${test.controlName}`}
                              className="truncate font-medium text-[#141F1A]"
                            >
                              <span className="font-mono text-[11.5px] text-[#37463F]">
                                {test.controlCode}
                              </span>{' '}
                              · {test.controlName}
                            </p>
                            <p className="mt-0.5 truncate text-[11px] text-[#6C7B74] lg:hidden">
                              {projectText}
                            </p>
                          </td>
                          <td className="hidden min-w-0 overflow-hidden px-2 py-3 text-[#37463F] lg:table-cell">
                            <span
                              title={projectText}
                              className="block truncate"
                            >
                              {projectText}
                            </span>
                          </td>
                          <td className="overflow-hidden px-2 py-3 text-[#37463F]">
                            <span className="block truncate">
                              {test.cycle} · R{test.testingRound}
                            </span>
                          </td>
                          <td className="overflow-hidden px-2 py-3">
                            <StatusBadge
                              label={test.result}
                              tone={TEST_RESULT_TONE[test.result]}
                            />
                          </td>
                          <td className="overflow-hidden px-2 py-3 font-mono text-[11.5px] text-[#5C6B64] tabular-nums">
                            <span className="block truncate">
                              {formatShortDate(test.testedDate)}
                            </span>
                          </td>
                          <td className="py-3 pl-1.5 pr-4 text-right">
                            {renderOpenTestButton(true)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Stacked Cards */}
              <div className="divide-y divide-[#EEF2F0] md:hidden">
                {filteredAssigned.map((test) => {
                  const projectText = formatProjectNames(
                    test.projectIds,
                    projectNameById,
                  );
                  return (
                    <article key={test.id} className="space-y-2 px-4 py-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-[12px] font-semibold text-[#118253] tabular-nums">
                          {test.id}
                        </span>
                        <StatusBadge
                          label={test.result}
                          tone={TEST_RESULT_TONE[test.result]}
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-medium leading-snug text-[#141F1A]">
                          <span className="font-mono text-[12px] text-[#37463F]">
                            {test.controlCode}
                          </span>{' '}
                          · {test.controlName}
                        </p>
                        <p className="mt-1 text-[11.5px] text-[#6C7B74]">
                          {projectText}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11.5px] text-[#5C6B64]">
                        <span className="tabular-nums">
                          {test.cycle} · R{test.testingRound} · Tested{' '}
                          {formatShortDate(test.testedDate)}
                        </span>
                        {renderOpenTestButton(false)}
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )
        ) : activeTab === 'reviews' ? (
          queues.reviewsWaiting.length === 0 ? (
            <EmptyState
              icon={ClipboardCheck}
              title="No reviews waiting for you"
              description="There are no control tests awaiting your independent review in your current project scope."
              actionLabel={
                canOpenControlTesting ? 'Open Control Testing' : undefined
              }
              onAction={
                canOpenControlTesting ? onOpenControlTesting : undefined
              }
            />
          ) : filteredReviews.length === 0 ? (
            <EmptyState
              icon={Search}
              title="No matching reviews found"
              description="No pending reviews matched your current search or assignment filter."
              actionLabel="Clear filters"
              onAction={handleResetFilters}
            />
          ) : (
            <>
              {/* Desktop & Tablet Table */}
              <div className="hidden overflow-x-auto subtle-scroll md:block">
                <table className="w-full table-fixed border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[#ECEFED] bg-[#F7F9F8] text-[11px] font-semibold text-[#5C6B64]">
                      <th className="w-[12%] py-2.5 pl-4 pr-2 lg:w-[10%]">
                        Test ID
                      </th>
                      <th className="w-[29%] px-2 py-2.5 lg:w-[24%]">
                        Control
                      </th>
                      <th className="hidden px-2 py-2.5 lg:table-cell lg:w-[19%]">
                        Project
                      </th>
                      <th className="w-[21%] px-2 py-2.5 lg:w-[17%]">
                        Tester
                      </th>
                      <th className="w-[17%] px-2 py-2.5 lg:w-[13%]">
                        Status
                      </th>
                      <th className="w-[21%] py-2.5 pl-1.5 pr-4 text-right lg:w-[17%]">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2F0] text-[12.5px]">
                    {filteredReviews.map((test) => {
                      const projectText = formatProjectNames(
                        test.projectIds,
                        projectNameById,
                      );
                      const isDirect =
                        normalizeActor(test.reviewer) === actorKey;
                      return (
                        <tr
                          key={test.id}
                          className="align-middle transition-colors hover:bg-[#F6FAF8]"
                        >
                          <td className="overflow-hidden py-3 pl-4 pr-2 font-mono text-[11.5px] font-semibold text-[#118253] tabular-nums">
                            <span className="block truncate">{test.id}</span>
                          </td>
                          <td className="min-w-0 overflow-hidden px-2 py-3">
                            <p
                              title={`${test.controlCode} · ${test.controlName}`}
                              className="truncate font-medium text-[#141F1A]"
                            >
                              <span className="font-mono text-[11.5px] text-[#37463F]">
                                {test.controlCode}
                              </span>{' '}
                              · {test.controlName}
                            </p>
                            <p className="mt-0.5 truncate text-[11px] text-[#6C7B74] lg:hidden">
                              {projectText}
                            </p>
                          </td>
                          <td className="hidden min-w-0 overflow-hidden px-2 py-3 text-[#37463F] lg:table-cell">
                            <span
                              title={projectText}
                              className="block truncate"
                            >
                              {projectText}
                            </span>
                          </td>
                          <td className="min-w-0 overflow-hidden px-2 py-3">
                            <p className="truncate font-medium text-[#141F1A]">
                              {test.tester}
                            </p>
                            <p className="mt-0.5 truncate text-[11px] text-[#6C7B74]">
                              {isDirect
                                ? 'Assigned to you'
                                : 'Unassigned · open review'}
                            </p>
                          </td>
                          <td className="overflow-hidden px-2 py-3">
                            <StatusBadge
                              label={test.result}
                              tone={TEST_RESULT_TONE[test.result]}
                            />
                          </td>
                          <td className="py-3 pl-1.5 pr-4 text-right">
                            {renderOpenTestButton(false)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Stacked Cards */}
              <div className="divide-y divide-[#EEF2F0] md:hidden">
                {filteredReviews.map((test) => {
                  const projectText = formatProjectNames(
                    test.projectIds,
                    projectNameById,
                  );
                  const isDirect = normalizeActor(test.reviewer) === actorKey;
                  return (
                    <article key={test.id} className="space-y-2 px-4 py-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-[12px] font-semibold text-[#118253] tabular-nums">
                          {test.id}
                        </span>
                        <StatusBadge
                          label={test.result}
                          tone={TEST_RESULT_TONE[test.result]}
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-medium leading-snug text-[#141F1A]">
                          <span className="font-mono text-[12px] text-[#37463F]">
                            {test.controlCode}
                          </span>{' '}
                          · {test.controlName}
                        </p>
                        <p className="mt-1 text-[11.5px] text-[#6C7B74]">
                          {projectText}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11.5px] text-[#5C6B64]">
                        <span>
                          Tester: <strong className="text-[#141F1A]">{test.tester}</strong>{' '}
                          · {isDirect ? 'Assigned to you' : 'Unassigned'}
                        </span>
                        {renderOpenTestButton(false)}
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )
        ) : queues.reviewNotes.length === 0 ? (
          <EmptyState
            icon={MessageSquareWarning}
            title="No review notes on your tests"
            description={`There are currently no reviewer notes attached to tests assigned to ${currentActorName}.`}
          />
        ) : filteredNotes.length === 0 ? (
          <EmptyState
            icon={Search}
            title="No matching review notes"
            description="No review notes matched your current search or status filter."
            actionLabel="Clear filters"
            onAction={handleResetFilters}
          />
        ) : (
          <>
            {/* Desktop & Tablet Table */}
            <div className="hidden overflow-x-auto subtle-scroll md:block">
              <table className="w-full table-fixed border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#ECEFED] bg-[#F7F9F8] text-[11px] font-semibold text-[#5C6B64]">
                    <th className="w-[31%] py-2.5 pl-4 pr-2 lg:w-[27%]">
                      Note
                    </th>
                    <th className="w-[16%] px-2 py-2.5 lg:w-[13%]">
                      Test ID
                    </th>
                    <th className="hidden px-2 py-2.5 lg:table-cell lg:w-[16%]">
                      Project
                    </th>
                    <th className="w-[16%] px-2 py-2.5 lg:w-[12%]">
                      Raised By
                    </th>
                    <th className="w-[13%] px-2 py-2.5 lg:w-[10%]">
                      Status
                    </th>
                    <th className="w-[24%] py-2.5 pl-1.5 pr-4 text-right lg:w-[22%]">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F0] text-[12.5px]">
                  {filteredNotes.map(({ note, test }) => {
                    const projectText = formatProjectNames(
                      test.projectIds,
                      projectNameById,
                    );
                    const isOpen = note.status === 'Open';
                    return (
                      <tr
                        key={`${test.id}-${note.id}`}
                        className="align-top transition-colors hover:bg-[#F6FAF8]"
                      >
                        <td className="min-w-0 overflow-hidden py-3 pl-4 pr-2">
                          <p
                            title={note.body}
                            className="line-clamp-2 text-[12.5px] leading-snug text-[#141F1A]"
                          >
                            {note.body}
                          </p>
                          <p className="mt-1 truncate text-[11px] text-[#6C7B74] lg:hidden">
                            {projectText}
                          </p>
                        </td>
                        <td className="min-w-0 overflow-hidden px-2 py-3">
                          <p className="truncate font-mono text-[11.5px] font-semibold text-[#118253] tabular-nums">
                            {test.id}
                          </p>
                          <p className="mt-0.5 truncate font-mono text-[11px] text-[#5C6B64]">
                            {test.controlCode}
                          </p>
                        </td>
                        <td className="hidden min-w-0 overflow-hidden px-2 py-3 text-[#37463F] lg:table-cell">
                          <span title={projectText} className="block truncate">
                            {projectText}
                          </span>
                        </td>
                        <td className="min-w-0 overflow-hidden px-2 py-3">
                          <p className="truncate font-medium text-[#141F1A]">
                            {note.author}
                          </p>
                          <p className="mt-0.5 truncate font-mono text-[11px] text-[#6C7B74] tabular-nums">
                            {note.date}
                          </p>
                        </td>
                        <td className="overflow-hidden px-2 py-3">
                          <StatusBadge
                            label={note.status}
                            tone={NOTE_STATUS_TONE[note.status]}
                          />
                        </td>
                        <td className="py-3 pl-1.5 pr-4 text-right">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                onToggleReviewNoteStatus(test.id, note.id)
                              }
                              className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1 text-[11.5px] font-semibold transition-colors ${
                                isOpen
                                  ? 'bg-[#118253] text-white hover:bg-[#0C6842]'
                                  : 'border border-[#DCE4DF] bg-white text-[#2A3831] hover:border-[#118253]/45 hover:bg-[#ECF7F1] hover:text-[#0C6842]'
                              }`}
                            >
                              {isOpen ? (
                                <>
                                  <CheckCircle2
                                    className="h-3.5 w-3.5"
                                    strokeWidth={2.2}
                                  />
                                  <span>Mark Addressed</span>
                                </>
                              ) : (
                                <>
                                  <RotateCcw
                                    className="h-3.5 w-3.5"
                                    strokeWidth={2.2}
                                  />
                                  <span>Reopen</span>
                                </>
                              )}
                            </button>
                            {renderOpenTestButton(true)}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Stacked Cards */}
            <div className="divide-y divide-[#EEF2F0] md:hidden">
              {filteredNotes.map(({ note, test }) => {
                const projectText = formatProjectNames(
                  test.projectIds,
                  projectNameById,
                );
                const isOpen = note.status === 'Open';
                return (
                  <article
                    key={`${test.id}-${note.id}`}
                    className="space-y-2.5 px-4 py-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[12px] font-semibold text-[#118253] tabular-nums">
                        {test.id} · {test.controlCode}
                      </span>
                      <StatusBadge
                        label={note.status}
                        tone={NOTE_STATUS_TONE[note.status]}
                      />
                    </div>
                    <p className="text-[13px] leading-snug text-[#141F1A]">
                      {note.body}
                    </p>
                    <div className="space-y-0.5 text-[11.5px] text-[#6C7B74]">
                      <p>{projectText}</p>
                      <p>
                        Raised by{' '}
                        <strong className="text-[#141F1A]">
                          {note.author}
                        </strong>{' '}
                        · <span className="font-mono tabular-nums">{note.date}</span>
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          onToggleReviewNoteStatus(test.id, note.id)
                        }
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[12px] font-semibold transition-colors ${
                          isOpen
                            ? 'bg-[#118253] text-white hover:bg-[#0C6842]'
                            : 'border border-[#DCE4DF] bg-white text-[#2A3831] hover:border-[#118253]/45 hover:bg-[#ECF7F1] hover:text-[#0C6842]'
                        }`}
                      >
                        {isOpen ? (
                          <>
                            <CheckCircle2
                              className="h-3.5 w-3.5"
                              strokeWidth={2.2}
                            />
                            <span>Mark Addressed</span>
                          </>
                        ) : (
                          <>
                            <RotateCcw
                              className="h-3.5 w-3.5"
                              strokeWidth={2.2}
                            />
                            <span>Reopen</span>
                          </>
                        )}
                      </button>
                      {renderOpenTestButton(false)}
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}
        </div>
      </section>

      <p className="text-[11.5px] text-[#6C7B74]">
        Prototype preview: review note status updates apply to local demo state
        only without server-side persistence or sign-off blocking.
      </p>
    </div>
  );
}
