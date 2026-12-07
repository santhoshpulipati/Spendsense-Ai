import { AlertTriangle, Loader2, Trash2 } from 'lucide-react';
import type { CurrencyCode, SavingsGoal } from '../../types/finance';
import { formatCurrency, formatDisplayDate } from '../../utils/formatters';
import { Modal } from '../common/Modal';
import { Button } from '../ui/Button';

interface DeleteGoalModalProps {
  goal: SavingsGoal | null;
  currency: CurrencyCode;
  deleting: boolean;
  onCancel: () => void;
  onConfirm: (goalId: string) => Promise<void>;
}

export function DeleteGoalModal({
  goal,
  currency,
  deleting,
  onCancel,
  onConfirm,
}: DeleteGoalModalProps) {
  if (!goal) return null;

  const handleConfirm = async () => {
    await onConfirm(goal.id);
    onCancel();
  };

  return (
    <Modal
      open={Boolean(goal)}
      onClose={deleting ? () => {} : onCancel}
      title="Delete Savings Goal"
      subtitle="This permanently removes the goal from your planner. No bank accounts or transactions are affected."
    >
      <div className="space-y-5">
        <div className="rounded-xl bg-slate-50 dark:bg-[#0B1020] border border-slate-200 dark:border-white/[0.08] p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
              {goal.name}
            </p>
            <span className="text-xs text-slate-500 dark:text-[#94A3B8] shrink-0">
              Target {formatDisplayDate(goal.targetDate)}
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums text-slate-700 dark:text-[#CBD5E1] pt-1 border-t border-slate-200 dark:border-white/[0.06]">
            <span>Saved: {formatCurrency(goal.currentAmount, currency)}</span>
            <span>Target: {formatCurrency(goal.targetAmount, currency)}</span>
          </div>
        </div>

        <div className="flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200/90 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 rounded-lg px-3.5 py-2.5">
          <AlertTriangle
            className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400"
            aria-hidden="true"
          />
          <p className="leading-relaxed">
            Once deleted, progress history for{' '}
            <span className="font-semibold text-slate-900 dark:text-white">{goal.name}</span>{' '}
            cannot be restored.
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
            {deleting ? 'Deleting...' : 'Delete Goal'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
