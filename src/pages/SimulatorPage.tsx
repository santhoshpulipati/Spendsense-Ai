import {
  ArrowRight,
  Calendar,
  PiggyBank,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Target,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DashboardSkeleton } from '../components/common/StateFeedback';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { useAuth } from '../hooks/useAuth';
import type {
  CategorySpendPoint,
  CurrencyCode,
  ExpenseCategory,
  FinancialSummary,
  SavingsGoal,
} from '../types/finance';
import { getChartTheme } from '../utils/chartTheme';
import {
  CATEGORY_COLORS,
  EXPENSE_CATEGORIES,
  formatCompactCurrency,
  formatCurrency,
  formatPercent,
} from '../utils/formatters';

interface SimulatorPageProps {
  loading: boolean;
  summary: FinancialSummary;
  categoryBreakdown: CategorySpendPoint[];
  goals: SavingsGoal[];
  currency: CurrencyCode;
}

interface ProjectionTooltipPayload {
  name?: string;
  value?: number;
  color?: string;
}

function ProjectionTooltip({
  active,
  payload,
  label,
  currency,
}: {
  active?: boolean;
  payload?: ProjectionTooltipPayload[];
  label?: string;
  currency: CurrencyCode;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const baseline = payload.find((p) => p.name === 'Current Baseline')?.value ?? 0;
  const simulated = payload.find((p) => p.name === 'Simulated Scenario')?.value ?? 0;
  const diff = simulated - baseline;

  return (
    <div className="bg-white dark:bg-[#0B1020] border border-slate-200 dark:border-white/[0.12] rounded-lg px-3.5 py-3 shadow-xl text-xs space-y-1.5 min-w-[185px] max-w-[calc(100vw-2rem)]">
      <p className="font-semibold text-slate-900 dark:text-white pb-1 border-b border-slate-200 dark:border-white/[0.08]">{label}</p>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-500 dark:text-[#94A3B8]">Current Baseline</span>
        <span className="font-mono tabular-nums text-slate-700 dark:text-[#CBD5E1]">
          {formatCurrency(baseline, currency)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-500 dark:text-[#94A3B8]">Simulated Scenario</span>
        <span
          className={`font-mono tabular-nums font-medium ${
            diff >= 0 ? 'text-emerald-600 dark:text-[#22C55E]' : 'text-rose-600 dark:text-rose-400'
          }`}
        >
          {formatCurrency(simulated, currency)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 pt-1 border-t border-slate-200 dark:border-white/[0.08]">
        <span className="text-slate-700 dark:text-[#CBD5E1]">Cumulative Diff</span>
        <span
          className={`font-mono tabular-nums font-semibold ${
            diff > 0 ? 'text-emerald-600 dark:text-[#22C55E]' : diff < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'
          }`}
        >
          {diff >= 0 ? '+' : ''}
          {formatCurrency(diff, currency)}
        </span>
      </div>
    </div>
  );
}

export function SimulatorPage({
  loading,
  summary,
  categoryBreakdown,
  goals,
  currency,
}: SimulatorPageProps) {
  const { resolvedTheme } = useAuth();
  const chartTheme = getChartTheme(resolvedTheme);

  const actualSpendByCategory = useMemo(() => {
    const map = new Map<ExpenseCategory, number>();
    for (const cat of EXPENSE_CATEGORIES) {
      map.set(cat, 0);
    }
    for (const pt of categoryBreakdown) {
      map.set(pt.category, pt.spent);
    }
    return map;
  }, [categoryBreakdown]);

  // Pick a sensible initial category: Dining & Groceries if it has spend, else highest-spending category
  const initialCategory = useMemo<ExpenseCategory>(() => {
    const foodSpend = actualSpendByCategory.get('Dining & Groceries') ?? 0;
    if (foodSpend > 0) return 'Dining & Groceries';
    const topSpent = categoryBreakdown.find((c) => c.spent > 0);
    return topSpent?.category ?? 'Dining & Groceries';
  }, [actualSpendByCategory, categoryBreakdown]);

  const [selectedCategory, setSelectedCategory] =
    useState<ExpenseCategory>(initialCategory);

  // Hypothetical overrides per category (strictly in-memory — never touches Firestore)
  const [hypotheticalMap, setHypotheticalMap] = useState<
    Partial<Record<ExpenseCategory, number>>
  >({});

  // Optional planning baseline when a category has ₹0 actual spend
  const [customBaselineMap, setCustomBaselineMap] = useState<
    Partial<Record<ExpenseCategory, number>>
  >({});

  // Sync initial selection once data finishes loading if user hasn't edited anything yet
  useEffect(() => {
    if (Object.keys(hypotheticalMap).length === 0) {
      setSelectedCategory(initialCategory);
    }
  }, [initialCategory, hypotheticalMap]);

  const actualCategoryExpense = actualSpendByCategory.get(selectedCategory) ?? 0;
  const usingCustomBaseline =
    actualCategoryExpense === 0 &&
    (customBaselineMap[selectedCategory] ?? 0) > 0;
  const currentCategoryExpense =
    actualCategoryExpense > 0
      ? actualCategoryExpense
      : customBaselineMap[selectedCategory] ?? 0;

  const hypotheticalCategoryExpense =
    hypotheticalMap[selectedCategory] !== undefined
      ? hypotheticalMap[selectedCategory]!
      : currentCategoryExpense;

  const sliderMax = useMemo(() => {
    const base = Math.max(
      currentCategoryExpense,
      hypotheticalCategoryExpense,
      currency === 'INR' ? 10000 : 1000
    );
    return Math.ceil((base * 1.5) / 100) * 100;
  }, [currentCategoryExpense, hypotheticalCategoryExpense, currency]);

  const sliderStep = currency === 'INR' ? 100 : 10;

  const setSelectedHypothetical = (value: number) => {
    const clamped = Math.max(0, Math.min(100_000_000, Math.round(value * 100) / 100));
    setHypotheticalMap((prev) => ({
      ...prev,
      [selectedCategory]: clamped,
    }));
  };

  const applyPercentAdjustment = (deltaPct: number) => {
    const next = Math.max(0, Math.round(currentCategoryExpense * (1 + deltaPct)));
    setSelectedHypothetical(next);
  };

  const resetSelectedCategory = () => {
    setHypotheticalMap((prev) => {
      const next = { ...prev };
      delete next[selectedCategory];
      return next;
    });
  };

  const resetAllScenarios = () => {
    setHypotheticalMap({});
    setCustomBaselineMap({});
  };

  // Calculations for the currently focused category
  const selectedMonthlyDiff =
    Math.round((currentCategoryExpense - hypotheticalCategoryExpense) * 100) / 100;
  const selectedAnnualDiff = Math.round(selectedMonthlyDiff * 12 * 100) / 100;
  const selectedChangePct =
    currentCategoryExpense > 0
      ? ((hypotheticalCategoryExpense - currentCategoryExpense) /
          currentCategoryExpense) *
        100
      : 0;

  // Combined impact across all adjusted categories (if user adjusted more than one)
  const adjustedCategories = useMemo(() => {
    return EXPENSE_CATEGORIES.map((category) => {
      const actual = actualSpendByCategory.get(category) ?? 0;
      const baseline = actual > 0 ? actual : customBaselineMap[category] ?? 0;
      const hypothetical =
        hypotheticalMap[category] !== undefined
          ? hypotheticalMap[category]!
          : baseline;
      const monthlyDiff = Math.round((baseline - hypothetical) * 100) / 100;
      return {
        category,
        baseline,
        hypothetical,
        monthlyDiff,
        annualDiff: Math.round(monthlyDiff * 12 * 100) / 100,
      };
    }).filter((item) => Math.abs(item.monthlyDiff) >= 0.01);
  }, [actualSpendByCategory, customBaselineMap, hypotheticalMap]);

  const totalMonthlyDiff = useMemo(
    () =>
      Math.round(
        adjustedCategories.reduce((sum, item) => sum + item.monthlyDiff, 0) * 100
      ) / 100,
    [adjustedCategories]
  );
  const totalAnnualDiff = Math.round(totalMonthlyDiff * 12 * 100) / 100;

  // Overall projected monthly finances (baseline vs simulated)
  const baselineMonthlyExpenses = summary.monthlyExpenses;
  const projectedMonthlyExpenses = Math.max(
    0,
    Math.round((baselineMonthlyExpenses - totalMonthlyDiff) * 100) / 100
  );
  const baselineMonthlySavings = summary.savingsAmount;
  const projectedNetCashflow =
    Math.round((summary.netCashflow + totalMonthlyDiff) * 100) / 100;
  const projectedMonthlySavings = Math.max(0, projectedNetCashflow);

  const baselineSavingsRate =
    summary.monthlyIncome > 0
      ? Math.max(0, (baselineMonthlySavings / summary.monthlyIncome) * 100)
      : 0;
  const projectedSavingsRate =
    summary.monthlyIncome > 0
      ? Math.max(0, (projectedMonthlySavings / summary.monthlyIncome) * 100)
      : 0;

  // 12-month cumulative savings projection series (linear 0% return estimate)
  const twelveMonthSeries = useMemo(() => {
    const startBaseline = baselineMonthlySavings;
    const startSimulated =
      baselineMonthlySavings > 0 || summary.monthlyIncome > 0
        ? projectedMonthlySavings
        : Math.max(0, totalMonthlyDiff);

    return Array.from({ length: 12 }, (_, idx) => {
      const monthNum = idx + 1;
      return {
        label: `M${monthNum}`,
        monthLabel: `Month ${monthNum}`,
        baseline: Math.round(startBaseline * monthNum * 100) / 100,
        simulated: Math.round(startSimulated * monthNum * 100) / 100,
      };
    });
  }, [
    baselineMonthlySavings,
    projectedMonthlySavings,
    summary.monthlyIncome,
    totalMonthlyDiff,
  ]);

  // Side-by-side monthly comparison chart data
  const comparisonBarData = useMemo(
    () => [
      {
        metric: selectedCategory.split(' ')[0],
        Current: currentCategoryExpense,
        Simulated: hypotheticalCategoryExpense,
      },
      {
        metric: 'Total Spend',
        Current: baselineMonthlyExpenses,
        Simulated: projectedMonthlyExpenses,
      },
      {
        metric: 'Monthly Savings',
        Current: baselineMonthlySavings,
        Simulated: projectedMonthlySavings,
      },
    ],
    [
      selectedCategory,
      currentCategoryExpense,
      hypotheticalCategoryExpense,
      baselineMonthlyExpenses,
      projectedMonthlyExpenses,
      baselineMonthlySavings,
      projectedMonthlySavings,
    ]
  );

  // Optional goal impact preview for the user's primary active savings goal
  const primaryActiveGoal = useMemo(
    () =>
      goals.find(
        (g) => g.status !== 'completed' && g.targetAmount - g.currentAmount > 0
      ) ?? null,
    [goals]
  );

  const goalImpact = useMemo(() => {
    if (!primaryActiveGoal || totalMonthlyDiff <= 0) return null;
    const remaining = Math.max(
      0,
      primaryActiveGoal.targetAmount - primaryActiveGoal.currentAmount
    );
    const currentPace = primaryActiveGoal.monthlyContribution;
    const newPace = currentPace + totalMonthlyDiff;
    const currentMonths =
      currentPace > 0 ? Math.ceil(remaining / currentPace) : null;
    const newMonths = newPace > 0 ? Math.ceil(remaining / newPace) : null;
    const monthsSaved =
      currentMonths !== null && newMonths !== null
        ? Math.max(0, currentMonths - newMonths)
        : null;
    return {
      goalName: primaryActiveGoal.name,
      remaining,
      currentMonths,
      newMonths,
      monthsSaved,
      newPace,
    };
  }, [primaryActiveGoal, totalMonthlyDiff]);

  if (loading) {
    return <DashboardSkeleton />;
  }

  const isSavingMore = totalMonthlyDiff > 0;
  const isSpendingMore = totalMonthlyDiff < 0;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
              Financial What-If Simulator
            </h2>
            <Badge tone="violet">Planning Estimate · Read-Only</Badge>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-[#94A3B8]">
            Test how adjusting your planned monthly expenses affects potential monthly
            and annual savings—without modifying any real transactions.
          </p>
        </div>

        {(adjustedCategories.length > 0 || Object.keys(customBaselineMap).length > 0) && (
          <Button
            variant="outline"
            size="sm"
            onClick={resetAllScenarios}
            leftIcon={<RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />}
          >
            Reset Simulator
          </Button>
        )}
      </div>

      {/* Main Split: Interactive Controls (Left) + Instant Results & Projections (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Panel: Category Selector + Interactive Slider & Number Input */}
        <section
          aria-label="What-if spending controls"
          className="lg:col-span-5 min-w-0 bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.24)] rounded-xl p-4 sm:p-6 space-y-6"
        >
          {/* Step 1: Select Expense Category */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-[#94A3B8]">
                1. Select Expense Category
              </span>
              <span className="text-[11px] text-slate-500 dark:text-[#64748B]">
                {summary.activeMonthLabel}
              </span>
            </div>

            <div className="grid grid-cols-1 min-[375px]:grid-cols-2 gap-2">
              {EXPENSE_CATEGORIES.map((cat) => {
                const isSelected = selectedCategory === cat;
                const spent = actualSpendByCategory.get(cat) ?? 0;
                const isAdjusted =
                  hypotheticalMap[cat] !== undefined &&
                  Math.abs(
                    (spent > 0 ? spent : customBaselineMap[cat] ?? 0) -
                      hypotheticalMap[cat]!
                  ) >= 0.01;
                const dotColor = CATEGORY_COLORS[cat] ?? '#64748B';

                return (
                  <button
                    key={cat}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedCategory(cat)}
                    className={`min-w-0 min-h-[48px] text-left px-3 py-2.5 rounded-lg border transition-colors ${
                      isSelected
                        ? 'bg-violet-50 dark:bg-[#8B5CF6]/15 border-violet-400 dark:border-[#8B5CF6]/50 text-slate-900 dark:text-white'
                        : 'bg-slate-50/80 dark:bg-[#0B1020]/70 border-slate-200 dark:border-white/[0.07] text-slate-700 dark:text-[#CBD5E1] hover:border-slate-300 dark:hover:border-white/[0.16] hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium truncate">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: dotColor }}
                          aria-hidden="true"
                        />
                        <span className="truncate">{cat}</span>
                      </span>
                      {isAdjusted && (
                        <span
                          className="w-1.5 h-1.5 rounded-full bg-[#22C55E] shrink-0"
                          title="Adjusted in scenario"
                          aria-label="Adjusted"
                        />
                      )}
                    </div>
                    <p className="mt-1 text-[11px] font-mono tabular-nums text-slate-500 dark:text-[#94A3B8]">
                      {formatCurrency(spent, currency)}/mo
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Current vs Hypothetical Monthly Expense */}
          <div className="pt-5 border-t border-slate-200 dark:border-white/[0.07] space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-[#94A3B8]">
                2. Adjust {selectedCategory}
              </span>
              {hypotheticalMap[selectedCategory] !== undefined && (
                <button
                  type="button"
                  onClick={resetSelectedCategory}
                  className="text-[11px] font-medium text-violet-600 dark:text-[#A78BFA] hover:text-slate-900 dark:hover:text-white transition-colors"
                >
                  Reset category
                </button>
              )}
            </div>

            {/* Current Monthly Expense Card */}
            <div className="rounded-xl bg-slate-50 dark:bg-[#0B1020] border border-slate-200 dark:border-white/[0.08] p-3.5 sm:p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-slate-500 dark:text-[#94A3B8]">
                  Current Monthly {selectedCategory}
                </span>
                <Badge tone={usingCustomBaseline ? 'blue' : 'neutral'}>
                  {usingCustomBaseline ? 'Planning Baseline' : 'From Ledger'}
                </Badge>
              </div>

              {actualCategoryExpense > 0 ? (
                <p className="text-2xl font-semibold text-slate-900 dark:text-white font-mono tabular-nums">
                  {formatCurrency(actualCategoryExpense, currency)}
                </p>
              ) : (
                <div className="space-y-2">
                  <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                    No expense recorded in {selectedCategory} for {summary.activeMonthLabel}.
                    Enter a sample current monthly spend below to model a scenario:
                  </p>
                  <div className="flex items-center gap-2">
                    <label htmlFor="sim-custom-baseline" className="sr-only">
                      Assumed current monthly expense for {selectedCategory}
                    </label>
                    <input
                      id="sim-custom-baseline"
                      type="number"
                      min="0"
                      step={sliderStep}
                      value={customBaselineMap[selectedCategory] ?? ''}
                      onChange={(e) => {
                        const raw = e.target.value;
                        const num = raw === '' ? 0 : Math.max(0, Number(raw));
                        setCustomBaselineMap((prev) => ({
                          ...prev,
                          [selectedCategory]: num,
                        }));
                        setHypotheticalMap((prev) => ({
                          ...prev,
                          [selectedCategory]: Math.round(num * 0.8),
                        }));
                      }}
                      placeholder={currency === 'INR' ? 'e.g., 5000' : 'e.g., 500'}
                      className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-white dark:bg-[#151C2E] border border-slate-300 dark:border-white/[0.1] text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-[#64748B] font-mono tabular-nums focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/20 focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Hypothetical New Monthly Expense Slider + Number Input */}
            <div className="rounded-xl bg-slate-50 dark:bg-[#0B1020] border border-violet-300 dark:border-[#8B5CF6]/30 p-4 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <label
                  htmlFor="sim-hypothetical-input"
                  className="text-xs font-medium text-slate-800 dark:text-[#E2E8F0]"
                >
                  Hypothetical New Monthly Expense
                </label>
                {currentCategoryExpense > 0 && (
                  <span
                    className={`text-xs font-mono tabular-nums font-medium ${
                      selectedChangePct < 0
                        ? 'text-emerald-600 dark:text-[#22C55E]'
                        : selectedChangePct > 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-500 dark:text-[#94A3B8]'
                    }`}
                  >
                    {selectedChangePct > 0 ? '+' : ''}
                    {formatPercent(selectedChangePct, 0)}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3">
                <span className="text-xs font-mono text-slate-500 dark:text-[#94A3B8] shrink-0">
                  {currency}
                </span>
                <input
                  id="sim-hypothetical-input"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  max={100_000_000}
                  step={sliderStep}
                  value={hypotheticalCategoryExpense}
                  onChange={(e) => {
                    const val = e.target.value === '' ? 0 : Number(e.target.value);
                    if (Number.isFinite(val)) {
                      setSelectedHypothetical(val);
                    }
                  }}
                  className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-white dark:bg-[#151C2E] border border-slate-300 dark:border-white/[0.1] text-base font-semibold text-slate-900 dark:text-white font-mono tabular-nums focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/20 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="sim-hypothetical-slider" className="sr-only">
                  Adjust hypothetical monthly {selectedCategory} expense slider
                </label>
                <input
                  id="sim-hypothetical-slider"
                  type="range"
                  min={0}
                  max={sliderMax}
                  step={sliderStep}
                  value={Math.min(sliderMax, hypotheticalCategoryExpense)}
                  onChange={(e) => setSelectedHypothetical(Number(e.target.value))}
                  className="w-full h-2.5 rounded-lg appearance-none bg-slate-200 dark:bg-[#151C2E] accent-[#8B5CF6] cursor-pointer"
                />
                <div className="flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums text-slate-500 dark:text-[#64748B]">
                  <span>{formatCompactCurrency(0, currency)}</span>
                  <span className="truncate">
                    Current: {formatCompactCurrency(currentCategoryExpense, currency)}
                  </span>
                  <span>{formatCompactCurrency(sliderMax, currency)}</span>
                </div>
              </div>

              {/* Quick Adjustment Presets */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {[
                  { label: '-30%', delta: -0.3 },
                  { label: '-20%', delta: -0.2 },
                  { label: '-10%', delta: -0.1 },
                  { label: '0%', delta: 0 },
                  { label: '+10%', delta: 0.1 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    disabled={currentCategoryExpense <= 0}
                    onClick={() => applyPercentAdjustment(preset.delta)}
                    className="px-2.5 py-1.5 min-h-[36px] sm:min-h-[32px] rounded-md text-[11px] font-mono font-medium bg-white dark:bg-[#151C2E] border border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-[#CBD5E1] hover:text-slate-900 dark:hover:text-white hover:border-[#8B5CF6]/50 disabled:opacity-40 transition-colors"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Category-Specific Difference Summary */}
            <div className="rounded-xl bg-slate-50 dark:bg-[#0B1020] border border-slate-200 dark:border-white/[0.07] px-3.5 sm:px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <p className="text-slate-500 dark:text-[#94A3B8]">{selectedCategory} Monthly Diff</p>
                <p
                  className={`mt-0.5 text-sm font-mono tabular-nums font-semibold ${
                    selectedMonthlyDiff > 0
                      ? 'text-emerald-600 dark:text-[#22C55E]'
                      : selectedMonthlyDiff < 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {selectedMonthlyDiff > 0 ? '+' : ''}
                  {formatCurrency(selectedMonthlyDiff, currency)}/mo
                </p>
              </div>
              <div className="text-right">
                <p className="text-slate-500 dark:text-[#94A3B8]">Annual Diff (×12)</p>
                <p
                  className={`mt-0.5 text-sm font-mono tabular-nums font-semibold ${
                    selectedAnnualDiff > 0
                      ? 'text-emerald-600 dark:text-[#22C55E]'
                      : selectedAnnualDiff < 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {selectedAnnualDiff > 0 ? '+' : ''}
                  {formatCurrency(selectedAnnualDiff, currency)}/yr
                </p>
              </div>
            </div>

            {/* Active Multi-Category Adjustments List */}
            {adjustedCategories.length > 1 && (
              <div className="pt-3 border-t border-slate-200 dark:border-white/[0.07] space-y-2">
                <p className="text-[11px] font-medium text-slate-500 dark:text-[#94A3B8]">
                  Combined adjustments ({adjustedCategories.length} categories)
                </p>
                <ul className="space-y-1.5">
                  {adjustedCategories.map((item) => (
                    <li
                      key={item.category}
                      className="flex items-center justify-between text-xs bg-slate-50 dark:bg-[#0B1020]/60 border border-slate-200/70 dark:border-transparent rounded-lg px-3 py-1.5"
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedCategory(item.category)}
                        className="text-slate-800 dark:text-[#E2E8F0] hover:text-slate-900 dark:hover:text-white truncate"
                      >
                        {item.category}
                      </button>
                      <span
                        className={`font-mono tabular-nums font-medium shrink-0 ${
                          item.monthlyDiff > 0 ? 'text-emerald-600 dark:text-[#22C55E]' : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {item.monthlyDiff > 0 ? '+' : ''}
                        {formatCurrency(item.monthlyDiff, currency)}/mo
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>

        {/* Right Panel: Instant Results + Interactive Projection Charts */}
        <div className="lg:col-span-7 min-w-0 space-y-6">
          {/* 4 Instant Impact Summary Cards */}
          <section
            aria-label="Simulated savings impact summary"
            className="grid grid-cols-1 min-[375px]:grid-cols-2 gap-3 sm:gap-4"
          >
            <article className="min-w-0 bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.24)] rounded-xl p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500 dark:text-[#94A3B8]">
                  Potential Monthly Difference
                </span>
                <span
                  className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                    isSpendingMore
                      ? 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
                      : 'bg-[#22C55E]/12 text-emerald-600 dark:text-[#22C55E]'
                  }`}
                >
                  {isSpendingMore ? (
                    <TrendingDown className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </span>
              </div>
              <p
                className={`text-lg min-[375px]:text-xl sm:text-2xl font-semibold font-mono tabular-nums truncate ${
                  isSavingMore
                    ? 'text-emerald-600 dark:text-[#22C55E]'
                    : isSpendingMore
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {totalMonthlyDiff > 0 ? '+' : ''}
                {formatCurrency(totalMonthlyDiff, currency)}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                {isSavingMore
                  ? 'Potential monthly savings increase'
                  : isSpendingMore
                  ? 'Additional monthly outflow'
                  : 'Move the slider to model impact'}
              </p>
            </article>

            <article className="min-w-0 bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.24)] rounded-xl p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500 dark:text-[#94A3B8]">
                  Potential Annual Difference
                </span>
                <span className="w-7 h-7 rounded-lg bg-[#8B5CF6]/15 text-violet-600 dark:text-[#A78BFA] flex items-center justify-center shrink-0">
                  <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
              </div>
              <p
                className={`text-lg min-[375px]:text-xl sm:text-2xl font-semibold font-mono tabular-nums truncate ${
                  isSavingMore
                    ? 'text-emerald-600 dark:text-[#22C55E]'
                    : isSpendingMore
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {totalAnnualDiff > 0 ? '+' : ''}
                {formatCurrency(totalAnnualDiff, currency)}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                12-month simple projection (estimate)
              </p>
            </article>

            <article className="min-w-0 bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.24)] rounded-xl p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500 dark:text-[#94A3B8]">
                  Projected Monthly Savings
                </span>
                <span className="w-7 h-7 rounded-lg bg-[#3B82F6]/15 text-blue-600 dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                  <PiggyBank className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
              </div>
              <p className="text-lg min-[375px]:text-xl sm:text-2xl font-semibold text-slate-900 dark:text-white font-mono tabular-nums truncate">
                {formatCurrency(projectedMonthlySavings, currency)}
              </p>
              <div className="flex flex-wrap items-center gap-1 text-[11px] text-slate-500 dark:text-[#94A3B8] font-mono tabular-nums">
                <span>Now {formatCurrency(baselineMonthlySavings, currency)}</span>
                <ArrowRight className="w-3 h-3 text-slate-500 dark:text-[#64748B] shrink-0" aria-hidden="true" />
                <span className="text-slate-700 dark:text-[#CBD5E1]">
                  {summary.monthlyIncome > 0
                    ? `${formatPercent(projectedSavingsRate, 1)} rate`
                    : 'Est. monthly'}
                </span>
              </div>
            </article>

            <article className="min-w-0 bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.24)] rounded-xl p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500 dark:text-[#94A3B8]">
                  Savings Rate Shift
                </span>
                <span className="w-7 h-7 rounded-lg bg-[#8B5CF6]/15 text-violet-600 dark:text-[#A78BFA] flex items-center justify-center shrink-0">
                  <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
              </div>
              <p className="text-lg min-[375px]:text-xl sm:text-2xl font-semibold text-slate-900 dark:text-white font-mono tabular-nums truncate">
                {summary.monthlyIncome > 0
                  ? formatPercent(projectedSavingsRate, 1)
                  : formatCurrency(Math.max(0, totalAnnualDiff), currency)}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] font-mono tabular-nums">
                {summary.monthlyIncome > 0
                  ? `Baseline ${formatPercent(baselineSavingsRate, 1)} (${
                      projectedSavingsRate - baselineSavingsRate >= 0 ? '+' : ''
                    }${formatPercent(projectedSavingsRate - baselineSavingsRate, 1)})`
                  : '12-month added savings potential'}
              </p>
            </article>
          </section>

          {/* Chart 1: 12-Month Cumulative Savings Trajectory */}
          <section
            aria-label="12-month projected savings impact chart"
            className="min-w-0 bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.24)] rounded-xl p-4 sm:p-6 space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  12-Month Projected Savings Trajectory
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-[#94A3B8]">
                  Cumulative savings comparison over 12 months (linear estimate, 0%
                  return)
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3.5 text-xs text-slate-500 dark:text-[#94A3B8]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-0.5 bg-[#3B82F6]" aria-hidden="true" />
                  Current Baseline
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className={`w-2.5 h-0.5 ${
                      isSpendingMore ? 'bg-rose-500 dark:bg-rose-400' : 'bg-[#22C55E]'
                    }`}
                    aria-hidden="true"
                  />
                  Simulated
                </span>
              </div>
            </div>

            {!twelveMonthSeries.some((pt) => pt.baseline !== 0 || pt.simulated !== 0) ? (
              <div className="h-[230px] sm:h-[260px] rounded-xl bg-slate-50/70 dark:bg-[#0B1020]/50 border border-dashed border-slate-200 dark:border-white/[0.08] flex flex-col items-center justify-center text-center px-5 space-y-1.5">
                <p className="text-sm font-medium text-slate-700 dark:text-[#CBD5E1]">
                  No projection data yet
                </p>
                <p className="text-xs text-slate-500 dark:text-[#94A3B8] max-w-sm">
                  Add income or expense transactions, or enter a simulated adjustment on the left to
                  visualize a 12-month savings projection.
                </p>
              </div>
            ) : (
              <div className="h-[230px] sm:h-[260px] w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={twelveMonthSeries}
                    margin={{ top: 10, right: 6, left: -8, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="simBaselineFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.18} />
                        <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="simScenarioFill" x1="0" y1="0" x2="0" y2="1">
                        <stop
                          offset="5%"
                          stopColor={isSpendingMore ? '#F43F5E' : '#22C55E'}
                          stopOpacity={0.26}
                        />
                        <stop
                          offset="95%"
                          stopColor={isSpendingMore ? '#F43F5E' : '#22C55E'}
                          stopOpacity={0}
                        />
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
                      interval="preserveStartEnd"
                    />
                    <YAxis
                      stroke={chartTheme.axisTickFill}
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      width={50}
                      tickFormatter={(v: number) => formatCompactCurrency(v, currency)}
                    />
                    <Tooltip
                      content={<ProjectionTooltip currency={currency} />}
                      cursor={{ stroke: chartTheme.cursorStroke, strokeWidth: 1 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="baseline"
                      name="Current Baseline"
                      stroke="#3B82F6"
                      strokeWidth={1.8}
                      strokeDasharray="4 4"
                      fill="url(#simBaselineFill)"
                    />
                    <Area
                      type="monotone"
                      dataKey="simulated"
                      name="Simulated Scenario"
                      stroke={isSpendingMore ? '#F43F5E' : '#22C55E'}
                      strokeWidth={2.4}
                      fill="url(#simScenarioFill)"
                      activeDot={{
                        r: 5,
                        fill: isSpendingMore ? '#F43F5E' : '#22C55E',
                        stroke: chartTheme.dotStroke,
                        strokeWidth: 2,
                      }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          {/* Chart 2: Monthly Category & Savings Comparison */}
          <section
            aria-label="Current versus simulated monthly comparison chart"
            className="min-w-0 bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.24)] rounded-xl p-4 sm:p-6 space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Monthly Baseline vs. Simulated Scenario
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-[#94A3B8]">
                  Side-by-side view of {selectedCategory}, total monthly expenses, and
                  monthly savings
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3.5 text-xs text-slate-500 dark:text-[#94A3B8]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-slate-300 dark:bg-[#334155]" aria-hidden="true" />
                  Current
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#8B5CF6]" aria-hidden="true" />
                  Simulated
                </span>
              </div>
            </div>

            {!comparisonBarData.some((pt) => pt.Current !== 0 || pt.Simulated !== 0) ? (
              <div className="h-[220px] rounded-xl bg-slate-50/70 dark:bg-[#0B1020]/50 border border-dashed border-slate-200 dark:border-white/[0.08] flex flex-col items-center justify-center text-center px-5 space-y-1.5">
                <p className="text-sm font-medium text-slate-700 dark:text-[#CBD5E1]">
                  No baseline comparison available yet
                </p>
                <p className="text-xs text-slate-500 dark:text-[#94A3B8] max-w-sm">
                  Record monthly transactions or test a what-if change to compare current versus
                  simulated monthly figures.
                </p>
              </div>
            ) : (
              <div className="h-[220px] w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={comparisonBarData}
                    margin={{ top: 8, right: 6, left: -8, bottom: 0 }}
                    barGap={6}
                  >
                    <CartesianGrid
                      stroke={chartTheme.gridStroke}
                      strokeDasharray="3 3"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="metric"
                      stroke={chartTheme.axisTickFill}
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      stroke={chartTheme.axisTickFill}
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      width={50}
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
                      dataKey="Current"
                      fill={chartTheme.isDark ? '#334155' : '#CBD5E1'}
                      radius={[4, 4, 0, 0]}
                      maxBarSize={34}
                    />
                    <Bar
                      dataKey="Simulated"
                      fill="#8B5CF6"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={34}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          {/* Optional Goal Timeline Acceleration Preview */}
          {goalImpact && (
            <section
              aria-label="Estimated savings goal impact"
              className="rounded-xl bg-white dark:bg-[#151C2E] border border-emerald-200 dark:border-[#22C55E]/25 shadow-xs dark:shadow-none p-4 sm:p-5 flex items-start gap-3.5"
            >
              <div className="w-9 h-9 rounded-lg bg-[#22C55E]/15 text-emerald-600 dark:text-[#22C55E] flex items-center justify-center shrink-0">
                <Target className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="space-y-1 text-xs sm:text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold text-slate-900 dark:text-white">
                    Estimated Effect on &ldquo;{goalImpact.goalName}&rdquo;
                  </p>
                  <Badge tone="green">Estimate</Badge>
                </div>
                <p className="text-slate-700 dark:text-[#CBD5E1] leading-relaxed">
                  Redirecting{' '}
                  <strong className="font-mono tabular-nums text-emerald-600 dark:text-[#22C55E]">
                    +{formatCurrency(totalMonthlyDiff, currency)}/mo
                  </strong>{' '}
                  toward this goal ({formatCurrency(goalImpact.remaining, currency)}{' '}
                  remaining) would raise your planned pace to{' '}
                  <strong className="font-mono tabular-nums text-slate-900 dark:text-white">
                    {formatCurrency(goalImpact.newPace, currency)}/mo
                  </strong>
                  {goalImpact.newMonths !== null
                    ? `—an estimated ${goalImpact.newMonths} ${
                        goalImpact.newMonths === 1 ? 'month' : 'months'
                      } to target`
                    : ''}
                  {goalImpact.monthsSaved && goalImpact.monthsSaved > 0
                    ? ` (~${goalImpact.monthsSaved} ${
                        goalImpact.monthsSaved === 1 ? 'month' : 'months'
                      } sooner).`
                    : '.'}
                </p>
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Explicit Planning Disclaimer */}
      <footer className="rounded-xl bg-white/60 dark:bg-[#151C2E]/60 border border-slate-200 dark:border-white/[0.06] px-4 py-3.5 flex items-start gap-2.5 text-xs text-slate-500 dark:text-[#94A3B8]">
        <ShieldCheck
          className="w-4 h-4 text-[#8B5CF6] shrink-0 mt-0.5"
          aria-hidden="true"
        />
        <p className="leading-relaxed">
          <strong className="text-slate-800 dark:text-[#E2E8F0]">Mathematical planning simulator only:</strong>{' '}
          Monthly and annual projections are straightforward arithmetic estimates (0%
          assumed return) and are not a guarantee of future savings. Adjusting sliders or
          inputs here never modifies your real stored transactions, budgets, or savings
          goals.
        </p>
      </footer>
    </div>
  );
}
