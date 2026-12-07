import { AlertTriangle, Loader2, Trash2 } from 'lucide-react';
import type { Budget, CurrencyCode } from '../../types/finance';
import { formatCurrency, formatMonthLabel } from '../../utils/formatters';
import { Modal } from '../common/Modal';
import { Button } from '../ui/Button';

interface DeleteBudgetModalProps {
  budget: Budget | null;
  spent: number;
  currency: CurrencyCode;
  deleting: boolean;
  onCancel: () => void;
  onConfirm: (budgetId: string) => Promise<void>;
}

export function DeleteBudgetModal({
  budget,
  spent,
  currency,
  deleting,
  onCancel,
  onConfirm,
}: DeleteBudgetModalProps) {
  if (!budget) return null;

  const handleConfirm = async () => {
    await onConfirm(budget.id);
    onCancel();
  };

  return (
    <Modal
      open={Boolean(budget)}
      onClose={deleting ? () => {} : onCancel}
      title="Delete Monthly Budget"
      subtitle="Your recorded transactions will remain intact, but this category limit will be removed."
    >
      <div className="space-y-5">
        <div className="rounded-xl bg-slate-50 dark:bg-[#0B1020] border border-slate-200 dark:border-white/[0.08] p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              {budget.category}
            </p>
            <span className="text-xs text-slate-500 dark:text-[#94A3B8]">
              {formatMonthLabel(budget.monthKey)}
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums text-slate-700 dark:text-[#CBD5E1] pt-1 border-t border-slate-200 dark:border-white/[0.06]">
            <span>Monthly Cap: {formatCurrency(budget.monthlyLimit, currency)}</span>
            <span>Spent: {formatCurrency(spent, currency)}</span>
          </div>
        </div>

        <div className="flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200/90 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 rounded-lg px-3.5 py-2.5">
          <AlertTriangle
            className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400"
            aria-hidden="true"
          />
          <p className="leading-relaxed">
            Removing this budget stops tracking spending thresholds for{' '}
            <span className="font-semibold text-slate-900 dark:text-white">
              {budget.category}
            </span>{' '}
            in {formatMonthLabel(budget.monthKey)}.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
          <Button variant="ghost" disabled={deleting} onClick={onCancel}>
            Cancel
          </Button>
          <Button
            variant="danger"
            disabled={deleting}
            onClick={() => void handleConfirm()}
            leftIcon={
              deleting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              )
            }
          >
            {deleting ? 'Deleting...' : 'Delete Budget'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
