import { useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../../hooks/useAuth';
import type {
  CurrencyCode,
  DateFilterPreset,
  SpendingTrendPoint,
} from '../../types/finance';
import { getChartTheme } from '../../utils/chartTheme';
import { formatCompactCurrency, formatCurrency } from '../../utils/formatters';

interface SpendingTrendChartProps {
  monthlyData: SpendingTrendPoint[];
  periodData: SpendingTrendPoint[];
  preset: DateFilterPreset;
  periodLabel: string;
  currency: CurrencyCode;
}

interface TooltipPayloadItem {
  value?: number;
  payload?: SpendingTrendPoint;
}

function TrendTooltip({
  active,
  payload,
  label,
  currency,
}: {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string;
  currency: CurrencyCode;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const expenses = payload[0]?.value ?? 0;
  const average = payload[0]?.payload?.averageReference ?? 0;
  const diff = expenses - average;

  return (
    <div className="bg-white dark:bg-[#0B1020] border border-slate-200/90 dark:border-white/[0.12] rounded-xl px-3.5 py-3 shadow-2xl text-xs space-y-1.5 min-w-[192px]">
      <p className="font-semibold text-slate-900 dark:text-[#F8FAFC] pb-1.5 border-b border-slate-200/80 dark:border-white/[0.08]">
        {label}
      </p>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-600 dark:text-[#94A3B8]">Expenses</span>
        <span className="font-mono tabular-nums font-semibold text-violet-600 dark:text-[#A78BFA]">
          {formatCurrency(expenses, currency)}
        </span>
      </div>
      {average > 0 && (
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600 dark:text-[#94A3B8]">Period Avg</span>
          <span className="font-mono tabular-nums text-slate-700 dark:text-[#CBD5E1]">
            {formatCurrency(average, currency)}
          </span>
        </div>
      )}
      {average > 0 && (
        <div className="flex items-center justify-between gap-4 pt-1.5 border-t border-slate-200/80 dark:border-white/[0.08]">
          <span className="text-slate-600 dark:text-[#94A3B8]">Vs. Avg</span>
          <span
            className={`font-mono tabular-nums font-semibold ${
              diff <= 0
                ? 'text-emerald-600 dark:text-[#22C55E]'
                : 'text-amber-700 dark:text-[#F59E0B]'
            }`}
          >
            {diff >= 0 ? '+' : ''}
            {formatCurrency(diff, currency)}
          </span>
        </div>
      )}
    </div>
  );
}

export function SpendingTrendChart({
  monthlyData,
  periodData,
  preset,
  periodLabel,
  currency,
}: SpendingTrendChartProps) {
  const { resolvedTheme } = useAuth();
  const chartTheme = getChartTheme(resolvedTheme);
  const [viewMode, setViewMode] = useState<'monthly' | 'period'>('monthly');
  const activeSeries =
    preset === 'custom' || viewMode === 'period' ? periodData : monthlyData;
  const hasAnyExpenses = activeSeries.some((pt) => pt.expenses > 0);
  const averageSpend = activeSeries[0]?.averageReference ?? 0;

  return (
    <section
      aria-label="Monthly spending trend chart"
      className="bg-white/95 dark:bg-[#11192E]/78 dark:backdrop-blur-xl border border-slate-200/85 dark:border-white/[0.085] shadow-[0_1px_3px_rgba(15,23,42,0.05)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06),0_16px_38px_-18px_rgba(2,6,23,0.82)] rounded-2xl p-4 sm:p-6 flex flex-col justify-between h-full"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
        <div>
          <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-slate-900 dark:text-white">
            Monthly Spending Trend
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-[#94A3B8]">
            {preset === 'custom'
              ? `Outflow trajectory across ${periodLabel}`
              : viewMode === 'monthly'
              ? `6-month expense trend through ${periodLabel}`
              : `Weekly spending pace inside ${periodLabel}`}
            {averageSpend > 0 && (
              <span className="text-slate-700 dark:text-[#CBD5E1] font-mono tabular-nums">
                {' '}
                · Avg {formatCompactCurrency(averageSpend, currency)}
              </span>
            )}
          </p>
        </div>

        {preset !== 'custom' && (
          <div
            role="group"
            aria-label="Spending trend granularity"
            className="flex items-center gap-0.5 p-0.5 rounded-xl bg-slate-100 dark:bg-[#080E1E] border border-slate-200/80 dark:border-white/[0.08]"
          >
            <button
              type="button"
              aria-pressed={viewMode === 'monthly'}
              onClick={() => setViewMode('monthly')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors min-h-[34px] sm:min-h-[28px] whitespace-nowrap ${
                viewMode === 'monthly'
                  ? 'bg-white dark:bg-[#1B2644] text-slate-900 dark:text-white shadow-xs dark:shadow-none'
                  : 'text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              6-Month
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'period'}
              onClick={() => setViewMode('period')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors min-h-[34px] sm:min-h-[28px] whitespace-nowrap ${
                viewMode === 'period'
                  ? 'bg-white dark:bg-[#1B2644] text-slate-900 dark:text-white shadow-xs dark:shadow-none'
                  : 'text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              In Month
            </button>
          </div>
        )}
      </div>

      {!hasAnyExpenses ? (
        <div className="h-[240px] rounded-xl bg-slate-50/70 dark:bg-[#080E1E]/65 border border-dashed border-slate-200 dark:border-white/[0.09] flex flex-col items-center justify-center text-center px-5 space-y-2">
          <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#151E36] border border-slate-200 dark:border-white/[0.08] flex items-center justify-center text-slate-400 dark:text-[#94A3B8]">
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 3v18h18" />
              <path d="m19 9-5 5-4-4-3 3" />
            </svg>
          </div>
          <p className="text-sm font-semibold text-slate-700 dark:text-[#E2E8F0]">
            No spending trend yet
          </p>
          <p className="text-xs text-slate-500 dark:text-[#94A3B8] max-w-xs">
            Record expenses to track your monthly spending trajectory and period average.
          </p>
        </div>
      ) : (
        <div className="h-[240px] sm:h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={activeSeries}
              margin={{ top: 10, right: 6, left: -8, bottom: 0 }}
            >
              <defs>
                <linearGradient id="spendingTrendStroke" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#38BDF8" />
                  <stop offset="50%" stopColor="#6366F1" />
                  <stop offset="100%" stopColor="#8B5CF6" />
                </linearGradient>
                <linearGradient id="spendingTrendViolet" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6366F1" stopOpacity={0.34} />
                  <stop offset="55%" stopColor="#8B5CF6" stopOpacity={0.12} />
                  <stop offset="100%" stopColor="#38BDF8" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid
                stroke={chartTheme.gridStroke}
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis
                dataKey="label"
                stroke={chartTheme.axisTickFill}
                fontSize={11}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                width={50}
                stroke={chartTheme.axisTickFill}
                fontSize={10}
                tickLine={false}
                axisLine={false}
                tickFormatter={(val: number) => formatCompactCurrency(val, currency)}
              />
              <Tooltip
                content={<TrendTooltip currency={currency} />}
                cursor={{ stroke: chartTheme.cursorStroke, strokeWidth: 1 }}
              />
              {averageSpend > 0 && (
                <ReferenceLine
                  y={averageSpend}
                  stroke={chartTheme.isDark ? 'rgba(56,189,248,0.35)' : 'rgba(59,130,246,0.4)'}
                  strokeDasharray="4 4"
                />
              )}
              <Area
                type="monotone"
                dataKey="expenses"
                name="Expenses"
                stroke="url(#spendingTrendStroke)"
                strokeWidth={2.5}
                fill="url(#spendingTrendViolet)"
                animationDuration={450}
                dot={{ r: 3, fill: '#6366F1', stroke: chartTheme.pieSliceStroke, strokeWidth: 1.5 }}
                activeDot={{ r: 5.5, fill: '#38BDF8', stroke: chartTheme.dotStroke, strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
