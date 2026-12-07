import { auth } from '../config/firebase';
import type {
  AIInsightReport,
  AIInsightResponse,
  CategorySpendPoint,
  CurrencyCode,
  DataMode,
  FinancialSummary,
  InsightFocusArea,
  SavingsGoal,
  Transaction,
  UnusualTransactionFlag,
} from '../types/finance';
import { evaluateBudgetStatus } from '../utils/financeAnalytics';
import { formatCurrency, formatPercent } from '../utils/formatters';

export class AIApiError extends Error {
  code?: string;
  status?: number;
  retryAfterSeconds?: number;

  constructor(message: string, options?: { code?: string; status?: number; retryAfterSeconds?: number }) {
    super(message);
    this.name = 'AIApiError';
    this.code = options?.code;
    this.status = options?.status;
    this.retryAfterSeconds = options?.retryAfterSeconds;
  }
}

export interface RequestInsightsParams {
  summary: FinancialSummary;
  categoryBreakdown: CategorySpendPoint[];
  goals: SavingsGoal[];
  transactions: Transaction[];
  currency: CurrencyCode;
  dataMode: DataMode;
  focusArea: InsightFocusArea;
  forceRefresh?: boolean;
  signal?: AbortSignal;
}

/**
 * Strips any notes, user IDs, emails, or PII — sends only minimal sanitized fields.
 */
function sanitizeLabel(title: string): string {
  return title
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted]')
    .replace(/\b\d{6,}\b/g, '[number]')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, 40) || 'Recorded entry';
}

function parseRetryAfter(response: Response, payloadRetry?: unknown): number | undefined {
  if (typeof payloadRetry === 'number' && Number.isFinite(payloadRetry) && payloadRetry > 0) {
    return Math.ceil(payloadRetry);
  }
  const headerVal = response.headers.get('Retry-After');
  if (headerVal) {
    const parsed = Number(headerVal);
    if (Number.isFinite(parsed) && parsed > 0) {
      return Math.ceil(parsed);
    }
  }
  return undefined;
}

function isValidInsightResponse(payload: unknown): payload is AIInsightResponse {
  if (!payload || typeof payload !== 'object') return false;
  const p = payload as Record<string, unknown>;
  if (typeof p.generatedAt !== 'string' || !p.report || typeof p.report !== 'object') {
    return false;
  }
  const r = p.report as Record<string, unknown>;
  return (
    typeof r.headline === 'string' &&
    typeof r.executiveSummary === 'string' &&
    Boolean(r.spendingSummary && typeof r.spendingSummary === 'object') &&
    Boolean(r.categoryAnalysis && typeof r.categoryAnalysis === 'object') &&
    Array.isArray(r.spendingPatterns) &&
    Boolean(r.budgetInsights && typeof r.budgetInsights === 'object') &&
    Array.isArray(r.savingsSuggestions) &&
    Boolean(r.unusualTransactions && typeof r.unusualTransactions === 'object')
  );
}

export async function requestEducationalInsights(
  params: RequestInsightsParams
): Promise<AIInsightResponse> {
  const txCountByCategory = new Map<string, number>();
  for (const tx of params.transactions) {
    if (tx.type === 'expense') {
      txCountByCategory.set(tx.category, (txCountByCategory.get(tx.category) ?? 0) + 1);
    }
  }

  const minimalTransactions = params.transactions.slice(0, 30).map((tx) => ({
    date: tx.date,
    type: tx.type,
    category: tx.category,
    label: sanitizeLabel(tx.title),
    amount: Math.round(tx.amount * 100) / 100,
  }));

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (auth.currentUser && !auth.currentUser.isAnonymous) {
    try {
      const idToken = await auth.currentUser.getIdToken();
      if (idToken) {
        headers.Authorization = `Bearer ${idToken}`;
      }
    } catch {
      if (params.dataMode === 'live') {
        throw new AIApiError(
          'Your session could not be verified. Please sign in again to generate live insights.',
          { code: 'UNAUTHENTICATED', status: 401 }
        );
      }
    }
  } else if (params.dataMode === 'live') {
    throw new AIApiError('Please sign in to generate AI insights for your private account.', {
      code: 'UNAUTHENTICATED',
      status: 401,
    });
  }

  const response = await fetch('/api/insights/analyze', {
    method: 'POST',
    headers,
    signal: params.signal,
    body: JSON.stringify({
      periodLabel: params.summary.activeMonthLabel,
      currency: params.currency,
      dataMode: params.dataMode,
      focusArea: params.focusArea,
      forceRefresh: Boolean(params.forceRefresh),
      totalIncome: params.summary.monthlyIncome,
      totalExpenses: params.summary.monthlyExpenses,
      netCashflow: params.summary.netCashflow,
      savingsRatePercent: params.summary.savingsRatePercent,
      categories: params.categoryBreakdown.slice(0, 12).map((c) => ({
        category: c.category,
        spent: c.spent,
        budgetLimit: c.budgetLimit ?? undefined,
        transactionCount: txCountByCategory.get(c.category) ?? 0,
      })),
      goals: params.goals.slice(0, 10).map((g) => ({
        name: g.name.slice(0, 64),
        currentAmount: g.currentAmount,
        targetAmount: g.targetAmount,
      })),
      recentTransactions: minimalTransactions,
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    error?: string;
    code?: string;
    retryAfterSeconds?: number;
  };

  if (!response.ok) {
    throw new AIApiError(
      payload.error || `AI insight request failed with status ${response.status}.`,
      {
        code: payload.code,
        status: response.status,
        retryAfterSeconds: parseRetryAfter(response, payload.retryAfterSeconds),
      }
    );
  }

  if (!isValidInsightResponse(payload)) {
    throw new AIApiError('Received an incomplete insight payload from the server. Please retry.', {
      code: 'INVALID_RESPONSE',
      status: 502,
    });
  }

  return payload;
}

/**
 * Transparent non-AI local fallback summary displayed ONLY alongside an explicit
 * AI-unavailable error banner when Gemini cannot be reached. Computed 100% from
 * actual supplied numbers — never invents facts or pretends to be Gemini output.
 */
export function buildOfflineFallbackReport(
  summary: FinancialSummary,
  categoryBreakdown: CategorySpendPoint[],
  transactions: Transaction[],
  currency: CurrencyCode
): AIInsightReport {
  const spentCats = categoryBreakdown.filter((c) => c.spent > 0).sort((a, b) => b.spent - a.spent);
  const topCat = spentCats[0];
  const budgeted = categoryBreakdown.filter((c) => c.budgetLimit !== null);

  const budgetHighlights = budgeted.slice(0, 4).map((item) => {
    const evalRes = evaluateBudgetStatus(item.spent, item.budgetLimit ?? 0);
    return {
      category: item.category,
      status: evalRes.statusKey as 'within' | 'approaching' | 'exceeded',
      observation:
        evalRes.statusKey === 'exceeded'
          ? `Spent ${formatCurrency(evalRes.spent, currency)} vs ${formatCurrency(evalRes.limit, currency)} cap (exceeded by ${formatCurrency(evalRes.exceededBy, currency)}).`
          : `${formatPercent(evalRes.percentUsed, 0)} used (${formatCurrency(evalRes.remaining, currency)} remaining of ${formatCurrency(evalRes.limit, currency)}).`,
    };
  });

  // Identify simple statistical outliers for personal review
  const expenses = transactions.filter((t) => t.type === 'expense');
  const unusualItems: UnusualTransactionFlag[] = [];
  if (expenses.length >= 3) {
    const avg = expenses.reduce((s, t) => s + t.amount, 0) / expenses.length;
    for (const tx of expenses) {
      if (tx.amount >= avg * 2.35 && tx.category !== 'Housing') {
        unusualItems.push({
          date: tx.date,
          category: tx.category,
          title: tx.title,
          amount: tx.amount,
          reason: `More than 2.3x your average single expense (${formatCurrency(avg, currency)}) in ${summary.activeMonthLabel}.`,
          reviewNote:
            'Highlighted as an item to review against your receipts or planned costs, not confirmed fraud.',
        });
      }
    }
  }

  const tenPercentTop = topCat ? Math.round(topCat.spent * 0.1) : 0;

  return {
    headline: `Offline Financial Snapshot for ${summary.activeMonthLabel}`,
    executiveSummary: `In ${summary.activeMonthLabel}, your recorded income is ${formatCurrency(summary.monthlyIncome, currency)} and recorded expenses are ${formatCurrency(summary.monthlyExpenses, currency)}, leaving a net balance of ${formatCurrency(summary.netCashflow, currency)}.`,
    spendingSummary: {
      overview: `Recorded expenses total ${formatCurrency(summary.monthlyExpenses, currency)} across ${spentCats.length} active spending categor${spentCats.length === 1 ? 'y' : 'ies'}.`,
      cashflowContext: `Net balance is ${summary.netCashflow >= 0 ? '+' : ''}${formatCurrency(summary.netCashflow, currency)} (${formatPercent(Math.max(0, summary.savingsRatePercent), 1)} savings rate).`,
    },
    categoryAnalysis: {
      summary: topCat
        ? `${topCat.category} accounts for the largest share of recorded expenses at ${formatPercent(topCat.sharePercent, 1)} (${formatCurrency(topCat.spent, currency)}).`
        : 'No recorded expenses exist in this period to rank categories.',
      topDrivers: spentCats.slice(0, 3).map((c) => ({
        category: c.category,
        sharePercent: Math.round(c.sharePercent * 10) / 10,
        observation: `${formatCurrency(c.spent, currency)} recorded (${formatPercent(c.sharePercent, 1)} of expenses).`,
      })),
    },
    spendingPatterns: [
      {
        title: 'Recorded Transaction Volume',
        detail: `${transactions.length} total transaction${transactions.length === 1 ? '' : 's'} logged during ${summary.activeMonthLabel}.`,
        sentiment: 'neutral',
      },
      {
        title: summary.netCashflow >= 0 ? 'Positive Cashflow Balance' : 'Expense-Heavy Period',
        detail:
          summary.netCashflow >= 0
            ? `Income exceeded expenses by ${formatCurrency(summary.netCashflow, currency)}.`
            : `Expenses exceeded recorded income by ${formatCurrency(Math.abs(summary.netCashflow), currency)}.`,
        sentiment: summary.netCashflow >= 0 ? 'positive' : 'attention',
      },
    ],
    budgetInsights: {
      summary:
        budgeted.length > 0
          ? `${formatCurrency(summary.totalBudgetUsed, currency)} used across ${budgeted.length} budgeted categor${budgeted.length === 1 ? 'y' : 'ies'} (combined cap ${formatCurrency(summary.totalBudgetLimit, currency)}).`
          : 'No category budgets are set for this period yet.',
      highlights: budgetHighlights,
    },
    savingsSuggestions: topCat
      ? [
          {
            action: `Review discretionary items inside ${topCat.category}`,
            rationale: `${topCat.category} is your largest expense category this period; trimming non-essential spend by ~10% is a common starting benchmark.`,
            estimatedImpact: `Estimate: up to ${formatCurrency(tenPercentTop, currency)}/month (${formatCurrency(tenPercentTop * 12, currency)}/year)`,
          },
        ]
      : [
          {
            action: 'Log income and expenses consistently across the month',
            rationale: 'Consistent entries allow SpendSense AI to calculate accurate category averages and savings estimates.',
            estimatedImpact: 'Estimate: unlocks personalized category benchmarks',
          },
        ],
    unusualTransactions: {
      summary:
        unusualItems.length > 0
          ? 'These entries are mathematically larger than your typical expense in this period. They are flagged purely as items to review, not confirmed fraud.'
          : 'No single non-housing expense exceeded 2.3x your average recorded transaction in this period.',
      items: unusualItems.slice(0, 3),
    },
    keyObservations: [
      {
        title: topCat ? `Top Category: ${topCat.category}` : 'No Expenses Recorded',
        detail: topCat
          ? `${formatCurrency(topCat.spent, currency)} (${formatPercent(topCat.sharePercent, 1)} of spending).`
          : 'Add expenses to see category distribution.',
        sentiment: 'neutral',
      },
    ],
    actionableSteps: [],
    learningConcept: {
      topic: 'Zero-Based Category Review',
      explanation:
        'Reviewing your largest spending categories against actual budgets each month helps identify predictable fixed costs versus flexible habits.',
    },
    disclaimer:
      'Offline local summary (Gemini AI unavailable). All figures are arithmetic calculations and estimates based solely on your recorded data, not financial advice.',
  };
}
