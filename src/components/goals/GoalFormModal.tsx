import { Calculator, Loader2, ShieldCheck } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type {
  CurrencyCode,
  SavingsGoal,
  SavingsGoalInput,
} from '../../types/finance';
import { estimateGoalPlan, validateGoalInput } from '../../utils/financeAnalytics';
import { SCHEMA_LIMITS, formatCurrency } from '../../utils/formatters';
import { Modal } from '../common/Modal';
import { ErrorBanner } from '../common/StateFeedback';
import { Button } from '../ui/Button';
import { FormField, TextInput } from '../ui/Input';

export interface GoalDraftPrefill {
  name?: string;
  targetAmount?: number;
  currentAmount?: number;
  monthlyContribution?: number;
  targetDate?: string;
}

interface GoalFormModalProps {
  open: boolean;
  editingGoal: SavingsGoal | null;
  prefill?: GoalDraftPrefill | null;
  currency?: CurrencyCode;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (input: SavingsGoalInput, existingId?: string) => Promise<void>;
}

function getDefaultTargetDateIso(): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function GoalFormModal({
  open,
  editingGoal,
  prefill,
  currency = 'INR',
  submitting,
  onClose,
  onSubmit,
}: GoalFormModalProps) {
  const [name, setName] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [currentAmount, setCurrentAmount] = useState('0');
  const [monthlyContribution, setMonthlyContribution] = useState('');
  const [targetDate, setTargetDate] = useState(getDefaultTargetDateIso);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const submitLockRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    if (editingGoal) {
      setName(editingGoal.name);
      setTargetAmount(String(editingGoal.targetAmount));
      setCurrentAmount(String(editingGoal.currentAmount));
      setMonthlyContribution(String(editingGoal.monthlyContribution));
      setTargetDate(editingGoal.targetDate);
    } else if (prefill) {
      setName(prefill.name ?? '');
      setTargetAmount(
        prefill.targetAmount && prefill.targetAmount > 0
          ? String(prefill.targetAmount)
          : ''
      );
      setCurrentAmount(String(prefill.currentAmount ?? 0));
      setMonthlyContribution(
        prefill.monthlyContribution && prefill.monthlyContribution > 0
          ? String(Math.round(prefill.monthlyContribution))
          : ''
      );
      setTargetDate(prefill.targetDate || getDefaultTargetDateIso());
    } else {
      setName('');
      setTargetAmount('');
      setCurrentAmount('0');
      setMonthlyContribution('');
      setTargetDate(getDefaultTargetDateIso());
    }
    setErrors({});
    setSubmitError(null);
  }, [open, editingGoal, prefill]);

  const liveEstimate = useMemo(() => {
    const t = Number(targetAmount);
    const c = Number(currentAmount || 0);
    if (!Number.isFinite(t) || t <= 0) return null;
    return estimateGoalPlan(t, Number.isFinite(c) ? c : 0, targetDate);
  }, [targetAmount, currentAmount, targetDate]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting || submitLockRef.current) return;
    setSubmitError(null);

    const targetNum = targetAmount.trim() === '' ? NaN : Number(targetAmount.trim());
    const currentNum = currentAmount.trim() === '' ? 0 : Number(currentAmount.trim());
    const monthlyNum =
      monthlyContribution.trim() === '' ? 0 : Number(monthlyContribution.trim());

    const payload: SavingsGoalInput = {
      name: name.trim(),
      targetAmount: targetNum,
      currentAmount: currentNum,
      monthlyContribution: monthlyNum,
      targetDate,
      status: currentNum >= targetNum && targetNum > 0 ? 'completed' : 'active',
    };

    const validation = validateGoalInput(payload);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    submitLockRef.current = true;
    try {
      await onSubmit(payload, editingGoal?.id);
      onClose();
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Could not save savings goal. Please verify your inputs and retry.'
      );
    } finally {
      submitLockRef.current = false;
    }
  };

  return (
    <Modal
      open={open}
      onClose={submitting ? () => {} : onClose}
      title={editingGoal ? 'Edit Savings Goal' : 'Create Savings Goal'}
      subtitle="Plan a milestone, set your target date, and track savings manually at your own pace."
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {submitError && (
          <ErrorBanner message={submitError} onDismiss={() => setSubmitError(null)} />
        )}

        <FormField label="Goal Name" htmlFor="goal-name" error={errors.name} required>
          <TextInput
            id="goal-name"
            type="text"
            maxLength={SCHEMA_LIMITS.goalNameMax}
            value={name}
            hasError={Boolean(errors.name)}
            aria-describedby={errors.name ? 'goal-name-error' : undefined}
            onChange={(e) => {
              setName(e.target.value);
              if (errors.name) setErrors((prev) => ({ ...prev, name: '' }));
            }}
            placeholder="e.g., 6-Month Emergency Reserve, Home Down Payment"
          />
        </FormField>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            label={`Target Amount (${currency})`}
            htmlFor="goal-target"
            error={errors.targetAmount}
            required
          >
            <TextInput
              id="goal-target"
              type="number"
              inputMode="decimal"
              min="1"
              step="0.01"
              max={SCHEMA_LIMITS.maxAmount}
              value={targetAmount}
              hasError={Boolean(errors.targetAmount)}
              aria-describedby={errors.targetAmount ? 'goal-target-error' : undefined}
              onChange={(e) => {
                setTargetAmount(e.target.value);
                if (errors.targetAmount) {
                  setErrors((prev) => ({ ...prev, targetAmount: '' }));
                }
              }}
              placeholder="e.g., 150000"
              className="font-mono tabular-nums"
            />
          </FormField>

          <FormField
            label={`Current Saved Amount (${currency})`}
            htmlFor="goal-current"
            error={errors.currentAmount}
          >
            <TextInput
              id="goal-current"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              max={SCHEMA_LIMITS.maxAmount}
              value={currentAmount}
              hasError={Boolean(errors.currentAmount)}
              aria-describedby={errors.currentAmount ? 'goal-current-error' : undefined}
              onChange={(e) => {
                setCurrentAmount(e.target.value);
                if (errors.currentAmount) {
                  setErrors((prev) => ({ ...prev, currentAmount: '' }));
                }
              }}
              placeholder="0"
              className="font-mono tabular-nums"
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="Target Date" htmlFor="goal-date" error={errors.targetDate} required>
            <TextInput
              id="goal-date"
              type="date"
              value={targetDate}
              hasError={Boolean(errors.targetDate)}
              aria-describedby={errors.targetDate ? 'goal-date-error' : undefined}
              onChange={(e) => {
                setTargetDate(e.target.value);
                if (errors.targetDate) {
                  setErrors((prev) => ({ ...prev, targetDate: '' }));
                }
              }}
              className="font-mono"
            />
          </FormField>

          <FormField
            label={`Planned Monthly (${currency}, optional)`}
            htmlFor="goal-monthly"
            error={errors.monthlyContribution}
          >
            <TextInput
              id="goal-monthly"
              type="number"
              inputMode="decimal"
              min="0"
              step="1"
              value={monthlyContribution}
              hasError={Boolean(errors.monthlyContribution)}
              aria-describedby={errors.monthlyContribution ? 'goal-monthly-error' : undefined}
              onChange={(e) => {
                setMonthlyContribution(e.target.value);
                if (errors.monthlyContribution) {
                  setErrors((prev) => ({ ...prev, monthlyContribution: '' }));
                }
              }}
              placeholder="Optional"
              className="font-mono tabular-nums"
            />
          </FormField>
        </div>

        {/* Live Estimated Pace Box */}
        {liveEstimate &&
          liveEstimate.estimatedMonthlyRequired !== null &&
          liveEstimate.remainingAmount > 0 && (
            <div className="rounded-xl bg-violet-50/70 dark:bg-[#0B1020] border border-violet-200 dark:border-[#8B5CF6]/25 px-3.5 py-3 flex flex-wrap items-center justify-between gap-2.5 text-xs">
              <div className="flex items-start gap-2">
                <Calculator
                  className="w-4 h-4 text-violet-600 dark:text-[#A78BFA] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-slate-700 dark:text-[#CBD5E1]">
                    Estimate:{' '}
                    <strong className="font-mono tabular-nums text-slate-900 dark:text-white">
                      {formatCurrency(liveEstimate.estimatedMonthlyRequired, currency)}/mo
                    </strong>{' '}
                    over ~{liveEstimate.monthsUntilTarget}{' '}
                    {liveEstimate.monthsUntilTarget === 1 ? 'month' : 'months'}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-[#64748B] mt-0.5">
                    Remaining: {formatCurrency(liveEstimate.remainingAmount, currency)} (simple
                    planning estimate)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  setMonthlyContribution(
                    String(Math.ceil(liveEstimate.estimatedMonthlyRequired ?? 0))
                  )
                }
                className="px-2.5 py-1.5 rounded-md text-[11px] font-medium bg-violet-100 dark:bg-[#8B5CF6]/15 text-violet-800 dark:text-[#C4B5FD] hover:bg-violet-200 dark:hover:bg-[#8B5CF6]/25 transition-colors whitespace-nowrap"
              >
                Use Estimate
              </button>
            </div>
          )}

        <p className="text-[11px] text-slate-500 dark:text-[#64748B] flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-[#22C55E] shrink-0" aria-hidden="true" />
          Manual planning only — SpendSense AI never connects to banks or transfers funds.
        </p>

        <div className="pt-2 flex flex-wrap items-center justify-end gap-2.5">
          <Button variant="ghost" disabled={submitting} onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={submitting}
            leftIcon={
              submitting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : undefined
            }
          >
            {submitting ? 'Saving...' : editingGoal ? 'Save Changes' : 'Create Goal'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
