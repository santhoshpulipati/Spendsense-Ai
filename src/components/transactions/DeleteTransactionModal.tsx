import { AlertTriangle, Loader2, Trash2 } from 'lucide-react';
import type { CurrencyCode, Transaction } from '../../types/finance';
import { formatCurrency, formatDisplayDate } from '../../utils/formatters';
import { Modal } from '../common/Modal';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';

interface DeleteTransactionModalProps {
  transaction: Transaction | null;
  currency: CurrencyCode;
  deleting: boolean;
  onCancel: () => void;
  onConfirm: (id: string) => Promise<void>;
}

export function DeleteTransactionModal({
  transaction,
  currency,
  deleting,
  onCancel,
  onConfirm,
}: DeleteTransactionModalProps) {
  if (!transaction) return null;

  const handleConfirm = async () => {
    await onConfirm(transaction.id);
    onCancel();
  };

  return (
    <Modal
      open={Boolean(transaction)}
      onClose={deleting ? () => {} : onCancel}
      title="Delete Transaction"
      subtitle="This action cannot be undone and will immediately recalculate your dashboard totals."
    >
      <div className="space-y-5">
        <div className="rounded-xl bg-slate-50 dark:bg-[#0B1020] border border-slate-200/80 dark:border-white/[0.08] p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <Badge tone={transaction.type === 'income' ? 'green' : 'blue'}>
              {transaction.type === 'income' ? 'Income' : 'Expense'}
            </Badge>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-[#94A3B8]">
              {formatDisplayDate(transaction.date)}
            </span>
          </div>

          <div className="flex items-baseline justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                {transaction.title}
              </p>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
                {transaction.category}
              </p>
            </div>
            <span
              className={`text-base font-mono tabular-nums font-semibold shrink-0 ${
                transaction.type === 'income'
                  ? 'text-emerald-600 dark:text-[#22C55E]'
                  : 'text-slate-900 dark:text-white'
              }`}
            >
              {transaction.type === 'income' ? '+' : '−'}
              {formatCurrency(transaction.amount, currency)}
            </span>
          </div>
        </div>

        <div className="flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200/90 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 rounded-lg px-3.5 py-2.5">
          <AlertTriangle
            className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400"
            aria-hidden="true"
          />
          <p className="leading-relaxed">
            Deleting this record permanently removes it from your ledger and updates
            monthly cashflow, category charts, and budget progress.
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
            {deleting ? 'Deleting...' : 'Delete Transaction'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
