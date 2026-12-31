import { Clock, FileText, History, Info, User2 } from 'lucide-react';
import {
  HISTORY_ENTITY_LABELS,
  HISTORY_ENTITY_TONES,
  HISTORY_SOURCE_LABELS,
  formatHistoryTimestamp,
} from '../data/historyData';
import type { HistoryEntry, HistoryEventTone } from '../types/grc';
import { EmptyState, StatusBadge } from './ui/DesignSystem';

const DOT_STYLES: Record<HistoryEventTone, string> = {
  success: 'bg-[#118253] ring-[#E5F7EC]',
  info: 'bg-[#1D4F91] ring-[#E8F1FD]',
  warning: 'bg-[#B7791F] ring-[#FEF3DD]',
  danger: 'bg-[#B42318] ring-[#FEECEB]',
  indigo: 'bg-[#3B4A7E] ring-[#EEF0FA]',
  neutral: 'bg-[#6C7B74] ring-[#F2F4F3]',
};

const SOURCE_BADGE_TONE = {
  'demo-seed': 'neutral',
  metadata: 'indigo',
  session: 'success',
} as const;

export type RecordDetailTabId = 'details' | 'history';

interface RecordDetailTabsProps {
  activeTab: RecordDetailTabId;
  onTabChange: (tab: RecordDetailTabId) => void;
  historyCount: number;
  idPrefix: string;
}

/**
 * Reusable tab bar placed inside record detail modals/drawers to switch
 * consistently between primary Details and chronological History.
 */
export function RecordDetailTabs({
  activeTab,
  onTabChange,
  historyCount,
  idPrefix,
}: RecordDetailTabsProps) {
  const tabs: { id: RecordDetailTabId; label: string; count?: number }[] = [
    { id: 'details', label: 'Details' },
    { id: 'history', label: 'History', count: historyCount },
  ];

  const handleKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    idx: number,
  ) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const nextIdx = (idx + 1) % tabs.length;
    onTabChange(tabs[nextIdx].id);
  };

  return (
    <div
      role="tablist"
      aria-label="Record detail sections"
      className="flex shrink-0 items-center gap-1 border-b border-[#E5EAE7] bg-[#FAFBFB] px-5 pt-2 sm:px-6"
    >
      {tabs.map((tab, idx) => {
        const selected = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            id={`${idPrefix}-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={`${idPrefix}-panel-${tab.id}`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onTabChange(tab.id)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={`relative inline-flex items-center gap-1.5 rounded-t-lg px-3.5 py-2 text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[#118253] ${
              selected
                ? 'bg-white text-[#118253] shadow-[inset_0_-2px_0_0_#118253]'
                : 'text-[#5C6B64] hover:bg-[#F0F4F2] hover:text-[#141F1A]'
            }`}
          >
            {tab.id === 'history' ? (
              <History className="h-3.5 w-3.5" strokeWidth={2.1} aria-hidden="true" />
            ) : (
              <FileText className="h-3.5 w-3.5" strokeWidth={2.1} aria-hidden="true" />
            )}
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span
                className={`rounded-md px-1.5 py-0.5 font-mono text-[10.5px] font-semibold leading-none tabular-nums ${
                  selected
                    ? 'bg-[#E5F7EC] text-[#0B6B42]'
                    : 'bg-[#E9EEEC] text-[#52615A]'
                }`}
              >
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

interface HistoryTimelineProps {
  entries: HistoryEntry[];
  variant?: 'page' | 'compact';
  emptyTitle?: string;
  emptyDescription?: string;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
  showCoverageNote?: boolean;
  coverageNoteText?: string;
}

/**
 * Reusable chronological activity timeline rendered both on the Organization
 * History page and inside per-record History tabs.
 */
export function HistoryTimeline({
  entries,
  variant = 'compact',
  emptyTitle = 'No recorded demo history yet',
  emptyDescription = 'Only illustrative demo entries and available record metadata are shown in this static prototype. No intermediate audit events are stored for this record.',
  emptyActionLabel,
  onEmptyAction,
  showCoverageNote = false,
  coverageNoteText,
}: HistoryTimelineProps) {
  const isPage = variant === 'page';

  return (
    <div className="space-y-3">
      {showCoverageNote && (
        <div
          role="note"
          className="flex items-start gap-2.5 rounded-xl border border-[#DCE5E0] bg-[#F7F9F8] px-3.5 py-2.5 text-[12px] leading-relaxed text-[#4C5B54]"
        >
          <Info
            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#118253]"
            strokeWidth={2}
            aria-hidden="true"
          />
          <span>
            {coverageNoteText ??
              'Frontend-only prototype view showing demo sample events and latest available record metadata. Complete persisted audit history is not implemented here.'}
          </span>
        </div>
      )}

      {entries.length === 0 ? (
        <div className="rounded-xl border border-[#E5EAE7] bg-white px-4 py-8">
          <EmptyState
            icon={History}
            title={emptyTitle}
            description={emptyDescription}
            actionLabel={emptyActionLabel}
            onAction={onEmptyAction}
          />
        </div>
      ) : (
        <ol
          aria-label="Chronological activity timeline"
          className="relative space-y-0"
        >
          {entries.map((entry, idx) => {
            const isLast = idx === entries.length - 1;
            const dotTone = entry.tone ?? HISTORY_ENTITY_TONES[entry.entityType];

            return (
              <li
                key={entry.id}
                className="relative flex gap-3.5 pb-4 last:pb-0 sm:gap-4"
              >
                {/* Vertical connector rail */}
                <div className="relative flex w-5 shrink-0 flex-col items-center pt-1.5">
                  <span
                    aria-hidden="true"
                    className={`relative z-10 h-2.5 w-2.5 rounded-full ring-4 ${DOT_STYLES[dotTone]}`}
                  />
                  {!isLast && (
                    <span
                      aria-hidden="true"
                      className="mt-1 w-px flex-1 bg-[#E1E7E4]"
                    />
                  )}
                </div>

                {/* Event Card */}
                <article
                  className={`min-w-0 flex-1 rounded-xl border border-[#E5EAE7] bg-white transition-colors hover:border-[#CFDAD4] ${
                    isPage ? 'p-4' : 'p-3.5'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {isPage && (
                          <StatusBadge
                            label={HISTORY_ENTITY_LABELS[entry.entityType]}
                            tone={HISTORY_ENTITY_TONES[entry.entityType]}
                            className="px-2 py-0 text-[10.5px] leading-[18px]"
                          />
                        )}
                        {isPage && (
                          <span className="rounded-md bg-[#F3F6F4] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#118253] tabular-nums">
                            {entry.entityId}
                          </span>
                        )}
                        <StatusBadge
                          label={HISTORY_SOURCE_LABELS[entry.source]}
                          tone={SOURCE_BADGE_TONE[entry.source]}
                          className="px-2 py-0 text-[10.5px] leading-[18px]"
                        />
                      </div>

                      <h3
                        className={`font-semibold text-[#141F1A] ${
                          isPage ? 'text-[14.5px]' : 'text-[13.5px]'
                        }`}
                      >
                        {entry.action}
                      </h3>

                      {isPage && (
                        <p className="text-[12.5px] font-medium text-[#4C5B54]">
                          {entry.entityLabel}
                        </p>
                      )}
                    </div>

                    <div className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] font-medium text-[#6C7B74] tabular-nums">
                      <Clock className="h-3 w-3 shrink-0" strokeWidth={2} aria-hidden="true" />
                      <span>{formatHistoryTimestamp(entry.timestamp)}</span>
                    </div>
                  </div>

                  <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#52615A]">
                    {entry.summary}
                  </p>

                  {entry.reason && (
                    <div className="mt-2 rounded-lg border border-[#F2DFB3] bg-[#FFFBF0] px-3 py-2 text-[12px] text-[#784A0A]">
                      <span className="font-semibold">Recorded reason / justification: </span>
                      <span>{entry.reason}</span>
                    </div>
                  )}

                  <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-[#6C7B74]">
                    <span className="inline-flex items-center gap-1 font-medium text-[#3E4C46]">
                      <User2 className="h-3 w-3 text-[#788780]" strokeWidth={2} aria-hidden="true" />
                      {entry.actor}
                    </span>
                    {isPage && entry.projectIds && entry.projectIds.length > 0 && (
                      <span className="inline-flex flex-wrap items-center gap-1">
                        <span>Projects:</span>
                        {entry.projectIds.map((pid) => (
                          <span
                            key={pid}
                            className="rounded bg-[#F3F6F4] px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-[#52615A]"
                          >
                            {pid}
                          </span>
                        ))}
                      </span>
                    )}
                  </div>
                </article>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
