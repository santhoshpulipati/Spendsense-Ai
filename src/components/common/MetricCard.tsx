import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { motion } from 'motion/react';
import type { ReactNode } from 'react';
import { motionTokens } from '../../design/tokens';

interface MetricCardProps {
  label: string;
  value: string;
  contextText?: string;
  icon: ReactNode;
  trend?: {
    direction: 'up' | 'down' | 'flat';
    label: string;
    tone?: 'positive' | 'negative' | 'neutral';
  };
  accentTone?: 'violet' | 'green' | 'blue' | 'amber' | 'neutral';
  index?: number;
}

const ACCENT_ICON_CLASSES = {
  violet:
    'text-violet-600 bg-violet-50 ring-violet-200/80 dark:text-[#C4B5FD] dark:bg-[#8B5CF6]/16 dark:ring-[#8B5CF6]/30',
  green:
    'text-emerald-600 bg-emerald-50 ring-emerald-200/80 dark:text-[#4ADE80] dark:bg-[#22C55E]/14 dark:ring-[#22C55E]/28',
  blue:
    'text-blue-600 bg-blue-50 ring-blue-200/80 dark:text-[#60A5FA] dark:bg-[#3B82F6]/16 dark:ring-[#3B82F6]/30',
  amber:
    'text-amber-600 bg-amber-50 ring-amber-200/80 dark:text-[#FBBF24] dark:bg-[#F59E0B]/14 dark:ring-[#F59E0B]/28',
  neutral:
    'text-slate-600 bg-slate-100 ring-slate-200/80 dark:text-[#CBD5E1] dark:bg-white/[0.06] dark:ring-white/[0.12]',
};

const TOP_SHEEN_CLASSES = {
  violet: 'via-[#8B5CF6]/60',
  green: 'via-[#22C55E]/55',
  blue: 'via-[#38BDF8]/65',
  amber: 'via-[#F59E0B]/55',
  neutral: 'via-white/20',
};

const TREND_TONE_CLASSES = {
  positive: 'text-emerald-600 dark:text-[#4ADE80]',
  negative: 'text-rose-600 dark:text-[#F87171]',
  neutral: 'text-slate-500 dark:text-[#94A3B8]',
};

export function MetricCard({
  label,
  value,
  contextText,
  icon,
  trend,
  accentTone = 'violet',
  index = 0,
}: MetricCardProps) {
  const TrendIcon =
    trend?.direction === 'up'
      ? ArrowUpRight
      : trend?.direction === 'down'
      ? ArrowDownRight
      : Minus;

  return (
    <motion.article
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: motionTokens.durationBase,
        delay: Math.min(index * 0.04, 0.2),
        ease: motionTokens.easeOutExpo,
      }}
      className="group relative overflow-hidden bg-white/95 dark:bg-[#151C2F]/82 dark:backdrop-blur-xl border border-slate-200/85 dark:border-white/[0.085] shadow-[0_1px_3px_rgba(15,23,42,0.05)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06),0_14px_34px_-18px_rgba(2,6,23,0.78)] rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4 transition-[border-color,box-shadow,transform] duration-150 hover:-translate-y-[2px] hover:border-slate-300 dark:hover:border-white/[0.18] hover:shadow-[0_14px_28px_-14px_rgba(15,23,42,0.16)] dark:hover:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.1),0_20px_40px_-16px_rgba(2,6,23,0.92)] min-w-0"
    >
      {/* Subtle top glass specular line */}
      <div
        className={`pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent ${TOP_SHEEN_CLASSES[accentTone]} to-transparent opacity-60 group-hover:opacity-100 transition-opacity`}
        aria-hidden="true"
      />

      <div className="flex items-center justify-between gap-2.5">
        <span className="text-[12px] sm:text-[13px] font-medium text-slate-600 dark:text-[#94A3B8] leading-snug truncate">
          {label}
        </span>
        <span
          className={`w-9 h-9 rounded-xl ring-1 ring-inset flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-[1.05] ${ACCENT_ICON_CLASSES[accentTone]}`}
          aria-hidden="true"
        >
          {icon}
        </span>
      </div>

      <div className="space-y-2 min-w-0">
        <p className="text-xl sm:text-2xl lg:text-[27px] font-bold tracking-[-0.03em] text-slate-900 dark:text-white font-mono tabular-nums leading-tight truncate">
          {value}
        </p>

        {(trend || contextText) && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] sm:text-xs">
            {trend && (
              <span
                className={`inline-flex items-center gap-0.5 font-semibold whitespace-nowrap ${
                  TREND_TONE_CLASSES[trend.tone ?? 'neutral']
                }`}
              >
                <TrendIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                {trend.label}
              </span>
            )}
            {trend && contextText && (
              <span className="text-slate-300 dark:text-white/20" aria-hidden="true">
                ·
              </span>
            )}
            {contextText && (
              <span className="text-slate-500 dark:text-[#94A3B8] truncate max-w-full">
                {contextText}
              </span>
            )}
          </div>
        )}
      </div>
    </motion.article>
  );
}
