import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileCheck2,
  FileSpreadsheet,
  FlaskConical,
  FolderKanban,
  History,
  LayoutDashboard,
  LayoutGrid,
  ListChecks,
  LogOut,
  Search,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { RolePreviewConfig } from '../config/roles';
import { CURRENT_USER } from '../data/mockData';
import { NAV_ITEMS, NAV_SECTIONS } from '../types/grc';
import type { NavItemConfig, NavItemId } from '../types/grc';
import { BrandLogo } from './BrandLogo';

const NAV_ICON_MAP: Record<NavItemId, LucideIcon> = {
  dashboard: LayoutDashboard,
  'my-work': ListChecks,
  projects: FolderKanban,
  'my-tasks': CheckSquare,
  'risk-register': ShieldAlert,
  'risk-assessment': ClipboardCheck,
  controls: ShieldCheck,
  rcm: LayoutGrid,
  'control-testing': FlaskConical,
  evidence: FileCheck2,
  'data-checks': FileSpreadsheet,
  'issues-actions': AlertCircle,
  'reports-analytics': BarChart3,
  history: History,
  'team-management': Users,
  'project-settings': Settings2,
  search: Search,
};

interface SidebarProps {
  activeView: NavItemId;
  onSelectView: (view: NavItemId) => void;
  roleConfig: RolePreviewConfig;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  onLogout: () => void;
}

interface TooltipState {
  label: string;
  section: string;
  top: number;
}

export function Sidebar({
  activeView,
  onSelectView,
  roleConfig,
  isCollapsed,
  onToggleCollapse,
  isMobileOpen,
  onCloseMobile,
  onLogout,
}: SidebarProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const desktopSearchRef = useRef<HTMLInputElement>(null);
  const shouldFocusSearchRef = useRef(false);

  // Focus search input after expanding from compact search icon
  useEffect(() => {
    if (!isCollapsed && shouldFocusSearchRef.current) {
      shouldFocusSearchRef.current = false;
      const timer = window.setTimeout(() => {
        desktopSearchRef.current?.focus();
      }, 160);
      return () => window.clearTimeout(timer);
    }
  }, [isCollapsed]);

  // Clear tooltip when expanding
  useEffect(() => {
    if (!isCollapsed) setTooltip(null);
  }, [isCollapsed]);

  // Reset sidebar search and tooltips when switching preview roles
  useEffect(() => {
    setSearchQuery('');
    setTooltip(null);
  }, [roleConfig.id]);

  // Close mobile drawer on Escape
  useEffect(() => {
    if (!isMobileOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseMobile();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMobileOpen, onCloseMobile]);

  const roleNavItems = useMemo<NavItemConfig[]>(() => {
    return roleConfig.navigation
      .map((entry) => {
        const base = NAV_ITEMS.find((n) => n.id === entry.id);
        if (!base) return null;
        return {
          ...base,
          section: entry.section,
          label: entry.label ?? base.label,
          description: entry.description ?? base.description,
        };
      })
      .filter((item): item is NavItemConfig => item !== null);
  }, [roleConfig.navigation]);

  const filteredSections = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return NAV_SECTIONS.map((section) => {
      const items = roleNavItems.filter((item) => {
        if (item.section !== section.id) return false;
        if (!query) return true;
        return (
          item.label.toLowerCase().includes(query) ||
          item.description.toLowerCase().includes(query)
        );
      });
      return { ...section, items };
    }).filter((section) => section.items.length > 0);
  }, [roleNavItems, searchQuery]);

  const handleSelect = (id: NavItemId) => {
    onSelectView(id);
    setTooltip(null);
    if (isMobileOpen) onCloseMobile();
  };

  const handleCompactSearchClick = () => {
    shouldFocusSearchRef.current = true;
    onToggleCollapse();
  };

  const showTooltip = (
    event: React.MouseEvent<HTMLElement> | React.FocusEvent<HTMLElement>,
    item: NavItemConfig,
  ) => {
    if (!isCollapsed) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const sectionLabel =
      NAV_SECTIONS.find((s) => s.id === item.section)?.label ?? '';
    setTooltip({
      label: item.label,
      section: sectionLabel,
      top: rect.top + rect.height / 2,
    });
  };

  const renderSidebarContent = (compact: boolean, mobile: boolean) => (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl bg-white">
      {/* Brand header */}
      <div
        className={`flex h-[72px] shrink-0 items-center ${
          compact ? 'justify-center px-3' : 'justify-between px-5'
        }`}
      >
        <button
          type="button"
          onClick={() =>
            handleSelect(roleConfig.navigation[0]?.id ?? 'dashboard')
          }
          className="flex items-center rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#118253]"
          aria-label="OpenGRC home"
        >
          <BrandLogo compact={compact} />
        </button>

        {mobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[#52615A] transition-colors hover:bg-[#F3F6F4] hover:text-[#141F1A] focus-visible:outline-2 focus-visible:outline-[#118253]"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" strokeWidth={1.85} />
          </button>
        )}
      </div>

      {/* Search bar */}
      <div className={`shrink-0 ${compact ? 'px-3 pb-4' : 'px-4 pb-5'}`}>
        {compact ? (
          <button
            type="button"
            onClick={handleCompactSearchClick}
            onMouseEnter={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              setTooltip({
                label: 'Filter menu',
                section: 'Expand sidebar',
                top: rect.top + rect.height / 2,
              });
            }}
            onMouseLeave={() => setTooltip(null)}
            className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-[#F4F6F5] text-[#5C6B64] transition-colors hover:bg-[#EBF4EF] hover:text-[#118253] focus-visible:outline-2 focus-visible:outline-[#118253]"
            aria-label="Expand sidebar and filter menu"
          >
            <Search className="h-[18px] w-[18px]" strokeWidth={1.9} />
          </button>
        ) : (
          <label className="relative flex items-center">
            <Search
              className="pointer-events-none absolute left-3 h-4 w-4 text-[#5C6B64]"
              strokeWidth={1.9}
              aria-hidden="true"
            />
            <input
              ref={mobile ? undefined : desktopSearchRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter menu"
              aria-label="Filter navigation menu"
              className="h-10 w-full rounded-xl border border-[#E7ECE9] bg-[#F6F8F7] pl-9 pr-8 text-[13.5px] text-[#141F1A] placeholder-[#65756E] transition-colors focus:border-[#118253]/45 focus:bg-white focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 flex h-5 w-5 items-center justify-center rounded-md text-[#5C6B64] hover:bg-[#E5EAE7] hover:text-[#141F1A]"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" strokeWidth={2} />
              </button>
            )}
          </label>
        )}
      </div>

      {/* Scrollable navigation sections */}
      <nav
        aria-label="Primary navigation"
        className={`subtle-scroll flex-1 overflow-y-auto ${
          compact ? 'px-3 pb-4' : 'px-3.5 pb-4'
        }`}
      >
        {filteredSections.length === 0 ? (
          <div className="px-3 py-8 text-center">
            <p className="text-[13px] font-medium text-[#52615A]">
              No matching pages
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="mt-2 text-[12.5px] font-medium text-[#118253] hover:underline"
            >
              Clear search
            </button>
          </div>
        ) : (
          <div className={compact ? 'space-y-4' : 'space-y-6'}>
            {filteredSections.map((section, sectionIdx) => (
              <div key={section.id}>
                {compact ? (
                  sectionIdx > 0 && (
                    <div
                      aria-hidden="true"
                      className="mx-auto mb-4 h-px w-7 bg-[#E5EAE7]"
                    />
                  )
                ) : (
                  <p className="mb-2 px-3 text-[12px] font-semibold tracking-[0.01em] text-[#6E7D76]">
                    {section.label}
                  </p>
                )}

                <ul className="space-y-1">
                  {section.items.map((item) => {
                    const Icon = NAV_ICON_MAP[item.id];
                    const isActive = activeView === item.id;

                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => handleSelect(item.id)}
                          onMouseEnter={(e) => showTooltip(e, item)}
                          onMouseLeave={() => setTooltip(null)}
                          onFocus={(e) => showTooltip(e, item)}
                          onBlur={() => setTooltip(null)}
                          aria-current={isActive ? 'page' : undefined}
                          aria-label={compact ? item.label : undefined}
                          className={`group flex w-full items-center rounded-xl transition-all duration-150 active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#118253] ${
                            compact
                              ? 'mx-auto h-10 w-10 justify-center'
                              : 'min-h-[40px] gap-3 px-3 py-2 text-left'
                          } ${
                            isActive
                              ? 'bg-[#EAF6EF] text-[#0D6B43]'
                              : 'text-[#1F2C26] hover:bg-[#F3F6F4] hover:text-[#141F1A]'
                          }`}
                        >
                          <Icon
                            className={`h-[18px] w-[18px] shrink-0 transition-colors duration-150 ${
                              isActive
                                ? 'text-[#118253]'
                                : 'text-[#5C6B64] group-hover:text-[#118253]'
                            }`}
                            strokeWidth={isActive ? 2.1 : 1.85}
                            aria-hidden="true"
                          />
                          {!compact && (
                            <span
                              className={`truncate whitespace-nowrap text-[14px] leading-5 ${
                                isActive ? 'font-semibold' : 'font-medium'
                              }`}
                            >
                              {item.label}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </nav>

      {/* Bottom user profile, Settings & Logout */}
      <div
        className={`shrink-0 border-t border-[#ECEFED] ${
          compact ? 'p-3' : 'p-3.5'
        }`}
      >
        <div
          onMouseEnter={(e) => {
            if (!compact) return;
            const rect = e.currentTarget.getBoundingClientRect();
            setTooltip({
              label: CURRENT_USER.name,
              section: `${roleConfig.label} · ${roleConfig.demoUserTitle}`,
              top: rect.top + rect.height / 2,
            });
          }}
          onMouseLeave={() => setTooltip(null)}
          className={`flex w-full items-center ${
            compact ? 'justify-center pb-2.5' : 'gap-3 px-2.5 pb-3 pt-1'
          }`}
        >
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#D8F1E3] text-[12.5px] font-bold text-[#0C6842]"
            aria-hidden="true"
          >
            {CURRENT_USER.initials}
          </div>
          {!compact && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13.5px] font-semibold leading-tight text-[#141F1A]">
                {CURRENT_USER.name}
              </p>
              <p className="mt-0.5 truncate text-[12px] font-medium text-[#118253]">
                {roleConfig.label}
                <span className="mx-1.5 text-[#C1CCC6]" aria-hidden="true">
                  ·
                </span>
                <span className="font-normal text-[#65756E]">
                  {roleConfig.demoUserTitle}
                </span>
              </p>
            </div>
          )}
        </div>

        <div className="space-y-1">
          <button
            type="button"
            onClick={() => {
              if (mobile) onCloseMobile();
              onLogout();
            }}
            onMouseEnter={(e) => {
              if (!compact) return;
              const rect = e.currentTarget.getBoundingClientRect();
              setTooltip({
                label: 'Logout',
                section: 'Prototype session',
                top: rect.top + rect.height / 2,
              });
            }}
            onMouseLeave={() => setTooltip(null)}
            aria-label={compact ? 'Logout' : undefined}
            className={`group flex w-full items-center rounded-xl text-[#B42318] transition-colors duration-150 hover:bg-[#FEECEB] focus-visible:outline-2 focus-visible:outline-[#B42318] ${
              compact
                ? 'mx-auto h-10 w-10 justify-center'
                : 'min-h-[38px] gap-3 px-2.5 py-1.5 text-left'
            }`}
          >
            <LogOut
              className="h-[18px] w-[18px] shrink-0 text-[#B42318]"
              strokeWidth={1.85}
              aria-hidden="true"
            />
            {!compact && (
              <span className="whitespace-nowrap text-[13.5px] font-medium">
                Logout
              </span>
            )}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent floating rounded sidebar */}
      <aside
        className={`sticky top-4 hidden h-[min(calc(100dvh-2rem),780px)] shrink-0 rounded-2xl border border-[#E5EAE7] bg-white shadow-[var(--shadow-panel)] transition-[width] duration-200 ease-out lg:flex lg:flex-col xl:h-[calc(100dvh-2rem)] ${
          isCollapsed ? 'w-[76px]' : 'w-[264px]'
        }`}
      >
        {renderSidebarContent(isCollapsed, false)}

        {/* Signature edge collapse toggle */}
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-expanded={!isCollapsed}
          aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="absolute -right-3 top-1/2 z-30 flex h-7 w-6 -translate-y-1/2 items-center justify-center rounded-full border border-[#DDE4E0] bg-white text-[#52615A] shadow-sm transition-colors hover:border-[#118253]/40 hover:bg-[#ECF7F1] hover:text-[#118253] focus-visible:outline-2 focus-visible:outline-[#118253]"
        >
          {isCollapsed ? (
            <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.2} />
          ) : (
            <ChevronLeft className="h-3.5 w-3.5" strokeWidth={2.2} />
          )}
        </button>

        {/* Compact-mode unclipped tooltip */}
        {isCollapsed && tooltip && (
          <div
            role="tooltip"
            style={{ top: tooltip.top }}
            className="pointer-events-none fixed left-[104px] z-50 -translate-y-1/2 whitespace-nowrap rounded-lg bg-[#141F1A] px-3 py-1.5 shadow-lg"
          >
            <p className="text-[12.5px] font-medium leading-tight text-white">
              {tooltip.label}
            </p>
            {tooltip.section && (
              <p className="text-[11px] leading-tight text-[#A6C4B5]">
                {tooltip.section}
              </p>
            )}
          </div>
        )}
      </aside>

      {/* Mobile slide-over drawer */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-50 flex p-3 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="OpenGRC navigation drawer"
        >
          <button
            type="button"
            className="animate-backdrop-enter fixed inset-0 bg-[#141F1A]/30 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-label="Close navigation menu backdrop"
          />
          <aside className="animate-drawer-enter relative z-10 flex h-full w-[280px] max-w-[85vw] flex-col rounded-2xl border border-[#E5EAE7] bg-white shadow-xl">
            {renderSidebarContent(false, true)}
          </aside>
        </div>
      )}
    </>
  );
}
