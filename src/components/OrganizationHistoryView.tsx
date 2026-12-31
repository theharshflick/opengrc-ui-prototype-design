import { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  History,
  Info,
  Layers,
  RotateCcw,
  Search,
  Shield,
} from 'lucide-react';
import {
  HISTORY_ENTITY_LABELS,
  HISTORY_SOURCE_LABELS,
  formatHistoryTimestamp,
} from '../data/historyData';
import type {
  HistoryEntityType,
  HistoryEntry,
  HistoryEventSource,
} from '../types/grc';
import { HistoryTimeline } from './HistoryTimeline';
import { StatusBadge } from './ui/DesignSystem';

interface OrganizationHistoryViewProps {
  entries: HistoryEntry[];
  scopeLabel: string;
  isAdmin: boolean;
}

const ENTITY_FILTER_OPTIONS: { value: 'all' | HistoryEntityType; label: string }[] = [
  { value: 'all', label: 'All record types' },
  { value: 'project', label: HISTORY_ENTITY_LABELS.project },
  { value: 'risk', label: HISTORY_ENTITY_LABELS.risk },
  { value: 'control', label: HISTORY_ENTITY_LABELS.control },
  { value: 'control-test', label: HISTORY_ENTITY_LABELS['control-test'] },
  { value: 'issue', label: HISTORY_ENTITY_LABELS.issue },
  { value: 'evidence', label: HISTORY_ENTITY_LABELS.evidence },
  { value: 'project-type', label: HISTORY_ENTITY_LABELS['project-type'] },
  { value: 'settings', label: HISTORY_ENTITY_LABELS.settings },
];

const SOURCE_FILTER_OPTIONS: { value: 'all' | HistoryEventSource; label: string }[] = [
  { value: 'all', label: 'All sources' },
  { value: 'demo-seed', label: HISTORY_SOURCE_LABELS['demo-seed'] },
  { value: 'metadata', label: HISTORY_SOURCE_LABELS.metadata },
  { value: 'session', label: HISTORY_SOURCE_LABELS.session },
];

const PAGE_SIZE_OPTIONS = [10, 25];

export function OrganizationHistoryView({
  entries,
  scopeLabel,
  isAdmin,
}: OrganizationHistoryViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [entityFilter, setEntityFilter] = useState<'all' | HistoryEntityType>('all');
  const [actorFilter, setActorFilter] = useState<string>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | HistoryEventSource>('all');
  const [pageSize, setPageSize] = useState<number>(10);
  const [page, setPage] = useState<number>(1);

  const visibleEntityOptions = useMemo(() => {
    if (isAdmin) return ENTITY_FILTER_OPTIONS;
    return ENTITY_FILTER_OPTIONS.filter(
      (opt) => opt.value !== 'project-type' && opt.value !== 'settings',
    );
  }, [isAdmin]);

  const actorOptions = useMemo(() => {
    const names = Array.from(new Set(entries.map((e) => e.actor))).filter(Boolean);
    names.sort((a, b) => a.localeCompare(b));
    return names;
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((entry) => {
      if (entityFilter !== 'all' && entry.entityType !== entityFilter) return false;
      if (actorFilter !== 'all' && entry.actor !== actorFilter) return false;
      if (sourceFilter !== 'all' && entry.source !== sourceFilter) return false;
      if (!q) return true;
      return (
        entry.action.toLowerCase().includes(q) ||
        entry.entityId.toLowerCase().includes(q) ||
        entry.entityLabel.toLowerCase().includes(q) ||
        entry.actor.toLowerCase().includes(q) ||
        entry.summary.toLowerCase().includes(q) ||
        (entry.reason ?? '').toLowerCase().includes(q) ||
        (entry.projectIds ?? []).some((pid) => pid.toLowerCase().includes(q))
      );
    });
  }, [actorFilter, entityFilter, entries, searchQuery, sourceFilter]);

  // Reset pagination when filters change
  useEffect(() => {
    setPage(1);
  }, [actorFilter, entityFilter, pageSize, searchQuery, sourceFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredEntries.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedEntries = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredEntries.slice(start, start + pageSize);
  }, [filteredEntries, pageSize, safePage]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    entityFilter !== 'all' ||
    actorFilter !== 'all' ||
    sourceFilter !== 'all';

  const resetFilters = () => {
    setSearchQuery('');
    setEntityFilter('all');
    setActorFilter('all');
    setSourceFilter('all');
  };

  const kpis = useMemo(() => {
    const coveredTypes = new Set(entries.map((e) => e.entityType)).size;
    const liveOrMetaCount = entries.filter(
      (e) => e.source === 'metadata' || e.source === 'session',
    ).length;
    const latestTimestamp = entries[0]?.timestamp ?? '';
    return {
      total: entries.length,
      coveredTypes,
      liveOrMetaCount,
      latestDate: latestTimestamp ? formatHistoryTimestamp(latestTimestamp).split(' · ')[0] : '—',
    };
  }, [entries]);

  const startIdx = filteredEntries.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(safePage * pageSize, filteredEntries.length);

  return (
    <div className="space-y-4">
      {/* Honest Demo Prototype Notice */}
      <div
        role="note"
        className="flex flex-wrap items-start gap-3 rounded-2xl border border-[#DCE5E0] bg-white px-4 py-3 shadow-[var(--shadow-panel)] sm:px-5"
      >
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#ECF7F1] text-[#0C6842]">
          <Info className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[13.5px] font-semibold text-[#141F1A]">
              Demo Organization Activity Log
            </h2>
            <StatusBadge
              label="Frontend-only prototype"
              tone="neutral"
              className="px-2 py-0 text-[10.5px] leading-[18px]"
            />
          </div>
          <p className="mt-0.5 text-[12.5px] leading-relaxed text-[#52615A]">
            Displays curated demo sample events alongside the latest lifecycle, testing,
            sign-off, and settings metadata available in this session. These entries are
            illustrative UI data — not a persisted server audit trail.
          </p>
        </div>
      </div>

      {/* Compact KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E5EAE7] bg-white p-4 shadow-[var(--shadow-panel)]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-medium text-[#6C7B74]">Visible Events</span>
            <History className="h-4 w-4 text-[#118253]" strokeWidth={1.9} aria-hidden="true" />
          </div>
          <p className="mt-1.5 text-[24px] font-bold leading-none tracking-[-0.02em] text-[#141F1A] tabular-nums">
            {kpis.total}
          </p>
          <p className="mt-1 text-[11.5px] text-[#6C7B74]">{scopeLabel}</p>
        </div>

        <div className="rounded-2xl border border-[#E5EAE7] bg-white p-4 shadow-[var(--shadow-panel)]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-medium text-[#6C7B74]">Record Types</span>
            <Layers className="h-4 w-4 text-[#3B4A7E]" strokeWidth={1.9} aria-hidden="true" />
          </div>
          <p className="mt-1.5 text-[24px] font-bold leading-none tracking-[-0.02em] text-[#141F1A] tabular-nums">
            {kpis.coveredTypes}
          </p>
          <p className="mt-1 text-[11.5px] text-[#6C7B74]">Categories in scope</p>
        </div>

        <div className="rounded-2xl border border-[#E5EAE7] bg-white p-4 shadow-[var(--shadow-panel)]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-medium text-[#6C7B74]">Metadata &amp; Session</span>
            <Shield className="h-4 w-4 text-[#1D4F91]" strokeWidth={1.9} aria-hidden="true" />
          </div>
          <p className="mt-1.5 text-[24px] font-bold leading-none tracking-[-0.02em] text-[#141F1A] tabular-nums">
            {kpis.liveOrMetaCount}
          </p>
          <p className="mt-1 text-[11.5px] text-[#6C7B74]">Derived or updated live</p>
        </div>

        <div className="rounded-2xl border border-[#E5EAE7] bg-white p-4 shadow-[var(--shadow-panel)]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-medium text-[#6C7B74]">Latest Entry</span>
            <Clock className="h-4 w-4 text-[#52615A]" strokeWidth={1.9} aria-hidden="true" />
          </div>
          <p className="mt-1.5 text-[18px] font-bold leading-tight tracking-[-0.015em] text-[#141F1A] tabular-nums sm:text-[20px]">
            {kpis.latestDate}
          </p>
          <p className="mt-1 text-[11.5px] text-[#6C7B74]">Sorted newest first</p>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="rounded-2xl border border-[#E5EAE7] bg-white p-3.5 shadow-[var(--shadow-panel)] sm:p-4">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 lg:max-w-sm">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#788780]"
              strokeWidth={2}
              aria-hidden="true"
            />
            <input
              id="history-search-input"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search action, record ID, actor, reason..."
              aria-label="Search organization history"
              className="h-9 w-full rounded-xl border border-[#DFE6E2] bg-[#FAFBFB] pl-9 pr-3 text-[13px] text-[#141F1A] placeholder-[#65756E] transition-colors focus:border-[#118253] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:flex lg:flex-wrap lg:items-center">
            <select
              id="history-entity-filter"
              aria-label="Filter by record type"
              value={entityFilter}
              onChange={(e) =>
                setEntityFilter(e.target.value as 'all' | HistoryEntityType)
              }
              className="h-9 rounded-xl border border-[#DFE6E2] bg-white px-3 text-[12.5px] font-medium text-[#2A3831] focus:border-[#118253] focus:outline-none"
            >
              {visibleEntityOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <select
              id="history-actor-filter"
              aria-label="Filter by actor"
              value={actorFilter}
              onChange={(e) => setActorFilter(e.target.value)}
              className="h-9 rounded-xl border border-[#DFE6E2] bg-white px-3 text-[12.5px] font-medium text-[#2A3831] focus:border-[#118253] focus:outline-none"
            >
              <option value="all">All actors</option>
              {actorOptions.map((actor) => (
                <option key={actor} value={actor}>
                  {actor}
                </option>
              ))}
            </select>

            <select
              id="history-source-filter"
              aria-label="Filter by entry source"
              value={sourceFilter}
              onChange={(e) =>
                setSourceFilter(e.target.value as 'all' | HistoryEventSource)
              }
              className="h-9 rounded-xl border border-[#DFE6E2] bg-white px-3 text-[12.5px] font-medium text-[#2A3831] focus:border-[#118253] focus:outline-none"
            >
              {SOURCE_FILTER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-[#DFE6E2] bg-[#FAFBFB] px-3 text-[12.5px] font-medium text-[#52615A] transition-colors hover:bg-[#F2F5F3] hover:text-[#141F1A]"
              >
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Results Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[12.5px] text-[#5C6B64]">
        <span>
          Showing{' '}
          <strong className="font-semibold text-[#141F1A] tabular-nums">
            {startIdx}–{endIdx}
          </strong>{' '}
          of{' '}
          <strong className="font-semibold text-[#141F1A] tabular-nums">
            {filteredEntries.length}
          </strong>{' '}
          activity {filteredEntries.length === 1 ? 'entry' : 'entries'}
        </span>
        <StatusBadge label={isAdmin ? 'Admin · Full demo scope' : 'Scoped · Read-only'} tone="neutral" />
      </div>

      {/* Chronological Timeline Panel */}
      <section className="rounded-2xl border border-[#E5EAE7] bg-[#FAFBFB] p-3.5 shadow-[var(--shadow-panel)] sm:p-5">
        <HistoryTimeline
          entries={pagedEntries}
          variant="page"
          emptyTitle="No matching history entries"
          emptyDescription={
            hasActiveFilters
              ? 'No demo history records match your current search or filter selection. Try adjusting or resetting filters.'
              : 'There are no demo history entries available in your current role scope.'
          }
          emptyActionLabel={hasActiveFilters ? 'Reset Filters' : undefined}
          onEmptyAction={hasActiveFilters ? resetFilters : undefined}
        />

        {/* Pagination Bar */}
        {filteredEntries.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E5EAE7] pt-3.5 text-[12.5px] text-[#5C6B64]">
            <div className="flex items-center gap-2">
              <label htmlFor="history-page-size" className="text-[12px] text-[#6C7B74]">
                Per page
              </label>
              <select
                id="history-page-size"
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                className="h-8 rounded-lg border border-[#DFE6E2] bg-white px-2 text-[12px] font-medium text-[#141F1A] focus:border-[#118253] focus:outline-none"
              >
                {PAGE_SIZE_OPTIONS.map((sz) => (
                  <option key={sz} value={sz}>
                    {sz}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="mr-1.5 text-[12px] tabular-nums">
                Page {safePage} of {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label="Previous history page"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#DFE6E2] bg-white text-[#4C5B54] transition-colors hover:bg-[#F3F6F4] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" strokeWidth={2} />
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Next history page"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#DFE6E2] bg-white text-[#4C5B54] transition-colors hover:bg-[#F3F6F4] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" strokeWidth={2} />
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
