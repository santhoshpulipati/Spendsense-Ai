import {
  AlertCircle,
  AlertTriangle,
  ArrowDownLeft,
  ArrowRight,
  BellRing,
  CalendarX2,
  CheckCircle2,
  PiggyBank,
  Plus,
  RefreshCw,
  RotateCcw,
  ScanLine,
  Search,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import heroBackdropImg from '../assets/images/fintech_hero_backdrop_1796630779167.jpg';
import { CashflowChart } from '../components/charts/CashflowChart';
import { SavingsTrendChart } from '../components/charts/SavingsTrendChart';
import { SpendingBreakdownChart } from '../components/charts/SpendingBreakdownChart';
import { MetricCard } from '../components/common/MetricCard';
import { DashboardSkeleton } from '../components/common/StateFeedback';
import { DashboardAssistantCard } from '../components/dashboard/DashboardAssistantCard';
import { DateFilterBar } from '../components/dashboard/DateFilterBar';
import { FinancialHealthCard } from '../components/dashboard/FinancialHealthCard';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { AnimatedProgressBar, MotionSection } from '../components/ui/MotionPrimitives';
import { useAuth } from '../hooks/useAuth';
import type {
  AIInsightResponse,
  AppRoute,
  Budget,
  CategorySpendPoint,
  CurrencyCode,
  DashboardDateFilter,
  DataMode,
  DateFilterPreset,
  FinancialSummary,
  MonthlyCashflowPoint,
  SavingsGoal,
  SpendingTrendPoint,
  Transaction,
  TransactionType,
} from '../types/finance';
import { CategoryIconBadge } from '../utils/categoryIcons';
import { evaluateBudgetStatus } from '../utils/financeAnalytics';
import {
  formatCurrency,
  formatCurrencyExact,
  formatDisplayDate,
  formatPercent,
} from '../utils/formatters';

interface OverviewPageProps {
  loading: boolean;
  dataMode: DataMode;
  isAccountEmpty: boolean;
  dateFilter: DashboardDateFilter;
  comparisonLabel: string;
  currency: CurrencyCode;
  summary: FinancialSummary;
  cashflowSeries: MonthlyCashflowPoint[];
  spendingTrendMonthly: SpendingTrendPoint[];
  spendingTrendPeriod: SpendingTrendPoint[];
  categoryBreakdown: CategorySpendPoint[];
  filteredTransactions: Transaction[];
  allTransactions: Transaction[];
  budgets: Budget[];
  allTransactionsCount: number;
  goals: SavingsGoal[];
  insightResult: AIInsightResponse | null;
  insightLoading: boolean;
  insightError: string | null;
  onSelectDatePreset: (preset: DateFilterPreset) => void;
  onChangeCustomDateRange: (startDate: string, endDate: string) => void;
  onGenerateInsight: () => void;
  onNavigate: (route: AppRoute) => void;
  onAddTransaction: (defaultType?: TransactionType) => void;
  onAddBudget: () => void;
  onAddGoal: () => void;
  onResetSamplePreview: () => void;
  onSignIn: () => void;
}

interface BudgetAlertItem {
  category: string;
  severity: 'exceeded' | 'approaching';
  spent: number;
  limit: number;
  percentUsed: number;
  deltaAmount: number;
}

function getTimeOfDayGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function OverviewPage({
  loading,
  dataMode,
  isAccountEmpty,
  dateFilter,
  comparisonLabel,
  currency,
  summary,
  cashflowSeries,
  spendingTrendMonthly,
  categoryBreakdown,
  filteredTransactions,
  allTransactions,
  budgets,
  allTransactionsCount,
  goals,
  insightResult,
  insightLoading,
  insightError,
  onSelectDatePreset,
  onChangeCustomDateRange,
  onGenerateInsight,
  onNavigate,
  onAddTransaction,
  onAddBudget,
  onAddGoal,
  onResetSamplePreview,
  onSignIn,
}: OverviewPageProps) {
  const { user, profile } = useAuth();
  const [txTypeFilter, setTxTypeFilter] = useState<'all' | 'expense' | 'income'>('all');
  const [txSearch, setTxSearch] = useState('');
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const budgetedCategories = useMemo(
    () => categoryBreakdown.filter((item) => item.budgetLimit !== null).slice(0, 4),
    [categoryBreakdown]
  );

  const budgetAlerts = useMemo<BudgetAlertItem[]>(() => {
    const list: BudgetAlertItem[] = [];
    for (const item of categoryBreakdown) {
      if (item.budgetLimit === null || item.budgetLimit <= 0) continue;
      const evalRes = evaluateBudgetStatus(item.spent, item.budgetLimit);
      if (evalRes.statusKey === 'exceeded') {
        list.push({
          category: item.category,
          severity: 'exceeded',
          spent: evalRes.spent,
          limit: evalRes.limit,
          percentUsed: evalRes.percentUsed,
          deltaAmount: evalRes.exceededBy,
        });
      } else if (evalRes.statusKey === 'approaching') {
        list.push({
          category: item.category,
          severity: 'approaching',
          spent: evalRes.spent,
          limit: evalRes.limit,
          percentUsed: evalRes.percentUsed,
          deltaAmount: evalRes.remaining,
        });
      }
    }
    return list.sort((a, b) => b.percentUsed - a.percentUsed);
  }, [categoryBreakdown]);

  const visibleRecentTransactions = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    return filteredTransactions
      .filter((tx) => {
        if (txTypeFilter !== 'all' && tx.type !== txTypeFilter) return false;
        if (!q) return true;
        return (
          tx.title.toLowerCase().includes(q) ||
          tx.category.toLowerCase().includes(q)
        );
      })
      .slice(0, 8);
  }, [filteredTransactions, txTypeFilter, txSearch]);

  if (loading) {
    return <DashboardSkeleton />;
  }

  const rawDisplayName = profile?.displayName || user?.displayName || '';
  const firstName = rawDisplayName.trim().split(/\s+/)[0] || '';
  const kickerGreeting =
    dataMode === 'sample'
      ? `SpendSense AI Command Center · ${summary.activeMonthLabel}`
      : firstName
      ? `${getTimeOfDayGreeting()}, ${firstName} · ${summary.activeMonthLabel}`
      : `${getTimeOfDayGreeting()} · ${summary.activeMonthLabel}`;

  const isRangeEmpty = allTransactionsCount > 0 && filteredTransactions.length === 0;
  const hasPeriodCashflow = summary.monthlyIncome > 0 || summary.monthlyExpenses > 0;
  const effectiveSavings =
    summary.totalGoalsSaved > 0
      ? summary.totalGoalsSaved
      : Math.max(0, summary.netCashflow);

  const incomeTrend =
    summary.incomeDeltaPercent !== null
      ? {
          direction:
            summary.incomeDeltaPercent > 0.2
              ? ('up' as const)
              : summary.incomeDeltaPercent < -0.2
              ? ('down' as const)
              : ('flat' as const),
          label: `${summary.incomeDeltaPercent >= 0 ? '+' : ''}${formatPercent(
            summary.incomeDeltaPercent,
            1
          )} vs ${comparisonLabel}`,
          tone:
            summary.incomeDeltaPercent >= 0 ? ('positive' as const) : ('negative' as const),
        }
      : undefined;

  const expenseTrend =
    summary.expenseDeltaPercent !== null
      ? {
          direction:
            summary.expenseDeltaPercent > 0.2
              ? ('up' as const)
              : summary.expenseDeltaPercent < -0.2
              ? ('down' as const)
              : ('flat' as const),
          label: `${summary.expenseDeltaPercent >= 0 ? '+' : ''}${formatPercent(
            summary.expenseDeltaPercent,
            1
          )} vs ${comparisonLabel}`,
          tone:
            summary.expenseDeltaPercent <= 0 ? ('positive' as const) : ('negative' as const),
        }
      : undefined;

  const recommendationItems = insightResult
    ? (insightResult.report.savingsSuggestions.length > 0
        ? insightResult.report.savingsSuggestions
        : insightResult.report.actionableSteps
      ).slice(0, 3)
    : [];

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Clearly Labelled Demo Preview Banner (strictly public /preview only) */}
      {dataMode === 'sample' && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 sm:px-5 py-3 rounded-2xl bg-blue-50/80 dark:bg-[#151C2F]/85 dark:backdrop-blur-xl border border-blue-200/80 dark:border-[#3B82F6]/30">
          <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-slate-700 dark:text-[#CBD5E1]">
            <Badge tone="blue">Demo Preview</Badge>
            <span>
              Exploring synthetic sample data. Sign in to initialize your private Firestore workspace at zero.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="ghost"
              size="sm"
              onClick={onResetSamplePreview}
              leftIcon={<RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />}
            >
              Reset
            </Button>
            <Button variant="secondary" size="sm" onClick={onSignIn}>
              Sign in to Save
            </Button>
          </div>
        </div>
      )}

      {/* Welcome Hero Glass Card */}
      <section
        aria-label="Workspace welcome section"
        className="relative overflow-hidden rounded-2xl bg-white/95 dark:bg-[#151C2F]/88 dark:backdrop-blur-2xl border border-slate-200/90 dark:border-white/[0.095] shadow-[0_8px_28px_-14px_rgba(15,23,42,0.12)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08),0_24px_60px_-22px_rgba(2,6,23,0.9)] p-5 sm:p-6 lg:p-7 space-y-5"
      >
        {!heroImgFailed && (
          <img
            src={heroBackdropImg}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="hidden dark:block pointer-events-none select-none absolute inset-0 w-full h-full object-cover opacity-[0.2] mix-blend-screen"
          />
        )}
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-white/92 via-white/82 to-blue-50/45 dark:from-[#0B1020]/90 dark:via-[#151C2F]/82 dark:to-[#1B2340]/70"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-[#3B82F6]/80 via-[#8B5CF6]/85 to-[#22C55E]/60"
          aria-hidden="true"
        />

        <div className="relative z-10 flex flex-col xl:flex-row xl:items-end justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-medium text-blue-600 dark:text-[#60A5FA]">
              {kickerGreeting}
            </p>
            <h2 className="text-2xl sm:text-3xl lg:text-[32px] font-bold tracking-[-0.03em] text-slate-900 dark:text-white leading-[1.15] text-balance">
              Welcome back, manage your money smarter.
            </h2>
            <p className="text-sm text-slate-600 dark:text-[#CBD5E1] leading-relaxed">
              {isAccountEmpty
                ? 'Your account starts cleanly at zero. Record income, log expenses, or scan a receipt with SmartSnap AI to activate real-time analytics and AI recommendations.'
                : 'Real-time cashflow visibility, category pacing, savings momentum, and natural-language AI intelligence unified in one workspace.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button
              variant="primary"
              size="md"
              onClick={() => onAddTransaction('expense')}
              leftIcon={<Plus className="w-4 h-4" aria-hidden="true" />}
              className="bg-gradient-to-r from-[#3B82F6] via-[#6366F1] to-[#8B5CF6] hover:from-[#2563EB] hover:via-[#7C3AED] hover:to-[#8B5CF6]"
            >
              Add Expense
            </Button>
            <Button
              variant="secondary"
              size="md"
              onClick={() => onAddTransaction('income')}
              leftIcon={<ArrowDownLeft className="w-4 h-4 text-[#22C55E]" aria-hidden="true" />}
            >
              Add Income
            </Button>
            <Button
              variant="outline"
              size="md"
              onClick={() => onNavigate('smartsnap')}
              leftIcon={<ScanLine className="w-4 h-4 text-[#8B5CF6] dark:text-[#A78BFA]" aria-hidden="true" />}
            >
              SmartSnap AI
            </Button>
            <Button
              variant="outline"
              size="md"
              onClick={onAddBudget}
              leftIcon={<PiggyBank className="w-4 h-4 text-[#3B82F6] dark:text-[#60A5FA]" aria-hidden="true" />}
            >
              Set Budget
            </Button>
          </div>
        </div>

        {/* Integrated Date Filter Strip inside Hero Footer for zero dead space */}
        <div className="relative z-10 pt-4 border-t border-slate-200/75 dark:border-white/[0.08]">
          <DateFilterBar
            filter={dateFilter}
            periodLabel={summary.activeMonthLabel}
            onSelectPreset={onSelectDatePreset}
            onChangeCustomRange={onChangeCustomDateRange}
          />
        </div>
      </section>

      {/* Notice when user has transactions elsewhere, but none in selected date range */}
      {isRangeEmpty && (
        <div
          role="status"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 sm:px-5 py-3.5 rounded-2xl bg-white/95 dark:bg-[#151C2F]/82 dark:backdrop-blur-xl border border-slate-200/85 dark:border-white/[0.085]"
        >
          <div className="flex items-center gap-3">
            <CalendarX2 className="w-4 h-4 text-slate-500 dark:text-[#94A3B8] shrink-0" aria-hidden="true" />
            <p className="text-xs sm:text-sm text-slate-700 dark:text-[#CBD5E1]">
              No transactions found for{' '}
              <span className="font-semibold text-slate-900 dark:text-white">
                {summary.activeMonthLabel}
              </span>
              . Showing zero balances for this period.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button variant="ghost" size="sm" onClick={() => onSelectDatePreset('this_month')}>
              This Month
            </Button>
            <Button variant="secondary" size="sm" onClick={() => onAddTransaction('expense')}>
              Add Entry
            </Button>
          </div>
        </div>
      )}

      {/* Four Financial Summary Cards: Income, Expenses, Balance, Savings */}
      <section
        aria-label="Financial summary cards"
        className="grid grid-cols-1 min-[375px]:grid-cols-2 xl:grid-cols-4 gap-3.5 sm:gap-4"
      >
        <MetricCard
          index={0}
          label="Income"
          value={
            summary.monthlyIncome === 0
              ? formatCurrencyExact(0, currency)
              : formatCurrency(summary.monthlyIncome, currency)
          }
          contextText={isAccountEmpty ? 'No income recorded yet' : summary.activeMonthLabel}
          icon={<TrendingUp className="w-4 h-4" />}
          accentTone="green"
          trend={incomeTrend}
        />
        <MetricCard
          index={1}
          label="Expenses"
          value={
            summary.monthlyExpenses === 0
              ? formatCurrencyExact(0, currency)
              : formatCurrency(summary.monthlyExpenses, currency)
          }
          contextText={isAccountEmpty ? 'No expenses recorded yet' : summary.activeMonthLabel}
          icon={<TrendingDown className="w-4 h-4" />}
          accentTone="violet"
          trend={expenseTrend}
        />
        <MetricCard
          index={2}
          label="Balance"
          value={
            !hasPeriodCashflow
              ? formatCurrencyExact(0, currency)
              : `${summary.netCashflow >= 0 ? '+' : ''}${formatCurrency(
                  summary.netCashflow,
                  currency
                )}`
          }
          contextText={!hasPeriodCashflow ? 'No cashflow yet' : 'Net available balance'}
          icon={<Wallet className="w-4 h-4" />}
          accentTone="blue"
          trend={
            hasPeriodCashflow
              ? {
                  direction: summary.netCashflow >= 0 ? 'up' : 'down',
                  label: summary.netCashflow >= 0 ? 'Surplus' : 'Deficit',
                  tone: summary.netCashflow >= 0 ? 'positive' : 'negative',
                }
              : undefined
          }
        />
        <MetricCard
          index={3}
          label="Savings"
          value={
            effectiveSavings === 0
              ? formatCurrencyExact(0, currency)
              : formatCurrency(effectiveSavings, currency)
          }
          contextText={
            goals.length > 0
              ? `Across ${goals.length} active ${goals.length === 1 ? 'goal' : 'goals'}`
              : hasPeriodCashflow
              ? 'Net retained this period'
              : 'No savings yet'
          }
          icon={<Sparkles className="w-4 h-4" />}
          accentTone="green"
          trend={
            summary.monthlyIncome > 0
              ? {
                  direction: summary.savingsRatePercent > 0 ? 'up' : 'flat',
                  label: `${formatPercent(Math.max(0, summary.savingsRatePercent), 1)} rate`,
                  tone: summary.savingsRatePercent >= 15 ? 'positive' : 'neutral',
                }
              : undefined
          }
        />
      </section>

      {/* AI Assistant Card: Natural Language Money Insights */}
      <DashboardAssistantCard
        dataMode={dataMode}
        currency={currency}
        isAccountEmpty={isAccountEmpty}
        transactions={allTransactions}
        budgets={budgets}
        goals={goals}
        summary={summary}
        categoryBreakdown={categoryBreakdown}
        spendingTrendMonthly={spendingTrendMonthly}
        onNavigate={onNavigate}
      />

      {/* Charts Row 1: Income vs Expense + Category Breakdown */}
      <section
        aria-label="Cashflow and category charts"
        className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch"
      >
        <div className="lg:col-span-7">
          <CashflowChart
            data={cashflowSeries}
            currency={currency}
            periodLabel={summary.activeMonthLabel}
            isCustomRange={dateFilter.preset === 'custom'}
          />
        </div>
        <div className="lg:col-span-5">
          <SpendingBreakdownChart
            items={categoryBreakdown}
            currency={currency}
            periodLabel={summary.activeMonthLabel}
          />
        </div>
      </section>

      {/* Charts Row 2: Savings Trend + Budget Utilization */}
      <section
        aria-label="Savings trend and budget utilization"
        className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch"
      >
        <div className="lg:col-span-6">
          <SavingsTrendChart
            data={cashflowSeries}
            currency={currency}
            periodLabel={summary.activeMonthLabel}
          />
        </div>

        <MotionSection
          delay={0.04}
          aria-label="Budget utilization"
          className="lg:col-span-6 bg-white/95 dark:bg-[#151C2F]/82 dark:backdrop-blur-xl border border-slate-200/85 dark:border-white/[0.085] shadow-[0_1px_3px_rgba(15,23,42,0.05)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06),0_16px_38px_-18px_rgba(2,6,23,0.82)] rounded-2xl p-4 sm:p-6 flex flex-col justify-between gap-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-slate-900 dark:text-white">
                Budget Utilization
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-[#94A3B8]">
                {summary.totalBudgetLimit > 0
                  ? `${formatCurrency(summary.totalBudgetUsed, currency)} spent of ${formatCurrency(
                      summary.totalBudgetLimit,
                      currency
                    )} cap · ${summary.activeMonthLabel}`
                  : `Monthly budget: Not set for ${summary.activeMonthLabel}`}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onAddBudget}
                className="text-xs font-medium text-slate-700 dark:text-[#CBD5E1] hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
              >
                + Add cap
              </button>
              <button
                type="button"
                onClick={() => onNavigate('budgets')}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-[#60A5FA] hover:text-blue-800 dark:hover:text-white transition-colors whitespace-nowrap"
              >
                All budgets
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {budgetedCategories.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-9 px-4 rounded-xl bg-slate-50/70 dark:bg-[#0B1020]/65 border border-dashed border-slate-200 dark:border-white/[0.09] space-y-3">
              <p className="text-xs font-semibold text-slate-600 dark:text-[#CBD5E1]">
                Monthly budget: Not set
              </p>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8] max-w-sm leading-relaxed">
                Create category caps to monitor real-time utilization and trigger 80% warning and overspending alerts.
              </p>
              <Button variant="secondary" size="sm" onClick={onAddBudget}>
                Create Budget
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {budgetedCategories.map((item) => {
                const evalResult = evaluateBudgetStatus(
                  item.spent,
                  item.budgetLimit ?? 0
                );
                const isOver = evalResult.statusKey === 'exceeded';
                const isWarning = evalResult.statusKey === 'approaching';
                const barColor = isOver
                  ? 'bg-[#F87171]'
                  : isWarning
                  ? 'bg-[#F59E0B]'
                  : 'bg-gradient-to-r from-[#3B82F6] to-[#8B5CF6]';
                const statusColor = isOver
                  ? 'text-rose-600 dark:text-[#F87171]'
                  : isWarning
                  ? 'text-amber-600 dark:text-[#FBBF24]'
                  : 'text-emerald-600 dark:text-[#22C55E]';
                const StatusIcon = isOver
                  ? AlertCircle
                  : isWarning
                  ? AlertTriangle
                  : CheckCircle2;

                return (
                  <article
                    key={item.category}
                    className="bg-slate-50/85 dark:bg-[#0B1020]/75 border border-slate-200/80 dark:border-white/[0.075] rounded-xl p-3.5 space-y-2.5 hover:border-slate-300 dark:hover:border-white/[0.15] transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <CategoryIconBadge category={item.category} size="sm" />
                        <h3 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {item.category}
                        </h3>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-medium shrink-0 ${statusColor}`}
                      >
                        <StatusIcon className="w-3 h-3" aria-hidden="true" />
                        {evalResult.statusLabel}
                      </span>
                    </div>

                    <div className="flex items-baseline justify-between gap-2 font-mono tabular-nums">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white">
                        {formatCurrency(evalResult.spent, currency)}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                        / {formatCurrency(evalResult.limit, currency)}
                      </span>
                    </div>

                    <AnimatedProgressBar
                      percent={evalResult.percentUsed}
                      barClassName={barColor}
                      trackClassName="bg-slate-200 dark:bg-white/[0.08]"
                      heightClassName="h-1.5"
                      markerPercent={80}
                      markerTitle="80% warning threshold"
                      ariaLabel={`${item.category} budget utilization`}
                    />

                    <p
                      className={`text-[11px] font-mono tabular-nums ${
                        isOver
                          ? 'text-rose-600 dark:text-[#F87171]'
                          : isWarning
                          ? 'text-amber-700 dark:text-[#FBBF24]'
                          : 'text-slate-600 dark:text-[#94A3B8]'
                      }`}
                    >
                      {isOver
                        ? `Exceeded by ${formatCurrency(evalResult.exceededBy, currency)} (${formatPercent(
                            evalResult.percentUsed,
                            0
                          )})`
                        : `${formatCurrency(evalResult.remaining, currency)} left (${formatPercent(
                            evalResult.percentUsed,
                            0
                          )})`}
                    </p>
                  </article>
                );
              })}
            </div>
          )}
        </MotionSection>
      </section>

      {/* Features Row 3: Recent Transactions + Budget Alerts & Savings Goals */}
      <section
        aria-label="Transactions, budget alerts, and savings goals"
        className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch"
      >
        {/* Recent Transactions Table */}
        <div className="lg:col-span-7 bg-white/95 dark:bg-[#151C2F]/82 dark:backdrop-blur-xl border border-slate-200/85 dark:border-white/[0.085] shadow-[0_1px_3px_rgba(15,23,42,0.05)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06),0_16px_38px_-18px_rgba(2,6,23,0.82)] rounded-2xl p-4 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-slate-900 dark:text-white">
                  Recent Transactions
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-[#94A3B8]">
                  Showing {visibleRecentTransactions.length} of {filteredTransactions.length} entries ·{' '}
                  {summary.activeMonthLabel}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onNavigate('transactions')}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-[#60A5FA] hover:text-blue-800 dark:hover:text-white transition-colors whitespace-nowrap self-start sm:self-auto"
              >
                Full ledger
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            {filteredTransactions.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="relative flex-1 min-w-[180px] max-w-xs">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 dark:text-[#64748B]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={txSearch}
                    onChange={(e) => setTxSearch(e.target.value)}
                    placeholder="Filter merchant or category..."
                    aria-label="Filter recent transactions"
                    className="h-8 w-full pl-8 pr-3 rounded-lg bg-slate-100/80 dark:bg-[#0B1020] border border-slate-200/80 dark:border-white/[0.08] text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-[#64748B] focus:outline-none focus:border-blue-400 dark:focus:border-[#3B82F6]"
                  />
                </div>

                <div
                  role="group"
                  aria-label="Filter transaction type"
                  className="flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-100 dark:bg-[#0B1020] border border-slate-200/80 dark:border-white/[0.08]"
                >
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'expense', label: 'Expenses' },
                      { id: 'income', label: 'Income' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      aria-pressed={txTypeFilter === tab.id}
                      onClick={() => setTxTypeFilter(tab.id)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                        txTypeFilter === tab.id
                          ? 'bg-white dark:bg-[#1E2942] text-slate-900 dark:text-white shadow-xs dark:shadow-none'
                          : 'text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {visibleRecentTransactions.length === 0 ? (
              <div className="py-12 px-4 rounded-xl bg-slate-50/70 dark:bg-[#0B1020]/65 border border-dashed border-slate-200 dark:border-white/[0.09] text-center space-y-3">
                <p className="text-sm font-semibold text-slate-700 dark:text-[#E2E8F0]">
                  {txSearch || txTypeFilter !== 'all'
                    ? 'No transactions match this filter'
                    : isAccountEmpty
                    ? 'Add your first transaction'
                    : `No transactions recorded for ${summary.activeMonthLabel}`}
                </p>
                <p className="text-xs text-slate-500 dark:text-[#94A3B8] max-w-md mx-auto leading-relaxed">
                  {txSearch || txTypeFilter !== 'all'
                    ? 'Clear the filter or switch tabs to see your recorded entries.'
                    : isAccountEmpty
                    ? 'Log an income, add an expense, or scan a receipt with SmartSnap AI to start tracking live trends.'
                    : 'Switch the date filter above or log a new income or expense for this period.'}
                </p>
                {!(txSearch || txTypeFilter !== 'all') && (
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onAddTransaction('income')}
                      leftIcon={<ArrowDownLeft className="w-3.5 h-3.5 text-[#22C55E]" aria-hidden="true" />}
                    >
                      Add Income
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => onAddTransaction('expense')}
                      leftIcon={<Plus className="w-3.5 h-3.5" aria-hidden="true" />}
                    >
                      Add Expense
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              <>
                <ul className="sm:hidden divide-y divide-slate-200/80 dark:divide-white/[0.06] -mx-1">
                  {visibleRecentTransactions.map((tx) => (
                    <li
                      key={tx.id}
                      className="py-3 px-1 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <CategoryIconBadge category={tx.category} type={tx.type} size="md" />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                            {tx.title}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-[#94A3B8] truncate">
                            {tx.category} · {formatDisplayDate(tx.date)}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`text-sm font-mono tabular-nums font-semibold shrink-0 ${
                          tx.type === 'income'
                            ? 'text-emerald-600 dark:text-[#22C55E]'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {tx.type === 'income' ? '+' : '−'}
                        {formatCurrency(tx.amount, currency)}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="hidden sm:block overflow-x-auto -mx-2 px-2">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200/80 dark:border-white/[0.08] text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-[#64748B]">
                        <th className="py-2.5 pr-4">Transaction</th>
                        <th className="py-2.5 px-3">Category</th>
                        <th className="py-2.5 px-3">Date</th>
                        <th className="py-2.5 pl-3 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.055] text-sm">
                      {visibleRecentTransactions.map((tx) => (
                        <tr
                          key={tx.id}
                          className="hover:bg-slate-50/90 dark:hover:bg-white/[0.03] transition-colors"
                        >
                          <td className="py-3 pr-4 max-w-[230px]">
                            <div className="flex items-center gap-3 min-w-0">
                              <CategoryIconBadge category={tx.category} type={tx.type} size="sm" />
                              <div className="min-w-0">
                                <span className="font-medium text-slate-900 dark:text-white truncate block">
                                  {tx.title}
                                </span>
                                {tx.source === 'SmartSnap AI' && (
                                  <span className="text-[10px] font-medium text-violet-600 dark:text-[#A78BFA]">
                                    SmartSnap AI
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-xs text-slate-600 dark:text-[#CBD5E1] whitespace-nowrap">
                            {tx.category}
                          </td>
                          <td className="py-3 px-3 text-xs text-slate-500 dark:text-[#94A3B8] font-mono tabular-nums whitespace-nowrap">
                            {formatDisplayDate(tx.date)}
                          </td>
                          <td
                            className={`py-3 pl-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                              tx.type === 'income'
                                ? 'text-emerald-600 dark:text-[#22C55E]'
                                : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            {tx.type === 'income' ? '+' : '−'}
                            {formatCurrency(tx.amount, currency)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Right Stack: Budget Alerts + Savings Goals (balanced height, zero empty void) */}
        <div className="lg:col-span-5 flex flex-col gap-5 sm:gap-6">
          {/* Budget Alerts Card */}
          <article
            aria-label="Budget alerts"
            className="bg-white/95 dark:bg-[#151C2F]/82 dark:backdrop-blur-xl border border-slate-200/85 dark:border-white/[0.085] shadow-[0_1px_3px_rgba(15,23,42,0.05)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06),0_16px_38px_-18px_rgba(2,6,23,0.82)] rounded-2xl p-4 sm:p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-[#F59E0B]/14 ring-1 ring-inset ring-amber-200/80 dark:ring-[#F59E0B]/28 flex items-center justify-center shrink-0">
                  <BellRing className="w-4 h-4 text-amber-600 dark:text-[#FBBF24]" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Budget Alerts
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                    80% warning &amp; overspend monitor
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('budgets')}
                className="text-xs font-medium text-blue-600 dark:text-[#60A5FA] hover:text-blue-800 dark:hover:text-white transition-colors whitespace-nowrap"
              >
                Manage
              </button>
            </div>

            {budgetAlerts.length === 0 ? (
              <div className="rounded-xl bg-slate-50/80 dark:bg-[#0B1020]/70 border border-slate-200/75 dark:border-white/[0.07] px-4 py-4 flex items-start gap-3">
                <CheckCircle2
                  className="w-4 h-4 text-emerald-600 dark:text-[#22C55E] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="space-y-0.5 text-xs">
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {summary.totalBudgetLimit > 0
                      ? 'All budgets are on track'
                      : 'No active budget alerts'}
                  </p>
                  <p className="text-slate-500 dark:text-[#94A3B8] leading-relaxed">
                    {summary.totalBudgetLimit > 0
                      ? 'None of your configured category caps have reached the 80% alert threshold.'
                      : 'Set category caps to automatically surface approaching and overspend warnings here.'}
                  </p>
                </div>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {budgetAlerts.slice(0, 3).map((alert) => {
                  const isExceeded = alert.severity === 'exceeded';
                  return (
                    <li
                      key={alert.category}
                      className={`rounded-xl px-3.5 py-3 border flex items-start justify-between gap-3 ${
                        isExceeded
                          ? 'bg-rose-50/70 dark:bg-[#F87171]/[0.09] border-rose-200/80 dark:border-[#F87171]/25'
                          : 'bg-amber-50/70 dark:bg-[#F59E0B]/[0.09] border-amber-200/80 dark:border-[#F59E0B]/25'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        {isExceeded ? (
                          <AlertCircle
                            className="w-4 h-4 text-rose-600 dark:text-[#F87171] shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                        ) : (
                          <AlertTriangle
                            className="w-4 h-4 text-amber-600 dark:text-[#FBBF24] shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {alert.category} · {isExceeded ? 'Exceeded' : 'Approaching'}
                          </p>
                          <p className="text-[11px] text-slate-600 dark:text-[#CBD5E1] font-mono tabular-nums mt-0.5">
                            {isExceeded
                              ? `+${formatCurrency(alert.deltaAmount, currency)} over cap`
                              : `${formatCurrency(alert.deltaAmount, currency)} remaining`}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`text-xs font-mono tabular-nums font-semibold shrink-0 ${
                          isExceeded
                            ? 'text-rose-600 dark:text-[#F87171]'
                            : 'text-amber-700 dark:text-[#FBBF24]'
                        }`}
                      >
                        {formatPercent(alert.percentUsed, 0)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </article>

          {/* Savings Goals Card */}
          <article
            aria-label="Savings goals"
            className="flex-1 bg-white/95 dark:bg-[#151C2F]/82 dark:backdrop-blur-xl border border-slate-200/85 dark:border-white/[0.085] shadow-[0_1px_3px_rgba(15,23,42,0.05)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06),0_16px_38px_-18px_rgba(2,6,23,0.82)] rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-[#22C55E]/14 ring-1 ring-inset ring-emerald-200/80 dark:ring-[#22C55E]/28 flex items-center justify-center shrink-0">
                  <Target className="w-4 h-4 text-emerald-600 dark:text-[#22C55E]" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Savings Goals
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                    {goals.length > 0
                      ? `${formatCurrency(summary.totalGoalsSaved, currency)} saved of ${formatCurrency(
                          summary.totalGoalsTarget,
                          currency
                        )}`
                      : 'Track milestones toward key targets'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onAddGoal}
                  className="text-xs font-medium text-slate-700 dark:text-[#CBD5E1] hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
                >
                  + Goal
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('goals')}
                  className="text-xs font-medium text-blue-600 dark:text-[#60A5FA] hover:text-blue-800 dark:hover:text-white transition-colors whitespace-nowrap"
                >
                  All goals
                </button>
              </div>
            </div>

            {goals.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-6 px-4 rounded-xl bg-slate-50/70 dark:bg-[#0B1020]/65 border border-dashed border-slate-200 dark:border-white/[0.09] space-y-2.5">
                <p className="text-xs font-semibold text-slate-700 dark:text-[#E2E8F0]">
                  No savings goals yet
                </p>
                <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] max-w-xs leading-relaxed">
                  Create an emergency fund, travel reserve, or milestone goal to monitor progress over time.
                </p>
                <Button variant="secondary" size="sm" onClick={onAddGoal}>
                  Create Savings Goal
                </Button>
              </div>
            ) : (
              <ul className="space-y-3.5">
                {goals.slice(0, 3).map((goal) => {
                  const pct =
                    goal.targetAmount > 0
                      ? Math.min(100, (goal.currentAmount / goal.targetAmount) * 100)
                      : 0;
                  return (
                    <li key={goal.id} className="space-y-1.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {goal.name}
                        </span>
                        <span className="text-[11px] font-mono tabular-nums text-emerald-600 dark:text-[#22C55E] font-semibold shrink-0">
                          {formatPercent(pct, 0)}
                        </span>
                      </div>
                      <AnimatedProgressBar
                        percent={pct}
                        barClassName="bg-gradient-to-r from-[#3B82F6] to-[#22C55E]"
                        trackClassName="bg-slate-200 dark:bg-white/[0.08]"
                        heightClassName="h-1.5"
                        ariaLabel={`${goal.name} savings progress`}
                      />
                      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-[#94A3B8]">
                        <span>{formatCurrency(goal.currentAmount, currency)} saved</span>
                        <span>Goal {formatCurrency(goal.targetAmount, currency)}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </article>
        </div>
      </section>

      {/* Features Row 4: AI Recommendations + Financial Health Score */}
      <section
        aria-label="AI recommendations and financial health"
        className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch"
      >
        {/* AI Recommendations Card (Real Gemini Insights Service) */}
        <article
          aria-label="AI recommendations"
          className="lg:col-span-7 relative overflow-hidden bg-white/95 dark:bg-[#151C2F]/82 dark:backdrop-blur-xl border border-slate-200/85 dark:border-white/[0.085] shadow-[0_1px_3px_rgba(15,23,42,0.05)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06),0_16px_38px_-18px_rgba(2,6,23,0.82)] rounded-2xl p-4 sm:p-6 flex flex-col justify-between gap-5"
        >
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-[#3B82F6]/60 via-[#8B5CF6]/75 to-transparent"
            aria-hidden="true"
          />

          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-violet-50 dark:bg-[#8B5CF6]/16 ring-1 ring-inset ring-violet-200/80 dark:ring-[#8B5CF6]/30 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4 text-violet-600 dark:text-[#A78BFA]" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-slate-900 dark:text-white">
                    AI Recommendations
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-[#94A3B8] truncate">
                    Personalized actions grounded in {summary.activeMonthLabel}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigate('insights')}
                className="inline-flex items-center gap-1 text-xs font-medium text-violet-600 dark:text-[#A78BFA] hover:text-violet-800 dark:hover:text-white transition-colors whitespace-nowrap"
              >
                Full AI Report
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            {insightLoading ? (
              <div className="space-y-3 py-4" role="status" aria-label="Generating AI recommendations">
                <div className="h-4 w-2/3 rounded ss-skeleton" />
                <div className="h-3.5 w-full rounded ss-skeleton" />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  <div className="h-24 rounded-xl ss-skeleton" />
                  <div className="h-24 rounded-xl ss-skeleton" />
                </div>
              </div>
            ) : insightResult ? (
              <div className="space-y-4">
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                    {insightResult.report.headline}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-[#CBD5E1] leading-relaxed">
                    {insightResult.report.executiveSummary}
                  </p>
                </div>

                {recommendationItems.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {recommendationItems.map((step, idx) => (
                      <div
                        key={`${step.action}-${idx}`}
                        className="rounded-xl bg-slate-50/90 dark:bg-[#0B1020]/75 border border-slate-200/80 dark:border-white/[0.075] p-3.5 space-y-1.5 flex flex-col justify-between"
                      >
                        <div className="space-y-1">
                          <p className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                            {step.action}
                          </p>
                          <p className="text-[11px] text-slate-600 dark:text-[#94A3B8] leading-relaxed">
                            {step.rationale}
                          </p>
                        </div>
                        {step.estimatedImpact && (
                          <p className="text-[11px] font-mono tabular-nums font-medium text-emerald-600 dark:text-[#22C55E] pt-1.5 border-t border-slate-200/70 dark:border-white/[0.06]">
                            {step.estimatedImpact}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {insightError && (
                  <div
                    role="alert"
                    className="text-xs text-rose-700 dark:text-[#FCA5A5] bg-rose-50 dark:bg-[#F87171]/10 border border-rose-200 dark:border-[#F87171]/25 rounded-xl px-3.5 py-2.5"
                  >
                    {insightError}
                  </div>
                )}
                <div className="rounded-xl bg-slate-50/80 dark:bg-[#0B1020]/65 border border-dashed border-slate-200 dark:border-white/[0.09] p-5 space-y-3">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {filteredTransactions.length === 0
                      ? 'Add transactions to unlock AI recommendations'
                      : 'Generate personalized money recommendations'}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-[#94A3B8] leading-relaxed max-w-xl">
                    {filteredTransactions.length === 0
                      ? 'Once you record income or expenses, SpendSense AI analyzes your real spending categories, budget pacing, and cashflow to suggest concrete ways to save.'
                      : `Run a real-time Gemini audit across your ${summary.activeMonthLabel} income (${formatCurrency(
                          summary.monthlyIncome,
                          currency
                        )}), expenses (${formatCurrency(
                          summary.monthlyExpenses,
                          currency
                        )}), and category caps to surface tailored optimization steps.`}
                  </p>
                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={filteredTransactions.length === 0}
                      onClick={onGenerateInsight}
                      leftIcon={<Sparkles className="w-3.5 h-3.5" aria-hidden="true" />}
                    >
                      Generate Recommendations
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onNavigate('insights')}
                    >
                      Open AI Insights
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {insightResult && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200/75 dark:border-white/[0.075]">
              <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                Educational insights computed strictly from your recorded ledger
              </span>
              <Button
                variant="secondary"
                size="sm"
                onClick={onGenerateInsight}
                leftIcon={<RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />}
              >
                Refresh Audit
              </Button>
            </div>
          )}
        </article>

        {/* Financial Health Score Card */}
        <div className="lg:col-span-5">
          <FinancialHealthCard
            isAccountEmpty={isAccountEmpty}
            summary={summary}
            categoryBreakdown={categoryBreakdown}
            goals={goals}
            onNavigate={onNavigate}
            onAddBudget={onAddBudget}
          />
        </div>
      </section>
    </div>
  );
}
