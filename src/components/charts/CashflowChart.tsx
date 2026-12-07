import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../../hooks/useAuth';
import type { CurrencyCode, MonthlyCashflowPoint } from '../../types/finance';
import { getChartTheme } from '../../utils/chartTheme';
import { formatCompactCurrency, formatCurrency } from '../../utils/formatters';

interface CashflowChartProps {
  data: MonthlyCashflowPoint[];
  currency: CurrencyCode;
  periodLabel?: string;
  isCustomRange?: boolean;
}

interface TooltipPayloadItem {
  name?: string;
  value?: number;
  color?: string;
}

function CustomTooltip({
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

  const income = payload.find((p) => p.name === 'Income')?.value ?? 0;
  const expenses = payload.find((p) => p.name === 'Expenses')?.value ?? 0;
  const net = income - expenses;

  return (
    <div className="bg-white dark:bg-[#0B1020] border border-slate-200/90 dark:border-white/[0.12] rounded-xl px-3.5 py-3 shadow-2xl text-xs space-y-1.5 min-w-[192px]">
      <p className="font-semibold text-slate-900 dark:text-[#F8FAFC] pb-1.5 border-b border-slate-200/80 dark:border-white/[0.08]">
        {label}
      </p>
      <div className="flex items-center justify-between gap-4">
        <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-[#94A3B8]">
          <span className="w-2 h-2 rounded-xs bg-[#22C55E]" aria-hidden="true" />
          Income
        </span>
        <span className="font-mono tabular-nums font-semibold text-emerald-600 dark:text-[#22C55E]">
          {formatCurrency(income, currency)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-[#94A3B8]">
          <span className="w-2 h-2 rounded-xs bg-[#8B5CF6]" aria-hidden="true" />
          Expenses
        </span>
        <span className="font-mono tabular-nums font-medium text-violet-600 dark:text-[#A78BFA]">
          {formatCurrency(expenses, currency)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 pt-1.5 border-t border-slate-200/80 dark:border-white/[0.08]">
        <span className="text-slate-700 dark:text-[#CBD5E1]">Net Cashflow</span>
        <span
          className={`font-mono tabular-nums font-semibold ${
            net >= 0 ? 'text-slate-900 dark:text-[#F8FAFC]' : 'text-rose-600 dark:text-[#F87171]'
          }`}
        >
          {net >= 0 ? '+' : ''}
          {formatCurrency(net, currency)}
        </span>
      </div>
    </div>
  );
}

export function CashflowChart({
  data,
  currency,
  periodLabel,
  isCustomRange = false,
}: CashflowChartProps) {
  const { resolvedTheme } = useAuth();
  const chartTheme = getChartTheme(resolvedTheme);
  const [range, setRange] = useState<'3m' | '6m'>('6m');
  const visibleData = isCustomRange ? data : range === '3m' ? data.slice(-3) : data;
  const hasAnyValues = visibleData.some((pt) => pt.income > 0 || pt.expenses > 0);

  return (
    <section
      aria-label="Income versus expenses cashflow chart"
      className="bg-white/95 dark:bg-[#151C2F]/82 dark:backdrop-blur-xl border border-slate-200/85 dark:border-white/[0.085] shadow-[0_1px_3px_rgba(15,23,42,0.05)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06),0_16px_38px_-18px_rgba(2,6,23,0.82)] rounded-2xl p-4 sm:p-6 flex flex-col justify-between h-full"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
        <div>
          <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-slate-900 dark:text-white">
            Income vs. Expenses
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-[#94A3B8]">
            {isCustomRange && periodLabel
              ? `Cashflow comparison across ${periodLabel}`
              : `Side-by-side comparison across ${range === '3m' ? '3' : '6'} months${
                  periodLabel ? ` ending ${periodLabel}` : ''
                }`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-[#94A3B8]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#22C55E]" aria-hidden="true" />
              Income
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#8B5CF6]" aria-hidden="true" />
              Expenses
            </span>
          </div>

          {!isCustomRange && (
            <div
              role="group"
              aria-label="Cashflow timeframe"
              className="flex items-center gap-0.5 p-0.5 rounded-xl bg-slate-100 dark:bg-[#0B1020] border border-slate-200/80 dark:border-white/[0.08]"
            >
              {(['3m', '6m'] as const).map((period) => (
                <button
                  key={period}
                  type="button"
                  aria-pressed={range === period}
                  onClick={() => setRange(period)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium uppercase transition-colors min-h-[34px] sm:min-h-[28px] whitespace-nowrap ${
                    range === period
                      ? 'bg-white dark:bg-[#1E2942] text-slate-900 dark:text-white shadow-xs dark:shadow-none'
                      : 'text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {period}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {!hasAnyValues ? (
        <div className="h-[240px] rounded-xl bg-slate-50/70 dark:bg-[#0B1020]/65 border border-dashed border-slate-200 dark:border-white/[0.09] flex flex-col items-center justify-center text-center px-5 space-y-2">
          <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#151C2F] border border-slate-200 dark:border-white/[0.08] flex items-center justify-center text-slate-400 dark:text-[#94A3B8]">
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 3v18h18" />
              <path d="M18 17V9" />
              <path d="M13 17V5" />
              <path d="M8 17v-3" />
            </svg>
          </div>
          <p className="text-sm font-semibold text-slate-700 dark:text-[#E2E8F0]">
            No cashflow data yet
          </p>
          <p className="text-xs text-slate-500 dark:text-[#94A3B8] max-w-xs">
            Add income or expense transactions to compare inflows and outflows over time.
          </p>
        </div>
      ) : (
        <div className="h-[240px] sm:h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={visibleData}
              margin={{ top: 8, right: 6, left: -8, bottom: 0 }}
              barGap={6}
            >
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
                content={<CustomTooltip currency={currency} />}
                cursor={{ fill: chartTheme.cursorFill }}
              />
              <Bar
                dataKey="income"
                name="Income"
                fill="#22C55E"
                radius={[6, 6, 0, 0]}
                maxBarSize={26}
                animationDuration={450}
              />
              <Bar
                dataKey="expenses"
                name="Expenses"
                fill="#8B5CF6"
                radius={[6, 6, 0, 0]}
                maxBarSize={26}
                animationDuration={450}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
