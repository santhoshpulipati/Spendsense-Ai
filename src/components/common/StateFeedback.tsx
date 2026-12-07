import { AlertCircle, CheckCircle2, Inbox, X } from 'lucide-react';
import { motion } from 'motion/react';
import type { ReactNode } from 'react';
import { motionTokens } from '../../design/tokens';

export function DashboardSkeleton() {
  return (
    <div
      className="space-y-6"
      aria-label="Loading financial workspace"
      aria-busy="true"
      role="status"
    >
      <span className="sr-only">Loading your financial data...</span>
      {/* Welcome bar skeleton */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2.5">
          <div className="h-6 w-56 rounded-lg ss-skeleton" />
          <div className="h-3.5 w-72 max-w-full rounded ss-skeleton" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-9 w-28 rounded-xl ss-skeleton" />
          <div className="h-9 w-28 rounded-xl ss-skeleton" />
        </div>
      </div>

      <div className="grid grid-cols-1 min-[375px]:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="bg-white dark:bg-[#151C2E] border border-slate-200/80 dark:border-white/[0.075] rounded-2xl p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <div className="h-3.5 w-24 rounded ss-skeleton" />
              <div className="w-8 h-8 rounded-xl ss-skeleton" />
            </div>
            <div className="h-7 w-32 rounded-md ss-skeleton" />
            <div className="h-3 w-28 rounded ss-skeleton" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white dark:bg-[#151C2E] border border-slate-200/80 dark:border-white/[0.075] rounded-2xl p-6 h-[320px] flex flex-col justify-between">
          <div className="space-y-2">
            <div className="h-4 w-44 rounded ss-skeleton" />
            <div className="h-3 w-60 rounded ss-skeleton" />
          </div>
          <div className="h-52 w-full rounded-xl ss-skeleton" />
        </div>
        <div className="lg:col-span-6 bg-white dark:bg-[#151C2E] border border-slate-200/80 dark:border-white/[0.075] rounded-2xl p-6 h-[320px] flex flex-col justify-between">
          <div className="space-y-2">
            <div className="h-4 w-40 rounded ss-skeleton" />
            <div className="h-3 w-52 rounded ss-skeleton" />
          </div>
          <div className="h-52 w-full rounded-xl ss-skeleton" />
        </div>
      </div>
    </div>
  );
}

export function ListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div
      className="bg-white dark:bg-[#151C2E] border border-slate-200/80 dark:border-white/[0.075] rounded-2xl overflow-hidden"
      aria-label="Loading records"
      aria-busy="true"
      role="status"
    >
      <span className="sr-only">Loading records...</span>
      <div className="divide-y divide-slate-200/80 dark:divide-white/[0.06]">
        {Array.from({ length: rows }).map((_, idx) => (
          <div key={idx} className="px-5 py-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <div className="w-9 h-9 rounded-xl ss-skeleton shrink-0" />
              <div className="space-y-2 flex-1 min-w-0">
                <div className="h-4 w-44 max-w-[65%] rounded ss-skeleton" />
                <div className="h-3 w-28 rounded ss-skeleton" />
              </div>
            </div>
            <div className="h-4 w-20 rounded ss-skeleton shrink-0" />
          </div>
        ))}
      </div>
    </div>
  );
}

interface EmptyStateProps {
  title: string;
  description: string;
  icon?: ReactNode;
  action?: ReactNode;
  secondaryAction?: ReactNode;
}

export function EmptyState({
  title,
  description,
  icon,
  action,
  secondaryAction,
}: EmptyStateProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: motionTokens.durationBase, ease: motionTokens.easeOutExpo }}
      className="bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.045),0_1px_2px_rgba(0,0,0,0.28)] rounded-2xl px-4 sm:px-6 py-12 sm:py-14 text-center"
    >
      <div className="mx-auto w-12 h-12 rounded-2xl bg-violet-50 dark:bg-[#8B5CF6]/12 border border-violet-200/80 dark:border-[#8B5CF6]/25 flex items-center justify-center text-violet-600 dark:text-[#A78BFA] mb-4">
        {icon ?? <Inbox className="w-5 h-5" aria-hidden="true" />}
      </div>
      <h3 className="text-base font-semibold text-slate-900 dark:text-[#F8FAFC] tracking-[-0.015em]">
        {title}
      </h3>
      <p className="mt-2 text-sm text-slate-600 dark:text-[#94A3B8] max-w-md mx-auto leading-relaxed">
        {description}
      </p>
      {(action || secondaryAction) && (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {action}
          {secondaryAction}
        </div>
      )}
    </motion.div>
  );
}

interface ErrorBannerProps {
  message: string;
  onDismiss?: () => void;
  action?: ReactNode;
}

export function ErrorBanner({ message, onDismiss, action }: ErrorBannerProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: motionTokens.durationFast, ease: motionTokens.easeOutExpo }}
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 rounded-2xl bg-rose-50 dark:bg-[#F87171]/10 border border-rose-200 dark:border-[#F87171]/25 text-rose-800 dark:text-[#FECACA] text-sm"
    >
      <div className="flex items-start gap-2.5 min-w-0 flex-1">
        <AlertCircle
          className="w-4 h-4 text-rose-600 dark:text-[#F87171] shrink-0 mt-0.5"
          aria-hidden="true"
        />
        <span className="leading-relaxed">{message}</span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {action}
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss error"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-rose-600 dark:text-[#FCA5A5] hover:text-rose-900 dark:hover:text-white hover:bg-rose-100 dark:hover:bg-[#F87171]/20 transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </motion.div>
  );
}

interface ToastNoticeProps {
  type: 'success' | 'error';
  message: string;
  onDismiss: () => void;
}

export function ToastNotice({ type, message, onDismiss }: ToastNoticeProps) {
  const isSuccess = type === 'success';
  return (
    <motion.div
      initial={{ opacity: 0, y: 16, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 12, scale: 0.97 }}
      transition={{ duration: motionTokens.durationBase, ease: motionTokens.easeOutExpo }}
      role="status"
      aria-live="polite"
      className={`fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] lg:bottom-5 left-3 right-3 sm:left-auto sm:right-5 z-50 sm:max-w-sm flex items-center gap-3 px-4 py-3 rounded-2xl border shadow-2xl dark:shadow-[0_20px_50px_-10px_rgba(0,0,0,0.8)] ${
        isSuccess
          ? 'bg-white dark:bg-[#151C2E] border-emerald-300/90 dark:border-[#22C55E]/35 text-slate-900 dark:text-[#F8FAFC]'
          : 'bg-white dark:bg-[#151C2E] border-rose-300/90 dark:border-[#F87171]/40 text-rose-900 dark:text-[#FECACA]'
      }`}
    >
      {isSuccess ? (
        <CheckCircle2
          className="w-4 h-4 text-emerald-600 dark:text-[#22C55E] shrink-0"
          aria-hidden="true"
        />
      ) : (
        <AlertCircle
          className="w-4 h-4 text-rose-600 dark:text-[#F87171] shrink-0"
          aria-hidden="true"
        />
      )}
      <p className="text-sm leading-snug flex-1 min-w-0">{message}</p>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="ml-1 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors shrink-0"
      >
        <X className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
    </motion.div>
  );
}
