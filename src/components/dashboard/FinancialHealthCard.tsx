import { ArrowRight, ShieldCheck } from 'lucide-react';
import { useMemo } from 'react';
import type {
  AppRoute,
  CategorySpendPoint,
  FinancialSummary,
  SavingsGoal,
} from '../../types/finance';
import { evaluateBudgetStatus } from '../../utils/financeAnalytics';
import { formatPercent } from '../../utils/formatters';
import { AnimatedProgressBar, MotionSection } from '../ui/MotionPrimitives';
import { Button } from '../ui/Button';

interface FinancialHealthCardProps {
  isAccountEmpty: boolean;
  summary: FinancialSummary;
  categoryBreakdown: CategorySpendPoint[];
  goals: SavingsGoal[];
  onNavigate: (route: AppRoute) => void;
  onAddBudget: () => void;
}

interface HealthPillar {
  label: string;
  score: number;
  max: number;
  detail: string;
  barClass: string;
}

export function FinancialHealthCard({
  isAccountEmpty,
  summary,
  categoryBreakdown,
  goals,
  onNavigate,
  onAddBudget,
}: FinancialHealthCardProps) {
  const analysis = useMemo(() => {
    const hasActivity =
      !isAccountEmpty &&
      (summary.monthlyIncome > 0 ||
        summary.monthlyExpenses > 0 ||
        summary.totalBudgetLimit > 0 ||
        goals.length > 0);

    if (!hasActivity) {
      return null;
    }

    // Pillar 1: Savings Rate (up to 40 points)
    const savingsRate = Math.max(0, summary.savingsRatePercent);
    const savingsScore =
      summary.monthlyIncome > 0
        ? Math.round(Math.min(40, (savingsRate / 25) * 40))
        : 0;
    const savingsDetail =
      summary.monthlyIncome > 0
        ? `${formatPercent(savingsRate, 1)} savings rate`
        : 'Add income to score';

    // Pillar 2: Budget Discipline (up to 35 points)
    const budgeted = categoryBreakdown.filter(
      (c) => c.budgetLimit !== null && c.budgetLimit > 0
    );
    let budgetScore = 18;
    let budgetDetail = 'No monthly caps configured yet';
    if (budgeted.length > 0 && summary.totalBudgetLimit > 0) {
      const overallPct = (summary.totalBudgetUsed / summary.totalBudgetLimit) * 100;
      const withinCapCount = budgeted.filter((item) => {
        const res = evaluateBudgetStatus(item.spent, item.budgetLimit ?? 0);
        return res.statusKey !== 'exceeded';
      }).length;
      const adherenceRatio = withinCapCount / budgeted.length;
      const utilizationFactor =
        overallPct <= 80 ? 1 : overallPct <= 100 ? 0.85 : Math.max(0.25, 1 - (overallPct - 100) / 100);
      budgetScore = Math.round(35 * (adherenceRatio * 0.65 + utilizationFactor * 0.35));
      budgetDetail = `${withinCapCount}/${budgeted.length} categories within cap`;
    }

    // Pillar 3: Cashflow & Goal Momentum (up to 25 points)
    const cashflowPts =
      summary.netCashflow > 0 ? 15 : summary.monthlyIncome === 0 && summary.monthlyExpenses === 0 ? 0 : 5;
    let goalPts = 0;
    if (goals.length > 0) {
      const totalTarget = goals.reduce((acc, g) => acc + Math.max(0, g.targetAmount), 0);
      const totalSaved = goals.reduce((acc, g) => acc + Math.max(0, g.currentAmount), 0);
      const fundedRatio = totalTarget > 0 ? Math.min(1, totalSaved / totalTarget) : 0;
      goalPts = Math.round(4 + fundedRatio * 6);
    }
    const momentumScore = Math.min(25, cashflowPts + goalPts);
    const momentumDetail =
      goals.length > 0
        ? `${summary.netCashflow >= 0 ? 'Positive cashflow' : 'Deficit'} · ${goals.length} ${
            goals.length === 1 ? 'goal' : 'goals'
          }`
        : summary.netCashflow >= 0
        ? 'Positive cashflow'
        : 'Outflows exceed inflows';

    const total = Math.max(0, Math.min(100, savingsScore + budgetScore + momentumScore));

    const rating =
      total >= 80
        ? { label: 'Strong', tone: 'text-emerald-600 dark:text-[#4ADE80]' }
        : total >= 60
        ? { label: 'Balanced', tone: 'text-blue-600 dark:text-[#60A5FA]' }
        : total >= 40
        ? { label: 'Moderate', tone: 'text-amber-600 dark:text-[#FBBF24]' }
        : { label: 'Needs Attention', tone: 'text-rose-600 dark:text-[#F87171]' };

    const pillars: HealthPillar[] = [
      {
        label: 'Savings Efficiency',
        score: savingsScore,
        max: 40,
        detail: savingsDetail,
        barClass: 'bg-gradient-to-r from-[#38BDF8] to-[#3B82F6]',
      },
      {
        label: 'Budget Discipline',
        score: budgetScore,
        max: 35,
        detail: budgetDetail,
        barClass: 'bg-gradient-to-r from-[#6366F1] to-[#8B5CF6]',
      },
      {
        label: 'Cashflow & Goals',
        score: momentumScore,
        max: 25,
        detail: momentumDetail,
        barClass: 'bg-gradient-to-r from-[#22C55E] to-[#10B981]',
      },
    ];

    return {
      total,
      rating,
      pillars,
      hasBudgets: budgeted.length > 0,
    };
  }, [isAccountEmpty, summary, categoryBreakdown, goals]);

  // Radial gauge geometry
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = analysis
    ? circumference - (analysis.total / 100) * circumference
    : circumference;

  return (
    <MotionSection
      delay={0.08}
      aria-label="Financial health score"
      className="bg-white/95 dark:bg-[#151C2F]/82 dark:backdrop-blur-xl border border-slate-200/85 dark:border-white/[0.085] shadow-[0_1px_3px_rgba(15,23,42,0.05)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06),0_16px_38px_-18px_rgba(2,6,23,0.82)] rounded-2xl p-4 sm:p-6 flex flex-col justify-between gap-5 h-full"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-slate-900 dark:text-white">
            Financial Health Score
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-[#94A3B8]">
            Derived from your {summary.activeMonthLabel} savings, budgets &amp; cashflow
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('insights')}
          className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-[#60A5FA] hover:text-blue-800 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
        >
          AI Insights
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      {!analysis ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center py-8 px-4 rounded-xl bg-slate-50/70 dark:bg-[#080E1E]/65 border border-dashed border-slate-200 dark:border-white/[0.09] space-y-3">
          <div className="w-11 h-11 rounded-xl bg-white dark:bg-[#151E36] border border-slate-200 dark:border-white/[0.08] flex items-center justify-center text-slate-400 dark:text-[#60A5FA]">
            <ShieldCheck className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-slate-800 dark:text-white">
              Score pending your first records
            </p>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8] max-w-xs leading-relaxed">
              Log income, expenses, or a monthly budget cap to compute a transparent 0–100 Financial Health Score.
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={onAddBudget}>
            Set First Budget
          </Button>
        </div>
      ) : (
        <div className="space-y-5 flex-1 flex flex-col justify-between">
          {/* Radial Gauge + Summary */}
          <div className="flex items-center gap-5">
            <div className="relative w-[124px] h-[124px] shrink-0 flex items-center justify-center">
              <svg
                className="w-full h-full -rotate-90"
                viewBox="0 0 124 124"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="healthScoreArc" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#38BDF8" />
                    <stop offset="55%" stopColor="#6366F1" />
                    <stop offset="100%" stopColor="#8B5CF6" />
                  </linearGradient>
                </defs>
                <circle
                  cx="62"
                  cy="62"
                  r={radius}
                  fill="none"
                  stroke="currentColor"
                  className="text-slate-200/80 dark:text-white/[0.08]"
                  strokeWidth="9"
                />
                <circle
                  cx="62"
                  cy="62"
                  r={radius}
                  fill="none"
                  stroke="url(#healthScoreArc)"
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  className="transition-[stroke-dashoffset] duration-700 ease-out"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-3xl font-bold tracking-[-0.03em] font-mono tabular-nums text-slate-900 dark:text-white leading-none">
                  {analysis.total}
                </span>
                <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-[#94A3B8] mt-1">
                  / 100
                </span>
              </div>
            </div>

            <div className="min-w-0 space-y-1.5">
              <p className={`text-sm font-semibold ${analysis.rating.tone}`}>
                {analysis.rating.label} Standing
              </p>
              <p className="text-xs text-slate-600 dark:text-[#94A3B8] leading-relaxed">
                {analysis.total >= 80
                  ? 'Your savings rate and spending discipline are tracking cleanly ahead of targets.'
                  : analysis.total >= 60
                  ? 'Solid foundation. Fine-tuning top discretionary categories can boost your score further.'
                  : 'Review budget caps and recurring outflows to strengthen monthly surplus.'}
              </p>
              {!analysis.hasBudgets && (
                <button
                  type="button"
                  onClick={onAddBudget}
                  className="text-xs font-medium text-violet-600 dark:text-[#A78BFA] hover:underline pt-0.5 inline-block"
                >
                  + Add budget cap for full accuracy
                </button>
              )}
            </div>
          </div>

          {/* Transparent Breakdown Pillars */}
          <div className="space-y-3 pt-4 border-t border-slate-200/80 dark:border-white/[0.075]">
            {analysis.pillars.map((pillar) => {
              const pct = Math.round((pillar.score / pillar.max) * 100);
              return (
                <div key={pillar.label} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-800 dark:text-[#E2E8F0]">
                      {pillar.label}
                    </span>
                    <span className="font-mono tabular-nums text-slate-600 dark:text-[#94A3B8]">
                      <strong className="text-slate-900 dark:text-white font-semibold">
                        {pillar.score}
                      </strong>
                      /{pillar.max}
                    </span>
                  </div>
                  <AnimatedProgressBar
                    percent={pct}
                    barClassName={pillar.barClass}
                    trackClassName="bg-slate-200/85 dark:bg-white/[0.08]"
                    heightClassName="h-1.5"
                    ariaLabel={`${pillar.label}: ${pillar.score} of ${pillar.max}`}
                  />
                  <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">{pillar.detail}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </MotionSection>
  );
}
