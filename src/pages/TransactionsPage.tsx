import {
  ArrowDownLeft,
  ArrowUpDown,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileText,
  Pencil,
  Plus,
  RotateCcw,
  ScanLine,
  Search,
  Tag,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Modal } from '../components/common/Modal';
import { EmptyState, ListSkeleton } from '../components/common/StateFeedback';
import { DeleteTransactionModal } from '../components/transactions/DeleteTransactionModal';
import { Button } from '../components/ui/Button';
import type { CurrencyCode, Transaction, TransactionType } from '../types/finance';
import { CategoryIconBadge } from '../utils/categoryIcons';
import {
  createDateFilterForPreset,
  exportTransactionsToCsv,
} from '../utils/financeAnalytics';
import {
  ALL_CATEGORIES,
  formatCreatedTimestamp,
  formatCurrency,
  formatDisplayDate,
} from '../utils/formatters';

type TransactionSortOption = 'newest' | 'oldest' | 'amount_desc' | 'amount_asc';

interface TransactionsPageProps {
  loading: boolean;
  transactions: Transaction[];
  currency: CurrencyCode;
  mutating: boolean;
  canLoadMore?: boolean;
  onLoadMore?: () => void;
  onAdd: (defaultType: TransactionType) => void;
  onEdit: (tx: Transaction) => void;
  onDelete: (id: string) => Promise<void>;
  onOpenSmartSnap?: () => void;
}

const PAGE_SIZES = [10, 25, 50] as const;

export function TransactionsPage({
  loading,
  transactions,
  currency,
  mutating,
  canLoadMore = false,
  onLoadMore,
  onAdd,
  onEdit,
  onDelete,
  onOpenSmartSnap,
}: TransactionsPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [sortBy, setSortBy] = useState<TransactionSortOption>('newest');

  // Pagination state
  const [pageSize, setPageSize] = useState<number>(10);
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Detail modal & delete confirmation modal targets
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [pendingDeleteTx, setPendingDeleteTx] = useState<Transaction | null>(null);

  const hasActiveFilters = Boolean(
    searchQuery.trim() ||
      typeFilter !== 'all' ||
      categoryFilter !== 'all' ||
      startDate ||
      endDate
  );

  // Reset to page 1 when filters, sort, or pageSize change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, typeFilter, categoryFilter, startDate, endDate, sortBy, pageSize]);

  // Keep selectedTx synced if edited/deleted in real time
  useEffect(() => {
    if (!selectedTx) return;
    const updated = transactions.find((item) => item.id === selectedTx.id);
    if (!updated) {
      setSelectedTx(null);
    } else if (updated !== selectedTx) {
      setSelectedTx(updated);
    }
  }, [transactions, selectedTx]);

  const filteredAndSorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const effectiveStart =
      startDate && endDate && startDate > endDate ? endDate : startDate;
    const effectiveEnd =
      startDate && endDate && startDate > endDate ? startDate : endDate;

    const matching = transactions.filter((tx) => {
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (categoryFilter !== 'all' && tx.category !== categoryFilter) return false;
      if (effectiveStart && tx.date < effectiveStart) return false;
      if (effectiveEnd && tx.date > effectiveEnd) return false;
      if (!q) return true;
      return (
        tx.title.toLowerCase().includes(q) ||
        tx.category.toLowerCase().includes(q) ||
        tx.note.toLowerCase().includes(q) ||
        String(tx.amount).includes(q)
      );
    });

    return [...matching].sort((a, b) => {
      if (sortBy === 'newest') {
        const dateDiff = b.date.localeCompare(a.date);
        if (dateDiff !== 0) return dateDiff;
        return (b.createdAt ?? '').localeCompare(a.createdAt ?? '');
      }
      if (sortBy === 'oldest') {
        const dateDiff = a.date.localeCompare(b.date);
        if (dateDiff !== 0) return dateDiff;
        return (a.createdAt ?? '').localeCompare(b.createdAt ?? '');
      }
      if (sortBy === 'amount_desc') {
        if (b.amount !== a.amount) return b.amount - a.amount;
        return b.date.localeCompare(a.date);
      }
      if (a.amount !== b.amount) return a.amount - b.amount;
      return b.date.localeCompare(a.date);
    });
  }, [transactions, searchQuery, typeFilter, categoryFilter, startDate, endDate, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const pageStartIndex = (safePage - 1) * pageSize;
  const pageEndIndex = Math.min(filteredAndSorted.length, pageStartIndex + pageSize);
  const paginatedTransactions = useMemo(
    () => filteredAndSorted.slice(pageStartIndex, pageEndIndex),
    [filteredAndSorted, pageStartIndex, pageEndIndex]
  );

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of filteredAndSorted) {
      if (tx.type === 'income') income += tx.amount;
      else expense += tx.amount;
    }
    return {
      income: Math.round(income * 100) / 100,
      expense: Math.round(expense * 100) / 100,
      net: Math.round((income - expense) * 100) / 100,
    };
  }, [filteredAndSorted]);

  const clearAllFilters = () => {
    setSearchQuery('');
    setTypeFilter('all');
    setCategoryFilter('all');
    setStartDate('');
    setEndDate('');
    setSortBy('newest');
  };

  const applyQuickDatePreset = (preset: 'this_month' | 'last_month' | 'all') => {
    if (preset === 'all') {
      setStartDate('');
      setEndDate('');
      return;
    }
    const range = createDateFilterForPreset(preset);
    setStartDate(range.startDate);
    setEndDate(range.endDate);
  };

  const handleExportCsv = () => {
    const csv = exportTransactionsToCsv(filteredAndSorted);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `spendsense-transactions-${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return <ListSkeleton rows={6} />;
  }

  const emptyStateCopy =
    transactions.length === 0
      ? {
          title: 'Add your first transaction',
          description:
            'Record income, log an expense, or scan a receipt with SmartSnap AI. Every entry updates your Dashboard, Budgets, Reports, and AI Insights in real time.',
        }
      : typeFilter === 'income' && !searchQuery && categoryFilter === 'all' && !startDate && !endDate
      ? {
          title: 'No income recorded yet',
          description:
            'Add your salary, freelance payouts, or other inflows to track net cashflow and savings rate accurately.',
        }
      : typeFilter === 'expense' && !searchQuery && categoryFilter === 'all' && !startDate && !endDate
      ? {
          title: 'No expenses recorded yet',
          description:
            'Log an expense manually or capture a receipt with SmartSnap AI to monitor category spending.',
        }
      : {
          title: 'No matching transactions',
          description:
            'Try adjusting your search keywords, date range, category, or type filters.',
        };

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-xl sm:text-2xl font-bold tracking-[-0.025em] text-slate-900 dark:text-[#F8FAFC]">
            Transaction Ledger
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-[#94A3B8]">
            {filteredAndSorted.length}{' '}
            {filteredAndSorted.length === 1 ? 'record' : 'records'} · Inflow{' '}
            <span className="font-mono tabular-nums text-emerald-600 dark:text-[#22C55E] font-semibold">
              {formatCurrency(totals.income, currency)}
            </span>{' '}
            · Outflow{' '}
            <span className="font-mono tabular-nums text-slate-900 dark:text-[#F8FAFC] font-semibold">
              {formatCurrency(totals.expense, currency)}
            </span>{' '}
            · Net{' '}
            <span
              className={`font-mono tabular-nums font-semibold ${
                totals.net >= 0
                  ? 'text-emerald-600 dark:text-[#22C55E]'
                  : 'text-rose-600 dark:text-[#F87171]'
              }`}
            >
              {totals.net >= 0 ? '+' : ''}
              {formatCurrency(totals.net, currency)}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="primary"
            size="sm"
            onClick={() => onAdd('expense')}
            leftIcon={<Plus className="w-3.5 h-3.5" aria-hidden="true" />}
          >
            Add Expense
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onAdd('income')}
            leftIcon={<ArrowDownLeft className="w-3.5 h-3.5 text-[#22C55E]" aria-hidden="true" />}
          >
            Add Income
          </Button>
          {onOpenSmartSnap && (
            <Button
              variant="outline"
              size="sm"
              onClick={onOpenSmartSnap}
              leftIcon={<ScanLine className="w-3.5 h-3.5 text-[#A78BFA]" aria-hidden="true" />}
            >
              Scan Receipt
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            disabled={filteredAndSorted.length === 0}
            onClick={handleExportCsv}
            leftIcon={<Download className="w-3.5 h-3.5" aria-hidden="true" />}
          >
            Export CSV
          </Button>
        </div>
      </div>

      {/* Search, Type, Category, Date Range, and Sort Toolbar */}
      <section
        aria-label="Filter and sort transactions"
        className="bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.045),0_1px_2px_rgba(0,0,0,0.28)] rounded-2xl p-4 space-y-3"
      >
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
          <div className="relative flex-1 min-w-0">
            <Search
              className="w-4 h-4 text-slate-400 dark:text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <label htmlFor="tx-search" className="sr-only">
              Search transactions
            </label>
            <input
              id="tx-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search merchant, description, category, notes, or amount..."
              className="w-full min-h-[42px] pl-10 pr-3.5 py-2 rounded-xl bg-slate-50/80 dark:bg-[#0B1020] border border-slate-300/90 dark:border-white/[0.1] text-sm text-slate-900 dark:text-[#F8FAFC] placeholder-slate-400 dark:placeholder-[#64748B] focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/20 focus:outline-none transition-colors"
            />
          </div>

          <div
            role="group"
            aria-label="Filter by transaction type"
            className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0B1020] border border-slate-200/80 dark:border-white/[0.075] shrink-0"
          >
            {(['all', 'income', 'expense'] as const).map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={typeFilter === t}
                onClick={() => setTypeFilter(t)}
                className={`flex-1 lg:flex-none px-3.5 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors whitespace-nowrap min-h-[34px] ${
                  typeFilter === t
                    ? 'bg-gradient-to-b from-[#8B5CF6] to-[#7C3AED] text-white shadow-xs'
                    : 'text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-[#F8FAFC]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex items-center gap-2.5 shrink-0">
            <div>
              <label htmlFor="tx-cat-filter" className="sr-only">
                Filter by category
              </label>
              <select
                id="tx-cat-filter"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="w-full min-h-[42px] lg:w-44 px-3 py-2 rounded-xl bg-slate-50/80 dark:bg-[#0B1020] border border-slate-300/90 dark:border-white/[0.1] text-xs text-slate-900 dark:text-[#F8FAFC] focus:border-[#8B5CF6] focus:outline-none"
              >
                <option value="all">All Categories</option>
                {ALL_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative">
              <ArrowUpDown
                className="w-3.5 h-3.5 text-slate-400 dark:text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <label htmlFor="tx-sort" className="sr-only">
                Sort transactions
              </label>
              <select
                id="tx-sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as TransactionSortOption)}
                className="w-full min-h-[42px] lg:w-44 pl-8 pr-3 py-2 rounded-xl bg-slate-50/80 dark:bg-[#0B1020] border border-slate-300/90 dark:border-white/[0.1] text-xs text-slate-900 dark:text-[#F8FAFC] focus:border-[#8B5CF6] focus:outline-none"
              >
                <option value="newest">Sort: Newest first</option>
                <option value="oldest">Sort: Oldest first</option>
                <option value="amount_desc">Sort: Amount (High–Low)</option>
                <option value="amount_asc">Sort: Amount (Low–High)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Row 2: Date Range Filter + Quick Presets + Clear Filters */}
        <div className="pt-3 border-t border-slate-200/80 dark:border-white/[0.065] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-[#94A3B8]">
              <Calendar
                className="w-3.5 h-3.5 text-violet-600 dark:text-[#A78BFA]"
                aria-hidden="true"
              />
              Date Range
            </span>
            <div className="grid grid-cols-1 min-[430px]:flex min-[430px]:flex-wrap items-stretch min-[430px]:items-center gap-2 w-full sm:w-auto">
              <label htmlFor="tx-date-from" className="sr-only">
                From date
              </label>
              <input
                id="tx-date-from"
                type="date"
                value={startDate}
                max={endDate || undefined}
                onChange={(e) => setStartDate(e.target.value)}
                aria-label="Filter from date"
                className="w-full min-[430px]:w-auto min-h-[40px] sm:min-h-[34px] px-2.5 py-1.5 rounded-xl bg-slate-50/80 dark:bg-[#0B1020] border border-slate-300/90 dark:border-white/[0.1] text-xs text-slate-900 dark:text-[#F8FAFC] font-mono focus:border-[#8B5CF6] focus:outline-none"
              />
              <span className="text-xs text-slate-500 dark:text-[#64748B] text-center min-[430px]:text-left">
                to
              </span>
              <label htmlFor="tx-date-to" className="sr-only">
                To date
              </label>
              <input
                id="tx-date-to"
                type="date"
                value={endDate}
                min={startDate || undefined}
                onChange={(e) => setEndDate(e.target.value)}
                aria-label="Filter to date"
                className="w-full min-[430px]:w-auto min-h-[40px] sm:min-h-[34px] px-2.5 py-1.5 rounded-xl bg-slate-50/80 dark:bg-[#0B1020] border border-slate-300/90 dark:border-white/[0.1] text-xs text-slate-900 dark:text-[#F8FAFC] font-mono focus:border-[#8B5CF6] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => applyQuickDatePreset('this_month')}
                className="min-h-[36px] sm:min-h-[30px] px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-slate-50 dark:bg-[#0B1020] border border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-[#CBD5E1] hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-white/[0.18] transition-colors"
              >
                This Month
              </button>
              <button
                type="button"
                onClick={() => applyQuickDatePreset('last_month')}
                className="min-h-[36px] sm:min-h-[30px] px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-slate-50 dark:bg-[#0B1020] border border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-[#CBD5E1] hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-white/[0.18] transition-colors"
              >
                Last Month
              </button>
              {(startDate || endDate) && (
                <button
                  type="button"
                  onClick={() => applyQuickDatePreset('all')}
                  className="min-h-[36px] sm:min-h-[30px] px-2 py-1.5 rounded-lg text-[11px] font-medium text-violet-600 dark:text-[#A78BFA] hover:text-violet-800 dark:hover:text-white transition-colors"
                >
                  All Dates
                </button>
              )}
            </div>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-600 dark:text-[#A78BFA] hover:text-violet-800 dark:hover:text-white transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Reset Filters
            </button>
          )}
        </div>
      </section>

      {filteredAndSorted.length === 0 ? (
        <EmptyState
          title={emptyStateCopy.title}
          description={emptyStateCopy.description}
          action={
            transactions.length === 0 ? (
              <Button variant="primary" onClick={() => onAdd('expense')}>
                Add Expense
              </Button>
            ) : typeFilter === 'income' && !searchQuery ? (
              <Button variant="primary" onClick={() => onAdd('income')}>
                Add Income
              </Button>
            ) : typeFilter === 'expense' && !searchQuery ? (
              <Button variant="primary" onClick={() => onAdd('expense')}>
                Add Expense
              </Button>
            ) : (
              <Button variant="secondary" onClick={clearAllFilters}>
                Clear Filters
              </Button>
            )
          }
          secondaryAction={
            transactions.length === 0 ? (
              <Button variant="secondary" onClick={() => onAdd('income')}>
                Add Income
              </Button>
            ) : hasActiveFilters ? (
              <Button variant="ghost" onClick={clearAllFilters}>
                Show All Records
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          {/* Dedicated Mobile List Layout (Tap to inspect details) */}
          <div className="md:hidden bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.045)] rounded-2xl divide-y divide-slate-200/80 dark:divide-white/[0.06] overflow-hidden">
            {paginatedTransactions.map((tx) => (
              <div
                key={tx.id}
                onClick={() => setSelectedTx(tx)}
                className="p-3.5 sm:p-4 flex items-center justify-between gap-2.5 active:bg-slate-50 dark:active:bg-white/[0.03] transition-colors cursor-pointer"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <CategoryIconBadge category={tx.category} type={tx.type} size="md" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-[#F8FAFC] truncate">
                      {tx.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5 truncate">
                      {tx.category} · {formatDisplayDate(tx.date)}
                      {tx.source === 'SmartSnap AI' ? ' · SmartSnap' : ''}
                    </p>
                    {tx.note && (
                      <p className="text-[11px] text-slate-500 dark:text-[#64748B] truncate mt-0.5">
                        {tx.note}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1.5 shrink-0">
                  <span
                    className={`text-sm font-mono tabular-nums font-semibold ${
                      tx.type === 'income'
                        ? 'text-emerald-600 dark:text-[#22C55E]'
                        : 'text-slate-900 dark:text-[#F8FAFC]'
                    }`}
                  >
                    {tx.type === 'income' ? '+' : '−'}
                    {formatCurrency(tx.amount, currency)}
                  </span>
                  <div
                    className="flex items-center gap-0.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => onEdit(tx)}
                      aria-label={`Edit ${tx.title}`}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-500 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={mutating}
                      onClick={() => setPendingDeleteTx(tx)}
                      aria-label={`Delete ${tx.title}`}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-500 dark:text-[#94A3B8] hover:text-rose-600 dark:hover:text-[#F87171] hover:bg-rose-50 dark:hover:bg-[#F87171]/12 disabled:opacity-40 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop & Tablet Precision Table */}
          <div className="hidden md:block bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.045),0_1px_2px_rgba(0,0,0,0.28)] rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/80 dark:border-white/[0.075] bg-slate-50/70 dark:bg-[#111827]/70 text-[11px] font-semibold uppercase tracking-[0.05em] text-slate-500 dark:text-[#64748B]">
                    <th className="py-3.5 pl-6 pr-4">Date</th>
                    <th className="py-3.5 px-4">Transaction</th>
                    <th className="py-3.5 px-4">Category</th>
                    <th className="py-3.5 px-4 hidden lg:table-cell">Status &amp; Source</th>
                    <th className="py-3.5 px-4 text-right">Amount</th>
                    <th className="py-3.5 pl-4 pr-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.055] text-sm">
                  {paginatedTransactions.map((tx) => (
                    <tr
                      key={tx.id}
                      onClick={() => setSelectedTx(tx)}
                      className="group hover:bg-slate-50/90 dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
                    >
                      <td className="py-3.5 pl-6 pr-4 text-xs font-mono tabular-nums text-slate-600 dark:text-[#94A3B8] whitespace-nowrap">
                        {formatDisplayDate(tx.date)}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <CategoryIconBadge category={tx.category} type={tx.type} size="sm" />
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 dark:text-[#F8FAFC] truncate max-w-[260px] group-hover:text-violet-600 dark:group-hover:text-[#A78BFA] transition-colors">
                              {tx.title}
                            </p>
                            {tx.note && (
                              <p className="text-xs text-slate-500 dark:text-[#64748B] truncate max-w-xs mt-0.5">
                                {tx.note}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-700 dark:text-[#CBD5E1] whitespace-nowrap">
                        {tx.category}
                      </td>
                      <td className="py-3.5 px-4 text-xs hidden lg:table-cell whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-[#94A3B8]">
                          <CheckCircle2
                            className={`w-3.5 h-3.5 shrink-0 ${
                              tx.type === 'income'
                                ? 'text-emerald-600 dark:text-[#22C55E]'
                                : 'text-violet-600 dark:text-[#A78BFA]'
                            }`}
                            aria-hidden="true"
                          />
                          <span className="text-slate-800 dark:text-[#E2E8F0] font-medium">
                            {tx.type === 'income' ? 'Income' : 'Expense'}
                          </span>
                          <span aria-hidden="true" className="text-slate-300 dark:text-white/20">
                            ·
                          </span>
                          <span
                            className={
                              tx.source === 'SmartSnap AI'
                                ? 'text-violet-600 dark:text-[#A78BFA] font-medium'
                                : 'text-slate-500 dark:text-[#94A3B8]'
                            }
                          >
                            {tx.source === 'SmartSnap AI' ? 'SmartSnap AI' : 'Manual'}
                          </span>
                        </span>
                      </td>
                      <td
                        className={`py-3.5 px-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                          tx.type === 'income'
                            ? 'text-emerald-600 dark:text-[#22C55E]'
                            : 'text-slate-900 dark:text-[#F8FAFC]'
                        }`}
                      >
                        {tx.type === 'income' ? '+' : '−'}
                        {formatCurrency(tx.amount, currency)}
                      </td>
                      <td
                        className="py-3.5 pl-4 pr-6 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEdit(tx)}
                            aria-label={`Edit ${tx.title}`}
                            className="p-2 rounded-lg text-slate-500 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.07] transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={mutating}
                            onClick={() => setPendingDeleteTx(tx)}
                            aria-label={`Delete ${tx.title}`}
                            className="p-2 rounded-lg text-slate-500 dark:text-[#94A3B8] hover:text-rose-600 dark:hover:text-[#F87171] hover:bg-rose-50 dark:hover:bg-[#F87171]/12 transition-colors disabled:opacity-40"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Pagination & Efficient Cloud Loading Controls */}
          <nav
            aria-label="Transaction list pagination"
            className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-none text-xs"
          >
            <div className="flex flex-wrap items-center gap-3 text-slate-500 dark:text-[#94A3B8]">
              <span className="font-mono tabular-nums">
                Showing <strong className="text-slate-900 dark:text-[#F8FAFC]">{pageStartIndex + 1}</strong>–
                <strong className="text-slate-900 dark:text-[#F8FAFC]">{pageEndIndex}</strong> of{' '}
                <strong className="text-slate-900 dark:text-[#F8FAFC]">{filteredAndSorted.length}</strong>
              </span>

              <div className="flex items-center gap-1.5">
                <label htmlFor="tx-page-size" className="text-slate-500 dark:text-[#94A3B8]">
                  Rows:
                </label>
                <select
                  id="tx-page-size"
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className="bg-slate-50 dark:bg-[#0B1020] border border-slate-300 dark:border-white/[0.1] rounded-lg px-2 py-1 text-xs text-slate-900 dark:text-[#F8FAFC] font-mono focus:border-[#8B5CF6] focus:outline-none"
                >
                  {PAGE_SIZES.map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              {canLoadMore && onLoadMore && (
                <Button variant="outline" size="sm" onClick={onLoadMore}>
                  Load Older Records
                </Button>
              )}

              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                aria-label="Previous page"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[38px] sm:min-h-[34px] rounded-xl bg-slate-50 dark:bg-[#0B1020] border border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-[#CBD5E1] hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-white/[0.18] disabled:opacity-40 disabled:pointer-events-none transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                Prev
              </button>

              <span className="px-2 font-mono tabular-nums text-slate-700 dark:text-[#CBD5E1]">
                Page {safePage} / {totalPages}
              </span>

              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Next page"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[38px] sm:min-h-[34px] rounded-xl bg-slate-50 dark:bg-[#0B1020] border border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-[#CBD5E1] hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-white/[0.18] disabled:opacity-40 disabled:pointer-events-none transition-colors"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </nav>
        </>
      )}

      {/* Transaction Detail Inspection Modal */}
      <Modal
        open={Boolean(selectedTx)}
        title="Transaction Details"
        subtitle={
          selectedTx
            ? `${selectedTx.type === 'income' ? 'Income' : 'Expense'} · Synced with your ledger`
            : undefined
        }
        onClose={() => setSelectedTx(null)}
      >
        {selectedTx && (
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-4 p-4 rounded-2xl bg-slate-50 dark:bg-[#0B1020] border border-slate-200/80 dark:border-white/[0.075]">
              <div className="flex items-center gap-3 min-w-0">
                <CategoryIconBadge
                  category={selectedTx.category}
                  type={selectedTx.type}
                  size="md"
                />
                <div className="min-w-0">
                  <p className="text-base font-semibold text-slate-900 dark:text-[#F8FAFC] break-words">
                    {selectedTx.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
                    {selectedTx.category}
                  </p>
                </div>
              </div>
              <p
                className={`text-lg sm:text-xl font-bold font-mono tabular-nums shrink-0 ${
                  selectedTx.type === 'income'
                    ? 'text-emerald-600 dark:text-[#22C55E]'
                    : 'text-slate-900 dark:text-[#F8FAFC]'
                }`}
              >
                {selectedTx.type === 'income' ? '+' : '−'}
                {formatCurrency(selectedTx.amount, currency)}
              </p>
            </div>

            <dl className="divide-y divide-slate-200/80 dark:divide-white/[0.065] text-sm">
              <div className="py-3 flex items-center justify-between gap-4">
                <dt className="inline-flex items-center gap-2 text-xs text-slate-500 dark:text-[#94A3B8]">
                  <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                  Transaction Date
                </dt>
                <dd className="font-mono tabular-nums text-xs font-medium text-slate-900 dark:text-[#F8FAFC]">
                  {formatDisplayDate(selectedTx.date)}
                </dd>
              </div>
              <div className="py-3 flex items-center justify-between gap-4">
                <dt className="inline-flex items-center gap-2 text-xs text-slate-500 dark:text-[#94A3B8]">
                  <Tag className="w-3.5 h-3.5" aria-hidden="true" />
                  Type &amp; Source
                </dt>
                <dd className="text-xs font-medium text-slate-900 dark:text-[#F8FAFC]">
                  {selectedTx.type === 'income' ? 'Income' : 'Expense'} ·{' '}
                  <span
                    className={
                      selectedTx.source === 'SmartSnap AI'
                        ? 'text-violet-600 dark:text-[#A78BFA]'
                        : 'text-slate-600 dark:text-[#94A3B8]'
                    }
                  >
                    {selectedTx.source === 'SmartSnap AI' ? 'SmartSnap AI Scan' : 'Manual Entry'}
                  </span>
                </dd>
              </div>
              {selectedTx.createdAt && (
                <div className="py-3 flex items-center justify-between gap-4">
                  <dt className="inline-flex items-center gap-2 text-xs text-slate-500 dark:text-[#94A3B8]">
                    <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                    Recorded At
                  </dt>
                  <dd className="font-mono tabular-nums text-xs text-slate-700 dark:text-[#CBD5E1]">
                    {formatCreatedTimestamp(selectedTx.createdAt)}
                  </dd>
                </div>
              )}
              <div className="py-3 space-y-1.5">
                <dt className="inline-flex items-center gap-2 text-xs text-slate-500 dark:text-[#94A3B8]">
                  <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                  Notes
                </dt>
                <dd className="text-xs text-slate-700 dark:text-[#CBD5E1] leading-relaxed">
                  {selectedTx.note || 'No additional notes attached to this transaction.'}
                </dd>
              </div>
            </dl>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-200/80 dark:border-white/[0.07]">
              <Button
                variant="danger"
                size="sm"
                disabled={mutating}
                leftIcon={<Trash2 className="w-3.5 h-3.5" aria-hidden="true" />}
                onClick={() => {
                  const target = selectedTx;
                  setSelectedTx(null);
                  setPendingDeleteTx(target);
                }}
              >
                Delete
              </Button>
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Pencil className="w-3.5 h-3.5" aria-hidden="true" />}
                onClick={() => {
                  const target = selectedTx;
                  setSelectedTx(null);
                  onEdit(target);
                }}
              >
                Edit Transaction
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Accessible Delete Confirmation Modal */}
      <DeleteTransactionModal
        transaction={pendingDeleteTx}
        currency={currency}
        deleting={mutating}
        onCancel={() => setPendingDeleteTx(null)}
        onConfirm={onDelete}
      />
    </div>
  );
}
