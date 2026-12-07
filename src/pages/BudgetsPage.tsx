import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  History,
  Pencil,
  Percent,
  PiggyBank,
  Plus,
  Trash2,
  TrendingDown,
  Wallet,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DeleteBudgetModal } from '../components/budgets/DeleteBudgetModal';
import { MetricCard } from '../components/common/MetricCard';
import { DashboardSkeleton, EmptyState } from '../components/common/StateFeedback';
import { Button } from '../components/ui/Button';
import { AnimatedProgressBar, StaggerItem } from '../components/ui/MotionPrimitives';
import { useAuth } from '../hooks/useAuth';
import type { Budget, CurrencyCode, Transaction } from '../types/finance';
import { CategoryIconBadge } from '../utils/categoryIcons';
import { getChartTheme } from '../utils/chartTheme';
import {
  calculateCategorySpendForMonth,
  evaluateBudgetStatus,
  getPreviousMonthKey,
  type BudgetEvaluation,
  type BudgetStatusKey,
} from '../utils/financeAnalytics';
import {
  formatCompactCurrency,
  formatCurrency,
  formatMonthLabel,
  formatPercent,
  getCurrentMonthKey,
} from '../utils/formatters';

interface BudgetsPageProps {
  loading: boolean;
  budgets: Budget[];
  transactions: Transaction[];
  currency: CurrencyCode;
  mutating: boolean;
  onAddBudget: (defaultMonthKey?: string) => void;
  onEditBudget: (budget: Budget) => void;
  onDeleteBudget: (budgetId: string) => Promise<void>;
}

interface EvaluatedBudgetRow {
  budget: Budget;
  evalResult: BudgetEvaluation;
}

interface MonthlyHistoryRow {
  monthKey: string;
  label: string;
  categoriesCount: number;
  evalResult: BudgetEvaluation;
}

export function BudgetsPage({
  loading,
  budgets,
  transactions,
  currency,
  mutating,
  onAddBudget,
  onEditBudget,
  onDeleteBudget,
}: BudgetsPageProps) {
  const { resolvedTheme } = useAuth();
  const chartTheme = getChartTheme(resolvedTheme);
  const currentMonthKey = getCurrentMonthKey();
  const lastMonthKey = getPreviousMonthKey(currentMonthKey, 1);

  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthKey);
  const [statusFilter, setStatusFilter] = useState<'all' | BudgetStatusKey>('all');
  const [pendingDeleteRow, setPendingDeleteRow] = useState<EvaluatedBudgetRow | null>(null);

  // Evaluate every budget strictly from actual stored expense transactions in its exact monthKey
  const monthBudgets = useMemo<EvaluatedBudgetRow[]>(() => {
    const scoped =
      selectedMonth === 'all'
        ? budgets
        : budgets.filter((b) => b.monthKey === selectedMonth);

    return scoped
      .map((budget) => {
        const spent = calculateCategorySpendForMonth(
          transactions,
          budget.category,
          budget.monthKey
        );
        return {
          budget,
          evalResult: evaluateBudgetStatus(spent, budget.monthlyLimit),
        };
      })
      .sort((a, b) => b.evalResult.percentUsed - a.evalResult.percentUsed);
  }, [budgets, transactions, selectedMonth]);

  // Compute real Monthly Budget History across all distinct months that have budgets
  const monthlyHistory = useMemo<MonthlyHistoryRow[]>(() => {
    const byMonth = new Map<string, Budget[]>();
    for (const budget of budgets) {
      const list = byMonth.get(budget.monthKey) ?? [];
      list.push(budget);
      byMonth.set(budget.monthKey, list);
    }
    return Array.from(byMonth.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .slice(0, 6)
      .map(([monthKey, items]) => {
        const totalLimit =
          Math.round(items.reduce((sum, b) => sum + b.monthlyLimit, 0) * 100) / 100;
        const totalSpent =
          Math.round(
            items.reduce(
              (sum, b) =>
                sum + calculateCategorySpendForMonth(transactions, b.category, monthKey),
              0
            ) * 100
          ) / 100;
        return {
          monthKey,
          label: formatMonthLabel(monthKey),
          categoriesCount: items.length,
          evalResult: evaluateBudgetStatus(totalSpent, totalLimit),
        };
      });
  }, [budgets, transactions]);

  const statusCounts = useMemo(() => {
    let within = 0;
    let approaching = 0;
    let exceeded = 0;
    for (const row of monthBudgets) {
      if (row.evalResult.statusKey === 'exceeded') exceeded += 1;
      else if (row.evalResult.statusKey === 'approaching') approaching += 1;
      else within += 1;
    }
    return { total: monthBudgets.length, within, approaching, exceeded };
  }, [monthBudgets]);

  const visibleRows = useMemo(() => {
    if (statusFilter === 'all') return monthBudgets;
    return monthBudgets.filter((row) => row.evalResult.statusKey === statusFilter);
  }, [monthBudgets, statusFilter]);

  const totals = useMemo(() => {
    const totalLimit =
      Math.round(
        monthBudgets.reduce((sum, r) => sum + r.budget.monthlyLimit, 0) * 100
      ) / 100;
    const totalSpent =
      Math.round(monthBudgets.reduce((sum, r) => sum + r.evalResult.spent, 0) * 100) /
      100;
    return evaluateBudgetStatus(totalSpent, totalLimit);
  }, [monthBudgets]);

  const approachingRows = monthBudgets.filter(
    (r) => r.evalResult.statusKey === 'approaching'
  );
  const exceededRows = monthBudgets.filter((r) => r.evalResult.statusKey === 'exceeded');

  const chartData = visibleRows.map((row) => ({
    category: row.budget.category.split(' ')[0],
    fullCategory: row.budget.category,
    Budget: row.budget.monthlyLimit,
    Spent: row.evalResult.spent,
    statusKey: row.evalResult.statusKey,
  }));

  if (loading) {
    return <DashboardSkeleton />;
  }

  const activePeriodLabel =
    selectedMonth === 'all' ? 'All Budgeted Months' : formatMonthLabel(selectedMonth);

  return (
    <div className="space-y-6">
      {/* Page Header & Month Selector */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-xl sm:text-2xl font-bold tracking-[-0.025em] text-slate-900 dark:text-[#F8FAFC]">
            Monthly Budgets
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-[#94A3B8]">
            {activePeriodLabel} · Real-time spending utilization synced with your ledger
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="group"
            aria-label="Budget period preset"
            className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.045)] w-full sm:w-auto"
          >
            <button
              type="button"
              aria-pressed={selectedMonth === currentMonthKey}
              onClick={() => setSelectedMonth(currentMonthKey)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-medium transition-colors min-h-[38px] sm:min-h-[32px] whitespace-nowrap truncate ${
                selectedMonth === currentMonthKey
                  ? 'bg-gradient-to-b from-[#8B5CF6] to-[#7C3AED] text-white shadow-xs'
                  : 'text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              This Month
            </button>
            <button
              type="button"
              aria-pressed={selectedMonth === lastMonthKey}
              onClick={() => setSelectedMonth(lastMonthKey)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-medium transition-colors min-h-[38px] sm:min-h-[32px] whitespace-nowrap truncate ${
                selectedMonth === lastMonthKey
                  ? 'bg-gradient-to-b from-[#8B5CF6] to-[#7C3AED] text-white shadow-xs'
                  : 'text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Last Month
            </button>
            <button
              type="button"
              aria-pressed={selectedMonth === 'all'}
              onClick={() => setSelectedMonth('all')}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-medium transition-colors min-h-[38px] sm:min-h-[32px] whitespace-nowrap truncate ${
                selectedMonth === 'all'
                  ? 'bg-gradient-to-b from-[#8B5CF6] to-[#7C3AED] text-white shadow-xs'
                  : 'text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              All
            </button>
          </div>

          <div className="relative flex items-center flex-1 sm:flex-none min-w-[140px]">
            <Calendar
              className="w-3.5 h-3.5 text-violet-600 dark:text-[#A78BFA] absolute left-3 pointer-events-none"
              aria-hidden="true"
            />
            <label htmlFor="budget-month-picker" className="sr-only">
              Select budget month
            </label>
            <input
              id="budget-month-picker"
              type="month"
              value={selectedMonth === 'all' ? currentMonthKey : selectedMonth}
              onChange={(e) => {
                if (e.target.value) setSelectedMonth(e.target.value);
              }}
              className="w-full sm:w-auto pl-8 pr-3 py-1.5 rounded-xl bg-white dark:bg-[#151C2E] border border-slate-300/90 dark:border-white/[0.1] text-xs text-slate-900 dark:text-[#F8FAFC] font-mono focus:border-[#8B5CF6] focus:outline-none min-h-[40px] sm:min-h-[36px]"
            />
          </div>

          <Button
            variant="primary"
            size="sm"
            onClick={() =>
              onAddBudget(selectedMonth === 'all' ? currentMonthKey : selectedMonth)
            }
            leftIcon={<Plus className="w-3.5 h-3.5" aria-hidden="true" />}
          >
            Create Budget
          </Button>
        </div>
      </div>

      {monthBudgets.length === 0 ? (
        <EmptyState
          title={`No budgets set for ${activePeriodLabel}`}
          description="Create monthly category budgets to monitor amount spent, remaining balance, and automatic alerts when spending reaches 80% or exceeds your limit."
          action={
            <Button
              variant="primary"
              onClick={() =>
                onAddBudget(selectedMonth === 'all' ? currentMonthKey : selectedMonth)
              }
              leftIcon={<Plus className="w-4 h-4" aria-hidden="true" />}
            >
              Create First Budget
            </Button>
          }
          secondaryAction={
            selectedMonth !== 'all' && budgets.length > 0 ? (
              <Button variant="secondary" onClick={() => setSelectedMonth('all')}>
                View All Months ({budgets.length})
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          {/* Summary KPI Strip */}
          <section
            aria-label="Monthly budget overview metrics"
            className="grid grid-cols-1 min-[375px]:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4"
          >
            <MetricCard
              index={0}
              label="Total Monthly Budget"
              value={formatCurrency(totals.limit, currency)}
              contextText={`${statusCounts.total} ${
                statusCounts.total === 1 ? 'category' : 'categories'
              }`}
              icon={<PiggyBank className="w-4 h-4" />}
              accentTone="violet"
            />
            <MetricCard
              index={1}
              label="Amount Spent"
              value={formatCurrency(totals.spent, currency)}
              contextText={activePeriodLabel}
              icon={<TrendingDown className="w-4 h-4" />}
              accentTone="blue"
            />
            <MetricCard
              index={2}
              label={totals.exceededBy > 0 ? 'Amount Exceeded' : 'Remaining Budget'}
              value={
                totals.exceededBy > 0
                  ? formatCurrency(totals.exceededBy, currency)
                  : formatCurrency(totals.remaining, currency)
              }
              contextText={
                totals.exceededBy > 0
                  ? 'Over total monthly cap'
                  : 'Available across categories'
              }
              icon={<Wallet className="w-4 h-4" />}
              accentTone={totals.exceededBy > 0 ? 'amber' : 'green'}
              trend={{
                direction: totals.exceededBy > 0 ? 'down' : 'up',
                label: totals.statusLabel,
                tone:
                  totals.statusKey === 'exceeded'
                    ? 'negative'
                    : totals.statusKey === 'approaching'
                    ? 'neutral'
                    : 'positive',
              }}
            />
            <MetricCard
              index={3}
              label="Budget Utilization"
              value={formatPercent(totals.percentUsed, 1)}
              contextText={`${statusCounts.within} normal · ${statusCounts.approaching} approaching · ${statusCounts.exceeded} exceeded`}
              icon={<Percent className="w-4 h-4" />}
              accentTone="violet"
            />
          </section>

          {/* Threshold Alert Banners (80%+ Warning & Exceeded Callout) */}
          {(exceededRows.length > 0 || approachingRows.length > 0) && (
            <div className="space-y-3">
              {exceededRows.length > 0 && (
                <div
                  role="alert"
                  className="rounded-2xl bg-rose-50 dark:bg-[#F87171]/10 border border-rose-200 dark:border-[#F87171]/25 px-4 py-3.5 flex items-start gap-3"
                >
                  <AlertCircle
                    className="w-4 h-4 text-rose-600 dark:text-[#F87171] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div className="space-y-1 text-xs sm:text-sm">
                    <p className="font-semibold text-rose-800 dark:text-[#FECACA]">
                      Overspending alert: {exceededRows.length}{' '}
                      {exceededRows.length === 1 ? 'category has' : 'categories have'} exceeded
                      monthly limits
                    </p>
                    <p className="text-rose-700 dark:text-[#FECACA]/85 leading-relaxed">
                      {exceededRows
                        .map(
                          (r) =>
                            `${r.budget.category} exceeded by ${formatCurrency(
                              r.evalResult.exceededBy,
                              currency
                            )} (${formatPercent(r.evalResult.percentUsed, 0)} used)`
                        )
                        .join(' · ')}
                    </p>
                  </div>
                </div>
              )}

              {approachingRows.length > 0 && (
                <div
                  role="status"
                  className="rounded-2xl bg-amber-50 dark:bg-[#F59E0B]/10 border border-amber-200 dark:border-[#F59E0B]/25 px-4 py-3.5 flex items-start gap-3"
                >
                  <AlertTriangle
                    className="w-4 h-4 text-amber-600 dark:text-[#F59E0B] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div className="space-y-1 text-xs sm:text-sm">
                    <p className="font-semibold text-amber-900 dark:text-amber-200">
                      Approaching limit (80% threshold reached)
                    </p>
                    <p className="text-amber-800 dark:text-amber-200/85 leading-relaxed">
                      {approachingRows
                        .map(
                          (r) =>
                            `${r.budget.category} is at ${formatPercent(
                              r.evalResult.percentUsed,
                              0
                            )} with ${formatCurrency(
                              r.evalResult.remaining,
                              currency
                            )} remaining`
                        )
                        .join(' · ')}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Status Filter Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="group"
              aria-label="Filter budgets by status"
              className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-none"
            >
              {(
                [
                  { id: 'all', label: `All (${statusCounts.total})` },
                  { id: 'within', label: `Normal (${statusCounts.within})` },
                  {
                    id: 'approaching',
                    label: `Approaching (${statusCounts.approaching})`,
                  },
                  {
                    id: 'exceeded',
                    label: `Exceeded (${statusCounts.exceeded})`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={statusFilter === tab.id}
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap min-h-[34px] ${
                    statusFilter === tab.id
                      ? 'bg-slate-100 dark:bg-[#1B243B] text-slate-900 dark:text-[#F8FAFC] shadow-xs dark:shadow-none'
                      : 'text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {visibleRows.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] p-8 text-center space-y-3">
              <p className="text-sm text-slate-500 dark:text-[#94A3B8]">
                No budgets currently match this status filter.
              </p>
              <Button variant="secondary" size="sm" onClick={() => setStatusFilter('all')}>
                Show All Budgets
              </Button>
            </div>
          ) : (
            <>
              {/* Planned Budget vs Actual Spending Chart */}
              <section
                aria-label="Budget versus actual spending chart"
                className="bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.045),0_1px_2px_rgba(0,0,0,0.28)] rounded-2xl p-4 sm:p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                  <div>
                    <h3 className="text-[15px] font-semibold tracking-[-0.015em] text-slate-900 dark:text-[#F8FAFC]">
                      Budget Cap vs. Actual Spending
                    </h3>
                    <p className="mt-1 text-xs text-slate-500 dark:text-[#94A3B8]">
                      Color-coded by threshold status for {activePeriodLabel}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-[#94A3B8]">
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="w-2.5 h-2.5 rounded-xs bg-slate-300 dark:bg-[#334155]"
                        aria-hidden="true"
                      />
                      Budget Cap
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#8B5CF6]" aria-hidden="true" />
                      Normal
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#F59E0B]" aria-hidden="true" />
                      Approaching (80%+)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#F87171]" aria-hidden="true" />
                      Exceeded
                    </span>
                  </div>
                </div>

                <div className="h-[245px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={chartData}
                      margin={{ top: 8, right: 6, left: -8, bottom: 0 }}
                    >
                      <CartesianGrid
                        stroke={chartTheme.gridStroke}
                        strokeDasharray="3 3"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="category"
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
                        tickFormatter={(v: number) => formatCompactCurrency(v, currency)}
                      />
                      <Tooltip
                        formatter={(val: unknown) =>
                          formatCurrency(Number(val ?? 0), currency)
                        }
                        contentStyle={chartTheme.tooltipStyle}
                        labelStyle={chartTheme.tooltipLabelStyle}
                        itemStyle={chartTheme.tooltipItemStyle}
                        cursor={{ fill: chartTheme.cursorFill }}
                      />
                      <Bar
                        dataKey="Budget"
                        fill={chartTheme.isDark ? '#2B374F' : '#CBD5E1'}
                        radius={[6, 6, 0, 0]}
                        maxBarSize={30}
                        animationDuration={450}
                      />
                      <Bar
                        dataKey="Spent"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={30}
                        animationDuration={450}
                      >
                        {chartData.map((entry) => (
                          <Cell
                            key={entry.fullCategory}
                            fill={
                              entry.statusKey === 'exceeded'
                                ? '#F87171'
                                : entry.statusKey === 'approaching'
                                ? '#F59E0B'
                                : '#8B5CF6'
                            }
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>

              {/* Category Budget Cards */}
              <section
                aria-label="Category budget cards"
                className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
              >
                {visibleRows.map((row, idx) => {
                  const { budget, evalResult } = row;
                  const isExceeded = evalResult.statusKey === 'exceeded';
                  const isApproaching = evalResult.statusKey === 'approaching';

                  const barColor = isExceeded
                    ? 'bg-[#F87171]'
                    : isApproaching
                    ? 'bg-[#F59E0B]'
                    : 'bg-[#22C55E]';
                  const statusToneClass = isExceeded
                    ? 'text-rose-600 dark:text-[#F87171]'
                    : isApproaching
                    ? 'text-amber-600 dark:text-[#F59E0B]'
                    : 'text-emerald-600 dark:text-[#22C55E]';
                  const StatusIcon = isExceeded
                    ? AlertCircle
                    : isApproaching
                    ? AlertTriangle
                    : CheckCircle2;
                  const borderAccent = isExceeded
                    ? 'border-rose-300 dark:border-[#F87171]/35'
                    : isApproaching
                    ? 'border-amber-300 dark:border-[#F59E0B]/35'
                    : 'border-slate-200/85 dark:border-white/[0.075]';

                  return (
                    <StaggerItem key={budget.id} index={idx}>
                      <article
                        className={`h-full bg-white dark:bg-[#151C2E] border ${borderAccent} shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.045),0_1px_2px_rgba(0,0,0,0.28)] rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4 hover:border-slate-300 dark:hover:border-white/[0.17] transition-[border-color,box-shadow] duration-150 min-w-0`}
                      >
                        {/* Card Header */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-3 min-w-0">
                            <CategoryIconBadge category={budget.category} size="md" />
                            <div className="min-w-0 space-y-1">
                              <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F8FAFC] truncate">
                                {budget.category}
                              </h3>
                              <p className="text-xs text-slate-500 dark:text-[#94A3B8] flex flex-wrap items-center gap-1.5">
                                <span>{formatMonthLabel(budget.monthKey)}</span>
                                <span aria-hidden="true">·</span>
                                <span
                                  className={`inline-flex items-center gap-1 font-medium ${statusToneClass}`}
                                >
                                  <StatusIcon className="w-3 h-3" aria-hidden="true" />
                                  {evalResult.statusLabel}
                                </span>
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => onEditBudget(budget)}
                              aria-label={`Edit ${budget.category} budget`}
                              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-500 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              disabled={mutating}
                              onClick={() => setPendingDeleteRow(row)}
                              aria-label={`Delete ${budget.category} budget`}
                              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-500 dark:text-[#94A3B8] hover:text-rose-600 dark:hover:text-[#F87171] hover:bg-rose-50 dark:hover:bg-[#F87171]/12 transition-colors disabled:opacity-40"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        {/* Animated Progress Indicator with 80% Warning Tick */}
                        <div className="space-y-2.5">
                          <div className="flex flex-wrap items-baseline justify-between gap-2 font-mono tabular-nums">
                            <span className="text-lg font-bold text-slate-900 dark:text-[#F8FAFC]">
                              {formatCurrency(evalResult.spent, currency)}
                            </span>
                            <span className="text-xs text-slate-500 dark:text-[#94A3B8]">
                              of {formatCurrency(budget.monthlyLimit, currency)}
                            </span>
                          </div>

                          <AnimatedProgressBar
                            percent={evalResult.percentUsed}
                            barClassName={barColor}
                            trackClassName="bg-slate-200 dark:bg-[#0B1020]"
                            heightClassName="h-2"
                            markerPercent={80}
                            markerTitle="80% warning threshold"
                            ariaLabel={`${budget.category} budget progress`}
                          />

                          {/* Spent / Remaining / % Used Grid */}
                          <div className="grid grid-cols-2 min-[375px]:grid-cols-3 gap-2 pt-1 text-[11px]">
                            <div className="min-w-0 rounded-xl bg-slate-50/90 dark:bg-[#0B1020] border border-slate-200/60 dark:border-white/[0.06] px-2.5 py-2">
                              <p className="text-slate-500 dark:text-[#64748B]">Spent</p>
                              <p className="mt-0.5 font-mono tabular-nums font-medium text-slate-900 dark:text-[#F8FAFC] truncate">
                                {formatCurrency(evalResult.spent, currency)}
                              </p>
                            </div>
                            <div className="min-w-0 rounded-xl bg-slate-50/90 dark:bg-[#0B1020] border border-slate-200/60 dark:border-white/[0.06] px-2.5 py-2">
                              <p className="text-slate-500 dark:text-[#64748B]">
                                {isExceeded ? 'Exceeded' : 'Remaining'}
                              </p>
                              <p
                                className={`mt-0.5 font-mono tabular-nums font-medium truncate ${
                                  isExceeded
                                    ? 'text-rose-600 dark:text-[#F87171]'
                                    : 'text-emerald-600 dark:text-[#22C55E]'
                                }`}
                              >
                                {isExceeded
                                  ? formatCurrency(evalResult.exceededBy, currency)
                                  : formatCurrency(evalResult.remaining, currency)}
                              </p>
                            </div>
                            <div className="col-span-2 min-[375px]:col-span-1 min-w-0 rounded-xl bg-slate-50/90 dark:bg-[#0B1020] border border-slate-200/60 dark:border-white/[0.06] px-2.5 py-2">
                              <p className="text-slate-500 dark:text-[#64748B]">Used</p>
                              <p
                                className={`mt-0.5 font-mono tabular-nums font-medium ${
                                  isExceeded
                                    ? 'text-rose-600 dark:text-[#F87171]'
                                    : isApproaching
                                    ? 'text-amber-700 dark:text-[#F59E0B]'
                                    : 'text-slate-900 dark:text-[#F8FAFC]'
                                }`}
                              >
                                {formatPercent(evalResult.percentUsed, 1)}
                              </p>
                            </div>
                          </div>
                        </div>

                        {/* Threshold Callout */}
                        {isExceeded ? (
                          <div className="flex items-start gap-2 rounded-xl bg-rose-50 dark:bg-[#F87171]/10 border border-rose-200 dark:border-[#F87171]/25 px-3 py-2 text-xs text-rose-800 dark:text-[#FECACA]">
                            <AlertCircle
                              className="w-3.5 h-3.5 text-rose-600 dark:text-[#F87171] shrink-0 mt-0.5"
                              aria-hidden="true"
                            />
                            <span>
                              Budget exceeded by{' '}
                              <strong className="font-mono tabular-nums text-rose-900 dark:text-white">
                                {formatCurrency(evalResult.exceededBy, currency)}
                              </strong>
                              .
                            </span>
                          </div>
                        ) : isApproaching ? (
                          <div className="flex items-start gap-2 rounded-xl bg-amber-50 dark:bg-[#F59E0B]/10 border border-amber-200 dark:border-[#F59E0B]/25 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
                            <AlertTriangle
                              className="w-3.5 h-3.5 text-amber-600 dark:text-[#F59E0B] shrink-0 mt-0.5"
                              aria-hidden="true"
                            />
                            <span>
                              Used{' '}
                              <strong className="font-mono tabular-nums text-amber-950 dark:text-white">
                                {formatPercent(evalResult.percentUsed, 0)}
                              </strong>{' '}
                              of cap ·{' '}
                              <strong className="font-mono tabular-nums text-amber-950 dark:text-white">
                                {formatCurrency(evalResult.remaining, currency)}
                              </strong>{' '}
                              remaining.
                            </span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-[#94A3B8]">
                            <CheckCircle2
                              className="w-3.5 h-3.5 text-emerald-600 dark:text-[#22C55E] shrink-0"
                              aria-hidden="true"
                            />
                            <span>
                              Normal pacing ·{' '}
                              <span className="font-mono tabular-nums text-slate-800 dark:text-[#CBD5E1]">
                                {formatCurrency(evalResult.remaining, currency)}
                              </span>{' '}
                              remaining
                            </span>
                          </div>
                        )}
                      </article>
                    </StaggerItem>
                  );
                })}
              </section>
            </>
          )}

          {/* Monthly Budget History */}
          {monthlyHistory.length > 0 && (
            <section
              aria-label="Monthly budget history"
              className="bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.045),0_1px_2px_rgba(0,0,0,0.28)] rounded-2xl p-4 sm:p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <History
                    className="w-4 h-4 text-violet-600 dark:text-[#A78BFA]"
                    aria-hidden="true"
                  />
                  <div>
                    <h3 className="text-[15px] font-semibold tracking-[-0.015em] text-slate-900 dark:text-[#F8FAFC]">
                      Monthly Budget History
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                      Historical adherence across your configured budget months (click any month to inspect)
                    </p>
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto -mx-2 px-2">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200/80 dark:border-white/[0.075] text-[11px] font-semibold uppercase tracking-[0.05em] text-slate-500 dark:text-[#64748B]">
                      <th className="py-2.5 pr-4">Month</th>
                      <th className="py-2.5 px-3">Categories</th>
                      <th className="py-2.5 px-3 text-right">Total Budget</th>
                      <th className="py-2.5 px-3 text-right">Actual Spent</th>
                      <th className="py-2.5 px-3 text-right">Utilization</th>
                      <th className="py-2.5 pl-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.055]">
                    {monthlyHistory.map((item) => {
                      const isSelected = selectedMonth === item.monthKey;
                      const statusColor =
                        item.evalResult.statusKey === 'exceeded'
                          ? 'text-rose-600 dark:text-[#F87171]'
                          : item.evalResult.statusKey === 'approaching'
                          ? 'text-amber-600 dark:text-[#F59E0B]'
                          : 'text-emerald-600 dark:text-[#22C55E]';
                      return (
                        <tr
                          key={item.monthKey}
                          onClick={() => setSelectedMonth(item.monthKey)}
                          className={`cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-violet-50/70 dark:bg-[#8B5CF6]/10'
                              : 'hover:bg-slate-50 dark:hover:bg-white/[0.03]'
                          }`}
                        >
                          <td className="py-3 pr-4 font-semibold text-slate-900 dark:text-[#F8FAFC] whitespace-nowrap">
                            {item.label}
                          </td>
                          <td className="py-3 px-3 font-mono tabular-nums text-slate-600 dark:text-[#94A3B8]">
                            {item.categoriesCount}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-[#CBD5E1] whitespace-nowrap">
                            {formatCurrency(item.evalResult.limit, currency)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-[#F8FAFC] whitespace-nowrap">
                            {formatCurrency(item.evalResult.spent, currency)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-[#F8FAFC] whitespace-nowrap">
                            {formatPercent(item.evalResult.percentUsed, 1)}
                          </td>
                          <td
                            className={`py-3 pl-3 text-right font-medium whitespace-nowrap ${statusColor}`}
                          >
                            {item.evalResult.statusLabel}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}

      {/* Confirmation Modal for Budget Deletion */}
      <DeleteBudgetModal
        budget={pendingDeleteRow?.budget ?? null}
        spent={pendingDeleteRow?.evalResult.spent ?? 0}
        currency={currency}
        deleting={mutating}
        onCancel={() => setPendingDeleteRow(null)}
        onConfirm={onDeleteBudget}
      />
    </div>
  );
}
