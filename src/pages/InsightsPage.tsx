import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookOpen,
  Calendar,
  CalendarX2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Database,
  Info,
  Layers,
  Lightbulb,
  Plus,
  RefreshCw,
  SearchCheck,
  ShieldAlert,
  Sparkles,
  Target,
  TrendingUp,
  Wallet,
} from 'lucide-react';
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
import { DateFilterBar } from '../components/dashboard/DateFilterBar';
import { Button } from '../components/ui/Button';
import { useAuth } from '../hooks/useAuth';
import type {
  AIInsightResponse,
  AppRoute,
  BudgetHighlightInsight,
  CategorySpendPoint,
  CurrencyCode,
  DashboardDateFilter,
  DataMode,
  DateFilterPreset,
  FinancialSummary,
  InsightDataBasis,
  InsightFocusArea,
  SavingsGoal,
  SpendingTrendPoint,
  Transaction,
  TransactionType,
} from '../types/finance';
import { getChartTheme } from '../utils/chartTheme';
import {
  formatCompactCurrency,
  formatCurrency,
  formatDisplayDate,
  formatPercent,
} from '../utils/formatters';

interface InsightsPageProps {
  dataMode: DataMode;
  currency: CurrencyCode;
  dateFilter: DashboardDateFilter;
  comparisonLabel: string;
  summary: FinancialSummary;
  categoryBreakdown: CategorySpendPoint[];
  spendingTrendPeriod: SpendingTrendPoint[];
  spendingTrendMonthly: SpendingTrendPoint[];
  goals: SavingsGoal[];
  transactions: Transaction[];
  allTransactionsCount: number;
  isAccountEmpty: boolean;
  dataLoading: boolean;
  focusArea: InsightFocusArea;
  result: AIInsightResponse | null;
  dataBasis: InsightDataBasis | null;
  loading: boolean;
  error: string | null;
  errorCode: string | null;
  retryCooldownSec: number;
  onSelectDatePreset: (preset: DateFilterPreset) => void;
  onChangeCustomDateRange: (startDate: string, endDate: string) => void;
  onGenerate: (overrideFocus?: InsightFocusArea, forceRefresh?: boolean) => void;
  onAddTransaction: (defaultType?: TransactionType) => void;
  onNavigate: (route: AppRoute) => void;
}

const FOCUS_OPTIONS: { id: InsightFocusArea; label: string }[] = [
  { id: 'overview', label: 'Full Overview' },
  { id: 'spending', label: 'Spending' },
  { id: 'budgets', label: 'Budgets' },
  { id: 'savings', label: 'Savings' },
  { id: 'unusual', label: 'Unusual Review' },
];

const BUDGET_STATUS_STYLE: Record<
  BudgetHighlightInsight['status'],
  { label: string; textClass: string; Icon: typeof CheckCircle2 }
> = {
  within: {
    label: 'Within budget',
    textClass: 'text-emerald-600 dark:text-[#22C55E]',
    Icon: CheckCircle2,
  },
  approaching: {
    label: 'Approaching limit',
    textClass: 'text-amber-600 dark:text-amber-400',
    Icon: AlertTriangle,
  },
  exceeded: {
    label: 'Budget exceeded',
    textClass: 'text-rose-600 dark:text-rose-400',
    Icon: AlertCircle,
  },
  unbudgeted: {
    label: 'No budget cap',
    textClass: 'text-slate-500 dark:text-[#94A3B8]',
    Icon: Info,
  },
};

function formatLastUpdated(isoString: string): string {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return 'Just now';
  return parsed.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatDateSpan(startDate: string, endDate: string): string {
  if (!startDate || !endDate) return 'Selected range';
  return `${formatDisplayDate(startDate)} – ${formatDisplayDate(endDate)}`;
}

export function InsightsPage({
  dataMode,
  currency,
  dateFilter,
  comparisonLabel,
  summary,
  categoryBreakdown,
  spendingTrendPeriod,
  spendingTrendMonthly,
  goals,
  transactions,
  allTransactionsCount,
  isAccountEmpty,
  dataLoading,
  focusArea,
  result,
  dataBasis,
  loading,
  error,
  errorCode,
  retryCooldownSec,
  onSelectDatePreset,
  onChangeCustomDateRange,
  onGenerate,
  onAddTransaction,
  onNavigate,
}: InsightsPageProps) {
  const { resolvedTheme } = useAuth();
  const chartTheme = getChartTheme(resolvedTheme);
  const [showSourceRecords, setShowSourceRecords] = useState(false);

  const incomeTxCount = useMemo(
    () => transactions.filter((tx) => tx.type === 'income').length,
    [transactions]
  );
  const expenseTxCount = useMemo(
    () => transactions.filter((tx) => tx.type === 'expense').length,
    [transactions]
  );

  const categorySpendMap = useMemo(() => {
    const map = new Map<string, CategorySpendPoint>();
    for (const item of categoryBreakdown) {
      map.set(item.category.toLowerCase(), item);
    }
    return map;
  }, [categoryBreakdown]);

  const activeBasis: InsightDataBasis = dataBasis ?? {
    periodLabel: summary.activeMonthLabel,
    startDate: summary.periodStartDate,
    endDate: summary.periodEndDate,
    dataMode,
    transactionCount: transactions.length,
    incomeCount: incomeTxCount,
    expenseCount: expenseTxCount,
    categoryCount: categoryBreakdown.filter((c) => c.spent > 0).length,
    goalCount: goals.length,
    totalIncome: summary.monthlyIncome,
    totalExpenses: summary.monthlyExpenses,
  };

  const trendSeries =
    dateFilter.preset === 'custom' && spendingTrendPeriod.length > 0
      ? spendingTrendPeriod
      : spendingTrendMonthly;

  const hasAnyTransactions = !isAccountEmpty && allTransactionsCount > 0;
  const hasPeriodTransactions = transactions.length > 0;
  const canGenerate = hasPeriodTransactions && !loading && !dataLoading && retryCooldownSec === 0;

  const errorHeading =
    errorCode === 'DAILY_QUOTA_EXHAUSTED'
      ? 'Daily Gemini free-tier quota reached'
      : errorCode === 'RATE_LIMITED'
      ? 'Temporary Gemini rate limit reached'
      : errorCode === 'SERVICE_UNAVAILABLE'
      ? 'Gemini service is temporarily busy'
      : errorCode === 'AI_SERVICE_UNCONFIGURED' || errorCode === 'AI_SERVICE_AUTH_ERROR'
      ? 'Gemini API configuration required'
      : 'Could not generate live Gemini insights';

  return (
    <div className="space-y-6">
      {/* Control Header, Date-Range Selector & Data Provenance Strip */}
      <section
        aria-label="AI Insights controls and data provenance"
        className="bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.045),0_1px_2px_rgba(0,0,0,0.28)] rounded-2xl p-4 sm:p-6 space-y-5"
      >
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-[#94A3B8]">
              <span>Gemini Financial Analysis</span>
              <span aria-hidden="true">·</span>
              <span>
                {dataMode === 'sample' ? 'Demo sample dataset' : 'Private Cloud Firestore ledger'}
              </span>
              {result && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-slate-700 dark:text-[#CBD5E1] font-mono tabular-nums">
                    <Clock className="w-3.5 h-3.5 text-violet-600 dark:text-[#A78BFA]" aria-hidden="true" />
                    Last updated {formatLastUpdated(result.generatedAt)}
                  </span>
                </>
              )}
            </div>
            <h2 className="text-xl sm:text-2xl font-semibold text-slate-900 dark:text-white tracking-tight text-balance">
              AI Insights for {summary.activeMonthLabel}
            </h2>
            <p className="text-sm text-slate-500 dark:text-[#94A3B8] leading-relaxed">
              Generate grounded explanations of your monthly spending, category drivers, budget
              pacing, trends, unusual entries to review, and educational savings ideas directly
              from your recorded transactions.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button
              variant="primary"
              size="md"
              disabled={!canGenerate}
              onClick={() => onGenerate(undefined, Boolean(result))}
              leftIcon={
                loading ? (
                  <RefreshCw className="w-4 h-4 motion-safe:animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                )
              }
            >
              {loading
                ? 'Analyzing with Gemini...'
                : retryCooldownSec > 0
                ? `Retry in ${retryCooldownSec}s`
                : result
                ? 'Regenerate Insights'
                : 'Generate Insights'}
            </Button>
          </div>
        </div>

        {/* Date-Range Selector + Focus Lens Controls */}
        <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-4 pt-4 border-t border-slate-200 dark:border-white/[0.07]">
          <DateFilterBar
            filter={dateFilter}
            periodLabel={summary.activeMonthLabel}
            onSelectPreset={onSelectDatePreset}
            onChangeCustomRange={onChangeCustomDateRange}
          />

          <div className="flex flex-col sm:flex-row sm:items-center gap-2 min-w-0">
            <span className="text-xs text-slate-500 dark:text-[#94A3B8] shrink-0">Focus:</span>
            <div
              role="group"
              aria-label="Insight focus lens"
              className="grid grid-cols-2 min-[430px]:flex min-[430px]:flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0B1020] border border-slate-200/80 dark:border-white/[0.075] w-full sm:w-auto"
            >
              {FOCUS_OPTIONS.map((option) => {
                const active = focusArea === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    disabled={!canGenerate}
                    aria-pressed={active}
                    onClick={() => {
                      if (active && result && !error) return;
                      onGenerate(option.id, false);
                    }}
                    className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 min-h-[38px] sm:min-h-[34px] text-center disabled:opacity-50 ${
                      active
                        ? 'bg-white dark:bg-[#1B243B] text-slate-900 dark:text-[#F8FAFC] shadow-xs dark:shadow-none'
                        : 'text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white hover:bg-white/60 dark:hover:bg-white/[0.05]'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Data Basis & Provenance Bar */}
        <div className="pt-4 border-t border-slate-200 dark:border-white/[0.07] space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-slate-500 dark:text-[#94A3B8]">
              <span className="inline-flex items-center gap-1.5 text-slate-800 dark:text-[#E2E8F0]">
                <Calendar className="w-3.5 h-3.5 text-[#A78BFA] shrink-0" aria-hidden="true" />
                <span>
                  Date range:{' '}
                  <strong className="font-medium text-slate-900 dark:text-white font-mono tabular-nums">
                    {formatDateSpan(activeBasis.startDate, activeBasis.endDate)}
                  </strong>
                </span>
              </span>
              <span aria-hidden="true" className="hidden sm:inline text-slate-900 dark:text-white/20">
                ·
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5 text-[#3B82F6] shrink-0" aria-hidden="true" />
                <span>
                  Based on{' '}
                  <strong className="font-medium text-slate-900 dark:text-white font-mono tabular-nums">
                    {activeBasis.transactionCount}
                  </strong>{' '}
                  transaction{activeBasis.transactionCount === 1 ? '' : 's'} (
                  <span className="font-mono tabular-nums">{activeBasis.incomeCount}</span> income,{' '}
                  <span className="font-mono tabular-nums">{activeBasis.expenseCount}</span>{' '}
                  expense)
                </span>
              </span>
              <span aria-hidden="true" className="hidden sm:inline text-slate-900 dark:text-white/20">
                ·
              </span>
              <span className="font-mono tabular-nums">
                In <strong className="text-emerald-600 dark:text-[#22C55E] font-medium">{formatCurrency(activeBasis.totalIncome, currency)}</strong>
                {' / '}
                Out <strong className="text-slate-900 dark:text-white font-medium">{formatCurrency(activeBasis.totalExpenses, currency)}</strong>
              </span>
            </div>

            {hasPeriodTransactions && (
              <button
                type="button"
                onClick={() => setShowSourceRecords((prev) => !prev)}
                aria-expanded={showSourceRecords}
                className="inline-flex items-center gap-1.5 min-h-[36px] text-xs font-medium text-violet-600 dark:text-[#A78BFA] hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 self-start md:self-auto"
              >
                <span>
                  {showSourceRecords
                    ? 'Hide source transactions'
                    : `Inspect source data (${transactions.length})`}
                </span>
                {showSourceRecords ? (
                  <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>
            )}
          </div>

          {showSourceRecords && hasPeriodTransactions && (
            <div className="pt-3 border-t border-slate-200 dark:border-white/[0.06] space-y-2">
              <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                Only minimal sanitized summaries (date, type, category, short description, and
                amount) for these {transactions.length} record{transactions.length === 1 ? '' : 's'}{' '}
                in {summary.activeMonthLabel} are sent to the server-side Gemini endpoint. Personal
                notes and account credentials are never transmitted.
              </p>
              {/* Mobile Source Records List */}
              <ul className="sm:hidden max-h-56 overflow-y-auto divide-y divide-slate-200 dark:divide-white/[0.06] text-xs">
                {transactions.slice(0, 30).map((tx) => (
                  <li key={tx.id} className="py-2 flex items-center justify-between gap-2.5">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 dark:text-white truncate">{tx.title}</p>
                      <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] truncate">
                        {tx.category} · {formatDisplayDate(tx.date)}
                      </p>
                    </div>
                    <span
                      className={`font-mono tabular-nums font-medium shrink-0 ${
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
              {/* Tablet & Desktop Source Records Table */}
              <div className="hidden sm:block overflow-x-auto max-h-56 overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-white/[0.08] text-slate-500 dark:text-[#94A3B8]">
                      <th className="py-2 pr-4 font-medium">Date</th>
                      <th className="py-2 px-3 font-medium">Description</th>
                      <th className="py-2 px-3 font-medium">Category</th>
                      <th className="py-2 pl-3 text-right font-medium">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-white/[0.05]">
                    {transactions.slice(0, 30).map((tx) => (
                      <tr key={tx.id} className="hover:bg-slate-50 dark:hover:bg-white/[0.02]">
                        <td className="py-2 pr-4 font-mono tabular-nums text-slate-500 dark:text-[#94A3B8] whitespace-nowrap">
                          {formatDisplayDate(tx.date)}
                        </td>
                        <td className="py-2 px-3 text-slate-900 dark:text-white max-w-[220px] truncate">{tx.title}</td>
                        <td className="py-2 px-3 text-slate-500 dark:text-[#94A3B8] whitespace-nowrap">
                          {tx.category}
                        </td>
                        <td
                          className={`py-2 pl-3 text-right font-mono tabular-nums font-medium whitespace-nowrap ${
                            tx.type === 'income' ? 'text-emerald-600 dark:text-[#22C55E]' : 'text-slate-900 dark:text-white'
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
              {transactions.length > 30 && (
                <p className="text-[11px] text-slate-500 dark:text-[#64748B]">
                  Showing the 30 most recent transactions included in the transaction-level summary
                  (all {transactions.length} entries are included in category and period totals).
                </p>
              )}
            </div>
          )}
        </div>
      </section>

      {/* State 1: Initial Data Loading */}
      {dataLoading && (
        <div
          role="status"
          aria-busy="true"
          aria-label="Loading account records"
          className="bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.045),0_1px_2px_rgba(0,0,0,0.28)] rounded-2xl p-6 space-y-4"
        >
          <div className="h-5 w-56 rounded-lg ss-skeleton" />
          <div className="h-4 w-full max-w-xl rounded-lg ss-skeleton" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            <div className="h-36 rounded-xl ss-skeleton" />
            <div className="h-36 rounded-xl ss-skeleton" />
          </div>
        </div>
      )}

      {/* State 2A: Account Has Zero Transactions */}
      {!dataLoading && !hasAnyTransactions && (
        <section
          aria-label="No transaction data available"
          className="bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.045),0_1px_2px_rgba(0,0,0,0.28)] rounded-2xl px-6 py-14 text-center space-y-4"
        >
          <div className="w-12 h-12 rounded-xl bg-[#8B5CF6]/12 border border-[#8B5CF6]/20 flex items-center justify-center mx-auto">
            <Sparkles className="w-5 h-5 text-violet-600 dark:text-[#A78BFA]" aria-hidden="true" />
          </div>
          <div className="space-y-1.5 max-w-md mx-auto">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
              Add transactions to receive personalized AI insights.
            </h3>
            <p className="text-sm text-slate-500 dark:text-[#94A3B8] leading-relaxed">
              SpendSense AI analyzes only your actual saved transactions and never invents income,
              expenses, or financial history. Add your first income or expense entry to begin.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <Button
              variant="secondary"
              size="md"
              onClick={() => onAddTransaction('income')}
              leftIcon={<Plus className="w-4 h-4 text-[#22C55E]" aria-hidden="true" />}
            >
              Add Income
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={() => onAddTransaction('expense')}
              leftIcon={<Plus className="w-4 h-4" aria-hidden="true" />}
            >
              Add Expense
            </Button>
            <Button
              variant="outline"
              size="md"
              onClick={() => onNavigate('overview')}
              rightIcon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
            >
              Back to Dashboard
            </Button>
          </div>
        </section>
      )}

      {/* State 2B: Account Has Data, But Selected Date Range Is Empty */}
      {!dataLoading && hasAnyTransactions && !hasPeriodTransactions && (
        <section
          aria-label="No transactions in selected date range"
          className="bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.045),0_1px_2px_rgba(0,0,0,0.28)] rounded-2xl px-6 py-12 text-center space-y-4"
        >
          <div className="w-12 h-12 rounded-xl bg-slate-100/80 dark:bg-white/[0.05] border border-slate-200 dark:border-white/[0.08] flex items-center justify-center mx-auto">
            <CalendarX2 className="w-5 h-5 text-slate-500 dark:text-[#94A3B8]" aria-hidden="true" />
          </div>
          <div className="space-y-1.5 max-w-lg mx-auto">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Add transactions to receive personalized AI insights.
            </h3>
            <p className="text-sm text-slate-500 dark:text-[#94A3B8] leading-relaxed">
              No records match {summary.activeMonthLabel} (
              <span className="font-mono tabular-nums text-slate-800 dark:text-[#E2E8F0]">
                {formatDateSpan(summary.periodStartDate, summary.periodEndDate)}
              </span>
              ). You have{' '}
              <span className="font-mono tabular-nums text-slate-900 dark:text-white">{allTransactionsCount}</span>{' '}
              transaction{allTransactionsCount === 1 ? '' : 's'} in other periods — switch the date
              range above or add an entry for this window to generate insights.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            {dateFilter.preset !== 'this_month' && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onSelectDatePreset('this_month')}
              >
                Switch to This Month
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onAddTransaction('income')}
              leftIcon={<Plus className="w-4 h-4 text-[#22C55E]" aria-hidden="true" />}
            >
              Add Income
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => onAddTransaction('expense')}
              leftIcon={<Plus className="w-4 h-4" aria-hidden="true" />}
            >
              Add Expense
            </Button>
          </div>
        </section>
      )}

      {/* State 3: Gemini Loading Animation (Geometry-Matched 6-Card Skeleton) */}
      {!dataLoading && hasPeriodTransactions && loading && (
        <div
          role="status"
          aria-busy="true"
          aria-live="polite"
          aria-label="Analyzing your financial records with Gemini"
          className="space-y-6"
        >
          <div className="bg-white dark:bg-[#151C2E] border border-violet-300 dark:border-[#8B5CF6]/35 shadow-xs dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.045)] rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-[#8B5CF6]/15 flex items-center justify-center shrink-0">
                <RefreshCw
                  className="w-5 h-5 text-violet-600 dark:text-[#A78BFA] motion-safe:animate-spin"
                  aria-hidden="true"
                />
              </div>
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-slate-900 dark:text-[#F8FAFC]">
                  Analyzing {transactions.length} transaction{transactions.length === 1 ? '' : 's'}{' '}
                  for {summary.activeMonthLabel}
                </p>
                <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                  Evaluating spending summary, category shares, budgets, trends, unusual entries,
                  and educational savings ideas via server-side Gemini...
                </p>
              </div>
            </div>
            <span className="text-xs font-mono tabular-nums text-violet-600 dark:text-[#A78BFA] shrink-0">
              {formatDateSpan(summary.periodStartDate, summary.periodEndDate)}
            </span>
          </div>

          <div className="bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.045),0_1px_2px_rgba(0,0,0,0.28)] rounded-2xl p-6 space-y-4">
            <div className="h-4 w-48 rounded ss-skeleton" />
            <div className="h-6 w-3/4 rounded-md ss-skeleton" />
            <div className="h-4 w-full rounded ss-skeleton" />
            <div className="grid grid-cols-1 min-[375px]:grid-cols-2 sm:grid-cols-4 gap-4 pt-3 border-t border-slate-200 dark:border-white/[0.065]">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="space-y-2">
                  <div className="h-3 w-20 rounded ss-skeleton" />
                  <div className="h-5 w-24 rounded ss-skeleton" />
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {[0, 1, 2, 3].map((card) => (
              <div
                key={card}
                className="bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.045),0_1px_2px_rgba(0,0,0,0.28)] rounded-2xl p-6 space-y-4"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl ss-skeleton" />
                  <div className="h-4 w-44 rounded ss-skeleton" />
                </div>
                <div className="h-3.5 w-full rounded ss-skeleton" />
                <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-white/[0.065]">
                  <div className="h-10 w-full rounded-xl ss-skeleton" />
                  <div className="h-10 w-full rounded-xl ss-skeleton" />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* State 4: Honest Error State (Zero Fabricated AI Responses) */}
      {!dataLoading && hasPeriodTransactions && !loading && error && (
        <section
          role="alert"
          aria-label="AI insight generation error"
          className="bg-white dark:bg-[#151C2E] border border-rose-200 dark:border-[#F87171]/30 shadow-xs dark:shadow-none rounded-2xl p-6 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-lg bg-rose-500/12 flex items-center justify-center shrink-0">
                <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  {errorHeading}
                </h3>
                <p className="text-sm text-rose-700 dark:text-rose-200/90 leading-relaxed max-w-2xl">
                  {error}
                </p>
                <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                  SpendSense AI does not substitute simulated AI commentary when the Gemini backend
                  is unreachable or rate-limited. Your real figures for {summary.activeMonthLabel}{' '}
                  remain available in the provenance bar above and on the Reports page.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Button
                variant="primary"
                size="sm"
                disabled={retryCooldownSec > 0}
                onClick={() => onGenerate(undefined, true)}
                leftIcon={<RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />}
              >
                {retryCooldownSec > 0 ? `Retry in ${retryCooldownSec}s` : 'Retry Analysis'}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => onNavigate('reports')}
                leftIcon={<BarChart3 className="w-3.5 h-3.5 text-[#3B82F6]" aria-hidden="true" />}
              >
                Open Reports
              </Button>
            </div>
          </div>
        </section>
      )}

      {/* State 5: Ready-to-Generate Prompt State */}
      {!dataLoading && hasPeriodTransactions && !loading && !result && !error && (
        <section
          aria-label="Ready to generate AI insights"
          className="bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.045),0_1px_2px_rgba(0,0,0,0.28)] rounded-2xl p-6 sm:p-8 space-y-6"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="space-y-2 max-w-2xl">
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                Ready to analyze {summary.activeMonthLabel}
              </h3>
              <p className="text-sm text-slate-500 dark:text-[#94A3B8] leading-relaxed">
                Click <strong className="font-medium text-slate-900 dark:text-white">Generate Insights</strong> to send
                a privacy-trimmed summary of your{' '}
                <span className="font-mono tabular-nums text-slate-900 dark:text-white">{transactions.length}</span>{' '}
                recorded transaction{transactions.length === 1 ? '' : 's'} (
                <span className="font-mono tabular-nums text-slate-800 dark:text-[#E2E8F0]">
                  {formatDateSpan(summary.periodStartDate, summary.periodEndDate)}
                </span>
                ) to the Gemini backend for a six-part educational review.
              </p>
            </div>
            <Button
              variant="primary"
              size="md"
              onClick={() => onGenerate()}
              leftIcon={<Sparkles className="w-4 h-4" aria-hidden="true" />}
            >
              Generate Insights
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4 pt-5 border-t border-slate-200 dark:border-white/[0.07] text-xs">
            {[
              {
                Icon: Wallet,
                title: 'Monthly AI Spending Summary',
                desc: 'Plain-language synthesis of your recorded income, expenses, and balance.',
              },
              {
                Icon: Layers,
                title: 'Category-Wise Explanations',
                desc: 'Breakdown of which spending categories account for the largest share.',
              },
              {
                Icon: Target,
                title: 'Budget Observations',
                desc: 'Comparison of actual spending against each configured monthly limit.',
              },
              {
                Icon: TrendingUp,
                title: 'Spending Trend Analysis',
                desc: 'Patterns and shifts observed across your recorded transaction timeline.',
              },
              {
                Icon: SearchCheck,
                title: 'Unusual Transaction Review',
                desc: 'Flags statistical outliers strictly as neutral items to review.',
              },
              {
                Icon: Lightbulb,
                title: 'Educational Savings Suggestions',
                desc: 'Practical planning ideas with clearly labelled estimated impacts.',
              },
            ].map(({ Icon, title, desc }) => (
              <div key={title} className="flex items-start gap-3">
                <Icon className="w-4 h-4 text-[#A78BFA] shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-0.5">
                  <p className="font-medium text-slate-900 dark:text-white">{title}</p>
                  <p className="text-slate-500 dark:text-[#94A3B8] leading-relaxed">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* State 6: Populated Live Gemini Insights (Six Clean Cards) */}
      {!dataLoading && !loading && result && (
        <div className="space-y-6">
          {/* Card 1: Monthly AI Spending Summary (Focal Anchor) */}
          <section
            aria-label="Monthly AI spending summary"
            className="bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.045),0_1px_2px_rgba(0,0,0,0.28)] rounded-2xl p-4 sm:p-6 space-y-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-lg bg-[#8B5CF6]/12 flex items-center justify-center shrink-0">
                  <Wallet className="w-4 h-4 text-violet-600 dark:text-[#A78BFA]" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    Monthly AI Spending Summary
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                    {activeBasis.periodLabel} · {activeBasis.transactionCount} recorded transaction
                    {activeBasis.transactionCount === 1 ? '' : 's'}
                  </p>
                </div>
              </div>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8] font-mono tabular-nums">
                Updated {formatLastUpdated(result.generatedAt)} · {result.model}
              </p>
            </div>

            <div className="space-y-2.5 max-w-4xl">
              <h4 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-white leading-snug text-balance">
                {result.report.headline}
              </h4>
              <p className="text-sm text-slate-700 dark:text-[#CBD5E1] leading-relaxed">
                {result.report.spendingSummary.overview || result.report.executiveSummary}
              </p>
              {result.report.spendingSummary.cashflowContext && (
                <p className="text-sm text-slate-500 dark:text-[#94A3B8] leading-relaxed">
                  {result.report.spendingSummary.cashflowContext}
                </p>
              )}
            </div>

            {/* Adjacent Grounding Proof Metrics */}
            <div className="grid grid-cols-1 min-[375px]:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4 pt-4 border-t border-slate-200 dark:border-white/[0.07]">
              <div className="min-w-0">
                <p className="text-xs text-slate-500 dark:text-[#94A3B8]">Recorded Income</p>
                <p className="mt-1 text-base font-mono tabular-nums font-semibold text-emerald-600 dark:text-[#22C55E] truncate">
                  {formatCurrency(activeBasis.totalIncome, currency)}
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-xs text-slate-500 dark:text-[#94A3B8]">Recorded Expenses</p>
                <p className="mt-1 text-base font-mono tabular-nums font-semibold text-slate-900 dark:text-white truncate">
                  {formatCurrency(activeBasis.totalExpenses, currency)}
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-xs text-slate-500 dark:text-[#94A3B8]">Period Balance</p>
                <p className="mt-1 text-base font-mono tabular-nums font-semibold text-slate-900 dark:text-white truncate">
                  {summary.netCashflow >= 0 ? '+' : ''}
                  {formatCurrency(summary.netCashflow, currency)}
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-xs text-slate-500 dark:text-[#94A3B8]">Savings Rate</p>
                <p className="mt-1 text-base font-mono tabular-nums font-semibold text-violet-600 dark:text-[#A78BFA] truncate">
                  {formatPercent(Math.max(0, summary.savingsRatePercent), 1)}
                </p>
              </div>
            </div>
          </section>

          {/* Row 2: Category-Wise Explanations & Budget Observations */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Card 2: Category-Wise Explanations */}
            <section
              aria-label="Category-wise explanations"
              className="lg:col-span-6 min-w-0 bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.045),0_1px_2px_rgba(0,0,0,0.28)] rounded-2xl p-4 sm:p-6 flex flex-col justify-between gap-4"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="w-9 h-9 rounded-lg bg-[#3B82F6]/12 flex items-center justify-center shrink-0">
                      <Layers className="w-4 h-4 text-blue-600 dark:text-[#60A5FA]" aria-hidden="true" />
                    </span>
                    <div>
                      <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                        Category-Wise Explanations
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                        Top spending drivers in {activeBasis.periodLabel}
                      </p>
                    </div>
                  </div>
                </div>

                <p className="text-sm text-slate-700 dark:text-[#CBD5E1] leading-relaxed">
                  {result.report.categoryAnalysis.summary}
                </p>

                {result.report.categoryAnalysis.topDrivers.length > 0 ? (
                  <ul className="divide-y divide-slate-200 dark:divide-white/[0.07]">
                    {result.report.categoryAnalysis.topDrivers.map((driver, idx) => {
                      const matched = categorySpendMap.get(driver.category.toLowerCase());
                      const barWidth = Math.max(0, Math.min(100, driver.sharePercent));
                      return (
                        <li key={`${driver.category}-${idx}`} className="py-3.5 first:pt-1 last:pb-0 space-y-2">
                          <div className="flex items-baseline justify-between gap-3">
                            <span className="text-sm font-medium text-slate-900 dark:text-white truncate">
                              {driver.category}
                            </span>
                            <span className="text-xs font-mono tabular-nums text-slate-700 dark:text-[#CBD5E1] shrink-0">
                              {matched ? `${formatCurrency(matched.spent, currency)} · ` : ''}
                              {formatPercent(driver.sharePercent, 1)}
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-white/[0.07] overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${barWidth}%`,
                                backgroundColor: matched?.color || '#3B82F6',
                              }}
                            />
                          </div>
                          <p className="text-xs text-slate-500 dark:text-[#94A3B8] leading-relaxed">
                            {driver.observation}
                          </p>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-[#94A3B8] pt-2 border-t border-slate-200 dark:border-white/[0.07]">
                    No expense categories were recorded in this period.
                  </p>
                )}
              </div>
            </section>

            {/* Card 3: Budget Observations */}
            <section
              aria-label="Budget observations"
              className="lg:col-span-6 min-w-0 bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.045),0_1px_2px_rgba(0,0,0,0.28)] rounded-2xl p-4 sm:p-6 flex flex-col justify-between gap-4"
            >
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-lg bg-[#22C55E]/12 flex items-center justify-center shrink-0">
                      <Target className="w-4 h-4 text-emerald-600 dark:text-[#22C55E]" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold text-slate-900 dark:text-white">Budget Observations</h3>
                      <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                        Actual spending vs configured category caps
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('budgets')}
                    className="inline-flex items-center min-h-[36px] text-xs font-medium text-violet-600 dark:text-[#A78BFA] hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    Manage budgets
                  </button>
                </div>

                <p className="text-sm text-slate-700 dark:text-[#CBD5E1] leading-relaxed">
                  {result.report.budgetInsights.summary}
                </p>

                {result.report.budgetInsights.highlights.length > 0 ? (
                  <ul className="divide-y divide-slate-200 dark:divide-white/[0.07]">
                    {result.report.budgetInsights.highlights.map((item, idx) => {
                      const statusMeta =
                        BUDGET_STATUS_STYLE[item.status] ?? BUDGET_STATUS_STYLE.unbudgeted;
                      const StatusIcon = statusMeta.Icon;
                      return (
                        <li
                          key={`${item.category}-${idx}`}
                          className="py-3.5 first:pt-1 last:pb-0 space-y-1.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-sm font-medium text-slate-900 dark:text-white">{item.category}</span>
                            <span
                              className={`inline-flex items-center gap-1.5 text-xs font-medium ${statusMeta.textClass}`}
                            >
                              <StatusIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              {statusMeta.label}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-[#94A3B8] leading-relaxed">
                            {item.observation}
                          </p>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <div className="pt-3 border-t border-slate-200 dark:border-white/[0.07] space-y-2.5">
                    <p className="text-xs text-slate-500 dark:text-[#94A3B8] leading-relaxed">
                      No monthly budgets are configured for this period yet. Add category caps on
                      the Budgets page to receive variance observations here.
                    </p>
                    <Button variant="secondary" size="sm" onClick={() => onNavigate('budgets')}>
                      Set Monthly Budgets
                    </Button>
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Row 3: Spending Trend Analysis (Chart + AI Pattern Observations) */}
          <section
            aria-label="Spending trend analysis"
            className="min-w-0 bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.045),0_1px_2px_rgba(0,0,0,0.28)] rounded-2xl p-4 sm:p-6 space-y-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-lg bg-[#8B5CF6]/12 flex items-center justify-center shrink-0">
                  <TrendingUp className="w-4 h-4 text-violet-600 dark:text-[#A78BFA]" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">Spending Trend Analysis</h3>
                  <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                    Observed patterns across {activeBasis.periodLabel}
                  </p>
                </div>
              </div>

              {summary.expenseDeltaPercent !== null && (
                <p
                  className={`text-xs font-mono tabular-nums font-medium ${
                    summary.expenseDeltaPercent <= 0
                      ? 'text-emerald-600 dark:text-[#22C55E]'
                      : 'text-amber-600 dark:text-amber-300'
                  }`}
                >
                  {summary.expenseDeltaPercent >= 0 ? '+' : ''}
                  {formatPercent(summary.expenseDeltaPercent, 1)} expenses vs {comparisonLabel}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Grounding Mini Trend Chart */}
              <div className="lg:col-span-5 min-w-0 space-y-2">
                <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                  {dateFilter.preset === 'custom'
                    ? 'Spending pace inside selected date range'
                    : 'Recent monthly expense trajectory'}
                </p>
                <div className="h-52 w-full min-w-0">
                  {trendSeries.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={trendSeries}
                        margin={{ top: 8, right: 6, left: -8, bottom: 0 }}
                      >
                        <CartesianGrid
                          stroke={chartTheme.gridStroke}
                          strokeDasharray="3 3"
                          vertical={false}
                        />
                        <XAxis
                          dataKey="label"
                          tick={{ fill: chartTheme.axisTickFill, fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          tickFormatter={(val: number) => formatCompactCurrency(val, currency)}
                          tick={{ fill: chartTheme.axisTickFill, fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                          width={50}
                        />
                        <Tooltip
                          cursor={{ fill: chartTheme.cursorFill }}
                          contentStyle={chartTheme.tooltipStyle}
                          labelStyle={chartTheme.tooltipLabelStyle}
                          itemStyle={chartTheme.tooltipItemStyle}
                          formatter={(value) => [
                            formatCurrency(Number(value ?? 0), currency),
                            'Expenses',
                          ]}
                        />
                        <Bar dataKey="expenses" radius={[5, 5, 0, 0]} maxBarSize={34}>
                          {trendSeries.map((entry) => (
                            <Cell
                              key={entry.key}
                              fill={
                                entry.isSelectedPeriod
                                  ? '#8B5CF6'
                                  : chartTheme.isDark
                                  ? '#334155'
                                  : '#CBD5E1'
                              }
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-full flex items-center justify-center text-xs text-slate-500 dark:text-[#94A3B8]">
                      Not enough timeline points to plot a trend chart yet.
                    </div>
                  )}
                </div>
              </div>

              {/* AI Spending Pattern Takeaways */}
              <div className="lg:col-span-7">
                <ul className="divide-y divide-slate-200 dark:divide-white/[0.07]">
                  {result.report.spendingPatterns.map((pattern, idx) => {
                    const SentimentIcon =
                      pattern.sentiment === 'positive'
                        ? CheckCircle2
                        : pattern.sentiment === 'attention'
                        ? AlertTriangle
                        : Info;
                    const toneClass =
                      pattern.sentiment === 'positive'
                        ? 'text-emerald-600 dark:text-[#22C55E]'
                        : pattern.sentiment === 'attention'
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-blue-600 dark:text-[#60A5FA]';
                    const toneLabel =
                      pattern.sentiment === 'positive'
                        ? 'Positive trend'
                        : pattern.sentiment === 'attention'
                        ? 'Watch closely'
                        : 'Observed pattern';

                    return (
                      <li
                        key={`${pattern.title}-${idx}`}
                        className="py-3.5 first:pt-0 last:pb-0 space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4 className="text-sm font-semibold text-slate-900 dark:text-white">{pattern.title}</h4>
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs font-medium ${toneClass}`}
                          >
                            <SentimentIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            {toneLabel}
                          </span>
                        </div>
                        <p className="text-xs sm:text-sm text-slate-500 dark:text-[#94A3B8] leading-relaxed">
                          {pattern.detail}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          </section>

          {/* Row 4: Unusual Transaction Review & Educational Savings Suggestions */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Card 5: Unusual Transaction Review */}
            <section
              aria-label="Unusual transaction review"
              className="lg:col-span-6 min-w-0 bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.045),0_1px_2px_rgba(0,0,0,0.28)] rounded-2xl p-4 sm:p-6 flex flex-col justify-between gap-4"
            >
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="w-9 h-9 rounded-lg bg-amber-500/12 flex items-center justify-center shrink-0">
                      <SearchCheck className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                    </span>
                    <div>
                      <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                        Unusual Transaction Review
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                        Items differing from normal recorded patterns
                      </p>
                    </div>
                  </div>
                  <span
                    className={`text-xs font-medium font-mono tabular-nums ${
                      result.report.unusualTransactions.items.length > 0
                        ? 'text-amber-600 dark:text-amber-300'
                        : 'text-emerald-600 dark:text-[#22C55E]'
                    }`}
                  >
                    {result.report.unusualTransactions.items.length > 0
                      ? `${result.report.unusualTransactions.items.length} item${
                          result.report.unusualTransactions.items.length === 1 ? '' : 's'
                        } to review`
                      : 'None flagged'}
                  </span>
                </div>

                <p className="text-sm text-slate-700 dark:text-[#CBD5E1] leading-relaxed">
                  {result.report.unusualTransactions.summary}
                </p>

                {result.report.unusualTransactions.items.length > 0 ? (
                  <ul className="divide-y divide-slate-200 dark:divide-white/[0.07]">
                    {result.report.unusualTransactions.items.map((item, idx) => (
                      <li
                        key={`${item.date}-${item.title}-${idx}`}
                        className="py-4 first:pt-1 last:pb-0 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {item.title}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                              {item.category} ·{' '}
                              <span className="font-mono tabular-nums">
                                {formatDisplayDate(item.date)}
                              </span>
                            </p>
                          </div>
                          <span className="text-sm font-mono tabular-nums font-semibold text-amber-600 dark:text-amber-300 shrink-0">
                            {formatCurrency(item.amount, currency)}
                          </span>
                        </div>
                        <p className="text-xs text-slate-700 dark:text-[#CBD5E1] leading-relaxed">{item.reason}</p>
                        <p className="flex items-start gap-2 text-[11px] text-slate-500 dark:text-[#94A3B8]">
                          <ShieldAlert
                            className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <span>{item.reviewNote}</span>
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="pt-3 border-t border-slate-200 dark:border-white/[0.07] flex items-start gap-2.5 text-xs text-slate-500 dark:text-[#94A3B8]">
                    <CheckCircle2
                      className="w-4 h-4 text-emerald-600 dark:text-[#22C55E] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span className="leading-relaxed">
                      Every transaction in {activeBasis.periodLabel} sits within your typical range.
                      Any future outliers will appear here strictly as neutral items to review, not
                      confirmed fraud.
                    </span>
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-white/[0.07] flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-500 dark:text-[#64748B]">
                  Outlier review is informational and never modifies your ledger.
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('transactions')}
                  className="inline-flex items-center min-h-[36px] font-medium text-violet-600 dark:text-[#A78BFA] hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
                >
                  Open ledger
                </button>
              </div>
            </section>

            {/* Card 6: Educational Savings Suggestions */}
            <section
              aria-label="Educational savings suggestions"
              className="lg:col-span-6 min-w-0 bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.045),0_1px_2px_rgba(0,0,0,0.28)] rounded-2xl p-4 sm:p-6 flex flex-col justify-between gap-5"
            >
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-lg bg-[#22C55E]/12 flex items-center justify-center shrink-0">
                      <Lightbulb className="w-4 h-4 text-emerald-600 dark:text-[#22C55E]" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                        Educational Savings Suggestions
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                        Practical planning ideas · Impacts are estimates only
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('simulator')}
                    className="inline-flex items-center min-h-[36px] text-xs font-medium text-violet-600 dark:text-[#A78BFA] hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    Try What-If Simulator
                  </button>
                </div>

                <ol className="divide-y divide-slate-200 dark:divide-white/[0.07]">
                  {result.report.savingsSuggestions.map((step, idx) => (
                    <li
                      key={`${step.action}-${idx}`}
                      className="py-3.5 first:pt-1 last:pb-0 space-y-1.5"
                    >
                      <p className="text-sm font-medium text-slate-900 dark:text-white">
                        <span className="font-mono tabular-nums text-slate-500 dark:text-[#94A3B8] mr-1.5">
                          0{idx + 1}.
                        </span>
                        {step.action}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-[#94A3B8] leading-relaxed">{step.rationale}</p>
                      <p className="text-xs font-medium text-emerald-600 dark:text-[#22C55E] font-mono tabular-nums">
                        {step.estimatedImpact}
                      </p>
                    </li>
                  ))}
                </ol>
              </div>

              {/* Concept Spotlight & Educational Disclaimer */}
              <div className="pt-4 border-t border-slate-200 dark:border-white/[0.07] space-y-3">
                <div className="space-y-1">
                  <p className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-600 dark:text-[#A78BFA]">
                    <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    Concept Spotlight · {result.report.learningConcept.topic}
                  </p>
                  <p className="text-xs text-slate-700 dark:text-[#CBD5E1] leading-relaxed">
                    {result.report.learningConcept.explanation}
                  </p>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-[#64748B] leading-relaxed">
                  {result.report.disclaimer ||
                    'All suggestions and projections are mathematical estimates for financial education only, based solely on your recorded transactions. SpendSense AI does not provide investment, credit, loan, tax, or financial product advice.'}
                </p>
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
