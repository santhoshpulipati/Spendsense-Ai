import {
  Calculator,
  Calendar,
  CheckCircle2,
  Pencil,
  PiggyBank,
  Plus,
  ShieldCheck,
  Target,
  Trash2,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { MetricCard } from '../components/common/MetricCard';
import { DashboardSkeleton, EmptyState } from '../components/common/StateFeedback';
import { DeleteGoalModal } from '../components/goals/DeleteGoalModal';
import type { GoalDraftPrefill } from '../components/goals/GoalFormModal';
import { SavingsCalculatorCard } from '../components/goals/SavingsCalculatorCard';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import type { CurrencyCode, SavingsGoal } from '../types/finance';
import { estimateGoalPlan } from '../utils/financeAnalytics';
import { formatCurrency, formatDisplayDate, formatPercent } from '../utils/formatters';

interface GoalsPageProps {
  loading: boolean;
  goals: SavingsGoal[];
  currency: CurrencyCode;
  mutating: boolean;
  onAddGoal: (prefill?: GoalDraftPrefill) => void;
  onEditGoal: (goal: SavingsGoal) => void;
  onContribute: (goal: SavingsGoal, amount: number) => Promise<void>;
  onDeleteGoal: (goalId: string) => Promise<void>;
}

type GoalStatusFilter = 'all' | 'active' | 'completed';

export function GoalsPage({
  loading,
  goals,
  currency,
  mutating,
  onAddGoal,
  onEditGoal,
  onContribute,
  onDeleteGoal,
}: GoalsPageProps) {
  const [showCalculator, setShowCalculator] = useState(false);
  const [statusFilter, setStatusFilter] = useState<GoalStatusFilter>('all');
  const [pendingDeleteGoal, setPendingDeleteGoal] = useState<SavingsGoal | null>(null);
  const [customAmounts, setCustomAmounts] = useState<Record<string, string>>({});

  const stats = useMemo(() => {
    const totalSaved =
      Math.round(goals.reduce((sum, g) => sum + g.currentAmount, 0) * 100) / 100;
    const totalTarget =
      Math.round(goals.reduce((sum, g) => sum + g.targetAmount, 0) * 100) / 100;
    const totalRemaining =
      Math.round(
        goals.reduce(
          (sum, g) => sum + Math.max(0, g.targetAmount - g.currentAmount),
          0
        ) * 100
      ) / 100;
    const completedCount = goals.filter(
      (g) => g.status === 'completed' || g.currentAmount >= g.targetAmount
    ).length;
    const activeCount = goals.length - completedCount;
    const overallProgress = totalTarget > 0 ? (totalSaved / totalTarget) * 100 : 0;

    return {
      totalSaved,
      totalTarget,
      totalRemaining,
      completedCount,
      activeCount,
      overallProgress,
    };
  }, [goals]);

  const visibleGoals = useMemo(() => {
    return goals
      .filter((g) => {
        const isCompleted = g.status === 'completed' || g.currentAmount >= g.targetAmount;
        if (statusFilter === 'completed') return isCompleted;
        if (statusFilter === 'active') return !isCompleted;
        return true;
      })
      .sort((a, b) => {
        const aDone = a.status === 'completed' || a.currentAmount >= a.targetAmount ? 1 : 0;
        const bDone = b.status === 'completed' || b.currentAmount >= b.targetAmount ? 1 : 0;
        if (aDone !== bDone) return aDone - bDone;
        return a.targetDate.localeCompare(b.targetDate);
      });
  }, [goals, statusFilter]);

  const handleLogCustomProgress = async (goal: SavingsGoal) => {
    const raw = (customAmounts[goal.id] ?? '').trim();
    const num = Number(raw);
    if (!Number.isFinite(num) || num <= 0) return;
    await onContribute(goal, num);
    setCustomAmounts((prev) => ({ ...prev, [goal.id]: '' }));
  };

  if (loading) {
    return <DashboardSkeleton />;
  }

  const quickPresetSmall = currency === 'INR' ? 2500 : 100;
  const quickPresetFallback = currency === 'INR' ? 5000 : 250;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-xl sm:text-2xl font-semibold tracking-[-0.025em] text-slate-900 dark:text-white">
            Savings Goal Planner
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-[#8A99B3]">
            Set personal milestones, track saved balances manually, and model monthly
            contribution estimates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowCalculator((prev) => !prev)}
            leftIcon={<Calculator className="w-3.5 h-3.5 text-[#A78BFA]" aria-hidden="true" />}
          >
            {showCalculator ? 'Hide Calculator' : 'Contribution Calculator'}
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => onAddGoal()}
            leftIcon={<Plus className="w-3.5 h-3.5" aria-hidden="true" />}
          >
            Create Goal
          </Button>
        </div>
      </div>

      {/* Summary KPI Strip */}
      <section
        aria-label="Savings goals overview metrics"
        className="grid grid-cols-1 min-[375px]:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4"
      >
        <MetricCard
          label="Total Saved"
          value={formatCurrency(stats.totalSaved, currency)}
          contextText={`Across ${goals.length} ${goals.length === 1 ? 'goal' : 'goals'}`}
          icon={<PiggyBank className="w-4 h-4" />}
          accentTone="green"
        />
        <MetricCard
          label="Total Target"
          value={formatCurrency(stats.totalTarget, currency)}
          contextText={`${stats.activeCount} active · ${stats.completedCount} completed`}
          icon={<Target className="w-4 h-4" />}
          accentTone="violet"
        />
        <MetricCard
          label="Remaining Amount"
          value={formatCurrency(stats.totalRemaining, currency)}
          contextText="Combined gap to target"
          icon={<Wallet className="w-4 h-4" />}
          accentTone="blue"
        />
        <MetricCard
          label="Overall Progress"
          value={formatPercent(Math.min(100, stats.overallProgress), 1)}
          contextText={
            stats.totalTarget > 0
              ? `${formatCurrency(stats.totalSaved, currency)} funded`
              : 'Create a goal to begin'
          }
          icon={<TrendingUp className="w-4 h-4" />}
          accentTone="green"
        />
      </section>

      {/* Optional Monthly Contribution Calculator */}
      {showCalculator && (
        <SavingsCalculatorCard
          goals={goals}
          currency={currency}
          onCreateFromEstimate={(prefill) => onAddGoal(prefill)}
        />
      )}

      {/* Goals Section */}
      {goals.length === 0 ? (
        <EmptyState
          title="No savings goals planned yet"
          description="Create your first goal for an emergency fund, home deposit, education, or travel milestone. Use the optional calculator above to estimate a comfortable monthly pace."
          action={
            <Button
              variant="primary"
              onClick={() => onAddGoal()}
              leftIcon={<Plus className="w-4 h-4" aria-hidden="true" />}
            >
              Create First Goal
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="group"
              aria-label="Filter savings goals"
              className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-none"
            >
              {(
                [
                  { id: 'all', label: `All (${goals.length})` },
                  { id: 'active', label: `In Progress (${stats.activeCount})` },
                  { id: 'completed', label: `Completed (${stats.completedCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={statusFilter === tab.id}
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap min-h-[38px] sm:min-h-[34px] ${
                    statusFilter === tab.id
                      ? 'bg-slate-100 dark:bg-[#1A2236] text-slate-900 dark:text-white shadow-xs dark:shadow-none'
                      : 'text-slate-600 dark:text-[#8A99B3] hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {visibleGoals.length === 0 ? (
            <div className="rounded-xl bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] p-8 text-center space-y-3">
              <p className="text-sm text-slate-500 dark:text-[#94A3B8]">
                No savings goals match this filter right now.
              </p>
              <Button variant="secondary" size="sm" onClick={() => setStatusFilter('all')}>
                Show All Goals
              </Button>
            </div>
          ) : (
            <section
              aria-label="Savings goals list"
              className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5"
            >
              {visibleGoals.map((goal) => {
                const pct =
                  goal.targetAmount > 0
                    ? Math.min(100, (goal.currentAmount / goal.targetAmount) * 100)
                    : 0;
                const plan = estimateGoalPlan(
                  goal.targetAmount,
                  goal.currentAmount,
                  goal.targetDate,
                  goal.monthlyContribution
                );
                const isCompleted =
                  goal.status === 'completed' || plan.remainingAmount === 0;
                const badgeTone = isCompleted
                  ? 'green'
                  : plan.isPastDue
                  ? 'amber'
                  : 'violet';
                const badgeText = isCompleted
                  ? 'Completed'
                  : plan.isPastDue
                  ? 'Past target date'
                  : 'In progress';

                const plannedPreset =
                  goal.monthlyContribution > 0
                    ? goal.monthlyContribution
                    : quickPresetFallback;

                return (
                  <article
                    key={goal.id}
                    className={`min-w-0 bg-white dark:bg-[#151C2E] border shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.24)] rounded-xl p-4 sm:p-6 flex flex-col justify-between gap-5 transition-colors ${
                      isCompleted
                        ? 'border-emerald-300 dark:border-[#22C55E]/25'
                        : 'border-slate-200/85 dark:border-white/[0.075] hover:border-slate-300 dark:hover:border-white/[0.15]'
                    }`}
                  >
                    {/* Card Header */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-semibold text-slate-900 dark:text-white truncate">
                            {goal.name}
                          </h3>
                          <Badge tone={badgeTone}>{badgeText}</Badge>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-[#94A3B8] flex flex-wrap items-center gap-1.5">
                          <Calendar
                            className="w-3.5 h-3.5 text-slate-400 dark:text-[#64748B] shrink-0"
                            aria-hidden="true"
                          />
                          <span>Target {formatDisplayDate(goal.targetDate)}</span>
                          {!isCompleted && plan.monthsUntilTarget > 0 && (
                            <span className="text-slate-500 dark:text-[#64748B]">
                              · ~{plan.monthsUntilTarget} mo left
                            </span>
                          )}
                        </p>
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0">
                        {!isCompleted && (
                          <button
                            type="button"
                            onClick={() => onEditGoal(goal)}
                            aria-label={`Edit ${goal.name}`}
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-md text-slate-500 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={mutating}
                          onClick={() => setPendingDeleteGoal(goal)}
                          aria-label={`Delete ${goal.name}`}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-md text-slate-500 dark:text-[#94A3B8] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors disabled:opacity-40"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {/* Visual Progress Bar & Stat Breakdown */}
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-baseline justify-between gap-2 font-mono tabular-nums">
                        <span className="text-xl font-semibold text-slate-900 dark:text-white">
                          {formatCurrency(goal.currentAmount, currency)}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-[#94A3B8]">
                          {formatPercent(pct, 1)} funded
                        </span>
                      </div>

                      <div className="relative h-2 w-full rounded-full bg-slate-200 dark:bg-[#0B1020] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            isCompleted ? 'bg-[#22C55E]' : 'bg-[#3B82F6]'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>

                      <div className="grid grid-cols-1 min-[375px]:grid-cols-2 gap-2.5 text-xs">
                        <div className="min-w-0 rounded-lg bg-slate-50/90 dark:bg-[#0B1020] border border-slate-200/60 dark:border-white/[0.05] px-3 py-2">
                          <p className="text-[11px] text-slate-500 dark:text-[#6B7A94]">
                            Remaining
                          </p>
                          <p className="mt-0.5 font-mono tabular-nums font-medium text-slate-900 dark:text-white truncate">
                            {formatCurrency(plan.remainingAmount, currency)}
                          </p>
                        </div>
                        <div className="min-w-0 rounded-lg bg-slate-50/90 dark:bg-[#0B1020] border border-slate-200/60 dark:border-white/[0.05] px-3 py-2">
                          <p className="text-[11px] text-slate-500 dark:text-[#6B7A94]">
                            Target Amount
                          </p>
                          <p className="mt-0.5 font-mono tabular-nums font-medium text-slate-700 dark:text-[#CBD5E1] truncate">
                            {formatCurrency(goal.targetAmount, currency)}
                          </p>
                        </div>
                      </div>

                      {/* Clearly Labelled Monthly Estimate */}
                      {!isCompleted && (
                        <div className="rounded-lg bg-slate-50/90 dark:bg-[#0B1020] border border-slate-200/80 dark:border-white/[0.06] px-3 py-2.5 text-[11px] space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-600 dark:text-[#94A3B8]">
                              To reach by target date
                            </span>
                            <span className="text-[10px] uppercase tracking-wide text-violet-600 dark:text-[#A78BFA] font-semibold">
                              Estimate
                            </span>
                          </div>
                          <p className="text-xs font-mono tabular-nums font-medium text-slate-900 dark:text-white">
                            {plan.estimatedMonthlyRequired !== null
                              ? `~${formatCurrency(
                                  plan.estimatedMonthlyRequired,
                                  currency
                                )}/month`
                              : 'Update target date to calculate monthly pace'}
                          </p>
                          {goal.monthlyContribution > 0 &&
                            plan.estimatedMonthsAtPlannedPace !== null && (
                              <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                                At planned {formatCurrency(goal.monthlyContribution, currency)}
                                /mo: est. ~{plan.estimatedMonthsAtPlannedPace}{' '}
                                {plan.estimatedMonthsAtPlannedPace === 1 ? 'mo' : 'mos'}
                              </p>
                            )}
                        </div>
                      )}
                    </div>

                    {/* Manual Progress Logging Footer */}
                    <div className="pt-4 border-t border-slate-200 dark:border-white/[0.07]">
                      {isCompleted ? (
                        <div className="flex items-center gap-2 text-xs font-medium text-emerald-600 dark:text-[#22C55E]">
                          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                          Target reached — goal completed
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                              Log manual savings
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                disabled={mutating}
                                onClick={() => void onContribute(goal, quickPresetSmall)}
                                className="min-h-[34px] px-2.5 py-1 rounded-md text-[11px] font-mono tabular-nums font-medium text-slate-800 dark:text-white bg-slate-100 hover:bg-slate-200 dark:bg-[#1A2236] dark:hover:bg-[#242F49] border border-slate-200 dark:border-white/[0.08] transition-colors disabled:opacity-40"
                              >
                                +{formatCurrency(quickPresetSmall, currency)}
                              </button>
                              <button
                                type="button"
                                disabled={mutating}
                                onClick={() => void onContribute(goal, plannedPreset)}
                                className="min-h-[34px] px-2.5 py-1 rounded-md text-[11px] font-mono tabular-nums font-medium text-violet-800 dark:text-white bg-violet-100 hover:bg-violet-200 dark:bg-[#8B5CF6]/20 dark:hover:bg-[#8B5CF6]/30 border border-violet-300 dark:border-[#8B5CF6]/35 transition-colors disabled:opacity-40"
                              >
                                +{formatCurrency(plannedPreset, currency)}
                              </button>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <label htmlFor={`goal-add-${goal.id}`} className="sr-only">
                              Custom savings amount for {goal.name}
                            </label>
                            <input
                              id={`goal-add-${goal.id}`}
                              type="number"
                              min="1"
                              step="1"
                              value={customAmounts[goal.id] ?? ''}
                              onChange={(e) =>
                                setCustomAmounts((prev) => ({
                                  ...prev,
                                  [goal.id]: e.target.value,
                                }))
                              }
                              placeholder={`Custom amount (${currency})`}
                              className="flex-1 min-w-0 min-h-[36px] px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#0B1020] border border-slate-300 dark:border-white/[0.1] text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-[#5D6B82] font-mono tabular-nums focus:border-[#8B5CF6] focus:outline-none"
                            />
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={
                                mutating ||
                                !customAmounts[goal.id] ||
                                Number(customAmounts[goal.id]) <= 0
                              }
                              onClick={() => void handleLogCustomProgress(goal)}
                            >
                              Add
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </section>
          )}
        </div>
      )}

      {/* Transparent Non-Bank & Estimate Notice */}
      <footer className="rounded-xl bg-white/70 dark:bg-[#151C2E]/70 border border-slate-200/80 dark:border-white/[0.06] px-4 py-3 flex items-start gap-2.5 text-xs text-slate-500 dark:text-[#8A99B3]">
        <ShieldCheck
          className="w-4 h-4 text-[#22C55E] shrink-0 mt-0.5"
          aria-hidden="true"
        />
        <p className="leading-relaxed">
          All monthly contribution figures and completion timelines are straightforward
          arithmetic estimates for personal planning only. SpendSense AI never connects
          to bank accounts or automatically transfers funds.
        </p>
      </footer>

      {/* Confirmation Modal for Goal Deletion */}
      <DeleteGoalModal
        goal={pendingDeleteGoal}
        currency={currency}
        deleting={mutating}
        onCancel={() => setPendingDeleteGoal(null)}
        onConfirm={onDeleteGoal}
      />
    </div>
  );
}
