import type {
  Budget,
  BudgetInput,
  CategorySpendPoint,
  DashboardDateFilter,
  DateFilterPreset,
  ExpenseCategory,
  FinancialSummary,
  MonthlyCashflowPoint,
  SavingsGoal,
  SavingsGoalInput,
  SpendingTrendPoint,
  Transaction,
  TransactionInput,
} from '../types/finance';
import {
  ALL_CATEGORIES,
  CATEGORY_COLORS,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  SCHEMA_LIMITS,
  formatDisplayDate,
  formatMonthLabel,
  formatShortMonthLabel,
  getCurrentMonthKey,
} from './formatters';

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

export type BudgetStatusKey = 'within' | 'approaching' | 'exceeded';

export interface BudgetEvaluation {
  spent: number;
  limit: number;
  remaining: number;
  exceededBy: number;
  percentUsed: number;
  statusKey: BudgetStatusKey;
  statusLabel: 'Within budget' | 'Approaching limit' | 'Budget exceeded';
}

export function evaluateBudgetStatus(spent: number, limit: number): BudgetEvaluation {
  const safeSpent = Math.max(0, Math.round(spent * 100) / 100);
  const safeLimit = Math.max(0, Math.round(limit * 100) / 100);
  const rawDiff = Math.round((safeLimit - safeSpent) * 100) / 100;
  const remaining = Math.max(0, rawDiff);
  const exceededBy = rawDiff < 0 ? Math.abs(rawDiff) : 0;
  const percentUsed = safeLimit > 0 ? (safeSpent / safeLimit) * 100 : 0;

  if (safeLimit > 0 && safeSpent > safeLimit) {
    return {
      spent: safeSpent,
      limit: safeLimit,
      remaining: 0,
      exceededBy,
      percentUsed,
      statusKey: 'exceeded',
      statusLabel: 'Budget exceeded',
    };
  }

  if (safeLimit > 0 && percentUsed >= 80) {
    return {
      spent: safeSpent,
      limit: safeLimit,
      remaining,
      exceededBy: 0,
      percentUsed,
      statusKey: 'approaching',
      statusLabel: 'Approaching limit',
    };
  }

  return {
    spent: safeSpent,
    limit: safeLimit,
    remaining,
    exceededBy: 0,
    percentUsed,
    statusKey: 'within',
    statusLabel: 'Within budget',
  };
}

export function calculateCategorySpendForMonth(
  transactions: Transaction[],
  category: ExpenseCategory,
  monthKey: string
): number {
  let total = 0;
  for (const tx of transactions) {
    if (
      tx.type === 'expense' &&
      tx.category === category &&
      tx.date.startsWith(monthKey)
    ) {
      total += tx.amount;
    }
  }
  return Math.round(total * 100) / 100;
}

export interface ResolvedDateRange {
  preset: DateFilterPreset;
  startDate: string;
  endDate: string;
  label: string;
  primaryMonthKey: string;
  comparisonStartDate: string;
  comparisonEndDate: string;
  comparisonLabel: string;
  dayCount: number;
}

function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function getMonthDateBounds(monthKey: string): {
  startDate: string;
  endDate: string;
} {
  const [yearStr, monthStr] = monthKey.split('-');
  const year = Number(yearStr);
  const monthIndex = Number(monthStr) - 1;
  const start = new Date(year, monthIndex, 1);
  const end = new Date(year, monthIndex + 1, 0);
  return {
    startDate: toIsoDate(start),
    endDate: toIsoDate(end),
  };
}

export function getPreviousMonthKey(monthKey: string, offset = 1): string {
  const [yearStr, monthStr] = monthKey.split('-');
  const d = new Date(Number(yearStr), Number(monthStr) - 1 - offset, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function createDateFilterForPreset(
  preset: DateFilterPreset,
  customStart?: string,
  customEnd?: string
): DashboardDateFilter {
  const currentMonthKey = getCurrentMonthKey();
  if (preset === 'this_month') {
    const bounds = getMonthDateBounds(currentMonthKey);
    return { preset: 'this_month', ...bounds };
  }
  if (preset === 'last_month') {
    const lastMonthKey = getPreviousMonthKey(currentMonthKey, 1);
    const bounds = getMonthDateBounds(lastMonthKey);
    return { preset: 'last_month', ...bounds };
  }
  if (preset === 'all_time') {
    const bounds = getMonthDateBounds(currentMonthKey);
    return { preset: 'all_time', startDate: '1970-01-01', endDate: bounds.endDate };
  }

  const fallback = getMonthDateBounds(currentMonthKey);
  const s =
    customStart && SCHEMA_LIMITS.dateRegex.test(customStart)
      ? customStart
      : fallback.startDate;
  const e =
    customEnd && SCHEMA_LIMITS.dateRegex.test(customEnd) ? customEnd : fallback.endDate;

  return s <= e
    ? { preset: 'custom', startDate: s, endDate: e }
    : { preset: 'custom', startDate: e, endDate: s };
}

export function resolveDateFilterRange(
  filter: DashboardDateFilter,
  transactions: Transaction[] = []
): ResolvedDateRange {
  const currentMonthKey = getCurrentMonthKey();

  if (filter.preset === 'this_month') {
    const { startDate, endDate } = getMonthDateBounds(currentMonthKey);
    const prevKey = getPreviousMonthKey(currentMonthKey, 1);
    const prevBounds = getMonthDateBounds(prevKey);
    const dayCount = parseIsoDate(endDate).getDate();
    return {
      preset: 'this_month',
      startDate,
      endDate,
      label: formatMonthLabel(currentMonthKey),
      primaryMonthKey: currentMonthKey,
      comparisonStartDate: prevBounds.startDate,
      comparisonEndDate: prevBounds.endDate,
      comparisonLabel: formatShortMonthLabel(prevKey),
      dayCount,
    };
  }

  if (filter.preset === 'last_month') {
    const lastKey = getPreviousMonthKey(currentMonthKey, 1);
    const { startDate, endDate } = getMonthDateBounds(lastKey);
    const prevKey = getPreviousMonthKey(lastKey, 1);
    const prevBounds = getMonthDateBounds(prevKey);
    const dayCount = parseIsoDate(endDate).getDate();
    return {
      preset: 'last_month',
      startDate,
      endDate,
      label: formatMonthLabel(lastKey),
      primaryMonthKey: lastKey,
      comparisonStartDate: prevBounds.startDate,
      comparisonEndDate: prevBounds.endDate,
      comparisonLabel: formatShortMonthLabel(prevKey),
      dayCount,
    };
  }

  if (filter.preset === 'all_time') {
    const currentBounds = getMonthDateBounds(currentMonthKey);
    let startDate = currentBounds.startDate;
    let endDate = currentBounds.endDate;

    if (transactions.length > 0) {
      const sortedDates = transactions.map((t) => t.date).sort();
      startDate = sortedDates[0];
      const latestTxDate = sortedDates[sortedDates.length - 1];
      endDate = latestTxDate > currentBounds.endDate ? latestTxDate : currentBounds.endDate;
    }

    const startObj = parseIsoDate(startDate);
    const endObj = parseIsoDate(endDate);
    const dayCount = Math.max(
      1,
      Math.round((endObj.getTime() - startObj.getTime()) / (1000 * 60 * 60 * 24)) + 1
    );

    return {
      preset: 'all_time',
      startDate,
      endDate,
      label: 'All Time',
      primaryMonthKey: currentMonthKey,
      comparisonStartDate: '',
      comparisonEndDate: '',
      comparisonLabel: 'prior period',
      dayCount,
    };
  }

  const fallback = getMonthDateBounds(currentMonthKey);
  const rawStart = SCHEMA_LIMITS.dateRegex.test(filter.startDate)
    ? filter.startDate
    : fallback.startDate;
  const rawEnd = SCHEMA_LIMITS.dateRegex.test(filter.endDate)
    ? filter.endDate
    : fallback.endDate;
  const startDate = rawStart <= rawEnd ? rawStart : rawEnd;
  const endDate = rawStart <= rawEnd ? rawEnd : rawStart;

  const startObj = parseIsoDate(startDate);
  const endObj = parseIsoDate(endDate);
  const dayCount = Math.max(
    1,
    Math.round((endObj.getTime() - startObj.getTime()) / (1000 * 60 * 60 * 24)) + 1
  );

  const compEndObj = new Date(startObj);
  compEndObj.setDate(compEndObj.getDate() - 1);
  const compStartObj = new Date(compEndObj);
  compStartObj.setDate(compStartObj.getDate() - (dayCount - 1));

  return {
    preset: 'custom',
    startDate,
    endDate,
    label: `${formatDisplayDate(startDate)} – ${formatDisplayDate(endDate)}`,
    primaryMonthKey: endDate.slice(0, 7),
    comparisonStartDate: toIsoDate(compStartObj),
    comparisonEndDate: toIsoDate(compEndObj),
    comparisonLabel: 'prior period',
    dayCount,
  };
}

export function filterTransactionsByDateRange(
  transactions: Transaction[],
  startDate: string,
  endDate: string
): Transaction[] {
  return transactions
    .filter((tx) => tx.date >= startDate && tx.date <= endDate)
    .sort((a, b) => b.date.localeCompare(a.date));
}

function isValidCalendarDate(iso: string): boolean {
  if (!SCHEMA_LIMITS.dateRegex.test(iso)) return false;
  const [y, m, d] = iso.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const parsed = new Date(y, m - 1, d);
  return (
    parsed.getFullYear() === y &&
    parsed.getMonth() === m - 1 &&
    parsed.getDate() === d
  );
}

export function validateTransactionInput(input: TransactionInput): ValidationResult {
  const errors: Record<string, string> = {};
  const title = input.title.trim();
  const note = input.note.trim();

  if (title.length === 0) {
    errors.title = 'Enter a short description or merchant name.';
  } else if (title.length > SCHEMA_LIMITS.titleMax) {
    errors.title = `Description must be ${SCHEMA_LIMITS.titleMax} characters or fewer.`;
  }

  if (!['income', 'expense'].includes(input.type)) {
    errors.type = 'Select income or expense.';
  }

  const allowedCategories =
    input.type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  if (
    !ALL_CATEGORIES.includes(input.category) ||
    !allowedCategories.includes(input.category as never)
  ) {
    errors.category = `Select a valid ${input.type} category.`;
  }

  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    errors.amount = 'Enter a valid amount greater than zero.';
  } else if (input.amount > SCHEMA_LIMITS.maxAmount) {
    errors.amount = 'Amount exceeds the maximum allowed limit.';
  } else if (Math.round(input.amount * 100) !== Math.round(input.amount * 10000) / 100) {
    errors.amount = 'Amount can have at most two decimal places.';
  }

  if (!isValidCalendarDate(input.date)) {
    errors.date = 'Select a valid calendar date (YYYY-MM-DD).';
  } else {
    const year = Number(input.date.slice(0, 4));
    const maxYear = new Date().getFullYear() + 5;
    if (year < 1970 || year > maxYear) {
      errors.date = `Date must be between 1970 and ${maxYear}.`;
    }
  }

  if (note.length > SCHEMA_LIMITS.noteMax) {
    errors.note = `Note must be ${SCHEMA_LIMITS.noteMax} characters or fewer.`;
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateBudgetInput(input: BudgetInput): ValidationResult {
  const errors: Record<string, string> = {};

  if (!EXPENSE_CATEGORIES.includes(input.category)) {
    errors.category = 'Select a valid expense category.';
  }

  if (!Number.isFinite(input.monthlyLimit) || input.monthlyLimit <= 0) {
    errors.monthlyLimit = 'Monthly budget limit must be greater than zero.';
  } else if (input.monthlyLimit > SCHEMA_LIMITS.maxAmount) {
    errors.monthlyLimit = 'Budget limit exceeds maximum allowed value.';
  } else if (Math.round(input.monthlyLimit * 100) !== Math.round(input.monthlyLimit * 10000) / 100) {
    errors.monthlyLimit = 'Budget limit can have at most two decimal places.';
  }

  if (!SCHEMA_LIMITS.monthKeyRegex.test(input.monthKey)) {
    errors.monthKey = 'Select a valid month (YYYY-MM).';
  } else {
    const [year, month] = input.monthKey.split('-').map(Number);
    const maxYear = new Date().getFullYear() + 5;
    if (month < 1 || month > 12 || year < 1970 || year > maxYear) {
      errors.monthKey = `Select a valid month between 1970 and ${maxYear}.`;
    }
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateGoalInput(input: SavingsGoalInput): ValidationResult {
  const errors: Record<string, string> = {};
  const name = input.name.trim();

  if (name.length === 0) {
    errors.name = 'Enter a name for this savings goal.';
  } else if (name.length > SCHEMA_LIMITS.goalNameMax) {
    errors.name = `Goal name must be ${SCHEMA_LIMITS.goalNameMax} characters or fewer.`;
  }

  if (!Number.isFinite(input.targetAmount) || input.targetAmount <= 0) {
    errors.targetAmount = 'Target amount must be greater than zero.';
  } else if (input.targetAmount > SCHEMA_LIMITS.maxAmount) {
    errors.targetAmount = 'Target amount exceeds maximum allowed value.';
  }

  if (!Number.isFinite(input.currentAmount) || input.currentAmount < 0) {
    errors.currentAmount = 'Current saved amount cannot be negative.';
  } else if (input.currentAmount > SCHEMA_LIMITS.maxAmount) {
    errors.currentAmount = 'Current amount exceeds maximum allowed value.';
  }

  if (!Number.isFinite(input.monthlyContribution) || input.monthlyContribution < 0) {
    errors.monthlyContribution = 'Monthly contribution cannot be negative.';
  } else if (input.monthlyContribution > SCHEMA_LIMITS.maxAmount) {
    errors.monthlyContribution = 'Monthly contribution exceeds maximum allowed value.';
  }

  if (!isValidCalendarDate(input.targetDate)) {
    errors.targetDate = 'Select a valid target date (YYYY-MM-DD).';
  } else {
    const year = Number(input.targetDate.slice(0, 4));
    const maxYear = new Date().getFullYear() + 50;
    if (year < 1970 || year > maxYear) {
      errors.targetDate = `Target date must be between 1970 and ${maxYear}.`;
    }
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function getRecentMonthKeys(count = 6, referenceMonthKey?: string): string[] {
  const base = referenceMonthKey || getCurrentMonthKey();
  const [yearStr, monthStr] = base.split('-');
  const baseYear = Number(yearStr);
  const baseMonth = Number(monthStr) - 1;
  const keys: string[] = [];

  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const d = new Date(baseYear, baseMonth - offset, 1);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    keys.push(`${y}-${m}`);
  }
  return keys;
}

function getMonthKeysBetween(startDate: string, endDate: string): string[] {
  const startMonth = startDate.slice(0, 7);
  const endMonth = endDate.slice(0, 7);
  const [sy, sm] = startMonth.split('-').map(Number);
  const [ey, em] = endMonth.split('-').map(Number);
  const keys: string[] = [];
  let y = sy;
  let m = sm;

  while (y < ey || (y === ey && m <= em)) {
    keys.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
    if (keys.length >= 24) break;
  }
  return keys;
}

export function resolveActiveMonthKey(transactions: Transaction[]): string {
  const current = getCurrentMonthKey();
  if (transactions.length === 0) return current;
  const hasCurrent = transactions.some((tx) => tx.date.startsWith(current));
  if (hasCurrent) return current;

  const sortedMonths = Array.from(new Set(transactions.map((tx) => tx.date.slice(0, 7)))).sort();
  return sortedMonths[sortedMonths.length - 1] || current;
}

export function buildMonthlyCashflowSeries(
  transactions: Transaction[],
  activeMonthKey: string,
  monthsCount = 6
): MonthlyCashflowPoint[] {
  const keys = getRecentMonthKeys(monthsCount, activeMonthKey);
  const buckets = new Map<string, { income: number; expenses: number }>();

  for (const key of keys) {
    buckets.set(key, { income: 0, expenses: 0 });
  }

  for (const tx of transactions) {
    const monthKey = tx.date.slice(0, 7);
    const entry = buckets.get(monthKey);
    if (!entry) continue;
    if (tx.type === 'income') {
      entry.income += tx.amount;
    } else {
      entry.expenses += tx.amount;
    }
  }

  return keys.map((monthKey) => {
    const entry = buckets.get(monthKey) ?? { income: 0, expenses: 0 };
    const income = Math.round(entry.income * 100) / 100;
    const expenses = Math.round(entry.expenses * 100) / 100;
    return {
      monthKey,
      label: formatShortMonthLabel(monthKey),
      income,
      expenses,
      net: Math.round((income - expenses) * 100) / 100,
    };
  });
}

function buildRangeBucketedSeries(
  transactions: Transaction[],
  range: ResolvedDateRange
): MonthlyCashflowPoint[] {
  const filtered = filterTransactionsByDateRange(
    transactions,
    range.startDate,
    range.endDate
  );

  // If custom range spans <= 35 days, group into clean date/week buckets so chart updates sharply
  if (range.dayCount <= 14) {
    const buckets: { key: string; label: string; income: number; expenses: number }[] = [];
    const cursor = parseIsoDate(range.startDate);
    const end = parseIsoDate(range.endDate);
    while (cursor <= end) {
      const iso = toIsoDate(cursor);
      const label = cursor.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
      buckets.push({ key: iso, label, income: 0, expenses: 0 });
      cursor.setDate(cursor.getDate() + 1);
    }

    const byKey = new Map(buckets.map((b) => [b.key, b]));
    for (const tx of filtered) {
      const bucket = byKey.get(tx.date);
      if (!bucket) continue;
      if (tx.type === 'income') bucket.income += tx.amount;
      else bucket.expenses += tx.amount;
    }

    return buckets.map((b) => {
      const income = Math.round(b.income * 100) / 100;
      const expenses = Math.round(b.expenses * 100) / 100;
      return {
        monthKey: b.key,
        label: b.label,
        income,
        expenses,
        net: Math.round((income - expenses) * 100) / 100,
      };
    });
  }

  if (range.dayCount <= 65) {
    // Weekly buckets across the selected range
    const buckets: {
      key: string;
      start: string;
      end: string;
      label: string;
      income: number;
      expenses: number;
    }[] = [];
    const cursor = parseIsoDate(range.startDate);
    const end = parseIsoDate(range.endDate);
    let idx = 0;

    while (cursor <= end) {
      const weekStart = new Date(cursor);
      const weekEnd = new Date(cursor);
      weekEnd.setDate(weekEnd.getDate() + 6);
      if (weekEnd > end) {
        weekEnd.setTime(end.getTime());
      }
      const startIso = toIsoDate(weekStart);
      const endIso = toIsoDate(weekEnd);
      const label = weekStart.toLocaleDateString('en-IN', {
        month: 'short',
        day: 'numeric',
      });
      buckets.push({
        key: `w-${idx}-${startIso}`,
        start: startIso,
        end: endIso,
        label,
        income: 0,
        expenses: 0,
      });
      cursor.setDate(cursor.getDate() + 7);
      idx += 1;
    }

    for (const tx of filtered) {
      const bucket = buckets.find((b) => tx.date >= b.start && tx.date <= b.end);
      if (!bucket) continue;
      if (tx.type === 'income') bucket.income += tx.amount;
      else bucket.expenses += tx.amount;
    }

    return buckets.map((b) => {
      const income = Math.round(b.income * 100) / 100;
      const expenses = Math.round(b.expenses * 100) / 100;
      return {
        monthKey: b.key,
        label: b.label,
        income,
        expenses,
        net: Math.round((income - expenses) * 100) / 100,
      };
    });
  }

  // Multi-month custom range: group by each month in range
  const monthKeys = getMonthKeysBetween(range.startDate, range.endDate);
  const buckets = new Map<string, { income: number; expenses: number }>();
  for (const key of monthKeys) {
    buckets.set(key, { income: 0, expenses: 0 });
  }
  for (const tx of filtered) {
    const mk = tx.date.slice(0, 7);
    const entry = buckets.get(mk);
    if (!entry) continue;
    if (tx.type === 'income') entry.income += tx.amount;
    else entry.expenses += tx.amount;
  }

  return monthKeys.map((monthKey) => {
    const entry = buckets.get(monthKey) ?? { income: 0, expenses: 0 };
    const income = Math.round(entry.income * 100) / 100;
    const expenses = Math.round(entry.expenses * 100) / 100;
    return {
      monthKey,
      label: formatShortMonthLabel(monthKey),
      income,
      expenses,
      net: Math.round((income - expenses) * 100) / 100,
    };
  });
}

export function buildCashflowSeriesForFilter(
  transactions: Transaction[],
  range: ResolvedDateRange
): MonthlyCashflowPoint[] {
  if (range.preset === 'custom') {
    return buildRangeBucketedSeries(transactions, range);
  }
  if (range.preset === 'all_time') {
    if (range.dayCount > 65) {
      return buildRangeBucketedSeries(transactions, range);
    }
    return buildMonthlyCashflowSeries(transactions, range.primaryMonthKey, 6);
  }
  return buildMonthlyCashflowSeries(transactions, range.primaryMonthKey, 6);
}

export function buildSpendingTrendSeries(
  transactions: Transaction[],
  range: ResolvedDateRange,
  granularity: 'monthly' | 'period' = 'monthly'
): SpendingTrendPoint[] {
  const sourceSeries =
    range.preset === 'custom' ||
    (range.preset === 'all_time' && range.dayCount > 65) ||
    granularity === 'period'
      ? buildRangeBucketedSeries(transactions, range)
      : buildMonthlyCashflowSeries(transactions, range.primaryMonthKey, 6);

  const nonZeroCount = sourceSeries.filter((pt) => pt.expenses > 0).length;
  const totalExpenses = sourceSeries.reduce((sum, pt) => sum + pt.expenses, 0);
  const avg =
    nonZeroCount > 0 ? Math.round((totalExpenses / nonZeroCount) * 100) / 100 : 0;

  return sourceSeries.map((pt) => ({
    key: pt.monthKey,
    label: pt.label,
    expenses: pt.expenses,
    income: pt.income,
    averageReference: avg,
    isSelectedPeriod:
      range.preset !== 'custom' && range.preset !== 'all_time' && granularity === 'monthly'
        ? pt.monthKey === range.primaryMonthKey
        : true,
  }));
}

export function buildCategoryBreakdownForRange(
  transactions: Transaction[],
  budgets: Budget[],
  range: ResolvedDateRange
): CategorySpendPoint[] {
  const filtered = filterTransactionsByDateRange(
    transactions,
    range.startDate,
    range.endDate
  );

  const spendByCategory = new Map<ExpenseCategory, number>();
  let totalExpense = 0;

  for (const tx of filtered) {
    if (tx.type !== 'expense') continue;
    const cat = EXPENSE_CATEGORIES.includes(tx.category as ExpenseCategory)
      ? (tx.category as ExpenseCategory)
      : 'Other';
    spendByCategory.set(cat, (spendByCategory.get(cat) ?? 0) + tx.amount);
    totalExpense += tx.amount;
  }

  // Strictly scope budgets to the selected month/range without leaking unrelated months
  const budgetByCategory = new Map<ExpenseCategory, number>();
  if (range.preset === 'this_month' || range.preset === 'last_month') {
    for (const b of budgets) {
      if (b.monthKey === range.primaryMonthKey) {
        budgetByCategory.set(b.category, Math.round(b.monthlyLimit * 100) / 100);
      }
    }
  } else {
    const startMonth = range.startDate.slice(0, 7);
    const endMonth = range.endDate.slice(0, 7);
    for (const b of budgets) {
      if (b.monthKey >= startMonth && b.monthKey <= endMonth) {
        const nextLimit = (budgetByCategory.get(b.category) ?? 0) + b.monthlyLimit;
        budgetByCategory.set(b.category, Math.round(nextLimit * 100) / 100);
      }
    }
    // If no budgets exist inside an all_time range boundary, check primaryMonthKey
    if (budgetByCategory.size === 0) {
      for (const b of budgets) {
        if (b.monthKey === range.primaryMonthKey) {
          budgetByCategory.set(b.category, Math.round(b.monthlyLimit * 100) / 100);
        }
      }
    }
  }

  const activeCategories = new Set<ExpenseCategory>([
    ...spendByCategory.keys(),
    ...budgetByCategory.keys(),
  ]);

  const points: CategorySpendPoint[] = [];
  for (const category of activeCategories) {
    const spent = Math.round((spendByCategory.get(category) ?? 0) * 100) / 100;
    const budgetLimit = budgetByCategory.has(category)
      ? budgetByCategory.get(category)!
      : null;
    const utilizationPercent =
      budgetLimit && budgetLimit > 0 ? (spent / budgetLimit) * 100 : null;
    const sharePercent = totalExpense > 0 ? (spent / totalExpense) * 100 : 0;

    points.push({
      category,
      spent,
      budgetLimit,
      utilizationPercent,
      sharePercent,
      color: CATEGORY_COLORS[category] ?? '#64748B',
    });
  }

  return points.sort((a, b) => b.spent - a.spent);
}

export function buildCategoryBreakdown(
  transactions: Transaction[],
  budgets: Budget[],
  activeMonthKey: string
): CategorySpendPoint[] {
  const { startDate, endDate } = getMonthDateBounds(activeMonthKey);
  const prevKey = getPreviousMonthKey(activeMonthKey, 1);
  const prevBounds = getMonthDateBounds(prevKey);
  return buildCategoryBreakdownForRange(transactions, budgets, {
    preset: 'this_month',
    startDate,
    endDate,
    label: formatMonthLabel(activeMonthKey),
    primaryMonthKey: activeMonthKey,
    comparisonStartDate: prevBounds.startDate,
    comparisonEndDate: prevBounds.endDate,
    comparisonLabel: formatShortMonthLabel(prevKey),
    dayCount: parseIsoDate(endDate).getDate(),
  });
}

export function computeFinancialSummaryForRange(
  transactions: Transaction[],
  budgets: Budget[],
  goals: SavingsGoal[],
  range: ResolvedDateRange
): FinancialSummary {
  const periodTx = filterTransactionsByDateRange(
    transactions,
    range.startDate,
    range.endDate
  );
  const hasComparison = Boolean(range.comparisonStartDate && range.comparisonEndDate);
  const comparisonTx = hasComparison
    ? filterTransactionsByDateRange(
        transactions,
        range.comparisonStartDate,
        range.comparisonEndDate
      )
    : [];

  const sumByType = (list: Transaction[], type: 'income' | 'expense') =>
    Math.round(
      list.filter((t) => t.type === type).reduce((acc, t) => acc + t.amount, 0) * 100
    ) / 100;

  const monthlyIncome = sumByType(periodTx, 'income');
  const monthlyExpenses = sumByType(periodTx, 'expense');
  const prevIncome = sumByType(comparisonTx, 'income');
  const prevExpenses = sumByType(comparisonTx, 'expense');

  const netCashflow = Math.round((monthlyIncome - monthlyExpenses) * 100) / 100;
  const savingsAmount = Math.max(0, netCashflow);
  const savingsRatePercent =
    monthlyIncome > 0 ? ((monthlyIncome - monthlyExpenses) / monthlyIncome) * 100 : 0;

  const incomeDeltaPercent =
    prevIncome > 0 ? ((monthlyIncome - prevIncome) / prevIncome) * 100 : null;
  const expenseDeltaPercent =
    prevExpenses > 0 ? ((monthlyExpenses - prevExpenses) / prevExpenses) * 100 : null;

  const breakdown = buildCategoryBreakdownForRange(transactions, budgets, range);
  const budgetedItems = breakdown.filter((item) => item.budgetLimit !== null);
  const totalBudgetLimit = Math.round(
    budgetedItems.reduce((sum, item) => sum + (item.budgetLimit ?? 0), 0) * 100
  ) / 100;
  const totalBudgetUsed = Math.round(
    budgetedItems.reduce((sum, item) => sum + item.spent, 0) * 100
  ) / 100;

  const totalGoalsSaved = Math.round(
    goals.reduce((sum, g) => sum + g.currentAmount, 0) * 100
  ) / 100;
  const totalGoalsTarget = Math.round(
    goals.reduce((sum, g) => sum + g.targetAmount, 0) * 100
  ) / 100;

  return {
    activeMonthKey: range.primaryMonthKey,
    activeMonthLabel: range.label,
    periodStartDate: range.startDate,
    periodEndDate: range.endDate,
    monthlyIncome,
    monthlyExpenses,
    netCashflow,
    savingsAmount,
    savingsRatePercent,
    totalBudgetLimit,
    totalBudgetUsed,
    totalGoalsSaved,
    totalGoalsTarget,
    incomeDeltaPercent,
    expenseDeltaPercent,
  };
}

export function computeFinancialSummary(
  transactions: Transaction[],
  budgets: Budget[],
  goals: SavingsGoal[],
  activeMonthKey: string
): FinancialSummary {
  const { startDate, endDate } = getMonthDateBounds(activeMonthKey);
  const prevKey = getPreviousMonthKey(activeMonthKey, 1);
  const prevBounds = getMonthDateBounds(prevKey);
  return computeFinancialSummaryForRange(transactions, budgets, goals, {
    preset: 'this_month',
    startDate,
    endDate,
    label: formatMonthLabel(activeMonthKey),
    primaryMonthKey: activeMonthKey,
    comparisonStartDate: prevBounds.startDate,
    comparisonEndDate: prevBounds.endDate,
    comparisonLabel: formatShortMonthLabel(prevKey),
    dayCount: parseIsoDate(endDate).getDate(),
  });
}

export function estimateMonthsToGoal(goal: SavingsGoal): number | null {
  const remaining = Math.max(0, goal.targetAmount - goal.currentAmount);
  if (remaining === 0) return 0;
  if (goal.monthlyContribution <= 0) return null;
  return Math.ceil(remaining / goal.monthlyContribution);
}

export interface GoalPlanEstimate {
  remainingAmount: number;
  monthsUntilTarget: number;
  isPastDue: boolean;
  estimatedMonthlyRequired: number | null;
  estimatedWeeklyRequired: number | null;
  estimatedCompletionDate: string | null;
  estimatedMonthsAtPlannedPace: number | null;
}

export function estimateGoalPlan(
  targetAmount: number,
  currentAmount: number,
  targetDateIso: string,
  plannedMonthlyContribution = 0
): GoalPlanEstimate {
  const safeTarget = Math.max(0, Number.isFinite(targetAmount) ? targetAmount : 0);
  const safeCurrent = Math.max(0, Number.isFinite(currentAmount) ? currentAmount : 0);
  const safeMonthly = Math.max(
    0,
    Number.isFinite(plannedMonthlyContribution) ? plannedMonthlyContribution : 0
  );
  const remainingAmount = Math.max(0, Math.round((safeTarget - safeCurrent) * 100) / 100);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  let monthsUntilTarget = 0;
  let isPastDue = false;
  if (SCHEMA_LIMITS.dateRegex.test(targetDateIso)) {
    const targetDate = parseIsoDate(targetDateIso);
    const diffDays = Math.ceil(
      (targetDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
    );
    if (diffDays <= 0) {
      isPastDue = remainingAmount > 0;
      monthsUntilTarget = 0;
    } else {
      monthsUntilTarget = Math.max(1, Math.ceil(diffDays / 30.4375));
    }
  }

  const estimatedMonthlyRequired =
    remainingAmount === 0
      ? 0
      : monthsUntilTarget > 0
      ? Math.ceil((remainingAmount / monthsUntilTarget) * 100) / 100
      : null;

  const estimatedWeeklyRequired =
    estimatedMonthlyRequired !== null
      ? Math.ceil((estimatedMonthlyRequired / 4.333) * 100) / 100
      : null;

  const estimatedMonthsAtPlannedPace =
    remainingAmount === 0
      ? 0
      : safeMonthly > 0
      ? Math.ceil(remainingAmount / safeMonthly)
      : null;

  let estimatedCompletionDate: string | null = null;
  if (estimatedMonthsAtPlannedPace !== null) {
    const projected = new Date(
      today.getFullYear(),
      today.getMonth() + estimatedMonthsAtPlannedPace,
      today.getDate()
    );
    estimatedCompletionDate = toIsoDate(projected);
  }

  return {
    remainingAmount,
    monthsUntilTarget,
    isPastDue,
    estimatedMonthlyRequired,
    estimatedWeeklyRequired,
    estimatedCompletionDate,
    estimatedMonthsAtPlannedPace,
  };
}

export interface WeeklySpendingPoint {
  key: string;
  label: string;
  startDate: string;
  endDate: string;
  expenses: number;
  transactionCount: number;
  averageReference: number;
}

export interface MonthlyReportRow {
  monthKey: string;
  label: string;
  shortLabel: string;
  income: number;
  expenses: number;
  net: number;
  savingsRate: number;
  incomeCount: number;
  expenseCount: number;
  topExpenseCategory: string;
  topIncomeCategory: string;
}

export interface IncomeCategoryPoint {
  category: string;
  amount: number;
  sharePercent: number;
  count: number;
}

export function buildWeeklySpendingSeries(
  transactions: Transaction[],
  startDate: string,
  endDate: string
): WeeklySpendingPoint[] {
  if (!SCHEMA_LIMITS.dateRegex.test(startDate) || !SCHEMA_LIMITS.dateRegex.test(endDate)) {
    return [];
  }
  const s = startDate <= endDate ? startDate : endDate;
  const e = startDate <= endDate ? endDate : startDate;
  const filtered = filterTransactionsByDateRange(transactions, s, e).filter(
    (tx) => tx.type === 'expense'
  );

  const buckets: {
    key: string;
    label: string;
    startDate: string;
    endDate: string;
    expenses: number;
    transactionCount: number;
  }[] = [];

  const cursor = parseIsoDate(s);
  const endObj = parseIsoDate(e);
  let weekIdx = 0;

  while (cursor <= endObj && weekIdx < 54) {
    const weekStart = new Date(cursor);
    const weekEnd = new Date(cursor);
    weekEnd.setDate(weekEnd.getDate() + 6);
    if (weekEnd > endObj) {
      weekEnd.setTime(endObj.getTime());
    }
    const startIso = toIsoDate(weekStart);
    const endIso = toIsoDate(weekEnd);
    const label = weekStart.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });

    buckets.push({
      key: `wk-${weekIdx}-${startIso}`,
      label,
      startDate: startIso,
      endDate: endIso,
      expenses: 0,
      transactionCount: 0,
    });

    cursor.setDate(cursor.getDate() + 7);
    weekIdx += 1;
  }

  for (const tx of filtered) {
    const bucket = buckets.find((b) => tx.date >= b.startDate && tx.date <= b.endDate);
    if (!bucket) continue;
    bucket.expenses += tx.amount;
    bucket.transactionCount += 1;
  }

  const totalSpend = buckets.reduce((sum, b) => sum + b.expenses, 0);
  const avg =
    buckets.length > 0 ? Math.round((totalSpend / buckets.length) * 100) / 100 : 0;

  return buckets.map((b) => ({
    ...b,
    expenses: Math.round(b.expenses * 100) / 100,
    averageReference: avg,
  }));
}

export function buildMonthlyReportRows(
  transactions: Transaction[],
  startDate: string,
  endDate: string
): MonthlyReportRow[] {
  const s = startDate <= endDate ? startDate : endDate;
  const e = startDate <= endDate ? endDate : startDate;
  const filtered = filterTransactionsByDateRange(transactions, s, e);
  const monthKeys = getMonthKeysBetween(s, e);

  return monthKeys.map((monthKey) => {
    const monthTx = filtered.filter((tx) => tx.date.startsWith(monthKey));
    let income = 0;
    let expenses = 0;
    let incomeCount = 0;
    let expenseCount = 0;
    const expenseByCat = new Map<string, number>();
    const incomeByCat = new Map<string, number>();

    for (const tx of monthTx) {
      if (tx.type === 'income') {
        income += tx.amount;
        incomeCount += 1;
        incomeByCat.set(tx.category, (incomeByCat.get(tx.category) ?? 0) + tx.amount);
      } else {
        expenses += tx.amount;
        expenseCount += 1;
        expenseByCat.set(tx.category, (expenseByCat.get(tx.category) ?? 0) + tx.amount);
      }
    }

    const topExpense = Array.from(expenseByCat.entries()).sort((a, b) => b[1] - a[1])[0];
    const topIncome = Array.from(incomeByCat.entries()).sort((a, b) => b[1] - a[1])[0];

    const roundedIncome = Math.round(income * 100) / 100;
    const roundedExpenses = Math.round(expenses * 100) / 100;
    const net = Math.round((roundedIncome - roundedExpenses) * 100) / 100;
    const savingsRate =
      roundedIncome > 0 ? Math.max(0, ((roundedIncome - roundedExpenses) / roundedIncome) * 100) : 0;

    return {
      monthKey,
      label: formatMonthLabel(monthKey),
      shortLabel: formatShortMonthLabel(monthKey),
      income: roundedIncome,
      expenses: roundedExpenses,
      net,
      savingsRate,
      incomeCount,
      expenseCount,
      topExpenseCategory: topExpense ? topExpense[0] : '—',
      topIncomeCategory: topIncome ? topIncome[0] : '—',
    };
  });
}

export function buildIncomeCategoryBreakdown(
  transactions: Transaction[],
  startDate: string,
  endDate: string
): IncomeCategoryPoint[] {
  const s = startDate <= endDate ? startDate : endDate;
  const e = startDate <= endDate ? endDate : startDate;
  const incomeTx = filterTransactionsByDateRange(transactions, s, e).filter(
    (tx) => tx.type === 'income'
  );

  const byCat = new Map<string, { amount: number; count: number }>();
  let total = 0;
  for (const tx of incomeTx) {
    const prev = byCat.get(tx.category) ?? { amount: 0, count: 0 };
    byCat.set(tx.category, { amount: prev.amount + tx.amount, count: prev.count + 1 });
    total += tx.amount;
  }

  return Array.from(byCat.entries())
    .map(([category, info]) => ({
      category,
      amount: Math.round(info.amount * 100) / 100,
      count: info.count,
      sharePercent: total > 0 ? (info.amount / total) * 100 : 0,
    }))
    .sort((a, b) => b.amount - a.amount);
}

export function exportTransactionsToCsv(transactions: Transaction[]): string {
  const headers = ['Date', 'Type', 'Title', 'Category', 'Amount', 'Note'];

  // Neutralize spreadsheet formula injection (=, +, -, @, tab, CR) on text cells
  const neutralizeFormula = (text: string): string => {
    const trimmedLeading = text.replace(/^[\u0000-\u0008\u000B\u000C\u000E-\u001F]+/, '');
    if (/^[=+\-@\t\r]/.test(trimmedLeading)) {
      return `'${trimmedLeading}`;
    }
    return trimmedLeading;
  };

  const escapeCsv = (value: string | number) => {
    const raw =
      typeof value === 'number'
        ? Number.isFinite(value)
          ? String(value)
          : '0'
        : neutralizeFormula(String(value ?? ''));
    if (/[",\r\n]/.test(raw)) {
      return `"${raw.replace(/"/g, '""')}"`;
    }
    return raw;
  };

  const rows = transactions.map((tx) =>
    [
      tx.date,
      tx.type,
      tx.title,
      tx.category,
      tx.type === 'expense' ? -tx.amount : tx.amount,
      tx.note,
    ]
      .map(escapeCsv)
      .join(',')
  );

  return [headers.join(','), ...rows].join('\n');
}
