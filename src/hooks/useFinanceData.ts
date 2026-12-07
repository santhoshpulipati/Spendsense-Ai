import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createSyntheticSampleData } from '../data/sampleData';
import {
  contributeToGoalDoc,
  createBudgetDoc,
  createGoalDoc,
  createTransactionDoc,
  deleteBudgetDoc,
  deleteGoalDoc,
  deleteTransactionDoc,
  subscribeToBudgets,
  subscribeToGoals,
  subscribeToTransactions,
  updateBudgetDoc,
  updateGoalDoc,
  updateTransactionDoc,
} from '../services/financeService';
import { mapFirestoreUserError } from '../services/firebaseService';
import type {
  Budget,
  BudgetInput,
  CurrencyCode,
  DashboardDateFilter,
  DataMode,
  DateFilterPreset,
  SavingsGoal,
  SavingsGoalInput,
  Transaction,
  TransactionInput,
} from '../types/finance';
import {
  buildCashflowSeriesForFilter,
  buildCategoryBreakdownForRange,
  buildSpendingTrendSeries,
  computeFinancialSummaryForRange,
  createDateFilterForPreset,
  filterTransactionsByDateRange,
  getPreviousMonthKey,
  resolveDateFilterRange,
} from '../utils/financeAnalytics';
import { getCurrentMonthKey } from '../utils/formatters';
import { useAuth } from './useAuth';

export interface FeedbackNotice {
  type: 'success' | 'error';
  message: string;
}

export function useFinanceData(forceSamplePreview = false) {
  const { user, profile, effectivePreferences, authReady } = useAuth();
  const uid = forceSamplePreview ? null : (user?.uid ?? null);
  const isAuthenticatedForCloudWrites = Boolean(user && !user.isAnonymous);
  const currency: CurrencyCode = effectivePreferences.currency ?? profile?.currency ?? 'INR';

  // Date filter state (This Month, Last Month, Custom Range)
  const [dateFilter, setDateFilter] = useState<DashboardDateFilter>(() =>
    createDateFilterForPreset(effectivePreferences.defaultDatePreset ?? 'this_month')
  );

  const setPresetFilter = useCallback((preset: DateFilterPreset) => {
    setDateFilter((prev) =>
      preset === 'custom'
        ? createDateFilterForPreset('custom', prev.startDate, prev.endDate)
        : createDateFilterForPreset(preset)
    );
  }, []);

  const setCustomDateRange = useCallback((startDate: string, endDate: string) => {
    setDateFilter(createDateFilterForPreset('custom', startDate, endDate));
  }, []);

  // Synthetic preview state (client-local, clearly labelled as demo/sample data)
  const initialSample = useMemo(() => createSyntheticSampleData(), []);
  const [sampleTransactions, setSampleTransactions] = useState<Transaction[]>(
    initialSample.transactions
  );
  const [sampleBudgets, setSampleBudgets] = useState<Budget[]>(initialSample.budgets);
  const [sampleGoals, setSampleGoals] = useState<SavingsGoal[]>(initialSample.goals);

  // Live Firestore state (only subscribed when authenticated and not in forced preview)
  const [liveTransactions, setLiveTransactions] = useState<Transaction[]>([]);
  const [liveBudgets, setLiveBudgets] = useState<Budget[]>([]);
  const [liveGoals, setLiveGoals] = useState<SavingsGoal[]>([]);
  const [transactionFetchLimit, setTransactionFetchLimit] = useState<number>(500);
  const [liveLoading, setLiveLoading] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [mutating, setMutating] = useState(false);
  const mutationLockRef = useRef(false);
  const [notice, setNotice] = useState<FeedbackNotice | null>(null);

  const showNotice = useCallback((type: 'success' | 'error', message: string) => {
    setNotice({ type, message });
  }, []);

  const ensureCloudWriteAllowed = useCallback((): boolean => {
    if (forceSamplePreview) return true;
    if (!uid || !isAuthenticatedForCloudWrites) {
      showNotice(
        'error',
        'Please sign in with an Email/Password or Google account to save changes to Cloud Firestore.'
      );
      return false;
    }
    return true;
  }, [forceSamplePreview, uid, isAuthenticatedForCloudWrites, showNotice]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    setTransactionFetchLimit(500);
  }, [uid]);

  useEffect(() => {
    if (forceSamplePreview || !authReady || !uid) {
      setLiveTransactions([]);
      setLiveBudgets([]);
      setLiveGoals([]);
      setLiveLoading(false);
      setDataError(null);
      return;
    }

    // Clear any prior user's in-memory records immediately before subscribing to the active UID
    setLiveTransactions([]);
    setLiveBudgets([]);
    setLiveGoals([]);
    setLiveLoading(true);
    setDataError(null);

    let txReady = false;
    let budReady = false;
    let goalReady = false;

    const markReady = () => {
      if (txReady && budReady && goalReady) {
        setLiveLoading(false);
      }
    };

    const handleSubError = (err: Error) => {
      setDataError(
        mapFirestoreUserError(
          err,
          'Unable to sync live cloud data. Verify your permissions and network connection.'
        )
      );
      setLiveLoading(false);
    };

    const unsubTx = subscribeToTransactions(
      uid,
      (items) => {
        setLiveTransactions(items);
        txReady = true;
        markReady();
      },
      handleSubError,
      transactionFetchLimit
    );

    const unsubBud = subscribeToBudgets(
      uid,
      (items) => {
        setLiveBudgets(items);
        budReady = true;
        markReady();
      },
      handleSubError
    );

    const unsubGoals = subscribeToGoals(
      uid,
      (items) => {
        setLiveGoals(items);
        goalReady = true;
        markReady();
      },
      handleSubError
    );

    return () => {
      unsubTx();
      unsubBud();
      unsubGoals();
    };
  }, [forceSamplePreview, authReady, uid, transactionFetchLimit]);

  // Synthetic sample data is strictly confined to the separate public preview environment
  const usingSampleData = forceSamplePreview;
  const dataMode: DataMode = usingSampleData ? 'sample' : 'live';

  const isAccountEmpty = Boolean(
    !usingSampleData && uid && authReady && !liveLoading && liveTransactions.length === 0
  );

  const transactions = usingSampleData ? sampleTransactions : liveTransactions;
  const budgets = usingSampleData ? sampleBudgets : liveBudgets;
  const goals = usingSampleData ? sampleGoals : liveGoals;
  const loading = usingSampleData ? false : !authReady || (Boolean(uid) && liveLoading);

  const resolvedRange = useMemo(
    () => resolveDateFilterRange(dateFilter, transactions),
    [dateFilter, transactions]
  );

  // Ensure a newly saved transaction's date is visible on Dashboard / Insights
  const ensureDateVisible = useCallback(
    (isoDate: string) => {
      if (!isoDate) return;
      if (dateFilter.preset === 'all_time') return;
      if (isoDate >= resolvedRange.startDate && isoDate <= resolvedRange.endDate) return;

      const currentMonthKey = getCurrentMonthKey();
      const lastMonthKey = getPreviousMonthKey(currentMonthKey, 1);
      if (isoDate.startsWith(currentMonthKey)) {
        setDateFilter(createDateFilterForPreset('this_month'));
      } else if (isoDate.startsWith(lastMonthKey)) {
        setDateFilter(createDateFilterForPreset('last_month'));
      } else {
        setDateFilter(createDateFilterForPreset('all_time'));
      }
    },
    [dateFilter.preset, resolvedRange.startDate, resolvedRange.endDate]
  );

  const filteredTransactions = useMemo(
    () =>
      filterTransactionsByDateRange(
        transactions,
        resolvedRange.startDate,
        resolvedRange.endDate
      ),
    [transactions, resolvedRange.startDate, resolvedRange.endDate]
  );

  const smartSnapTransactions = useMemo(
    () => transactions.filter((tx) => tx.source === 'SmartSnap AI'),
    [transactions]
  );

  const dataSyncSignature = useMemo(() => {
    const txSig = transactions
      .map((t) => `${t.id}:${t.type}:${t.amount}:${t.category}:${t.date}`)
      .join('|');
    const budSig = budgets
      .map((b) => `${b.id}:${b.category}:${b.monthlyLimit}:${b.monthKey}`)
      .join('|');
    return `${txSig}#${budSig}`;
  }, [transactions, budgets]);

  const summary = useMemo(
    () =>
      computeFinancialSummaryForRange(transactions, budgets, goals, resolvedRange),
    [transactions, budgets, goals, resolvedRange]
  );

  const cashflowSeries = useMemo(
    () => buildCashflowSeriesForFilter(transactions, resolvedRange),
    [transactions, resolvedRange]
  );

  const spendingTrendMonthly = useMemo(
    () => buildSpendingTrendSeries(transactions, resolvedRange, 'monthly'),
    [transactions, resolvedRange]
  );

  const spendingTrendPeriod = useMemo(
    () => buildSpendingTrendSeries(transactions, resolvedRange, 'period'),
    [transactions, resolvedRange]
  );

  const categoryBreakdown = useMemo(
    () => buildCategoryBreakdownForRange(transactions, budgets, resolvedRange),
    [transactions, budgets, resolvedRange]
  );

  // --- Transaction CRUD ---
  const addTransaction = useCallback(
    async (input: TransactionInput): Promise<string | undefined> => {
      if (mutationLockRef.current) return undefined;
      if (!ensureCloudWriteAllowed()) {
        throw new Error('Sign in with an Email/Password or Google account to save changes.');
      }
      mutationLockRef.current = true;
      setMutating(true);
      try {
        const normalizedSource: Transaction['source'] =
          input.source === 'SmartSnap AI' ? 'SmartSnap AI' : 'Manual';
        const normalizedInput: TransactionInput = {
          ...input,
          source: normalizedSource,
        };

        let createdId: string | undefined;
        if (!forceSamplePreview && uid) {
          createdId = await createTransactionDoc(uid, normalizedInput);
          showNotice(
            'success',
            normalizedSource === 'SmartSnap AI'
              ? 'SmartSnap transaction saved and synced across your dashboard.'
              : 'Transaction saved to Cloud Firestore.'
          );
        } else if (forceSamplePreview) {
          createdId = `sample-local-${Date.now()}`;
          const localTx: Transaction = {
            ...normalizedInput,
            id: createdId,
            userId: 'synthetic-preview-user',
            createdAt: new Date().toISOString(),
          };
          setSampleTransactions((prev) =>
            [localTx, ...prev].sort((a, b) => b.date.localeCompare(a.date))
          );
          showNotice('success', 'Added to demo preview. Sign in to save to cloud.');
        }

        ensureDateVisible(normalizedInput.date);
        return createdId;
      } catch (err) {
        const msg = mapFirestoreUserError(
          err,
          'Failed to save transaction. Please verify inputs and retry.'
        );
        showNotice('error', msg);
        throw new Error(msg);
      } finally {
        mutationLockRef.current = false;
        setMutating(false);
      }
    },
    [forceSamplePreview, uid, ensureCloudWriteAllowed, ensureDateVisible, showNotice]
  );

  const editTransaction = useCallback(
    async (transactionId: string, input: TransactionInput) => {
      if (mutationLockRef.current) return;
      if (!ensureCloudWriteAllowed()) {
        throw new Error('Sign in with an Email/Password or Google account to save changes.');
      }
      mutationLockRef.current = true;
      setMutating(true);
      try {
        if (!forceSamplePreview && uid) {
          await updateTransactionDoc(uid, transactionId, input);
          showNotice('success', 'Transaction updated across all pages.');
        } else if (forceSamplePreview) {
          setSampleTransactions((prev) =>
            prev
              .map((tx) =>
                tx.id === transactionId
                  ? { ...tx, ...input, source: tx.source ?? input.source ?? 'Manual' }
                  : tx
              )
              .sort((a, b) => b.date.localeCompare(a.date))
          );
          showNotice('success', 'Demo transaction updated.');
        }
        ensureDateVisible(input.date);
      } catch (err) {
        const msg = mapFirestoreUserError(err, 'Could not update transaction.');
        showNotice('error', msg);
        throw new Error(msg);
      } finally {
        mutationLockRef.current = false;
        setMutating(false);
      }
    },
    [forceSamplePreview, uid, ensureCloudWriteAllowed, ensureDateVisible, showNotice]
  );

  const removeTransaction = useCallback(
    async (transactionId: string) => {
      if (mutationLockRef.current) return;
      if (!ensureCloudWriteAllowed()) return;
      mutationLockRef.current = true;
      setMutating(true);
      try {
        if (!forceSamplePreview && uid) {
          await deleteTransactionDoc(uid, transactionId);
          showNotice('success', 'Transaction deleted.');
        } else if (forceSamplePreview) {
          setSampleTransactions((prev) => prev.filter((tx) => tx.id !== transactionId));
          showNotice('success', 'Removed from demo preview.');
        }
      } catch (err) {
        showNotice('error', mapFirestoreUserError(err, 'Could not delete transaction.'));
      } finally {
        mutationLockRef.current = false;
        setMutating(false);
      }
    },
    [forceSamplePreview, uid, ensureCloudWriteAllowed, showNotice]
  );

  // --- Budget CRUD ---
  const saveBudget = useCallback(
    async (input: BudgetInput, existingId?: string) => {
      if (mutationLockRef.current) return;
      if (!ensureCloudWriteAllowed()) {
        throw new Error('Sign in with an Email/Password or Google account to save changes.');
      }
      mutationLockRef.current = true;
      setMutating(true);
      try {
        if (!forceSamplePreview && uid) {
          if (existingId && !existingId.startsWith('sample-')) {
            await updateBudgetDoc(uid, existingId, input);
            showNotice('success', 'Category budget updated.');
          } else {
            await createBudgetDoc(uid, input);
            showNotice('success', 'Category budget saved to Cloud Firestore.');
          }
        } else if (forceSamplePreview) {
          if (existingId) {
            setSampleBudgets((prev) =>
              prev.map((b) => (b.id === existingId ? { ...b, ...input } : b))
            );
            showNotice('success', 'Demo budget updated.');
          } else {
            setSampleBudgets((prev) => [
              ...prev,
              {
                ...input,
                id: `sample-bud-${Date.now()}`,
                userId: 'synthetic-preview-user',
              },
            ]);
            showNotice('success', 'Demo budget created.');
          }
        }
      } catch (err) {
        const msg = mapFirestoreUserError(err, 'Could not save budget.');
        showNotice('error', msg);
        throw new Error(msg);
      } finally {
        mutationLockRef.current = false;
        setMutating(false);
      }
    },
    [forceSamplePreview, uid, ensureCloudWriteAllowed, showNotice]
  );

  const removeBudget = useCallback(
    async (budgetId: string) => {
      if (mutationLockRef.current) return;
      if (!ensureCloudWriteAllowed()) return;
      mutationLockRef.current = true;
      setMutating(true);
      try {
        if (!forceSamplePreview && uid) {
          await deleteBudgetDoc(uid, budgetId);
          showNotice('success', 'Budget removed.');
        } else if (forceSamplePreview) {
          setSampleBudgets((prev) => prev.filter((b) => b.id !== budgetId));
          showNotice('success', 'Demo budget removed.');
        }
      } catch (err) {
        showNotice('error', mapFirestoreUserError(err, 'Could not remove budget.'));
      } finally {
        mutationLockRef.current = false;
        setMutating(false);
      }
    },
    [forceSamplePreview, uid, ensureCloudWriteAllowed, showNotice]
  );

  // --- Savings Goals CRUD ---
  const saveGoal = useCallback(
    async (input: SavingsGoalInput, existingId?: string) => {
      if (mutationLockRef.current) return;
      if (!ensureCloudWriteAllowed()) {
        throw new Error('Sign in with an Email/Password or Google account to save changes.');
      }
      mutationLockRef.current = true;
      setMutating(true);
      try {
        if (!forceSamplePreview && uid) {
          if (existingId && !existingId.startsWith('sample-')) {
            await updateGoalDoc(uid, existingId, input);
            showNotice('success', 'Savings goal updated.');
          } else {
            await createGoalDoc(uid, input);
            showNotice('success', 'Savings goal saved to Cloud Firestore.');
          }
        } else if (forceSamplePreview) {
          const status = input.currentAmount >= input.targetAmount ? 'completed' : 'active';
          if (existingId) {
            setSampleGoals((prev) =>
              prev.map((g) => (g.id === existingId ? { ...g, ...input, status } : g))
            );
            showNotice('success', 'Demo savings goal updated.');
          } else {
            setSampleGoals((prev) => [
              ...prev,
              {
                ...input,
                status,
                id: `sample-goal-${Date.now()}`,
                userId: 'synthetic-preview-user',
              },
            ]);
            showNotice('success', 'Demo savings goal created.');
          }
        }
      } catch (err) {
        const msg = mapFirestoreUserError(err, 'Could not save savings goal.');
        showNotice('error', msg);
        throw new Error(msg);
      } finally {
        mutationLockRef.current = false;
        setMutating(false);
      }
    },
    [forceSamplePreview, uid, ensureCloudWriteAllowed, showNotice]
  );

  const contributeToGoal = useCallback(
    async (goal: SavingsGoal, amount: number) => {
      if (mutationLockRef.current) return;
      if (goal.status === 'completed' || !Number.isFinite(amount) || amount <= 0) return;
      if (!ensureCloudWriteAllowed()) return;
      mutationLockRef.current = true;
      setMutating(true);
      try {
        if (!forceSamplePreview && uid) {
          await contributeToGoalDoc(uid, goal, amount);
          showNotice('success', `Logged contribution toward ${goal.name}.`);
        } else if (forceSamplePreview) {
          setSampleGoals((prev) =>
            prev.map((g) => {
              if (g.id !== goal.id) return g;
              const nextCurrent = Math.round((g.currentAmount + amount) * 100) / 100;
              return {
                ...g,
                currentAmount: nextCurrent,
                status: nextCurrent >= g.targetAmount ? 'completed' : 'active',
              };
            })
          );
          showNotice('success', `Added demo contribution to ${goal.name}.`);
        }
      } catch (err) {
        showNotice('error', mapFirestoreUserError(err, 'Could not record contribution.'));
      } finally {
        mutationLockRef.current = false;
        setMutating(false);
      }
    },
    [forceSamplePreview, uid, ensureCloudWriteAllowed, showNotice]
  );

  const removeGoal = useCallback(
    async (goalId: string) => {
      if (mutationLockRef.current) return;
      if (!ensureCloudWriteAllowed()) return;
      mutationLockRef.current = true;
      setMutating(true);
      try {
        if (!forceSamplePreview && uid) {
          await deleteGoalDoc(uid, goalId);
          showNotice('success', 'Savings goal deleted.');
        } else if (forceSamplePreview) {
          setSampleGoals((prev) => prev.filter((g) => g.id !== goalId));
          showNotice('success', 'Demo savings goal removed.');
        }
      } catch (err) {
        showNotice('error', mapFirestoreUserError(err, 'Could not delete savings goal.'));
      } finally {
        mutationLockRef.current = false;
        setMutating(false);
      }
    },
    [forceSamplePreview, uid, ensureCloudWriteAllowed, showNotice]
  );

  const resetSyntheticPreview = useCallback(() => {
    if (!forceSamplePreview) return;
    const fresh = createSyntheticSampleData();
    setSampleTransactions(fresh.transactions);
    setSampleBudgets(fresh.budgets);
    setSampleGoals(fresh.goals);
    showNotice('success', 'Demo sample preview restored to defaults.');
  }, [forceSamplePreview, showNotice]);

  const canLoadMoreTransactions = Boolean(
    !forceSamplePreview && uid && liveTransactions.length >= transactionFetchLimit && transactionFetchLimit < 500
  );

  const loadMoreTransactions = useCallback(() => {
    setTransactionFetchLimit((prev) => Math.min(500, prev + 100));
  }, []);

  return {
    dataMode,
    isAccountEmpty,
    canLoadMoreTransactions,
    loadMoreTransactions,
    dateFilter,
    resolvedRange,
    setPresetFilter,
    setCustomDateRange,
    ensureDateVisible,
    currency,
    loading,
    mutating,
    dataError,
    notice,
    dismissNotice: () => setNotice(null),
    transactions,
    filteredTransactions,
    smartSnapTransactions,
    dataSyncSignature,
    budgets,
    goals,
    summary,
    cashflowSeries,
    spendingTrendMonthly,
    spendingTrendPeriod,
    categoryBreakdown,
    addTransaction,
    editTransaction,
    removeTransaction,
    saveBudget,
    removeBudget,
    saveGoal,
    contributeToGoal,
    removeGoal,
    resetSyntheticPreview,
  };
}
