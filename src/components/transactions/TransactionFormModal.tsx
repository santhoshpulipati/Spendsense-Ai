import { ArrowDownLeft, ArrowUpRight, Clock, Loader2 } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type {
  CurrencyCode,
  Transaction,
  TransactionCategory,
  TransactionInput,
  TransactionType,
} from '../../types/finance';
import { validateTransactionInput } from '../../utils/financeAnalytics';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  SCHEMA_LIMITS,
  formatCreatedTimestamp,
  getTodayIsoDate,
} from '../../utils/formatters';
import { Modal } from '../common/Modal';
import { ErrorBanner } from '../common/StateFeedback';
import { Button } from '../ui/Button';
import { FormField, SelectInput, TextAreaInput, TextInput } from '../ui/Input';

interface TransactionFormModalProps {
  open: boolean;
  editingTransaction: Transaction | null;
  defaultType?: TransactionType;
  currency?: CurrencyCode;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (input: TransactionInput, editingId?: string) => Promise<void>;
}

export function TransactionFormModal({
  open,
  editingTransaction,
  defaultType = 'expense',
  currency = 'INR',
  submitting,
  onClose,
  onSubmit,
}: TransactionFormModalProps) {
  const [type, setType] = useState<TransactionType>(defaultType);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<TransactionCategory>('Dining & Groceries');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(getTodayIsoDate());
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const submitLockRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    if (editingTransaction) {
      setType(editingTransaction.type);
      setTitle(editingTransaction.title);
      setCategory(editingTransaction.category);
      setAmount(String(editingTransaction.amount));
      setDate(editingTransaction.date);
      setNote(editingTransaction.note);
    } else {
      setType(defaultType);
      setTitle('');
      setCategory(defaultType === 'income' ? 'Salary' : 'Dining & Groceries');
      setAmount('');
      setDate(getTodayIsoDate());
      setNote('');
    }
    setErrors({});
    setSubmitError(null);
  }, [open, editingTransaction, defaultType]);

  const categories = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    const nextList = nextType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    if (!nextList.includes(category as never)) {
      setCategory(nextList[0]);
    }
    if (errors.category) {
      setErrors((prev) => ({ ...prev, category: '' }));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting || submitLockRef.current) return;
    setSubmitError(null);

    const trimmedAmount = amount.trim();
    const parsedAmount = trimmedAmount === '' ? NaN : Number(trimmedAmount);
    const payload: TransactionInput = {
      type,
      title: title.trim(),
      category,
      amount: parsedAmount,
      date,
      note: note.trim(),
    };

    const validation = validateTransactionInput(payload);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    submitLockRef.current = true;
    try {
      await onSubmit(payload, editingTransaction?.id);
      onClose();
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Could not save transaction. Please verify your entries and try again.'
      );
    } finally {
      submitLockRef.current = false;
    }
  };

  return (
    <Modal
      open={open}
      onClose={submitting ? () => {} : onClose}
      title={
        editingTransaction
          ? 'Edit Transaction'
          : type === 'income'
          ? 'Add Income Transaction'
          : 'Add Expense Transaction'
      }
      subtitle="Saved entries immediately update your dashboard totals, charts, and budget pacing."
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {submitError && (
          <ErrorBanner message={submitError} onDismiss={() => setSubmitError(null)} />
        )}

        <div>
          <span className="block text-xs font-medium text-slate-700 dark:text-[#CBD5E1] mb-2">
            Transaction Type
          </span>
          <div
            role="group"
            aria-label="Transaction type"
            className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#0B1020] border border-slate-200/80 dark:border-white/[0.08]"
          >
            <button
              type="button"
              aria-pressed={type === 'expense'}
              onClick={() => handleTypeChange('expense')}
              className={`py-2 px-3 text-xs font-medium rounded-lg transition-colors flex items-center justify-center gap-1.5 min-h-[38px] ${
                type === 'expense'
                  ? 'bg-white dark:bg-[#3B82F6]/16 text-blue-700 dark:text-white border border-blue-300 dark:border-[#3B82F6]/35 shadow-xs dark:shadow-none'
                  : 'text-slate-600 dark:text-[#8A99B3] hover:text-slate-900 dark:hover:text-white border border-transparent'
              }`}
            >
              <ArrowUpRight className="w-3.5 h-3.5 text-blue-600 dark:text-[#60A5FA]" aria-hidden="true" />
              Expense
            </button>
            <button
              type="button"
              aria-pressed={type === 'income'}
              onClick={() => handleTypeChange('income')}
              className={`py-2 px-3 text-xs font-medium rounded-lg transition-colors flex items-center justify-center gap-1.5 min-h-[38px] ${
                type === 'income'
                  ? 'bg-white dark:bg-[#22C55E]/16 text-emerald-700 dark:text-white border border-emerald-300 dark:border-[#22C55E]/35 shadow-xs dark:shadow-none'
                  : 'text-slate-600 dark:text-[#8A99B3] hover:text-slate-900 dark:hover:text-white border border-transparent'
              }`}
            >
              <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-600 dark:text-[#4ADE80]" aria-hidden="true" />
              Income
            </button>
          </div>
        </div>

        <FormField label="Description" htmlFor="tx-title" error={errors.title} required>
          <TextInput
            id="tx-title"
            type="text"
            maxLength={SCHEMA_LIMITS.titleMax}
            value={title}
            hasError={Boolean(errors.title)}
            aria-describedby={errors.title ? 'tx-title-error' : undefined}
            onChange={(e) => {
              setTitle(e.target.value);
              if (errors.title) setErrors((prev) => ({ ...prev, title: '' }));
            }}
            placeholder={
              type === 'income'
                ? 'e.g., Monthly Salary, Freelance Invoice'
                : 'e.g., Fresh Market Groceries, Apartment Rent'
            }
          />
        </FormField>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            label={`Amount (${currency})`}
            htmlFor="tx-amount"
            error={errors.amount}
            required
          >
            <TextInput
              id="tx-amount"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              max={SCHEMA_LIMITS.maxAmount}
              value={amount}
              hasError={Boolean(errors.amount)}
              aria-describedby={errors.amount ? 'tx-amount-error' : undefined}
              onChange={(e) => {
                setAmount(e.target.value);
                if (errors.amount) setErrors((prev) => ({ ...prev, amount: '' }));
              }}
              placeholder="0.00"
              className="font-mono tabular-nums"
            />
          </FormField>

          <FormField label="Date" htmlFor="tx-date" error={errors.date} required>
            <TextInput
              id="tx-date"
              type="date"
              min="1970-01-01"
              value={date}
              hasError={Boolean(errors.date)}
              aria-describedby={errors.date ? 'tx-date-error' : undefined}
              onChange={(e) => {
                setDate(e.target.value);
                if (errors.date) setErrors((prev) => ({ ...prev, date: '' }));
              }}
              className="font-mono"
            />
          </FormField>
        </div>

        <FormField label="Category" htmlFor="tx-category" error={errors.category} required>
          <SelectInput
            id="tx-category"
            value={category}
            hasError={Boolean(errors.category)}
            aria-describedby={errors.category ? 'tx-category-error' : undefined}
            onChange={(e) => setCategory(e.target.value as TransactionCategory)}
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </SelectInput>
        </FormField>

        <FormField
          label={`Note (optional · ${note.length}/${SCHEMA_LIMITS.noteMax})`}
          htmlFor="tx-note"
          error={errors.note}
        >
          <TextAreaInput
            id="tx-note"
            rows={2}
            maxLength={SCHEMA_LIMITS.noteMax}
            value={note}
            hasError={Boolean(errors.note)}
            aria-describedby={errors.note ? 'tx-note-error' : undefined}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Add context, payment mode, or receipt reference"
          />
        </FormField>

        {editingTransaction?.createdAt && (
          <p className="text-[11px] text-slate-500 dark:text-[#64748B] flex items-center gap-1.5 font-mono">
            <Clock className="w-3 h-3" aria-hidden="true" />
            Created {formatCreatedTimestamp(editingTransaction.createdAt)}
          </p>
        )}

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
            {submitting
              ? 'Saving...'
              : editingTransaction
              ? 'Save Changes'
              : type === 'income'
              ? 'Save Income'
              : 'Save Expense'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
