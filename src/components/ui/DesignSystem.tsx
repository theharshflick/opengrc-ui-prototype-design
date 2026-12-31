import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Filter,
  Info,
  Menu,
  MoreHorizontal,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

/* -------------------------------------------------------------------------- */
/*                               Status Badges                                */
/* -------------------------------------------------------------------------- */

export type BadgeTone =
  | 'success'
  | 'info'
  | 'warning'
  | 'danger'
  | 'neutral'
  | 'indigo';

const BADGE_STYLES: Record<BadgeTone, string> = {
  success: 'bg-[#E5F7EC] text-[#0B6B42] border-[#C6EBD5]',
  info: 'bg-[#E8F1FD] text-[#1D4F91] border-[#CBE0FA]',
  warning: 'bg-[#FEF3DD] text-[#9A5B06] border-[#F9DFA9]',
  danger: 'bg-[#FEECEB] text-[#B42318] border-[#FACAC6]',
  indigo: 'bg-[#EEF0FA] text-[#3B4A7E] border-[#D6DCF2]',
  neutral: 'bg-[#F2F4F3] text-[#4C5B54] border-[#E0E6E2]',
};

export interface StatusBadgeProps {
  label: string;
  tone?: BadgeTone;
  className?: string;
}

export function StatusBadge({
  label,
  tone = 'neutral',
  className = '',
}: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-lg border px-2.5 py-0.5 text-[12px] font-semibold leading-5 ${BADGE_STYLES[tone]} ${className}`}
    >
      {label}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/*                                Action Menu                                 */
/* -------------------------------------------------------------------------- */

export interface ActionMenuItem {
  id: string;
  label: string;
  icon?: LucideIcon;
  onSelect: () => void;
  destructive?: boolean;
}

interface ActionMenuProps {
  items: ActionMenuItem[];
  ariaLabel?: string;
}

export function ActionMenu({
  items,
  ariaLabel = 'More page actions',
}: ActionMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={ariaLabel}
        className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#C9F0B8] text-[#1C4D16] transition-all duration-150 hover:bg-[#B8E7A3] active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#118253]"
      >
        <MoreHorizontal className="h-[17px] w-[17px]" strokeWidth={2.1} />
      </button>

      {open && (
        <div
          role="menu"
          className="animate-dropdown-enter absolute right-0 top-[calc(100%+8px)] z-40 min-w-[200px] rounded-xl border border-[#E2E8E5] bg-white p-1.5 shadow-lg"
        >
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  item.onSelect();
                }}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] font-medium transition-colors ${
                  item.destructive
                    ? 'text-[#B42318] hover:bg-[#FEECEB]'
                    : 'text-[#1F2C26] hover:bg-[#F2F6F4]'
                }`}
              >
                {Icon && (
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      item.destructive ? 'text-[#B42318]' : 'text-[#5C6B64]'
                    }`}
                    strokeWidth={1.9}
                  />
                )}
                <span className="whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                                Page Header                                 */
/* -------------------------------------------------------------------------- */

export interface PageHeaderAction {
  label: string;
  icon?: LucideIcon;
  onClick: () => void;
}

interface PageHeaderProps {
  sectionLabel: string;
  title: string;
  searchSlot?: React.ReactNode;
  primaryAction?: PageHeaderAction;
  menuItems?: ActionMenuItem[];
  profileSlot?: React.ReactNode;
  onOpenMobileMenu: () => void;
  onBreadcrumbHome?: () => void;
}

export function PageHeader({
  sectionLabel,
  title,
  searchSlot,
  primaryAction,
  menuItems,
  profileSlot,
  onOpenMobileMenu,
  onBreadcrumbHome,
}: PageHeaderProps) {
  const PrimaryIcon = primaryAction?.icon;

  return (
    <header className="sticky top-2.5 z-30 flex min-h-[54px] items-center justify-between gap-1.5 rounded-2xl border border-[#E5EAE7] bg-white px-2.5 py-2 shadow-[var(--shadow-panel)] sm:top-3 sm:min-h-[60px] sm:gap-3 sm:px-5 sm:py-2.5 lg:top-4">
      <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E2E8E5] bg-[#F8FAF9] text-[#1F2C26] transition-colors hover:border-[#118253]/40 hover:bg-[#ECF7F1] hover:text-[#118253] focus-visible:outline-2 focus-visible:outline-[#118253] lg:hidden"
        >
          <Menu className="h-[18px] w-[18px]" strokeWidth={1.9} />
        </button>

        <div className="min-w-0 flex-1">
          <nav
            aria-label="Breadcrumb"
            className="hidden items-center text-[11.5px] font-medium leading-none text-[#5C6B64] lg:flex"
          >
            <ol className="flex min-w-0 items-center">
              <li className="flex items-center">
                {onBreadcrumbHome ? (
                  <button
                    type="button"
                    onClick={onBreadcrumbHome}
                    className="whitespace-nowrap rounded transition-colors hover:text-[#118253] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#118253]"
                  >
                    {sectionLabel}
                  </button>
                ) : (
                  <span className="whitespace-nowrap">{sectionLabel}</span>
                )}
                <span className="mx-1.5 text-[#C5D0CA]" aria-hidden="true">
                  /
                </span>
              </li>
              <li className="min-w-0 truncate">
                <span aria-current="page" className="text-[#4F6058]">
                  {title}
                </span>
              </li>
            </ol>
          </nav>
          <h1 className="truncate text-[15px] font-bold leading-tight tracking-[-0.02em] text-[#141F1A] sm:text-[18.5px] lg:mt-0.5 lg:text-[19px]">
            {title}
          </h1>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1 sm:gap-2">
        {searchSlot}

        {primaryAction && (
          <>
            <button
              type="button"
              onClick={primaryAction.onClick}
              aria-label={primaryAction.label}
              title={primaryAction.label}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#118253] text-white transition-colors hover:bg-[#0C6842] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#118253] md:hidden"
            >
              {PrimaryIcon ? (
                <PrimaryIcon className="h-4 w-4" strokeWidth={2.3} />
              ) : (
                <span className="text-[12px] font-semibold">+</span>
              )}
            </button>
            <button
              type="button"
              onClick={primaryAction.onClick}
              className="hidden h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#118253] px-3.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0C6842] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#118253] md:inline-flex lg:px-4"
            >
              {PrimaryIcon && <PrimaryIcon className="h-3.5 w-3.5" strokeWidth={2.4} />}
              <span>{primaryAction.label}</span>
            </button>
          </>
        )}

        {menuItems && menuItems.length > 0 && (
          <ActionMenu items={menuItems} ariaLabel="Workspace actions menu" />
        )}

        {profileSlot}
      </div>
    </header>
  );
}

/* -------------------------------------------------------------------------- */
/*                               Summary Card                                 */
/* -------------------------------------------------------------------------- */

interface SummaryCardProps {
  period?: string;
  value: string | number;
  label: string;
  tone?: 'default' | 'soft-green' | 'soft-indigo';
  onClick?: () => void;
}

const SUMMARY_TONE_STYLES = {
  default: 'bg-white border-[#E5EAE7] text-[#141F1A]',
  'soft-green': 'bg-[#CCF1BC] border-[#BBE7A8] text-[#142611]',
  'soft-indigo': 'bg-[#ECEFFA] border-[#DCE2F5] text-[#141F1A]',
};

export function SummaryCard({
  period,
  value,
  label,
  tone = 'default',
  onClick,
}: SummaryCardProps) {
  const content = (
    <>
      {period && (
        <p className="truncate text-[11.5px] font-medium leading-tight text-[#5E6E66]">
          {period}
        </p>
      )}
      <p
        className={`mt-1 font-mono text-[22px] font-bold leading-tight tracking-tight tabular-nums sm:text-[24px] ${
          tone === 'default' ? 'text-[#118253]' : 'text-[#141F1A]'
        }`}
      >
        {value}
      </p>
      <p className="mt-0.5 truncate text-[12.5px] font-medium leading-snug text-[#37463F]">
        {label}
      </p>
    </>
  );

  const classes = `flex w-full min-w-0 flex-col justify-between rounded-2xl border px-3.5 py-3 text-left shadow-[var(--shadow-panel)] sm:px-4 sm:py-3.5 ${SUMMARY_TONE_STYLES[tone]}`;

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${classes} card-interactive focus-visible:outline-2 focus-visible:outline-[#118253]`}
      >
        {content}
      </button>
    );
  }

  return <div className={classes}>{content}</div>;
}

/* -------------------------------------------------------------------------- */
/*                                 Filter Bar                                 */
/* -------------------------------------------------------------------------- */

interface FilterBarProps {
  children: React.ReactNode;
  onReset?: () => void;
  hasActiveFilters?: boolean;
  resetLabel?: string;
}

export function FilterBar({
  children,
  onReset,
  hasActiveFilters = false,
  resetLabel = 'Reset Filter',
}: FilterBarProps) {
  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-[#E5EAE7] bg-white shadow-[var(--shadow-panel)] sm:flex-row sm:flex-wrap sm:items-stretch">
      <div className="flex items-center gap-2 border-b border-[#EEF2F0] px-4 py-2.5 text-[13px] font-semibold text-[#2A3831] sm:border-b-0 sm:border-r">
        <Filter className="h-4 w-4 text-[#118253]" strokeWidth={2} aria-hidden="true" />
        <span className="whitespace-nowrap">Filter By</span>
      </div>

      <div className="flex min-w-0 flex-1 flex-col divide-y divide-[#EEF2F0] sm:flex-row sm:flex-wrap sm:items-center sm:divide-x sm:divide-y-0">
        {children}
      </div>

      {onReset && (
        <button
          type="button"
          onClick={onReset}
          disabled={!hasActiveFilters}
          className={`flex items-center justify-center gap-1.5 border-t border-[#EEF2F0] px-4 py-2.5 text-[13px] font-semibold transition-colors sm:border-l sm:border-t-0 whitespace-nowrap shrink-0 ${
            hasActiveFilters
              ? 'text-[#B42318] hover:bg-[#FEECEB]'
              : 'cursor-not-allowed text-[#9BA7A1]'
          }`}
        >
          <RotateCcw className="h-3.5 w-3.5" strokeWidth={2.2} />
          {resetLabel}
        </button>
      )}
    </div>
  );
}

interface FilterSelectProps {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}

export function FilterSelect({
  label,
  value,
  options,
  onChange,
}: FilterSelectProps) {
  return (
    <label className="relative flex min-w-0 flex-1 items-center sm:min-w-[140px] sm:flex-initial">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-11 w-full appearance-none bg-transparent pl-4 pr-9 text-[13px] font-medium text-[#1F2C26] focus:bg-[#F7FAF8] focus:outline-none"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-3 h-4 w-4 text-[#5C6B64]"
        strokeWidth={2}
        aria-hidden="true"
      />
    </label>
  );
}

interface FilterSearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  inputClassName?: string;
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>;
}

export function FilterSearchInput({
  value,
  onChange,
  placeholder = 'Search...',
  ariaLabel,
  className,
  inputClassName,
  onKeyDown,
}: FilterSearchInputProps) {
  return (
    <label
      className={
        className ?? 'relative flex min-w-0 flex-1 items-center sm:min-w-[200px]'
      }
    >
      <Search
        className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#5C6B64]"
        strokeWidth={1.9}
        aria-hidden="true"
      />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className={
          inputClassName ??
          'h-11 w-full bg-transparent pl-9 pr-8 text-[13.5px] text-[#141F1A] placeholder-[#65756E] focus:bg-[#F7FAF8] focus:outline-none'
        }
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear search"
          className="absolute right-2.5 flex h-5 w-5 items-center justify-center rounded-md text-[#5C6B64] hover:bg-[#E5EAE7] hover:text-[#141F1A]"
        >
          <X className="h-3.5 w-3.5" strokeWidth={2} />
        </button>
      )}
    </label>
  );
}

/* -------------------------------------------------------------------------- */
/*                                Table Card                                  */
/* -------------------------------------------------------------------------- */

interface TableCardProps {
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
}

export function TableCard({ title, subtitle, children }: TableCardProps) {
  return (
    <section className="overflow-hidden rounded-2xl border border-[#E5EAE7] bg-white shadow-[var(--shadow-panel)]">
      {(title || subtitle) && (
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#ECEFED] px-5 py-4">
          {title && (
            <h2 className="text-[16.5px] font-semibold tracking-[-0.01em] text-[#141F1A]">
              {title}
            </h2>
          )}
          {subtitle && (
            <p className="text-[12.5px] text-[#5C6B64] tabular-nums">
              {subtitle}
            </p>
          )}
        </div>
      )}
      <div className="overflow-x-auto subtle-scroll">{children}</div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/*                              Analytics Panel                               */
/* -------------------------------------------------------------------------- */

interface AnalyticsPanelProps {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export function AnalyticsPanel({
  title,
  action,
  children,
  className = '',
}: AnalyticsPanelProps) {
  return (
    <section
      className={`rounded-2xl border border-[#E5EAE7] bg-white p-5 shadow-[var(--shadow-panel)] ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[17px] font-semibold tracking-[-0.01em] text-[#141F1A]">
          {title}
        </h2>
        {action}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/*                              Form Primitives                               */
/* -------------------------------------------------------------------------- */

interface FormFieldProps {
  id: string;
  label: string;
  error?: string;
  children: React.ReactNode;
}

export function FormField({ id, label, error, children }: FormFieldProps) {
  return (
    <div>
      <label
        htmlFor={id}
        className="mb-1.5 block text-[13px] font-medium text-[#2A3831]"
      >
        {label}
      </label>
      {children}
      {error && (
        <p className="mt-1 text-[12px] font-medium text-[#B42318]">{error}</p>
      )}
    </div>
  );
}

export const INPUT_CLASS =
  'h-10 w-full rounded-xl border border-[#DFE6E2] bg-[#FAFBFB] px-3.5 text-[13.5px] text-[#141F1A] placeholder-[#65756E] transition-colors focus:border-[#118253] focus:bg-white focus:outline-none';

export const SELECT_CLASS =
  'h-10 w-full rounded-xl border border-[#DFE6E2] bg-[#FAFBFB] px-3 text-[13.5px] text-[#141F1A] transition-colors focus:border-[#118253] focus:bg-white focus:outline-none';

/* -------------------------------------------------------------------------- */
/*                        Empty & Loading States                              */
/* -------------------------------------------------------------------------- */

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      {Icon && (
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[#ECF7F1] text-[#0C6842]">
          <Icon className="h-5 w-5" strokeWidth={1.9} />
        </div>
      )}
      <h3 className="text-[15px] font-semibold text-[#141F1A]">{title}</h3>
      <p className="mt-1 max-w-sm text-[13px] text-[#65756E]">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 rounded-xl bg-[#118253] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#0C6842]"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function TableLoadingSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="divide-y divide-[#EEF2F0]" aria-busy="true" aria-label="Loading records">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 px-5 py-4">
          <div className="h-3.5 w-20 animate-pulse rounded bg-[#E7ECE9]" />
          <div className="h-3.5 flex-1 animate-pulse rounded bg-[#EEF2F0]" />
          <div className="h-3.5 w-24 animate-pulse rounded bg-[#E7ECE9]" />
          <div className="h-5 w-20 animate-pulse rounded-lg bg-[#EEF2F0]" />
        </div>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                               Toast Banner                                 */
/* -------------------------------------------------------------------------- */

export type ToastTone = 'success' | 'info' | 'warning';

interface ToastBannerProps {
  message: string;
  tone?: ToastTone;
  onDismiss: () => void;
}

export function ToastBanner({
  message,
  tone = 'success',
  onDismiss,
}: ToastBannerProps) {
  const Icon =
    tone === 'warning'
      ? AlertTriangle
      : tone === 'info'
      ? Info
      : CheckCircle2;
  const iconColor =
    tone === 'warning'
      ? 'text-[#F5B742]'
      : tone === 'info'
      ? 'text-[#84B6F4]'
      : 'text-[#5CE094]';

  return (
    <div
      role="status"
      aria-live="polite"
      className="animate-toast-enter fixed bottom-[max(4.5rem,calc(env(safe-area-inset-bottom)+3.75rem))] left-3 right-3 z-[60] flex items-center gap-2.5 rounded-xl bg-[#141F1A] px-4 py-2.5 text-[13px] font-medium text-white shadow-lg sm:bottom-[max(1.25rem,env(safe-area-inset-bottom))] sm:left-auto sm:right-5 sm:max-w-md"
    >
      <Icon className={`h-4 w-4 shrink-0 ${iconColor}`} strokeWidth={2.2} />
      <span className="min-w-0 flex-1">{message}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="ml-1 rounded p-0.5 text-[#9CB0A6] hover:bg-white/10 hover:text-white"
      >
        <X className="h-3.5 w-3.5" strokeWidth={2} />
      </button>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                              Confirm Dialog                                */
/* -------------------------------------------------------------------------- */

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  confirmDisabled?: boolean;
  zIndexClass?: string;
  children?: ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  isOpen,
  title,
  description,
  confirmLabel,
  destructive = false,
  confirmDisabled = false,
  zIndexClass = 'z-50',
  children,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [isOpen, onCancel]);

  if (!isOpen) return null;

  return (
    <div
      className={`fixed inset-0 ${zIndexClass} flex items-center justify-center p-4`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <button
        type="button"
        onClick={onCancel}
        aria-label="Close confirmation dialog backdrop"
        className="animate-backdrop-enter fixed inset-0 bg-[#141F1A]/35 backdrop-blur-[1px]"
      />
      <div className="animate-modal-enter relative z-10 max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-[#E5EAE7] bg-white p-4 shadow-xl sm:p-6">
        <h2
          id="confirm-dialog-title"
          className="text-[17px] font-semibold text-[#141F1A]"
        >
          {title}
        </h2>
        <p className="mt-2 text-[13.5px] leading-relaxed text-[#5C6B64]">
          {description}
        </p>
        {children}
        <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl px-4 py-2 text-[13.5px] font-medium text-[#52615A] transition-colors hover:bg-[#F3F6F4] hover:text-[#141F1A]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={confirmDisabled}
            onClick={() => {
              if (!confirmDisabled) onConfirm();
            }}
            className={`rounded-xl px-4 py-2 text-[13.5px] font-semibold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
              destructive
                ? 'bg-[#B42318] hover:bg-[#911C13] disabled:hover:bg-[#B42318]'
                : 'bg-[#118253] hover:bg-[#0C6842] disabled:hover:bg-[#118253]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
