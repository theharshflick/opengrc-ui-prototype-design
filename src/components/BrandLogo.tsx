interface BrandLogoProps {
  compact?: boolean;
}

export function BrandLogo({ compact = false }: BrandLogoProps) {
  return (
    <div className={`flex items-center ${compact ? 'justify-center' : 'gap-2.5'}`}>
      {/* Original OpenGRC geometric shield-grid emblem */}
      <svg
        width="32"
        height="32"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="32" height="32" rx="9" fill="#118253" />
        <path
          d="M16 6.75L23.5 9.95V15.8C23.5 20.55 20.28 24.42 16 25.75C11.72 24.42 8.5 20.55 8.5 15.8V9.95L16 6.75Z"
          stroke="#FFFFFF"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
        <path
          d="M12.75 16.25L15 18.5L19.5 13.75"
          stroke="#B5F0CC"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {!compact && (
        <span className="text-[19px] font-bold tracking-[-0.025em] text-[#141F1A] whitespace-nowrap shrink-0">
          Open<span className="text-[#118253]">GRC</span>
        </span>
      )}
    </div>
  );
}
