interface BrandLogoProps {
  showWordmark?: boolean;
  size?: 'sm' | 'md';
}

export function BrandLogo({ showWordmark = true, size = 'md' }: BrandLogoProps) {
  const iconDimension = size === 'sm' ? 26 : 30;
  return (
    <span className="inline-flex items-center gap-2.5 shrink-0 select-none">
      <svg
        width={iconDimension}
        height={iconDimension}
        viewBox="0 0 30 30"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="ssLogoBg" x1="0" y1="0" x2="30" y2="30" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1A1F38" />
            <stop offset="100%" stopColor="#0E1324" />
          </linearGradient>
          <linearGradient id="ssLogoLine" x1="7" y1="20" x2="23" y2="9" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#8B5CF6" />
            <stop offset="100%" stopColor="#C4B5FD" />
          </linearGradient>
        </defs>
        <rect width="30" height="30" rx="8" fill="url(#ssLogoBg)" />
        <rect
          x="0.5"
          y="0.5"
          width="29"
          height="29"
          rx="7.5"
          stroke="#A78BFA"
          strokeOpacity="0.32"
        />
        <path
          d="M8 19.5L12.8 14.3L16.4 17.3L22 10"
          stroke="url(#ssLogoLine)"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M18.6 10H22V13.4"
          stroke="#22C55E"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {showWordmark && (
        <span
          className={`font-semibold tracking-[-0.02em] text-slate-900 dark:text-white whitespace-nowrap ${
            size === 'sm' ? 'text-[14px]' : 'text-[15px]'
          }`}
        >
          SpendSense{' '}
          <span className="text-violet-600 dark:text-[#A78BFA] font-medium">AI</span>
        </span>
      )}
    </span>
  );
}
