import { Loader2 } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type {
  Budget,
  BudgetInput,
  CurrencyCode,
  ExpenseCategory,
} from '../../types/finance';
import { validateBudgetInput } from '../../utils/financeAnalytics';
import {
  EXPENSE_CATEGORIES,
  SCHEMA_LIMITS,
  formatMonthLabel,
  getCurrentMonthKey,
} from '../../utils/formatters';
import { Modal } from '../common/Modal';
import { ErrorBanner } from '../common/StateFeedback';
import { Button } from '../ui/Button';
import { FormField, SelectInput, TextInput } from '../ui/Input';

interface BudgetFormModalProps {
  open: boolean;
  editingBudget: Budget | null;
  existingBudgets: Budget[];
  defaultMonthKey: string;
  currency?: CurrencyCode;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (input: BudgetInput, existingId?: string) => Promise<void>;
}

export function BudgetFormModal({
  open,
  editingBudget,
  existingBudgets,
  defaultMonthKey,
  currency = 'INR',
  submitting,
  onClose,
  onSubmit,
}: BudgetFormModalProps) {
  const [category, setCategory] = useState<ExpenseCategory>('Dining & Groceries');
  const [monthlyLimit, setMonthlyLimit] = useState('');
  const [monthKey, setMonthKey] = useState(defaultMonthKey || getCurrentMonthKey());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const submitLockRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    if (editingBudget) {
      setCategory(editingBudget.category);
      setMonthlyLimit(String(editingBudget.monthlyLimit));
      setMonthKey(editingBudget.monthKey);
    } else {
      const targetMonth = defaultMonthKey || getCurrentMonthKey();
      const usedCategories = new Set(
        existingBudgets
          .filter((b) => b.monthKey === targetMonth)
          .map((b) => b.category)
      );
      const firstAvailable =
        EXPENSE_CATEGORIES.find((cat) => !usedCategories.has(cat)) ??
        'Dining & Groceries';
      setCategory(firstAvailable);
      setMonthlyLimit('');
      setMonthKey(targetMonth);
    }
    setErrors({});
    setSubmitError(null);
  }, [open, editingBudget, defaultMonthKey, existingBudgets]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting || submitLockRef.current) return;
    setSubmitError(null);

    const parsedLimit = monthlyLimit.trim() === '' ? NaN : Number(monthlyLimit.trim());
    const payload: BudgetInput = {
      category,
      monthlyLimit: parsedLimit,
      monthKey,
    };

    const validation = validateBudgetInput(payload);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    // Prevent duplicate category budget for the exact same month
    const duplicate = existingBudgets.find(
      (b) =>
        b.category === payload.category &&
        b.monthKey === payload.monthKey &&
        b.id !== editingBudget?.id
    );
    if (duplicate) {
      setErrors({
        category: `A ${payload.category} budget already exists for ${formatMonthLabel(
          payload.monthKey
        )}. Edit that budget instead or pick another category.`,
      });
      return;
    }

    setErrors({});
    submitLockRef.current = true;
    try {
      await onSubmit(payload, editingBudget?.id);
      onClose();
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Could not save budget. Please check your inputs and retry.'
      );
    } finally {
      submitLockRef.current = false;
    }
  };

  return (
    <Modal
      open={open}
      onClose={submitting ? () => {} : onClose}
      title={editingBudget ? 'Edit Monthly Budget' : 'Create Monthly Budget'}
      subtitle="Set a monthly spending cap for a category. SpendSense AI calculates progress automatically from your actual expenses."
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {submitError && (
          <ErrorBanner message={submitError} onDismiss={() => setSubmitError(null)} />
        )}

        <FormField label="Spending Category" htmlFor="bud-category" error={errors.category} required>
          <SelectInput
            id="bud-category"
            value={category}
            hasError={Boolean(errors.category)}
            aria-describedby={errors.category ? 'bud-category-error' : undefined}
            onChange={(e) => {
              setCategory(e.target.value as ExpenseCategory);
              if (errors.category) setErrors((prev) => ({ ...prev, category: '' }));
            }}
          >
            {EXPENSE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </SelectInput>
        </FormField>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            label={`Budget Amount (${currency})`}
            htmlFor="bud-limit"
            error={errors.monthlyLimit}
            required
          >
            <TextInput
              id="bud-limit"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="1"
              max={SCHEMA_LIMITS.maxAmount}
              value={monthlyLimit}
              hasError={Boolean(errors.monthlyLimit)}
              aria-describedby={errors.monthlyLimit ? 'bud-limit-error' : undefined}
              onChange={(e) => {
                setMonthlyLimit(e.target.value);
                if (errors.monthlyLimit) {
                  setErrors((prev) => ({ ...prev, monthlyLimit: '' }));
                }
              }}
              placeholder="e.g., 10000"
              className="font-mono tabular-nums"
            />
          </FormField>

          <FormField label="Budget Month" htmlFor="bud-month" error={errors.monthKey} required>
            <TextInput
              id="bud-month"
              type="month"
              value={monthKey}
              hasError={Boolean(errors.monthKey)}
              aria-describedby={errors.monthKey ? 'bud-month-error' : undefined}
              onChange={(e) => {
                setMonthKey(e.target.value);
                if (errors.monthKey) setErrors((prev) => ({ ...prev, monthKey: '' }));
              }}
              className="font-mono"
            />
          </FormField>
        </div>

        <p className="text-[11px] text-slate-600 dark:text-[#94A3B8] leading-relaxed">
          Threshold alerts activate automatically:{' '}
          <strong className="text-emerald-600 dark:text-[#22C55E]">Within budget</strong> (&lt;80%),{' '}
          <strong className="text-amber-700 dark:text-amber-300">Approaching limit</strong> (80–100%), and{' '}
          <strong className="text-rose-600 dark:text-rose-400">Budget exceeded</strong> (&gt;100%).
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
            {submitting ? 'Saving...' : editingBudget ? 'Save Changes' : 'Create Budget'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
