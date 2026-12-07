import { useMemo, useState } from 'react';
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
import type { CurrencyCode, MonthlyCashflowPoint } from '../../types/finance';
import { getChartTheme } from '../../utils/chartTheme';
import { formatCompactCurrency, formatCurrency, formatPercent } from '../../utils/formatters';

interface SavingsTrendChartProps {
  data: MonthlyCashflowPoint[];
  currency: CurrencyCode;
  periodLabel?: string;
}

interface SavingsSeriesPoint {
  label: string;
  monthlySavings: number;
  cumulativeSavings: number;
  savingsRate: number;
}

interface TooltipPayloadItem {
  value?: number;
  payload?: SavingsSeriesPoint;
}

function SavingsTooltip({
  active,
  payload,
  label,
  currency,
  mode,
}: {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string;
  currency: CurrencyCode;
  mode: 'monthly' | 'cumulative';
}) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div className="bg-white dark:bg-[#0B1020] border border-slate-200/90 dark:border-white/[0.12] rounded-xl px-3.5 py-3 shadow-2xl text-xs space-y-1.5 min-w-[196px]">
      <p className="font-semibold text-slate-900 dark:text-[#F8FAFC] pb-1.5 border-b border-slate-200/80 dark:border-white/[0.08]">
        {label}
      </p>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-600 dark:text-[#94A3B8]">
          {mode === 'monthly' ? 'Net Savings' : 'Cumulative Saved'}
        </span>
        <span
          className={`font-mono tabular-nums font-semibold ${
            (mode === 'monthly' ? point.monthlySavings : point.cumulativeSavings) >= 0
              ? 'text-emerald-600 dark:text-[#22C55E]'
              : 'text-rose-600 dark:text-[#F87171]'
          }`}
        >
          {(mode === 'monthly' ? point.monthlySavings : point.cumulativeSavings) >= 0 ? '+' : ''}
          {formatCurrency(
            mode === 'monthly' ? point.monthlySavings : point.cumulativeSavings,
            currency
          )}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-600 dark:text-[#94A3B8]">Savings Rate</span>
        <span className="font-mono tabular-nums font-medium text-blue-600 dark:text-[#3B82F6]">
          {formatPercent(point.savingsRate, 1)}
        </span>
      </div>
    </div>
  );
}

export function SavingsTrendChart({
  data,
  currency,
  periodLabel,
}: SavingsTrendChartProps) {
  const { resolvedTheme } = useAuth();
  const chartTheme = getChartTheme(resolvedTheme);
  const [mode, setMode] = useState<'monthly' | 'cumulative'>('monthly');

  const series = useMemo<SavingsSeriesPoint[]>(() => {
    let running = 0;
    return data.map((pt) => {
      const net = pt.income - pt.expenses;
      running += net;
      const rate = pt.income > 0 ? Math.max(0, (net / pt.income) * 100) : 0;
      return {
        label: pt.label,
        monthlySavings: net,
        cumulativeSavings: running,
        savingsRate: rate,
      };
    });
  }, [data]);

  const hasActivity = data.some((pt) => pt.income > 0 || pt.expenses > 0);
  const totalNet = series.length > 0 ? series[series.length - 1].cumulativeSavings : 0;

  return (
    <section
      aria-label="Savings trend chart"
      className="bg-white/95 dark:bg-[#151C2F]/82 dark:backdrop-blur-xl border border-slate-200/85 dark:border-white/[0.085] shadow-[0_1px_3px_rgba(15,23,42,0.05)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06),0_16px_38px_-18px_rgba(2,6,23,0.82)] rounded-2xl p-4 sm:p-6 flex flex-col justify-between h-full"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
        <div>
          <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-slate-900 dark:text-white">
            Savings Trend
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-[#94A3B8]">
            {mode === 'monthly'
              ? `Monthly net retained cashflow${periodLabel ? ` · ${periodLabel}` : ''}`
              : `Cumulative savings growth${periodLabel ? ` through ${periodLabel}` : ''}`}
            {hasActivity && (
              <span
                className={`font-mono tabular-nums font-medium ${
                  totalNet >= 0
                    ? 'text-emerald-600 dark:text-[#22C55E]'
                    : 'text-rose-600 dark:text-[#F87171]'
                }`}
              >
                {' '}
                · {totalNet >= 0 ? '+' : ''}
                {formatCompactCurrency(totalNet, currency)} net
              </span>
            )}
          </p>
        </div>

        <div
          role="group"
          aria-label="Savings chart mode"
          className="flex items-center gap-0.5 p-0.5 rounded-xl bg-slate-100 dark:bg-[#0B1020] border border-slate-200/80 dark:border-white/[0.08]"
        >
          {(
            [
              { id: 'monthly', label: 'Monthly' },
              { id: 'cumulative', label: 'Cumulative' },
            ] as const
          ).map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={mode === option.id}
              onClick={() => setMode(option.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors min-h-[34px] sm:min-h-[28px] whitespace-nowrap ${
                mode === option.id
                  ? 'bg-white dark:bg-[#1E2942] text-slate-900 dark:text-white shadow-xs dark:shadow-none'
                  : 'text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {!hasActivity ? (
        <div className="h-[240px] rounded-xl bg-slate-50/70 dark:bg-[#0B1020]/65 border border-dashed border-slate-200 dark:border-white/[0.09] flex flex-col items-center justify-center text-center px-5 space-y-2">
          <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#151C2F] border border-slate-200 dark:border-white/[0.08] flex items-center justify-center text-slate-400 dark:text-[#22C55E]">
            <svg
              className="w-4 h-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M3 17l6-6 4 4 8-8" />
              <path d="M17 7h4v4" />
            </svg>
          </div>
          <p className="text-sm font-semibold text-slate-700 dark:text-[#E2E8F0]">
            No savings trajectory yet
          </p>
          <p className="text-xs text-slate-500 dark:text-[#94A3B8] max-w-xs">
            Record income and expenses to visualize your monthly and cumulative savings momentum.
          </p>
        </div>
      ) : (
        <div className="h-[240px] sm:h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={series}
              margin={{ top: 10, right: 6, left: -8, bottom: 0 }}
            >
              <defs>
                <linearGradient id="savingsTrendStroke" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#3B82F6" />
                  <stop offset="55%" stopColor="#22C55E" />
                  <stop offset="100%" stopColor="#4ADE80" />
                </linearGradient>
                <linearGradient id="savingsTrendFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#22C55E" stopOpacity={0.32} />
                  <stop offset="65%" stopColor="#3B82F6" stopOpacity={0.08} />
                  <stop offset="100%" stopColor="#22C55E" stopOpacity={0} />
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
                width={52}
                stroke={chartTheme.axisTickFill}
                fontSize={10}
                tickLine={false}
                axisLine={false}
                tickFormatter={(val: number) => formatCompactCurrency(val, currency)}
              />
              <Tooltip
                content={<SavingsTooltip currency={currency} mode={mode} />}
                cursor={{ stroke: chartTheme.cursorStroke, strokeWidth: 1 }}
              />
              <ReferenceLine
                y={0}
                stroke={chartTheme.isDark ? 'rgba(148,163,184,0.28)' : 'rgba(100,116,139,0.35)'}
                strokeDasharray="3 3"
              />
              <Area
                type="monotone"
                dataKey={mode === 'monthly' ? 'monthlySavings' : 'cumulativeSavings'}
                name={mode === 'monthly' ? 'Monthly Savings' : 'Cumulative Savings'}
                stroke="url(#savingsTrendStroke)"
                strokeWidth={2.5}
                fill="url(#savingsTrendFill)"
                animationDuration={450}
                dot={{ r: 3, fill: '#22C55E', stroke: chartTheme.pieSliceStroke, strokeWidth: 1.5 }}
                activeDot={{ r: 5.5, fill: '#4ADE80', stroke: chartTheme.dotStroke, strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
