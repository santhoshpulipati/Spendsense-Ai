import type { ReactNode } from 'react';

type BadgeTone = 'neutral' | 'violet' | 'green' | 'blue' | 'amber' | 'rose';

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral:
    'bg-slate-100 text-slate-700 border-slate-200/80 dark:bg-white/[0.05] dark:text-[#CBD5E1] dark:border-white/[0.08]',
  violet:
    'bg-violet-50 text-violet-700 border-violet-200/80 dark:bg-[#8B5CF6]/12 dark:text-[#C4B5FD] dark:border-[#8B5CF6]/25',
  green:
    'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-[#22C55E]/12 dark:text-[#4ADE80] dark:border-[#22C55E]/25',
  blue:
    'bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-[#3B82F6]/12 dark:text-[#93C5FD] dark:border-[#3B82F6]/25',
  amber:
    'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-500/12 dark:text-amber-300 dark:border-amber-500/25',
  rose:
    'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-500/12 dark:text-rose-300 dark:border-rose-500/25',
};

interface BadgeProps {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
}

export function Badge({ children, tone = 'neutral', className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border whitespace-nowrap tracking-tight ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
