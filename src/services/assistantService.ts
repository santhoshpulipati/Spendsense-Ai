import { auth } from '../config/firebase';
import { AIApiError } from './insightsService';
import type {
  AssistantApiResponse,
  AssistantMessage,
  Budget,
  CategorySpendPoint,
  CurrencyCode,
  DataMode,
  FinancialSummary,
  SavingsGoal,
  SpendingTrendPoint,
  Transaction,
} from '../types/finance';
import {
  buildCategoryBreakdownForRange,
  computeFinancialSummaryForRange,
  createDateFilterForPreset,
  evaluateBudgetStatus,
  filterTransactionsByDateRange,
  resolveDateFilterRange,
} from '../utils/financeAnalytics';

export { AIApiError };

export interface AskAssistantParams {
  question: string;
  history: AssistantMessage[];
  transactions: Transaction[];
  budgets: Budget[];
  goals: SavingsGoal[];
  selectedSummary: FinancialSummary;
  selectedCategoryBreakdown: CategorySpendPoint[];
  spendingTrendMonthly: SpendingTrendPoint[];
  currency: CurrencyCode;
  dataMode: DataMode;
  signal?: AbortSignal;
}

export interface LocalAssistantSnapshot {
  thisMonthLabel: string;
  thisMonthExpenses: number;
  thisMonthIncome: number;
  thisMonthCount: number;
  lastMonthLabel: string;
  lastMonthExpenses: number;
  lastMonthCount: number;
  topCategory: { name: string; spent: number; sharePercent: number } | null;
  totalBudgetLimit: number;
  totalBudgetRemaining: number;
  totalBudgetExceeded: number;
  budgetCount: number;
}

function sanitizeLabel(title: string): string {
  return (
    title
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted]')
      .replace(/\b\d{6,}\b/g, '[number]')
      .replace(/[\r\n\t]+/g, ' ')
      .trim()
      .slice(0, 40) || 'Recorded entry'
  );
}

function buildPeriodSnapshot(
  transactions: Transaction[],
  budgets: Budget[],
  goals: SavingsGoal[],
  preset: 'this_month' | 'last_month'
) {
  const filter = createDateFilterForPreset(preset);
  const range = resolveDateFilterRange(filter);
  const rangeTx = filterTransactionsByDateRange(transactions, range.startDate, range.endDate);
  const summary = computeFinancialSummaryForRange(transactions, budgets, goals, range);
  const breakdown = buildCategoryBreakdownForRange(transactions, budgets, range);

  const categories = breakdown.slice(0, 12).map((item) => {
    if (item.budgetLimit !== null && item.budgetLimit > 0) {
      const evalRes = evaluateBudgetStatus(item.spent, item.budgetLimit);
      return {
        category: item.category,
        spent: item.spent,
        sharePercent: item.sharePercent,
        budgetLimit: item.budgetLimit,
        remainingBudget: evalRes.remaining,
        exceededBy: evalRes.exceededBy,
        percentUsed: evalRes.percentUsed,
        status: evalRes.statusKey,
      };
    }
    return {
      category: item.category,
      spent: item.spent,
      sharePercent: item.sharePercent,
      status: 'unbudgeted' as const,
    };
  });

  return {
    snapshot: {
      label: summary.activeMonthLabel,
      startDate: summary.periodStartDate,
      endDate: summary.periodEndDate,
      totalIncome: summary.monthlyIncome,
      totalExpenses: summary.monthlyExpenses,
      netCashflow: summary.netCashflow,
      savingsRatePercent: summary.savingsRatePercent,
      transactionCount: rangeTx.length,
      categories,
    },
    breakdown,
  };
}

/**
 * Computes transparent summary numbers shown in the Assistant's Live Context rail,
 * derived 100% from the user's real loaded Firestore records.
 */
export function buildLocalAssistantSnapshot(
  transactions: Transaction[],
  budgets: Budget[],
  goals: SavingsGoal[]
): LocalAssistantSnapshot {
  const { snapshot: thisMonth, breakdown: thisBreakdown } = buildPeriodSnapshot(
    transactions,
    budgets,
    goals,
    'this_month'
  );
  const { snapshot: lastMonth } = buildPeriodSnapshot(
    transactions,
    budgets,
    goals,
    'last_month'
  );

  const budgetedItems = thisBreakdown.filter((c) => c.budgetLimit !== null && c.budgetLimit > 0);
  let totalBudgetLimit = 0;
  let totalBudgetRemaining = 0;
  let totalBudgetExceeded = 0;
  for (const item of budgetedItems) {
    const evalRes = evaluateBudgetStatus(item.spent, item.budgetLimit ?? 0);
    totalBudgetLimit += evalRes.limit;
    totalBudgetRemaining += evalRes.remaining;
    totalBudgetExceeded += evalRes.exceededBy;
  }

  const topCat = thisBreakdown.find((c) => c.spent > 0) ?? null;

  return {
    thisMonthLabel: thisMonth.label,
    thisMonthExpenses: thisMonth.totalExpenses,
    thisMonthIncome: thisMonth.totalIncome,
    thisMonthCount: thisMonth.transactionCount,
    lastMonthLabel: lastMonth.label,
    lastMonthExpenses: lastMonth.totalExpenses,
    lastMonthCount: lastMonth.transactionCount,
    topCategory: topCat
      ? { name: topCat.category, spent: topCat.spent, sharePercent: topCat.sharePercent }
      : null,
    totalBudgetLimit: Math.round(totalBudgetLimit * 100) / 100,
    totalBudgetRemaining: Math.round(totalBudgetRemaining * 100) / 100,
    totalBudgetExceeded: Math.round(totalBudgetExceeded * 100) / 100,
    budgetCount: budgetedItems.length,
  };
}

function isValidAssistantResponse(payload: unknown): payload is AssistantApiResponse {
  if (!payload || typeof payload !== 'object') return false;
  const p = payload as Record<string, unknown>;
  return (
    typeof p.generatedAt === 'string' &&
    typeof p.model === 'string' &&
    typeof p.answer === 'string' &&
    p.answer.trim().length > 0 &&
    Array.isArray(p.highlights) &&
    typeof p.dataUsed === 'string' &&
    Array.isArray(p.followUpSuggestions)
  );
}

export async function askSpendSenseAssistant(
  params: AskAssistantParams
): Promise<AssistantApiResponse> {
  const trimmedQuestion = params.question.trim();
  if (trimmedQuestion.length < 2) {
    throw new Error('Please enter a question with at least 2 characters.');
  }

  const { snapshot: thisMonth, breakdown: thisMonthBreakdown } = buildPeriodSnapshot(
    params.transactions,
    params.budgets,
    params.goals,
    'this_month'
  );
  const { snapshot: lastMonth } = buildPeriodSnapshot(
    params.transactions,
    params.budgets,
    params.goals,
    'last_month'
  );

  const budgetedItems = thisMonthBreakdown.filter(
    (c) => c.budgetLimit !== null && c.budgetLimit > 0
  );
  let totalLimit = 0;
  let totalUsed = 0;
  let totalRemaining = 0;
  let totalExceeded = 0;

  for (const item of budgetedItems) {
    const evalRes = evaluateBudgetStatus(item.spent, item.budgetLimit ?? 0);
    totalLimit += evalRes.limit;
    totalUsed += evalRes.spent;
    totalRemaining += evalRes.remaining;
    totalExceeded += evalRes.exceededBy;
  }

  // Include active selected period if user picked Last Month or Custom Range on dashboard
  const selectedMatchesThisMonth =
    params.selectedSummary.periodStartDate === thisMonth.startDate &&
    params.selectedSummary.periodEndDate === thisMonth.endDate;

  const selectedPeriod = selectedMatchesThisMonth
    ? undefined
    : {
        label: params.selectedSummary.activeMonthLabel,
        startDate: params.selectedSummary.periodStartDate,
        endDate: params.selectedSummary.periodEndDate,
        totalIncome: params.selectedSummary.monthlyIncome,
        totalExpenses: params.selectedSummary.monthlyExpenses,
        netCashflow: params.selectedSummary.netCashflow,
        savingsRatePercent: params.selectedSummary.savingsRatePercent,
        transactionCount: filterTransactionsByDateRange(
          params.transactions,
          params.selectedSummary.periodStartDate,
          params.selectedSummary.periodEndDate
        ).length,
        categories: params.selectedCategoryBreakdown.slice(0, 12).map((c) => {
          if (c.budgetLimit !== null && c.budgetLimit > 0) {
            const evalRes = evaluateBudgetStatus(c.spent, c.budgetLimit);
            return {
              category: c.category,
              spent: c.spent,
              sharePercent: c.sharePercent,
              budgetLimit: c.budgetLimit,
              remainingBudget: evalRes.remaining,
              exceededBy: evalRes.exceededBy,
              percentUsed: evalRes.percentUsed,
              status: evalRes.statusKey,
            };
          }
          return {
            category: c.category,
            spent: c.spent,
            sharePercent: c.sharePercent,
            status: 'unbudgeted' as const,
          };
        }),
      };

  const recentTransactions = params.transactions.slice(0, 20).map((tx) => ({
    date: tx.date,
    type: tx.type,
    category: tx.category,
    label: sanitizeLabel(tx.title),
    amount: Math.round(tx.amount * 100) / 100,
  }));

  const historyPayload = params.history.slice(-6).map((msg) => ({
    role: msg.role,
    content: msg.content.slice(0, 420),
  }));

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (auth.currentUser && !auth.currentUser.isAnonymous) {
    try {
      const idToken = await auth.currentUser.getIdToken();
      if (idToken) {
        headers.Authorization = `Bearer ${idToken}`;
      }
    } catch {
      if (params.dataMode === 'live') {
        throw new AIApiError(
          'Your session could not be verified. Please sign in again to ask SpendSense Assistant.',
          { code: 'UNAUTHENTICATED', status: 401 }
        );
      }
    }
  } else if (params.dataMode === 'live') {
    throw new AIApiError(
      'Please sign in to ask SpendSense Assistant about your private account.',
      { code: 'UNAUTHENTICATED', status: 401 }
    );
  }

  const response = await fetch('/api/assistant/ask', {
    method: 'POST',
    headers,
    signal: params.signal,
    body: JSON.stringify({
      question: trimmedQuestion.slice(0, 600),
      history: historyPayload,
      context: {
        currency: params.currency,
        dataMode: params.dataMode,
        totalRecordedTransactions: params.transactions.length,
        thisMonth,
        lastMonth,
        selectedPeriod,
        budgetOverview: {
          totalLimit: Math.round(totalLimit * 100) / 100,
          totalUsed: Math.round(totalUsed * 100) / 100,
          totalRemaining: Math.round(totalRemaining * 100) / 100,
          totalExceeded: Math.round(totalExceeded * 100) / 100,
          budgetCount: budgetedItems.length,
        },
        monthlyTrend: params.spendingTrendMonthly.slice(-6).map((p) => ({
          label: p.label,
          income: p.income,
          expenses: p.expenses,
        })),
        goals: params.goals.slice(0, 10).map((g) => ({
          name: g.name.slice(0, 64),
          currentAmount: g.currentAmount,
          targetAmount: g.targetAmount,
          monthlyContribution: g.monthlyContribution,
          targetDate: g.targetDate,
        })),
        recentTransactions,
      },
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    error?: string;
    code?: string;
    retryAfterSeconds?: number;
  };

  if (!response.ok) {
    const headerRetry = response.headers.get('Retry-After');
    const parsedHeaderRetry = headerRetry ? Number(headerRetry) : NaN;
    const retryAfterSeconds =
      typeof payload.retryAfterSeconds === 'number' && payload.retryAfterSeconds > 0
        ? Math.ceil(payload.retryAfterSeconds)
        : Number.isFinite(parsedHeaderRetry) && parsedHeaderRetry > 0
        ? Math.ceil(parsedHeaderRetry)
        : undefined;

    throw new AIApiError(
      payload.error || `SpendSense Assistant request failed with status ${response.status}.`,
      {
        code: payload.code,
        status: response.status,
        retryAfterSeconds,
      }
    );
  }

  if (!isValidAssistantResponse(payload)) {
    throw new AIApiError('Received an incomplete reply from the assistant server. Please retry.', {
      code: 'INVALID_RESPONSE',
      status: 502,
    });
  }

  return payload;
}
