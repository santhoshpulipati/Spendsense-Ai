import { Calendar, ChevronDown } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useMemo } from 'react';
import { motionTokens } from '../../design/tokens';
import type { DashboardDateFilter, DateFilterPreset } from '../../types/finance';
import { getPreviousMonthKey } from '../../utils/financeAnalytics';
import { formatMonthLabel, getCurrentMonthKey } from '../../utils/formatters';

interface DateFilterBarProps {
  filter: DashboardDateFilter;
  periodLabel: string;
  onSelectPreset: (preset: DateFilterPreset) => void;
  onChangeCustomRange: (startDate: string, endDate: string) => void;
}

const PRESETS: { id: DateFilterPreset; label: string }[] = [
  { id: 'this_month', label: 'This Month' },
  { id: 'last_month', label: 'Last Month' },
  { id: 'custom', label: 'Custom Range' },
];

function getMonthDateBounds(monthKey: string): { startDate: string; endDate: string } {
  const [yStr, mStr] = monthKey.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const lastDay = new Date(year, month, 0).getDate();
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    startDate: `${year}-${pad(month)}-01`,
    endDate: `${year}-${pad(month)}-${pad(lastDay)}`,
  };
}

export function DateFilterBar({
  filter,
  periodLabel,
  onSelectPreset,
  onChangeCustomRange,
}: DateFilterBarProps) {
  const currentMonthKey = getCurrentMonthKey();
  const lastMonthKey = getPreviousMonthKey(currentMonthKey, 1);

  const recentMonths = useMemo(() => {
    return Array.from({ length: 6 }, (_, i) => {
      const key = getPreviousMonthKey(currentMonthKey, i);
      return { key, label: formatMonthLabel(key) };
    });
  }, [currentMonthKey]);

  const selectedQuickMonth = useMemo(() => {
    if (filter.preset === 'this_month') return currentMonthKey;
    if (filter.preset === 'last_month') return lastMonthKey;
    const match = recentMonths.find((m) => {
      const bounds = getMonthDateBounds(m.key);
      return bounds.startDate === filter.startDate && bounds.endDate === filter.endDate;
    });
    return match ? match.key : 'custom';
  }, [filter, currentMonthKey, lastMonthKey, recentMonths]);

  const handleMonthSwitch = (monthKey: string) => {
    if (monthKey === 'custom') {
      onSelectPreset('custom');
      return;
    }
    if (monthKey === currentMonthKey) {
      onSelectPreset('this_month');
      return;
    }
    if (monthKey === lastMonthKey) {
      onSelectPreset('last_month');
      return;
    }
    const { startDate, endDate } = getMonthDateBounds(monthKey);
    onChangeCustomRange(startDate, endDate);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2.5">
        <div
          role="group"
          aria-label="Dashboard date range filter"
          className="grid grid-cols-3 sm:inline-flex items-center p-1 rounded-xl bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.045)] w-full sm:w-auto"
        >
          {PRESETS.map((item) => {
            const active = filter.preset === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectPreset(item.id)}
                className={`px-2.5 sm:px-3.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-medium transition-[background-color,color,box-shadow] duration-150 whitespace-nowrap min-h-[38px] sm:min-h-[32px] text-center truncate ${
                  active
                    ? 'bg-gradient-to-b from-[#8B5CF6] to-[#7C3AED] text-white shadow-[inset_0_1px_0_0_rgba(255,255,255,0.2),0_1px_3px_rgba(124,58,237,0.35)]'
                    : 'text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-[#F8FAFC] hover:bg-slate-100/80 dark:hover:bg-white/[0.05]'
                }`}
              >
                {item.id === 'custom' ? (
                  <>
                    <span className="sm:hidden">Custom</span>
                    <span className="hidden sm:inline">{item.label}</span>
                  </>
                ) : (
                  item.label
                )}
              </button>
            );
          })}
        </div>

        {/* Quick Month Switcher */}
        <div className="relative inline-flex items-center max-w-full">
          <Calendar
            className="w-3.5 h-3.5 text-violet-600 dark:text-[#A78BFA] absolute left-3 pointer-events-none"
            aria-hidden="true"
          />
          <label htmlFor="quick-month-switcher" className="sr-only">
            Quick month selector
          </label>
          <select
            id="quick-month-switcher"
            value={selectedQuickMonth}
            onChange={(e) => handleMonthSwitch(e.target.value)}
            aria-label="Quick switch month"
            className="appearance-none pl-8 pr-8 py-1.5 min-h-[38px] sm:min-h-[34px] rounded-xl bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.085] hover:border-slate-300 dark:hover:border-white/[0.16] text-xs font-medium text-slate-800 dark:text-[#F8FAFC] focus:border-[#8B5CF6] focus:outline-none transition-colors cursor-pointer"
          >
            {recentMonths.map((month) => (
              <option key={month.key} value={month.key}>
                {month.label}
              </option>
            ))}
            {selectedQuickMonth === 'custom' && (
              <option value="custom">{periodLabel}</option>
            )}
          </select>
          <ChevronDown
            className="w-3.5 h-3.5 text-slate-400 dark:text-[#94A3B8] absolute right-2.5 pointer-events-none"
            aria-hidden="true"
          />
        </div>
      </div>

      <AnimatePresence initial={false}>
        {filter.preset === 'custom' && (
          <motion.div
            key="custom-date-range-bar"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{
              duration: motionTokens.durationFast,
              ease: motionTokens.easeOutExpo,
            }}
            className="grid grid-cols-1 sm:flex sm:flex-wrap items-stretch sm:items-center gap-3 p-3.5 rounded-2xl bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.085] shadow-xs dark:shadow-none"
          >
            <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2">
              <label
                htmlFor="dashboard-range-start"
                className="text-xs font-medium text-slate-600 dark:text-[#94A3B8]"
              >
                From
              </label>
              <input
                id="dashboard-range-start"
                type="date"
                value={filter.startDate}
                max={filter.endDate}
                onChange={(e) => {
                  if (e.target.value) {
                    onChangeCustomRange(e.target.value, filter.endDate);
                  }
                }}
                className="w-full sm:w-auto min-h-[42px] sm:min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#0B1020] border border-slate-300 dark:border-white/[0.1] text-xs text-slate-900 dark:text-[#F8FAFC] font-mono focus:border-[#8B5CF6] focus:outline-none"
              />
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2">
              <label
                htmlFor="dashboard-range-end"
                className="text-xs font-medium text-slate-600 dark:text-[#94A3B8]"
              >
                To
              </label>
              <input
                id="dashboard-range-end"
                type="date"
                value={filter.endDate}
                min={filter.startDate}
                onChange={(e) => {
                  if (e.target.value) {
                    onChangeCustomRange(filter.startDate, e.target.value);
                  }
                }}
                className="w-full sm:w-auto min-h-[42px] sm:min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#0B1020] border border-slate-300 dark:border-white/[0.1] text-xs text-slate-900 dark:text-[#F8FAFC] font-mono focus:border-[#8B5CF6] focus:outline-none"
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
