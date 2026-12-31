import { useEffect, useRef, useState } from 'react';
import { RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react';

export interface ActiveFilterChip {
  key: string;
  label: string;
  onClear: () => void;
}

export interface ToolbarSelectOption {
  value: string;
  label: string;
}

interface CompactStatCardProps {
  label: string;
  value: string | number;
  sublabel?: string;
  accent?: 'default' | 'green';
}

export function CompactStatCard({
  label,
  value,
  sublabel,
  accent = 'default',
}: CompactStatCardProps) {
  return (
    <div
      className={`flex h-full min-w-0 flex-col justify-between rounded-2xl border px-3.5 py-2.5 shadow-[var(--shadow-panel)] sm:px-4 sm:py-3 ${
        accent === 'green'
          ? 'border-[#CBE3D5] bg-[#F5FBF7]'
          : 'border-[#E5EAE7] bg-white'
      }`}
    >
      <p className="truncate text-[11.5px] font-medium text-[#5E6E66]">
        {label}
      </p>
      <p
        className={`mt-1 break-words font-mono text-[19px] font-bold leading-tight tracking-tight tabular-nums sm:text-[23px] ${
          accent === 'green' ? 'text-[#118253]' : 'text-[#141F1A]'
        }`}
      >
        {value}
      </p>
      {sublabel && (
        <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-[#5C6B64]">
          {sublabel}
        </p>
      )}
    </div>
  );
}

interface ToolbarSelectProps {
  id?: string;
  ariaLabel?: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  options: ToolbarSelectOption[];
  inline?: boolean;
  className?: string;
}

export function ToolbarSelect({
  id,
  ariaLabel,
  label,
  value,
  onChange,
  options,
  inline = false,
  className = '',
}: ToolbarSelectProps) {
  const selectClass = inline
    ? `h-9 rounded-xl border border-[#DFE6E2] bg-[#FAFBFB] px-2.5 text-[12.5px] font-medium text-[#2A3831] transition-colors hover:border-[#C5D0CA] focus:border-[#118253] focus:bg-white focus:outline-none ${className}`
    : `h-9 w-full rounded-xl border border-[#DFE6E2] bg-[#FAFBFB] px-2.5 text-[12.5px] text-[#141F1A] transition-colors focus:border-[#118253] focus:bg-white focus:outline-none ${className}`;

  if (inline) {
    return (
      <select
        id={id}
        aria-label={ariaLabel ?? label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={selectClass}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    );
  }

  return (
    <div className="min-w-0">
      {label && (
        <label
          htmlFor={id}
          className="mb-1 block text-[11.5px] font-medium text-[#52615A]"
        >
          {label}
        </label>
      )}
      <select
        id={id}
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={selectClass}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

interface CompactFilterToolbarProps {
  searchValue: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder: string;
  searchAriaLabel: string;
  primaryFilters?: React.ReactNode;
  secondaryFilters: React.ReactNode;
  mobilePrimaryFilters?: React.ReactNode;
  activeSecondaryChips: ActiveFilterChip[];
  mobileActiveFilterCount: number;
  hasActiveFilters: boolean;
  onClearSecondary: () => void;
  onResetAll: () => void;
  moreFiltersTitle?: string;
}

export function CompactFilterToolbar({
  searchValue,
  onSearchChange,
  searchPlaceholder,
  searchAriaLabel,
  primaryFilters,
  secondaryFilters,
  mobilePrimaryFilters,
  activeSecondaryChips,
  mobileActiveFilterCount,
  hasActiveFilters,
  onClearSecondary,
  onResetAll,
  moreFiltersTitle = 'More Filters',
}: CompactFilterToolbarProps) {
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const secondaryCount = activeSecondaryChips.length;

  useEffect(() => {
    if (!isMoreOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(event.target as Node)
      ) {
        setIsMoreOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMoreOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMoreOpen]);

  const handleResetAll = () => {
    setIsMoreOpen(false);
    onResetAll();
  };

  return (
    <div className="rounded-2xl border border-[#E5EAE7] bg-white px-2.5 py-2 shadow-[var(--shadow-panel)] sm:px-3">
      <div className="flex items-center gap-2 md:flex-wrap xl:flex-nowrap">
        {/* Search Input (always visible across breakpoints) */}
        <label className="relative flex min-w-0 flex-1 items-center md:min-w-[180px] xl:min-w-[200px]">
          <Search
            className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#5C6B64]"
            strokeWidth={2}
          />
          <input
            type="text"
            value={searchValue}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchAriaLabel}
            className="h-9 w-full rounded-xl border border-[#DFE6E2] bg-[#FAFBFB] pl-8 pr-7 text-[13px] text-[#141F1A] placeholder-[#65756E] transition-colors focus:border-[#118253] focus:bg-white focus:outline-none"
          />
          {searchValue && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="absolute right-2 flex h-5 w-5 items-center justify-center rounded-md text-[#5C6B64] hover:bg-[#E5EAE7] hover:text-[#141F1A]"
            >
              <X className="h-3.5 w-3.5" strokeWidth={2} />
            </button>
          )}
        </label>

        {/* Primary Inline Filters (Desktop/Tablet) */}
        {primaryFilters && (
          <div className="hidden min-w-0 flex-wrap items-center gap-2 md:flex xl:shrink-0 xl:flex-nowrap">
            {primaryFilters}
          </div>
        )}

        {/* More Filters Popover (Desktop/Tablet) */}
        <div ref={popoverRef} className="relative hidden shrink-0 md:block">
          <button
            ref={triggerRef}
            type="button"
            aria-expanded={isMoreOpen}
            aria-haspopup="dialog"
            onClick={() => setIsMoreOpen((open) => !open)}
            className={`inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-[12.5px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#118253] ${
              isMoreOpen || secondaryCount > 0
                ? 'border-[#118253]/40 bg-[#ECF7F1] text-[#0C6842]'
                : 'border-[#DFE6E2] bg-[#FAFBFB] text-[#2A3831] hover:border-[#C5D0CA] hover:bg-[#F3F6F4]'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={2} />
            <span>More Filters</span>
            {secondaryCount > 0 && (
              <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#118253] px-1 font-mono text-[10.5px] font-semibold leading-none text-white tabular-nums">
                {secondaryCount}
              </span>
            )}
          </button>

          {isMoreOpen && (
            <div
              role="dialog"
              aria-label={moreFiltersTitle}
              className="animate-dropdown-enter absolute right-0 z-30 mt-2 w-[340px] max-w-[calc(100vw-2rem)] rounded-2xl border border-[#DFE6E2] bg-white p-4 shadow-[0_12px_32px_rgba(20,31,26,0.12)] sm:w-[400px]"
            >
              <div className="flex items-center justify-between gap-2 border-b border-[#EEF2F0] pb-2.5">
                <div className="flex items-center gap-2">
                  <h3 className="text-[13px] font-semibold text-[#141F1A]">
                    {moreFiltersTitle}
                  </h3>
                  {secondaryCount > 0 && (
                    <span className="font-mono text-[11px] font-medium text-[#118253] tabular-nums">
                      {secondaryCount} active
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsMoreOpen(false);
                    triggerRef.current?.focus();
                  }}
                  aria-label="Close more filters"
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-[#5E6E66] transition-colors hover:bg-[#F3F6F4] hover:text-[#141F1A]"
                >
                  <X className="h-4 w-4" strokeWidth={2} />
                </button>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {secondaryFilters}
              </div>

              {activeSecondaryChips.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[#EEF2F0] pt-2.5">
                  {activeSecondaryChips.map((chip) => (
                    <span
                      key={chip.key}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#CBE3D5] bg-[#ECF7F1] px-2 py-0.5 text-[11.5px] font-medium text-[#0C6842]"
                    >
                      <span>{chip.label}</span>
                      <button
                        type="button"
                        onClick={chip.onClear}
                        aria-label={`Remove ${chip.label}`}
                        className="rounded p-0.5 hover:bg-[#D4EEE0]"
                      >
                        <X className="h-3 w-3" strokeWidth={2.2} />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#EEF2F0] pt-3">
                <button
                  type="button"
                  onClick={onClearSecondary}
                  disabled={secondaryCount === 0}
                  className="rounded-lg px-2 py-1 text-[12px] font-medium text-[#52615A] transition-colors hover:bg-[#F3F6F4] hover:text-[#141F1A] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Clear these
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsMoreOpen(false);
                    triggerRef.current?.focus();
                  }}
                  className="h-8 rounded-lg bg-[#118253] px-3.5 text-[12px] font-semibold text-white transition-colors hover:bg-[#0C6842] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#118253]"
                >
                  Apply & Close
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Mobile Expandable Filters Toggle */}
        <button
          type="button"
          aria-expanded={isMobileOpen}
          onClick={() => setIsMobileOpen((open) => !open)}
          className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 text-[12.5px] font-medium transition-colors md:hidden ${
            isMobileOpen || mobileActiveFilterCount > 0
              ? 'border-[#118253]/40 bg-[#ECF7F1] text-[#0C6842]'
              : 'border-[#DFE6E2] bg-[#FAFBFB] text-[#2A3831]'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={2} />
          <span>Filters</span>
          {mobileActiveFilterCount > 0 && (
            <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#118253] px-1 font-mono text-[10.5px] font-semibold leading-none text-white tabular-nums">
              {mobileActiveFilterCount}
            </span>
          )}
        </button>

        {/* Subtle Reset Filters (Desktop/Tablet) */}
        <button
          type="button"
          onClick={handleResetAll}
          disabled={!hasActiveFilters}
          className={`hidden h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 text-[12.5px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#118253] md:inline-flex ${
            hasActiveFilters
              ? 'border-[#DFE6E2] bg-white text-[#141F1A] hover:border-[#118253]/40 hover:bg-[#F3F6F4]'
              : 'cursor-not-allowed border-transparent bg-transparent text-[#98A69F]'
          }`}
        >
          <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} />
          <span>Reset Filters</span>
        </button>
      </div>

      {/* Active Secondary Filter Strip (Desktop/Tablet — shown only when active) */}
      {activeSecondaryChips.length > 0 && (
        <div className="mt-2 hidden flex-wrap items-center gap-1.5 border-t border-[#EEF2F0] pt-2 md:flex">
          <span className="text-[11px] font-medium text-[#5C6B64]">
            Active:
          </span>
          {activeSecondaryChips.map((chip) => (
            <span
              key={chip.key}
              className="inline-flex items-center gap-1 rounded-lg border border-[#CBE3D5] bg-[#ECF7F1] px-2 py-0.5 text-[11.5px] font-medium text-[#0C6842]"
            >
              <span>{chip.label}</span>
              <button
                type="button"
                onClick={chip.onClear}
                aria-label={`Remove ${chip.label}`}
                className="rounded p-0.5 hover:bg-[#D4EEE0]"
              >
                <X className="h-3 w-3" strokeWidth={2.2} />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Mobile Expandable Panel */}
      {isMobileOpen && (
        <div className="animate-section-expand mt-2.5 space-y-2.5 border-t border-[#EEF2F0] pt-2.5 md:hidden">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {mobilePrimaryFilters}
            {secondaryFilters}
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-[#EEF2F0] pt-2.5">
            <button
              type="button"
              onClick={handleResetAll}
              disabled={!hasActiveFilters}
              className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[12px] font-medium text-[#52615A] transition-colors hover:bg-[#F3F6F4] hover:text-[#141F1A] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} />
              <span>Reset Filters</span>
            </button>
            <button
              type="button"
              onClick={() => setIsMobileOpen(false)}
              className="h-8 rounded-lg bg-[#118253] px-3.5 text-[12px] font-semibold text-white transition-colors hover:bg-[#0C6842]"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
