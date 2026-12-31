import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { ROLE_CONFIGS, ROLE_ORDER } from '../config/roles';
import { CURRENT_USER } from '../data/mockData';
import type { PreviewRole } from '../types/grc';

interface ProfileRoleMenuProps {
  currentRole: PreviewRole;
  onSelectRole: (role: PreviewRole) => void;
}

export function ProfileRoleMenu({
  currentRole,
  onSelectRole,
}: ProfileRoleMenuProps) {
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

  const activeConfig = ROLE_CONFIGS[currentRole];

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Open profile and role switcher. Current role: ${activeConfig.label}`}
        className="flex h-9 items-center gap-1.5 rounded-xl border border-[#E5EAE7] bg-[#F8FAF9] px-1.5 pr-2 text-left transition-all duration-150 hover:border-[#118253]/40 hover:bg-[#ECF7F1] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#118253] sm:gap-2 sm:pr-2.5"
      >
        <div
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#118253] text-[10.5px] font-bold text-white sm:h-[26px] sm:w-[26px] sm:text-[11px]"
          aria-hidden="true"
        >
          {CURRENT_USER.initials}
        </div>
        <span className="hidden max-w-[128px] truncate whitespace-nowrap text-[12.5px] font-semibold text-[#1F2C26] sm:inline xl:max-w-none">
          {activeConfig.label}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-[#5C6B64] transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
          strokeWidth={2.2}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Profile and preview role menu"
          className="animate-dropdown-enter absolute right-0 top-[calc(100%+8px)] z-50 w-[280px] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-2xl border border-[#E2E8E5] bg-white shadow-xl"
        >
          {/* Demo user identity */}
          <div className="border-b border-[#EEF2F0] px-4 py-3">
            <div className="flex items-center gap-3">
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#D8F1E3] text-[12.5px] font-bold text-[#0C6842]"
                aria-hidden="true"
              >
                {CURRENT_USER.initials}
              </div>
              <div className="min-w-0">
                <p className="truncate text-[13.5px] font-semibold text-[#141F1A]">
                  {CURRENT_USER.name}
                </p>
                <p className="truncate text-[12px] text-[#65756E]">
                  {CURRENT_USER.email}
                </p>
              </div>
            </div>
          </div>

          {/* Switch Preview Role list */}
          <div className="p-2">
            <p className="px-2.5 pb-1.5 pt-1 text-[11.5px] font-semibold tracking-[0.01em] text-[#6C7B74]">
              Switch Preview Role
            </p>
            <div className="space-y-0.5">
              {ROLE_ORDER.map((roleId) => {
                const role = ROLE_CONFIGS[roleId];
                const isSelected = roleId === currentRole;
                return (
                  <button
                    key={roleId}
                    type="button"
                    role="menuitemradio"
                    aria-checked={isSelected}
                    onClick={() => {
                      onSelectRole(roleId);
                      setOpen(false);
                    }}
                    className={`flex w-full items-start justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors ${
                      isSelected
                        ? 'bg-[#EAF6EF] text-[#0C6842]'
                        : 'text-[#1F2C26] hover:bg-[#F4F6F5]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p
                        className={`text-[13.5px] leading-tight ${
                          isSelected ? 'font-semibold' : 'font-medium'
                        }`}
                      >
                        {role.label}
                      </p>
                      <p className="mt-0.5 truncate text-[11.5px] text-[#65756E]">
                        {role.shortDescription}
                      </p>
                    </div>
                    {isSelected && (
                      <Check
                        className="mt-0.5 h-4 w-4 shrink-0 text-[#118253]"
                        strokeWidth={2.5}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Prototype disclaimer */}
          <div className="border-t border-[#EEF2F0] bg-[#FAFBFB] px-4 py-2.5">
            <p className="text-[11px] leading-relaxed text-[#6C7B74]">
              UI preview mode only using mock data. Live permissions are enforced by the backend.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
