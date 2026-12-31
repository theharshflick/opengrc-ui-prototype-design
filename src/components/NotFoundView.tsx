import { ArrowLeft, Compass, Info, Search } from 'lucide-react';
import type { NavItemId } from '../types/grc';

interface NotFoundViewProps {
  requestedPath: string;
  homeLabel: string;
  homeView: NavItemId;
  canSearch: boolean;
  standalone?: boolean;
  onNavigate: (view: NavItemId) => void;
  onClearNotFound: () => void;
}

export function NotFoundView({
  requestedPath,
  homeLabel,
  homeView,
  canSearch,
  standalone = false,
  onNavigate,
  onClearNotFound,
}: NotFoundViewProps) {
  const handleGoHome = () => {
    onClearNotFound();
    onNavigate(homeView);
  };

  const handleGoSearch = () => {
    onClearNotFound();
    onNavigate('search');
  };

  return (
    <section
      aria-labelledby="not-found-title"
      className="mx-auto flex w-full max-w-[680px] flex-col items-center rounded-2xl border border-[#E5EAE7] bg-white px-6 py-12 text-center shadow-[var(--shadow-panel)] sm:px-10 sm:py-14"
    >
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#D4E6DC] bg-[#ECF7F1] text-[#0C6842]">
        <Compass className="h-7 w-7" strokeWidth={1.8} />
      </div>

      <p className="mt-5 font-mono text-[13px] font-semibold tracking-[0.08em] text-[#0C6842]">
        404 · NOT FOUND
      </p>

      {standalone ? (
        <h1
          id="not-found-title"
          className="mt-2 text-[22px] font-bold tracking-[-0.02em] text-[#141F1A] sm:text-[26px]"
        >
          Page or record not found
        </h1>
      ) : (
        <h2
          id="not-found-title"
          className="mt-2 text-[22px] font-bold tracking-[-0.02em] text-[#141F1A] sm:text-[26px]"
        >
          Page or record not found
        </h2>
      )}

      <p className="mt-2.5 max-w-[460px] text-[13.5px] leading-relaxed text-[#5C6B64]">
        The requested destination could not be found in your current workspace or may
        have moved. Return to your workspace home to continue working.
      </p>

      {requestedPath && (
        <div className="mt-4 max-w-full rounded-xl border border-[#E5EAE7] bg-[#F7F9F8] px-3.5 py-2">
          <p className="truncate font-mono text-[12px] text-[#3F4E47]">
            {requestedPath}
          </p>
        </div>
      )}

      <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
        <button
          type="button"
          onClick={handleGoHome}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#118253] px-5 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#0C6842] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#118253]"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={2.2} />
          <span>{homeLabel}</span>
        </button>

        {canSearch && (
          <button
            type="button"
            onClick={handleGoSearch}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[#DFE6E2] bg-white px-4 text-[13.5px] font-medium text-[#2A3831] transition-colors hover:border-[#118253]/40 hover:bg-[#ECF7F1] hover:text-[#0C6842] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#118253]"
          >
            <Search className="h-4 w-4" strokeWidth={2} />
            <span>Search Records</span>
          </button>
        )}
      </div>

      <div className="mt-8 flex max-w-[500px] items-start gap-2 rounded-xl border border-[#DCE8E1] bg-[#F4FAF6] px-3.5 py-2.5 text-left text-[12px] leading-relaxed text-[#2A3831]">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#118253]" strokeWidth={2.1} />
        <p>
          Prototype preview: Client-side 404 screen for unmatched hash routes. In
          production (Django 5.2), missing and cross-organization lookups return real
          HTTP 404 responses server-side (pending KAN-63).
        </p>
      </div>
    </section>
  );
}
