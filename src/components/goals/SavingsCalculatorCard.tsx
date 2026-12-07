import { Calculator, Calendar, Plus, ShieldCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { CurrencyCode, SavingsGoal } from '../../types/finance';
import { estimateGoalPlan } from '../../utils/financeAnalytics';
import { formatCurrency, formatDisplayDate } from '../../utils/formatters';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import type { GoalDraftPrefill } from './GoalFormModal';

interface SavingsCalculatorCardProps {
  goals: SavingsGoal[];
  currency: CurrencyCode;
  onCreateFromEstimate: (prefill: GoalDraftPrefill) => void;
}

type CalculatorMode = 'by_date' | 'by_monthly';

function getFutureDateIso(monthsAhead: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() + monthsAhead);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function SavingsCalculatorCard({
  goals,
  currency,
  onCreateFromEstimate,
}: SavingsCalculatorCardProps) {
  const defaultTarget = currency === 'INR' ? '150000' : '10000';
  const defaultSaved = currency === 'INR' ? '30000' : '2000';
  const defaultMonthly = currency === 'INR' ? '10000' : '500';

  const [mode, setMode] = useState<CalculatorMode>('by_date');
  const [targetAmount, setTargetAmount] = useState(defaultTarget);
  const [savedAmount, setSavedAmount] = useState(defaultSaved);
  const [targetDate, setTargetDate] = useState(() => getFutureDateIso(12));
  const [monthlyAmount, setMonthlyAmount] = useState(defaultMonthly);
  const [selectedGoalName, setSelectedGoalName] = useState('');

  const activeGoals = goals.filter((g) => g.status !== 'completed');

  const handleLoadExistingGoal = (goalId: string) => {
    const found = goals.find((g) => g.id === goalId);
    if (!found) return;
    setSelectedGoalName(found.name);
    setTargetAmount(String(found.targetAmount));
    setSavedAmount(String(found.currentAmount));
    setTargetDate(found.targetDate);
    if (found.monthlyContribution > 0) {
      setMonthlyAmount(String(found.monthlyContribution));
    }
  };

  const estimate = useMemo(() => {
    const t = Number(targetAmount || 0);
    const s = Number(savedAmount || 0);
    const m = Number(monthlyAmount || 0);
    return estimateGoalPlan(t, s, targetDate, m);
  }, [targetAmount, savedAmount, targetDate, monthlyAmount]);

  const canCreateFromEstimate = Number(targetAmount) > 0;

  return (
    <section
      aria-label="Optional monthly contribution calculator"
      className="bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.045),0_1px_2px_rgba(0,0,0,0.28)] rounded-2xl p-4 sm:p-6 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Calculator
              className="w-4 h-4 text-violet-600 dark:text-[#8B5CF6]"
              aria-hidden="true"
            />
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Monthly Contribution Calculator
            </h3>
            <Badge tone="violet">Estimates Only</Badge>
          </div>
          <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
            Model how much to save each month to hit your target date, or estimate when
            you&apos;ll reach a goal at your preferred monthly pace.
          </p>
        </div>

        <div
          role="group"
          aria-label="Calculator mode"
          className="grid grid-cols-2 sm:inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-[#0B1020] border border-slate-200 dark:border-white/[0.08] shrink-0 w-full sm:w-auto"
        >
          <button
            type="button"
            aria-pressed={mode === 'by_date'}
            onClick={() => setMode('by_date')}
            className={`px-2.5 sm:px-3 py-1.5 rounded-md text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap min-h-[38px] sm:min-h-[34px] text-center truncate ${
              mode === 'by_date'
                ? 'bg-[#8B5CF6] text-white'
                : 'text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            By Target Date
          </button>
          <button
            type="button"
            aria-pressed={mode === 'by_monthly'}
            onClick={() => setMode('by_monthly')}
            className={`px-2.5 sm:px-3 py-1.5 rounded-md text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap min-h-[38px] sm:min-h-[34px] text-center truncate ${
              mode === 'by_monthly'
                ? 'bg-[#8B5CF6] text-white'
                : 'text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            By Monthly Pace
          </button>
        </div>
      </div>

      {/* Optional shortcut to load an existing goal into the calculator */}
      {activeGoals.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-500 dark:text-[#94A3B8]">Load from goal:</span>
          {activeGoals.slice(0, 4).map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => handleLoadExistingGoal(g.id)}
              className="px-2.5 py-1 rounded-md bg-slate-50 dark:bg-[#0B1020] border border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-[#CBD5E1] hover:text-slate-900 dark:hover:text-white hover:border-[#8B5CF6]/50 transition-colors truncate max-w-[180px]"
            >
              {g.name}
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Inputs */}
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div>
            <label
              htmlFor="calc-target"
              className="block text-xs font-medium text-slate-700 dark:text-[#CBD5E1] mb-1.5"
            >
              Target Amount ({currency})
            </label>
            <input
              id="calc-target"
              type="number"
              min="1"
              step="100"
              value={targetAmount}
              onChange={(e) => setTargetAmount(e.target.value)}
              className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0B1020] border border-slate-300 dark:border-white/[0.1] text-sm text-slate-900 dark:text-white font-mono tabular-nums focus:border-[#8B5CF6] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="calc-saved"
              className="block text-xs font-medium text-slate-700 dark:text-[#CBD5E1] mb-1.5"
            >
              Current Saved ({currency})
            </label>
            <input
              id="calc-saved"
              type="number"
              min="0"
              step="100"
              value={savedAmount}
              onChange={(e) => setSavedAmount(e.target.value)}
              className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0B1020] border border-slate-300 dark:border-white/[0.1] text-sm text-slate-900 dark:text-white font-mono tabular-nums focus:border-[#8B5CF6] focus:outline-none"
            />
          </div>

          {mode === 'by_date' ? (
            <div>
              <label
                htmlFor="calc-date"
                className="block text-xs font-medium text-slate-700 dark:text-[#CBD5E1] mb-1.5"
              >
                Target Date
              </label>
              <input
                id="calc-date"
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0B1020] border border-slate-300 dark:border-white/[0.1] text-sm text-slate-900 dark:text-white font-mono focus:border-[#8B5CF6] focus:outline-none"
              />
            </div>
          ) : (
            <div>
              <label
                htmlFor="calc-monthly"
                className="block text-xs font-medium text-slate-700 dark:text-[#CBD5E1] mb-1.5"
              >
                Monthly Savings ({currency})
              </label>
              <input
                id="calc-monthly"
                type="number"
                min="1"
                step="100"
                value={monthlyAmount}
                onChange={(e) => setMonthlyAmount(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0B1020] border border-slate-300 dark:border-white/[0.1] text-sm text-slate-900 dark:text-white font-mono tabular-nums focus:border-[#8B5CF6] focus:outline-none"
              />
            </div>
          )}
        </div>

        {/* Estimate Output Panel */}
        <div className="lg:col-span-5 rounded-xl bg-slate-50 dark:bg-[#0B1020] border border-slate-200 dark:border-white/[0.08] p-4 flex flex-col justify-between gap-3">
          {mode === 'by_date' ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-slate-500 dark:text-[#94A3B8]">
                  Estimated Monthly Contribution
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-wide text-violet-600 dark:text-[#A78BFA]">
                  Estimate
                </span>
              </div>
              <p className="text-2xl font-semibold text-slate-900 dark:text-white font-mono tabular-nums">
                {estimate.remainingAmount === 0
                  ? formatCurrency(0, currency)
                  : estimate.estimatedMonthlyRequired !== null
                  ? `${formatCurrency(estimate.estimatedMonthlyRequired, currency)}/mo`
                  : 'Pick a future date'}
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-[#94A3B8] font-mono tabular-nums pt-1 border-t border-slate-200 dark:border-white/[0.06]">
                <span>
                  Remaining: {formatCurrency(estimate.remainingAmount, currency)}
                </span>
                {estimate.estimatedWeeklyRequired !== null &&
                  estimate.remainingAmount > 0 && (
                    <span>
                      ~{formatCurrency(estimate.estimatedWeeklyRequired, currency)}/wk
                    </span>
                  )}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-slate-500 dark:text-[#94A3B8]">
                  Estimated Timeline
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-wide text-violet-600 dark:text-[#A78BFA]">
                  Estimate
                </span>
              </div>
              <p className="text-2xl font-semibold text-slate-900 dark:text-white font-mono tabular-nums">
                {estimate.remainingAmount === 0
                  ? 'Goal already reached'
                  : estimate.estimatedMonthsAtPlannedPace !== null
                  ? `~${estimate.estimatedMonthsAtPlannedPace} ${
                      estimate.estimatedMonthsAtPlannedPace === 1 ? 'month' : 'months'
                    }`
                  : 'Enter monthly amount'}
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-[#94A3B8] pt-1 border-t border-slate-200 dark:border-white/[0.06]">
                <span className="font-mono tabular-nums">
                  Remaining: {formatCurrency(estimate.remainingAmount, currency)}
                </span>
                {estimate.estimatedCompletionDate && estimate.remainingAmount > 0 && (
                  <span className="inline-flex items-center gap-1 text-slate-700 dark:text-[#CBD5E1]">
                    <Calendar className="w-3 h-3 text-[#22C55E]" aria-hidden="true" />
                    Est. {formatDisplayDate(estimate.estimatedCompletionDate)}
                  </span>
                )}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-[10px] text-slate-500 dark:text-[#64748B] flex items-center gap-1">
              <ShieldCheck className="w-3 h-3 text-[#22C55E]" aria-hidden="true" />
              0% assumed return · Planning only
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={!canCreateFromEstimate}
              onClick={() =>
                onCreateFromEstimate({
                  name: selectedGoalName ? `${selectedGoalName} Plan` : '',
                  targetAmount: Number(targetAmount),
                  currentAmount: Math.max(0, Number(savedAmount || 0)),
                  targetDate:
                    mode === 'by_date'
                      ? targetDate
                      : estimate.estimatedCompletionDate || targetDate,
                  monthlyContribution:
                    mode === 'by_date'
                      ? Math.ceil(estimate.estimatedMonthlyRequired ?? 0)
                      : Math.max(0, Number(monthlyAmount || 0)),
                })
              }
              leftIcon={<Plus className="w-3.5 h-3.5" aria-hidden="true" />}
            >
              Use as New Goal
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
