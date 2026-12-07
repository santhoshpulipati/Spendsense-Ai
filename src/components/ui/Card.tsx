import type { HTMLAttributes, ReactNode } from 'react';

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  className?: string;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  interactive?: boolean;
}

const PADDING_CLASSES = {
  none: '',
  sm: 'p-4',
  md: 'p-4 sm:p-5',
  lg: 'p-4 sm:p-6',
};

export function Card({
  children,
  className = '',
  padding = 'lg',
  interactive = false,
  ...props
}: CardProps) {
  return (
    <div
      className={`bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.045),0_1px_2px_rgba(0,0,0,0.28)] rounded-2xl ${
        interactive
          ? 'transition-[border-color,transform,box-shadow] duration-150 hover:-translate-y-[1px] hover:border-slate-300 dark:hover:border-white/[0.15] hover:shadow-[0_10px_24px_-12px_rgba(15,23,42,0.14)] dark:hover:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.07),0_14px_30px_-14px_rgba(0,0,0,0.65)]'
          : ''
      } ${PADDING_CLASSES[padding]} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

interface CardHeaderProps {
  title: string;
  subtitle?: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

export function CardHeader({
  title,
  subtitle,
  description,
  action,
  className = '',
}: CardHeaderProps) {
  const helperText = subtitle ?? description;
  return (
    <div className={`flex flex-wrap items-start justify-between gap-3 sm:gap-4 ${className}`}>
      <div className="min-w-0 flex-1">
        <h2 className="text-[15px] font-semibold text-slate-900 dark:text-[#F8FAFC] tracking-[-0.015em] leading-snug">
          {title}
        </h2>
        {helperText && (
          <p className="mt-0.5 text-xs text-slate-500 dark:text-[#94A3B8] leading-relaxed">
            {helperText}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
