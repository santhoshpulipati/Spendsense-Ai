import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { useAuth } from '../../hooks/useAuth';
import type { CategorySpendPoint, CurrencyCode } from '../../types/finance';
import { getChartTheme } from '../../utils/chartTheme';
import { formatCurrency, formatPercent } from '../../utils/formatters';

interface SpendingBreakdownChartProps {
  items: CategorySpendPoint[];
  currency: CurrencyCode;
  periodLabel?: string;
}

export function SpendingBreakdownChart({
  items,
  currency,
  periodLabel,
}: SpendingBreakdownChartProps) {
  const { resolvedTheme } = useAuth();
  const chartTheme = getChartTheme(resolvedTheme);
  const spentItems = items.filter((item) => item.spent > 0);
  const totalSpent = spentItems.reduce((sum, item) => sum + item.spent, 0);

  return (
    <section
      aria-label="Category breakdown chart"
      className="bg-white/95 dark:bg-[#151C2F]/82 dark:backdrop-blur-xl border border-slate-200/85 dark:border-white/[0.085] shadow-[0_1px_3px_rgba(15,23,42,0.05)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06),0_16px_38px_-18px_rgba(2,6,23,0.82)] rounded-2xl p-4 sm:p-6 flex flex-col justify-between h-full"
    >
      <div className="mb-4">
        <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-slate-900 dark:text-white">
          Category Breakdown
        </h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-[#94A3B8]">
          {periodLabel
            ? `Expense share across categories · ${periodLabel}`
            : 'Expense distribution by category'}
        </p>
      </div>

      {spentItems.length === 0 ? (
        <div className="h-[240px] rounded-xl bg-slate-50/70 dark:bg-[#0B1020]/65 border border-dashed border-slate-200 dark:border-white/[0.09] flex flex-col items-center justify-center text-center px-5 space-y-2">
          <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#151C2F] border border-slate-200 dark:border-white/[0.08] flex items-center justify-center text-slate-400 dark:text-[#94A3B8]">
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21.21 15.89A10 10 0 1 1 8 2.83" />
              <path d="M22 12A10 10 0 0 0 12 2v10z" />
            </svg>
          </div>
          <p className="text-sm font-semibold text-slate-700 dark:text-[#E2E8F0]">
            No category expenses yet
          </p>
          <p className="text-xs text-slate-500 dark:text-[#94A3B8] max-w-xs">
            Expense categories for {periodLabel || 'this period'} will appear here once you add an expense.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="relative h-[185px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={spentItems}
                  dataKey="spent"
                  nameKey="category"
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={80}
                  paddingAngle={2.5}
                  stroke={chartTheme.pieSliceStroke}
                  strokeWidth={2}
                  animationDuration={450}
                >
                  {spentItems.map((entry) => (
                    <Cell key={entry.category} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value: unknown) => formatCurrency(Number(value ?? 0), currency)}
                  contentStyle={chartTheme.tooltipStyle}
                  labelStyle={chartTheme.tooltipLabelStyle}
                  itemStyle={{
                    ...chartTheme.tooltipItemStyle,
                    fontFamily: 'JetBrains Mono, monospace',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-2">
              <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                Total Outflow
              </span>
              <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-[#F8FAFC] font-mono tabular-nums max-w-[100px] truncate">
                {formatCurrency(totalSpent, currency)}
              </span>
            </div>
          </div>

          <ul className="divide-y divide-slate-200/80 dark:divide-white/[0.06]">
            {spentItems.slice(0, 5).map((item) => (
              <li
                key={item.category}
                className="py-2 flex items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: item.color }}
                    aria-hidden="true"
                  />
                  <span className="text-slate-700 dark:text-[#E2E8F0] truncate">
                    {item.category}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                  <span className="text-slate-900 dark:text-[#F8FAFC] font-medium">
                    {formatCurrency(item.spent, currency)}
                  </span>
                  <span className="text-slate-500 dark:text-[#94A3B8] w-11 text-right">
                    {formatPercent(item.sharePercent, 0)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
