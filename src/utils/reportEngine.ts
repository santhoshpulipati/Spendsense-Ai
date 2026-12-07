import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import type {
  Budget,
  CurrencyCode,
  ExpenseCategory,
  ReportPeriodType,
  ReportTypeFilter,
  Transaction,
  TransactionCategory,
} from '../types/finance';
import {
  CATEGORY_COLORS,
  formatCurrency,
  formatDisplayDate,
  formatMonthLabel,
  formatShortMonthLabel,
  getCurrentMonthKey,
  getTodayIsoDate,
} from './formatters';

export interface ResolvedReportWindow {
  reportType: ReportPeriodType;
  startDate: string;
  endDate: string;
  label: string;
  reportTitle: string;
  dayCount: number;
  coveredMonthKeys: string[];
}

export interface ReportCategoryRow {
  category: ExpenseCategory;
  spent: number;
  sharePercent: number;
  count: number;
  avgPerTx: number;
  color: string;
}

export interface ReportIncomeSourceRow {
  category: string;
  amount: number;
  sharePercent: number;
  count: number;
}

export interface ReportComparisonBucket {
  key: string;
  label: string;
  income: number;
  expenses: number;
  net: number;
}

export interface ReportBudgetUtilizationRow {
  category: ExpenseCategory;
  monthCount: number;
  budgetLimit: number;
  spent: number;
  remaining: number;
  utilizationPercent: number;
  status: 'normal' | 'approaching' | 'exceeded';
}

export interface ReportBudgetUtilizationSummary {
  rows: ReportBudgetUtilizationRow[];
  totalBudgeted: number;
  totalSpentAgainstBudgets: number;
  totalRemaining: number;
  overallUtilizationPercent: number;
  exceededCount: number;
  approachingCount: number;
}

export interface FinancialReportSummary {
  totalIncome: number;
  totalExpenses: number;
  netBalance: number;
  totalSavings: number;
  netDeficit: number;
  savingsRatePercent: number;
  transactionCount: number;
  incomeCount: number;
  expenseCount: number;
  avgDailySpend: number;
}

export interface EnrichedReportTransaction extends Transaction {
  paymentMethod: string;
}

export interface FinancialReportDataset {
  generatedAtIso: string;
  userName: string;
  userEmail: string;
  currency: CurrencyCode;
  window: ResolvedReportWindow;
  typeFilter: ReportTypeFilter;
  selectedCategories: TransactionCategory[];
  categoryFilterSummary: string;
  summary: FinancialReportSummary;
  categoryBreakdown: ReportCategoryRow[];
  incomeBreakdown: ReportIncomeSourceRow[];
  comparisonSeries: ReportComparisonBucket[];
  budgetUtilization: ReportBudgetUtilizationSummary;
  transactions: EnrichedReportTransaction[];
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getMonthDateBoundsLocal(monthKey: string): { startDate: string; endDate: string } {
  const [yStr, mStr] = monthKey.split('-');
  const year = Number(yStr) || new Date().getFullYear();
  const monthIdx = (Number(mStr) || 1) - 1;
  const start = new Date(year, monthIdx, 1);
  const end = new Date(year, monthIdx + 1, 0);
  return {
    startDate: toIsoDate(start),
    endDate: toIsoDate(end),
  };
}

export function getMonthKeysInRange(startDate: string, endDate: string): string[] {
  const s = startDate <= endDate ? startDate : endDate;
  const e = startDate <= endDate ? endDate : startDate;
  const [sy, sm] = s.slice(0, 7).split('-').map(Number);
  const [ey, em] = e.slice(0, 7).split('-').map(Number);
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
    if (keys.length >= 60) break;
  }
  return keys;
}

export function resolveReportDateRange(
  reportType: ReportPeriodType,
  options: {
    dailyDate?: string;
    weeklyAnchorDate?: string;
    monthKey?: string;
    year?: number;
    customStart?: string;
    customEnd?: string;
  } = {}
): ResolvedReportWindow {
  const todayIso = getTodayIsoDate();
  const currentMonthKey = getCurrentMonthKey();
  const currentYear = Number(todayIso.slice(0, 4)) || new Date().getFullYear();

  let startDate = todayIso;
  let endDate = todayIso;
  let label = '';
  let reportTitle = 'Financial Report';

  if (reportType === 'daily') {
    const targetDay = options.dailyDate || todayIso;
    startDate = targetDay;
    endDate = targetDay;
    label = formatDisplayDate(targetDay);
    reportTitle = 'Daily Financial Report';
  } else if (reportType === 'weekly') {
    const anchor = parseIsoDate(options.weeklyAnchorDate || todayIso);
    const dayOfWeek = anchor.getDay(); // 0=Sun, 1=Mon
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const weekStart = new Date(anchor);
    weekStart.setDate(anchor.getDate() + diffToMonday);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 6);
    startDate = toIsoDate(weekStart);
    endDate = toIsoDate(weekEnd);
    label = `${formatDisplayDate(startDate)} – ${formatDisplayDate(endDate)}`;
    reportTitle = 'Weekly Financial Report';
  } else if (reportType === 'monthly') {
    const mKey = options.monthKey || currentMonthKey;
    const bounds = getMonthDateBoundsLocal(mKey);
    startDate = bounds.startDate;
    endDate = bounds.endDate;
    label = formatMonthLabel(mKey);
    reportTitle = 'Monthly Financial Report';
  } else if (reportType === 'yearly') {
    const targetYear = options.year || currentYear;
    startDate = `${targetYear}-01-01`;
    endDate = `${targetYear}-12-31`;
    label = `FY / Calendar Year ${targetYear}`;
    reportTitle = 'Yearly Financial Report';
  } else {
    const fallbackBounds = getMonthDateBoundsLocal(currentMonthKey);
    const rawStart = options.customStart || fallbackBounds.startDate;
    const rawEnd = options.customEnd || fallbackBounds.endDate;
    startDate = rawStart <= rawEnd ? rawStart : rawEnd;
    endDate = rawStart <= rawEnd ? rawEnd : rawStart;
    label = `${formatDisplayDate(startDate)} – ${formatDisplayDate(endDate)}`;
    reportTitle = 'Custom Range Financial Report';
  }

  const sDate = parseIsoDate(startDate);
  const eDate = parseIsoDate(endDate);
  const dayCount = Math.max(
    1,
    Math.round((eDate.getTime() - sDate.getTime()) / (1000 * 60 * 60 * 24)) + 1
  );

  return {
    reportType,
    startDate,
    endDate,
    label,
    reportTitle,
    dayCount,
    coveredMonthKeys: getMonthKeysInRange(startDate, endDate),
  };
}

/**
 * Truthfully derives a payment method label from recorded transaction metadata without fabricating details.
 */
export function derivePaymentMethod(tx: Transaction): string {
  const text = `${tx.title} ${tx.note}`.toLowerCase();

  if (/\b(gpay|google pay)\b/.test(text)) return 'UPI (Google Pay)';
  if (/\bphonepe\b/.test(text)) return 'UPI (PhonePe)';
  if (/\bpaytm\b/.test(text)) return 'UPI (Paytm)';
  if (/\b(upi|bhim|vpa|@ok|@ybl|@ibl|@paytm)\b/.test(text)) return 'UPI';
  if (/\b(credit card|cc\b|visa|mastercard|rupay credit|amex)\b/.test(text)) return 'Credit Card';
  if (/\b(debit card|atm|dc\b)\b/.test(text)) return 'Debit Card';
  if (/\bcard\b/.test(text)) return 'Card';
  if (/\b(neft|rtgs|imps|net\s?banking|bank transfer|wire|direct deposit|ach)\b/.test(text)) {
    return 'Bank Transfer';
  }
  if (/\b(auto[- ]?debit|ecs|nach|mandate|standing instruction)\b/.test(text)) {
    return 'Auto-Debit';
  }
  if (/\bcash\b/.test(text)) return 'Cash';
  if (tx.source === 'SmartSnap AI') return 'SmartSnap Receipt';
  return 'Manual Entry';
}

function buildComparisonSeries(
  filteredTx: Transaction[],
  window: ResolvedReportWindow
): ReportComparisonBucket[] {
  if (window.dayCount === 1) {
    let income = 0;
    let expenses = 0;
    for (const tx of filteredTx) {
      if (tx.type === 'income') income += tx.amount;
      else expenses += tx.amount;
    }
    const rInc = round2(income);
    const rExp = round2(expenses);
    return [
      {
        key: window.startDate,
        label: formatDisplayDate(window.startDate),
        income: rInc,
        expenses: rExp,
        net: round2(rInc - rExp),
      },
    ];
  }

  if (window.dayCount <= 14) {
    const buckets: ReportComparisonBucket[] = [];
    const cursor = parseIsoDate(window.startDate);
    const end = parseIsoDate(window.endDate);
    const byKey = new Map<string, ReportComparisonBucket>();

    while (cursor <= end) {
      const iso = toIsoDate(cursor);
      const label = cursor.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      const b: ReportComparisonBucket = { key: iso, label, income: 0, expenses: 0, net: 0 };
      buckets.push(b);
      byKey.set(iso, b);
      cursor.setDate(cursor.getDate() + 1);
    }

    for (const tx of filteredTx) {
      const bucket = byKey.get(tx.date);
      if (!bucket) continue;
      if (tx.type === 'income') bucket.income += tx.amount;
      else bucket.expenses += tx.amount;
    }

    return buckets.map((b) => {
      const income = round2(b.income);
      const expenses = round2(b.expenses);
      return { ...b, income, expenses, net: round2(income - expenses) };
    });
  }

  if (window.dayCount <= 65) {
    const buckets: Array<ReportComparisonBucket & { start: string; end: string }> = [];
    const cursor = parseIsoDate(window.startDate);
    const end = parseIsoDate(window.endDate);
    let idx = 0;

    while (cursor <= end) {
      const wkStart = new Date(cursor);
      const wkEnd = new Date(cursor);
      wkEnd.setDate(wkEnd.getDate() + 6);
      if (wkEnd > end) wkEnd.setTime(end.getTime());
      const sIso = toIsoDate(wkStart);
      const eIso = toIsoDate(wkEnd);
      const label = wkStart.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      buckets.push({
        key: `w-${idx}-${sIso}`,
        label,
        start: sIso,
        end: eIso,
        income: 0,
        expenses: 0,
        net: 0,
      });
      cursor.setDate(cursor.getDate() + 7);
      idx += 1;
    }

    for (const tx of filteredTx) {
      const bucket = buckets.find((b) => tx.date >= b.start && tx.date <= b.end);
      if (!bucket) continue;
      if (tx.type === 'income') bucket.income += tx.amount;
      else bucket.expenses += tx.amount;
    }

    return buckets.map(({ key, label, income, expenses }) => {
      const rInc = round2(income);
      const rExp = round2(expenses);
      return { key, label, income: rInc, expenses: rExp, net: round2(rInc - rExp) };
    });
  }

  // Monthly buckets for multi-month & yearly windows
  const monthKeys = window.coveredMonthKeys;
  const byMonth = new Map<string, { income: number; expenses: number }>();
  for (const mk of monthKeys) {
    byMonth.set(mk, { income: 0, expenses: 0 });
  }

  for (const tx of filteredTx) {
    const mk = tx.date.slice(0, 7);
    const bucket = byMonth.get(mk);
    if (!bucket) continue;
    if (tx.type === 'income') bucket.income += tx.amount;
    else bucket.expenses += tx.amount;
  }

  return monthKeys.map((mk) => {
    const entry = byMonth.get(mk) ?? { income: 0, expenses: 0 };
    const income = round2(entry.income);
    const expenses = round2(entry.expenses);
    return {
      key: mk,
      label: formatShortMonthLabel(mk),
      income,
      expenses,
      net: round2(income - expenses),
    };
  });
}

export function buildFinancialReportDataset(params: {
  transactions: Transaction[];
  budgets: Budget[];
  window: ResolvedReportWindow;
  typeFilter: ReportTypeFilter;
  selectedCategories: TransactionCategory[];
  currency: CurrencyCode;
  userName?: string;
  userEmail?: string;
  alertThresholdPercent?: number;
}): FinancialReportDataset {
  const {
    transactions,
    budgets,
    window,
    typeFilter,
    selectedCategories,
    currency,
    userName = 'SpendSense Member',
    userEmail = '',
    alertThresholdPercent = 80,
  } = params;

  const categorySet = new Set(selectedCategories);
  const hasCategoryFilter = categorySet.size > 0;

  // Strictly filter out transactions outside date range and custom filters
  const matchedTx: EnrichedReportTransaction[] = transactions
    .filter((tx) => {
      if (!tx || !tx.id || !Number.isFinite(tx.amount) || tx.amount <= 0) return false;
      if (tx.date < window.startDate || tx.date > window.endDate) return false;
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (hasCategoryFilter && !categorySet.has(tx.category)) return false;
      return true;
    })
    .map((tx) => ({
      ...tx,
      paymentMethod: derivePaymentMethod(tx),
    }))
    .sort((a, b) => {
      const dateCmp = b.date.localeCompare(a.date);
      if (dateCmp !== 0) return dateCmp;
      return (b.createdAt ?? '').localeCompare(a.createdAt ?? '');
    });

  let rawIncome = 0;
  let rawExpenses = 0;
  let incomeCount = 0;
  let expenseCount = 0;

  const expenseByCategory = new Map<ExpenseCategory, { spent: number; count: number }>();
  const incomeByCategory = new Map<string, { amount: number; count: number }>();

  for (const tx of matchedTx) {
    if (tx.type === 'income') {
      rawIncome += tx.amount;
      incomeCount += 1;
      const prev = incomeByCategory.get(tx.category) ?? { amount: 0, count: 0 };
      incomeByCategory.set(tx.category, {
        amount: prev.amount + tx.amount,
        count: prev.count + 1,
      });
    } else {
      rawExpenses += tx.amount;
      expenseCount += 1;
      const cat = tx.category as ExpenseCategory;
      const prev = expenseByCategory.get(cat) ?? { spent: 0, count: 0 };
      expenseByCategory.set(cat, {
        spent: prev.spent + tx.amount,
        count: prev.count + 1,
      });
    }
  }

  const totalIncome = round2(rawIncome);
  const totalExpenses = round2(rawExpenses);
  const netBalance = round2(totalIncome - totalExpenses);
  const totalSavings = netBalance > 0 ? netBalance : 0;
  const netDeficit = netBalance < 0 ? round2(Math.abs(netBalance)) : 0;
  const savingsRatePercent =
    totalIncome > 0 ? round2((netBalance / totalIncome) * 100) : 0;
  const avgDailySpend = round2(totalExpenses / Math.max(1, window.dayCount));

  const categoryBreakdown: ReportCategoryRow[] = Array.from(expenseByCategory.entries())
    .map(([category, info]) => {
      const spent = round2(info.spent);
      return {
        category,
        spent,
        sharePercent: totalExpenses > 0 ? round2((spent / totalExpenses) * 100) : 0,
        count: info.count,
        avgPerTx: info.count > 0 ? round2(spent / info.count) : 0,
        color: CATEGORY_COLORS[category] ?? '#8B5CF6',
      };
    })
    .sort((a, b) => b.spent - a.spent);

  const incomeBreakdown: ReportIncomeSourceRow[] = Array.from(incomeByCategory.entries())
    .map(([category, info]) => {
      const amount = round2(info.amount);
      return {
        category,
        amount,
        sharePercent: totalIncome > 0 ? round2((amount / totalIncome) * 100) : 0,
        count: info.count,
      };
    })
    .sort((a, b) => b.amount - a.amount);

  const comparisonSeries = buildComparisonSeries(matchedTx, window);

  // Budget Utilization for months covered by the selected report window
  const coveredMonthsSet = new Set(window.coveredMonthKeys);
  const matchingBudgets = budgets.filter((b) => {
    if (!coveredMonthsSet.has(b.monthKey)) return false;
    if (hasCategoryFilter && !categorySet.has(b.category)) return false;
    return true;
  });

  // Aggregate monthly budget limits by category across covered months,
  // and compare against actual expenses in the report window for those budgeted months.
  const budgetByCat = new Map<
    ExpenseCategory,
    { budgetLimit: number; monthKeys: Set<string> }
  >();
  for (const b of matchingBudgets) {
    const prev = budgetByCat.get(b.category) ?? {
      budgetLimit: 0,
      monthKeys: new Set<string>(),
    };
    prev.budgetLimit += b.monthlyLimit;
    prev.monthKeys.add(b.monthKey);
    budgetByCat.set(b.category, prev);
  }

  const budgetRows: ReportBudgetUtilizationRow[] = Array.from(budgetByCat.entries())
    .map(([category, info]) => {
      const spentForBudgetedMonths = round2(
        matchedTx
          .filter(
            (tx) =>
              tx.type === 'expense' &&
              tx.category === category &&
              info.monthKeys.has(tx.date.slice(0, 7))
          )
          .reduce((sum, tx) => sum + tx.amount, 0)
      );
      const budgetLimit = round2(info.budgetLimit);
      const remaining = round2(budgetLimit - spentForBudgetedMonths);
      const utilizationPercent =
        budgetLimit > 0 ? round2((spentForBudgetedMonths / budgetLimit) * 100) : 0;
      const status: ReportBudgetUtilizationRow['status'] =
        utilizationPercent > 100
          ? 'exceeded'
          : utilizationPercent >= alertThresholdPercent
          ? 'approaching'
          : 'normal';

      return {
        category,
        monthCount: info.monthKeys.size,
        budgetLimit,
        spent: spentForBudgetedMonths,
        remaining,
        utilizationPercent,
        status,
      };
    })
    .sort((a, b) => b.utilizationPercent - a.utilizationPercent);

  const totalBudgeted = round2(budgetRows.reduce((s, r) => s + r.budgetLimit, 0));
  const totalSpentAgainstBudgets = round2(budgetRows.reduce((s, r) => s + r.spent, 0));
  const totalRemaining = round2(totalBudgeted - totalSpentAgainstBudgets);
  const overallUtilizationPercent =
    totalBudgeted > 0 ? round2((totalSpentAgainstBudgets / totalBudgeted) * 100) : 0;

  const categoryFilterSummary = !hasCategoryFilter
    ? 'All categories'
    : selectedCategories.length <= 3
    ? selectedCategories.join(', ')
    : `${selectedCategories.slice(0, 2).join(', ')} +${selectedCategories.length - 2} more`;

  return {
    generatedAtIso: new Date().toISOString(),
    userName,
    userEmail,
    currency,
    window,
    typeFilter,
    selectedCategories,
    categoryFilterSummary,
    summary: {
      totalIncome,
      totalExpenses,
      netBalance,
      totalSavings,
      netDeficit,
      savingsRatePercent,
      transactionCount: matchedTx.length,
      incomeCount,
      expenseCount,
      avgDailySpend,
    },
    categoryBreakdown,
    incomeBreakdown,
    comparisonSeries,
    budgetUtilization: {
      rows: budgetRows,
      totalBudgeted,
      totalSpentAgainstBudgets,
      totalRemaining,
      overallUtilizationPercent,
      exceededCount: budgetRows.filter((r) => r.status === 'exceeded').length,
      approachingCount: budgetRows.filter((r) => r.status === 'approaching').length,
    },
    transactions: matchedTx,
  };
}

/**
 * Neutralizes spreadsheet formula injection (=, +, -, @, tab, CR) on exported text cells.
 */
function neutralizeFormulaCell(text: string): string {
  const cleaned = String(text ?? '').replace(/^[\u0000-\u0008\u000B\u000C\u000E-\u001F]+/, '');
  if (/^[=+\-@\t\r]/.test(cleaned)) {
    return `'${cleaned}`;
  }
  return cleaned;
}

export function buildExportFileName(
  report: FinancialReportDataset,
  ext: 'pdf' | 'xlsx' | 'csv'
): string {
  const typeSlug = report.window.reportType;
  const filterSuffix = report.typeFilter !== 'all' ? `-${report.typeFilter}` : '';
  return `spendsense-${typeSlug}-report-${report.window.startDate}-to-${report.window.endDate}${filterSuffix}.${ext}`;
}

/**
 * Generates an Excel-compatible UTF-8 CSV with BOM for crisp Indian Rupee (₹) rendering.
 */
export function generateReportCsv(report: FinancialReportDataset): string {
  const headers = [
    'Transaction Date',
    'Description',
    'Category',
    'Transaction Type',
    `Amount (${report.currency})`,
    'Formatted Amount',
    'Payment Method',
    'Notes',
  ];

  const escapeCsv = (value: string | number): string => {
    const raw =
      typeof value === 'number'
        ? Number.isFinite(value)
          ? value.toFixed(2)
          : '0.00'
        : neutralizeFormulaCell(value);
    if (/[",\r\n]/.test(raw)) {
      return `"${raw.replace(/"/g, '""')}"`;
    }
    return raw;
  };

  const rows = report.transactions.map((tx) => {
    const signedAmount = tx.type === 'expense' ? -tx.amount : tx.amount;
    const formattedAmt = `${tx.type === 'income' ? '+' : '-'}${formatCurrency(
      tx.amount,
      report.currency
    )}`;
    return [
      tx.date,
      tx.title,
      tx.category,
      tx.type === 'income' ? 'Income' : 'Expense',
      signedAmount,
      formattedAmt,
      tx.paymentMethod,
      tx.note || '',
    ]
      .map(escapeCsv)
      .join(',');
  });

  // Prefix UTF-8 BOM so Microsoft Excel detects UTF-8 and renders ₹ cleanly
  return `\uFEFF${[headers.join(','), ...rows].join('\r\n')}`;
}

function getExcelCurrencyFormat(currency: CurrencyCode): string {
  switch (currency) {
    case 'INR':
      return '"₹"#,##0.00;-"₹"#,##0.00;"₹"0.00';
    case 'USD':
    case 'CAD':
    case 'AUD':
      return '"$"#,##0.00;-"$"#,##0.00;"$"0.00';
    case 'EUR':
      return '"€"#,##0.00;-"€"#,##0.00;"€"0.00';
    case 'GBP':
      return '"£"#,##0.00;-"£"#,##0.00;"£"0.00';
  }
}

/**
 * Generates a multi-sheet Excel (.xlsx) workbook containing Financial Summary,
 * Complete Transactions, Category Breakdown, and Budget Utilization.
 */
export function generateReportXlsxBytes(report: FinancialReportDataset): Uint8Array {
  const wb = XLSX.utils.book_new();
  const numFmt = getExcelCurrencyFormat(report.currency);
  const generatedStr = new Date(report.generatedAtIso).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  // Sheet 1: Financial Summary
  const summaryRows: Array<Array<string | number>> = [
    ['SpendSense AI — Financial Report'],
    ['Report Type', report.window.reportTitle],
    ['Reporting Period', `${report.window.label} (${report.window.startDate} to ${report.window.endDate})`],
    ['Account Holder', neutralizeFormulaCell(report.userName)],
    ['Generated On', generatedStr],
    ['Currency', report.currency],
    ['Transaction Filter', report.typeFilter === 'all' ? 'All Transactions' : report.typeFilter === 'income' ? 'Income Only' : 'Expenses Only'],
    ['Categories Included', neutralizeFormulaCell(report.categoryFilterSummary)],
    [],
    ['Financial Metric', `Amount / Value (${report.currency})`, 'Details'],
    ['Total Income', report.summary.totalIncome, `${report.summary.incomeCount} income record(s)`],
    ['Total Expenses', report.summary.totalExpenses, `${report.summary.expenseCount} expense record(s)`],
    ['Net Balance', report.summary.netBalance, 'Formula: Total Income - Total Expenses'],
    ['Total Savings', report.summary.totalSavings, `Savings Rate: ${report.summary.savingsRatePercent.toFixed(1)}%`],
    ['Average Daily Spend', report.summary.avgDailySpend, `Across ${report.window.dayCount} day(s)`],
    ['Total Transactions', report.summary.transactionCount, 'Excluding deleted & out-of-range entries'],
    [
      'Budget Utilization',
      report.budgetUtilization.totalBudgeted > 0
        ? `${report.budgetUtilization.overallUtilizationPercent.toFixed(1)}%`
        : 'No budgets set',
      report.budgetUtilization.totalBudgeted > 0
        ? `${formatCurrency(report.budgetUtilization.totalSpentAgainstBudgets, report.currency)} of ${formatCurrency(report.budgetUtilization.totalBudgeted, report.currency)}`
        : 'No budgets configured for this period',
    ],
  ];

  const summarySheet = XLSX.utils.aoa_to_sheet(summaryRows);
  summarySheet['!cols'] = [{ wch: 24 }, { wch: 36 }, { wch: 44 }];
  for (const rowIdx of [11, 12, 13, 14, 15]) {
    const cellRef = `B${rowIdx}`;
    if (summarySheet[cellRef] && typeof summarySheet[cellRef].v === 'number') {
      summarySheet[cellRef].z = numFmt;
    }
  }
  XLSX.utils.book_append_sheet(wb, summarySheet, 'Financial Summary');

  // Sheet 2: Transactions
  const txHeader = [
    'Transaction Date',
    'Description',
    'Category',
    'Transaction Type',
    `Amount (${report.currency})`,
    'Formatted Amount',
    'Payment Method',
    'Notes',
  ];
  const txRows: Array<Array<string | number>> = [
    txHeader,
    ...report.transactions.map((tx) => [
      tx.date,
      neutralizeFormulaCell(tx.title),
      neutralizeFormulaCell(tx.category),
      tx.type === 'income' ? 'Income' : 'Expense',
      tx.type === 'expense' ? -tx.amount : tx.amount,
      `${tx.type === 'income' ? '+' : '-'}${formatCurrency(tx.amount, report.currency)}`,
      neutralizeFormulaCell(tx.paymentMethod),
      neutralizeFormulaCell(tx.note || ''),
    ]),
  ];

  const txSheet = XLSX.utils.aoa_to_sheet(txRows);
  txSheet['!cols'] = [
    { wch: 16 },
    { wch: 32 },
    { wch: 20 },
    { wch: 16 },
    { wch: 16 },
    { wch: 18 },
    { wch: 20 },
    { wch: 34 },
  ];
  for (let r = 2; r <= txRows.length; r += 1) {
    const cellRef = `E${r}`;
    if (txSheet[cellRef] && typeof txSheet[cellRef].v === 'number') {
      txSheet[cellRef].z = numFmt;
    }
  }
  XLSX.utils.book_append_sheet(wb, txSheet, 'Transactions');

  // Sheet 3: Category Breakdown
  const catRows: Array<Array<string | number>> = [
    ['Expense Category', `Total Spent (${report.currency})`, 'Share (%)', 'Transactions', `Avg / Tx (${report.currency})`],
    ...report.categoryBreakdown.map((c) => [
      neutralizeFormulaCell(c.category),
      c.spent,
      `${c.sharePercent.toFixed(1)}%`,
      c.count,
      c.avgPerTx,
    ]),
    ['Total Expenses', report.summary.totalExpenses, report.categoryBreakdown.length > 0 ? '100.0%' : '0.0%', report.summary.expenseCount, ''],
  ];
  const catSheet = XLSX.utils.aoa_to_sheet(catRows);
  catSheet['!cols'] = [{ wch: 24 }, { wch: 20 }, { wch: 14 }, { wch: 14 }, { wch: 18 }];
  for (let r = 2; r <= catRows.length; r += 1) {
    if (catSheet[`B${r}`] && typeof catSheet[`B${r}`].v === 'number') catSheet[`B${r}`].z = numFmt;
    if (catSheet[`E${r}`] && typeof catSheet[`E${r}`].v === 'number') catSheet[`E${r}`].z = numFmt;
  }
  XLSX.utils.book_append_sheet(wb, catSheet, 'Category Breakdown');

  // Sheet 4: Budget Utilization
  const budgetRows: Array<Array<string | number>> = [
    [
      'Category',
      'Budgeted Months',
      `Budget Limit (${report.currency})`,
      `Actual Spent (${report.currency})`,
      `Remaining (${report.currency})`,
      'Utilization (%)',
      'Status',
    ],
    ...report.budgetUtilization.rows.map((b) => [
      neutralizeFormulaCell(b.category),
      b.monthCount,
      b.budgetLimit,
      b.spent,
      b.remaining,
      `${b.utilizationPercent.toFixed(1)}%`,
      b.status === 'exceeded' ? 'Exceeded' : b.status === 'approaching' ? 'Approaching' : 'On Track',
    ]),
  ];
  if (report.budgetUtilization.rows.length > 0) {
    budgetRows.push([
      'Total Budgeted',
      '',
      report.budgetUtilization.totalBudgeted,
      report.budgetUtilization.totalSpentAgainstBudgets,
      report.budgetUtilization.totalRemaining,
      `${report.budgetUtilization.overallUtilizationPercent.toFixed(1)}%`,
      report.budgetUtilization.exceededCount > 0 ? `${report.budgetUtilization.exceededCount} Exceeded` : 'Within Limits',
    ]);
  }
  const budgetSheet = XLSX.utils.aoa_to_sheet(budgetRows);
  budgetSheet['!cols'] = [
    { wch: 22 },
    { wch: 16 },
    { wch: 20 },
    { wch: 20 },
    { wch: 20 },
    { wch: 16 },
    { wch: 16 },
  ];
  for (let r = 2; r <= budgetRows.length; r += 1) {
    for (const col of ['C', 'D', 'E']) {
      if (budgetSheet[`${col}${r}`] && typeof budgetSheet[`${col}${r}`].v === 'number') {
        budgetSheet[`${col}${r}`].z = numFmt;
      }
    }
  }
  XLSX.utils.book_append_sheet(wb, budgetSheet, 'Budget Utilization');

  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  return new Uint8Array(out);
}

/**
 * ASCII-safe currency formatter for built-in PDF Helvetica font (prevents missing-glyph artifacts on ₹).
 * Uses authentic Indian lakh/crore grouping (en-IN) for INR.
 */
export function formatPdfMoney(amount: number, currency: CurrencyCode): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(safe);
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  const formattedNumber = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(abs);
  const prefix =
    currency === 'INR'
      ? 'Rs. '
      : currency === 'USD'
      ? '$'
      : currency === 'EUR'
      ? 'EUR '
      : currency === 'GBP'
      ? 'GBP '
      : `${currency} `;
  return `${sign}${prefix}${formattedNumber}`;
}

function hexToRgb(hex: string): [number, number, number] {
  const cleaned = hex.replace('#', '');
  if (cleaned.length !== 6) return [139, 92, 246];
  const r = parseInt(cleaned.slice(0, 2), 16);
  const g = parseInt(cleaned.slice(2, 4), 16);
  const b = parseInt(cleaned.slice(4, 6), 16);
  return [
    Number.isFinite(r) ? r : 139,
    Number.isFinite(g) ? g : 92,
    Number.isFinite(b) ? b : 246,
  ];
}

function drawPdfComparisonChart(
  doc: jsPDF,
  series: ReportComparisonBucket[],
  currency: CurrencyCode,
  x: number,
  y: number,
  width: number,
  height: number
): void {
  // Chart container
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(x, y, width, height, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('Income vs. Expense Comparison', x + 4, y + 6.5);

  // Legend
  doc.setFillColor(34, 197, 94);
  doc.rect(x + width - 42, y + 3.8, 3, 3, 'F');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Income', x + width - 37.5, y + 6.3);

  doc.setFillColor(139, 92, 246);
  doc.rect(x + width - 22, y + 3.8, 3, 3, 'F');
  doc.text('Expenses', x + width - 17.5, y + 6.3);

  const visibleSeries = series.slice(-12);
  const maxVal = Math.max(
    1,
    ...visibleSeries.map((pt) => Math.max(pt.income, pt.expenses))
  );
  const hasAny = visibleSeries.some((pt) => pt.income > 0 || pt.expenses > 0);

  if (!hasAny) {
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text('No income or expense cashflow recorded in this window.', x + width / 2, y + height / 2 + 2, {
      align: 'center',
    });
    return;
  }

  const plotX = x + 22;
  const plotY = y + 12;
  const plotW = width - 26;
  const plotH = height - 22;

  // Horizontal gridlines & Y labels
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.2);
  doc.setFontSize(6.5);
  doc.setTextColor(100, 116, 139);
  for (let i = 0; i <= 3; i += 1) {
    const ratio = i / 3;
    const gy = plotY + plotH - ratio * plotH;
    doc.line(plotX, gy, plotX + plotW, gy);
    const val = Math.round(maxVal * ratio);
    const compact =
      val >= 100000 && currency === 'INR'
        ? `${(val / 100000).toFixed(1)}L`
        : val >= 1000
        ? `${(val / 1000).toFixed(0)}k`
        : `${val}`;
    doc.text(compact, plotX - 2, gy + 1, { align: 'right' });
  }

  const slotW = plotW / Math.max(1, visibleSeries.length);
  const barW = Math.min(6, Math.max(2, slotW * 0.3));
  const gap = Math.min(1.5, barW * 0.35);

  visibleSeries.forEach((pt, idx) => {
    const center = plotX + slotW * idx + slotW / 2;
    const incH = (pt.income / maxVal) * plotH;
    const expH = (pt.expenses / maxVal) * plotH;

    if (incH > 0.2) {
      doc.setFillColor(34, 197, 94);
      doc.rect(center - barW - gap / 2, plotY + plotH - incH, barW, incH, 'F');
    }
    if (expH > 0.2) {
      doc.setFillColor(139, 92, 246);
      doc.rect(center + gap / 2, plotY + plotH - expH, barW, expH, 'F');
    }

    // X label (skip alternating labels if crowded)
    if (visibleSeries.length <= 8 || idx % 2 === 0) {
      doc.setFontSize(6.5);
      doc.setTextColor(71, 85, 105);
      const shortLabel = pt.label.length > 7 ? pt.label.slice(0, 7) : pt.label;
      doc.text(shortLabel, center, plotY + plotH + 5, { align: 'center' });
    }
  });
}

function drawPdfCategoryBars(
  doc: jsPDF,
  categories: ReportCategoryRow[],
  currency: CurrencyCode,
  x: number,
  y: number,
  width: number,
  height: number
): void {
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(x, y, width, height, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('Top Expense Categories', x + 4, y + 6.5);

  const top = categories.slice(0, 5);
  if (top.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text('No expenses recorded in this period.', x + width / 2, y + height / 2 + 2, {
      align: 'center',
    });
    return;
  }

  const maxSpent = Math.max(1, top[0].spent);
  const startY = y + 12.5;
  const rowStep = (height - 16) / Math.max(1, top.length);

  top.forEach((item, idx) => {
    const ry = startY + idx * rowStep;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(30, 41, 59);
    const catName = item.category.length > 18 ? `${item.category.slice(0, 16)}..` : item.category;
    doc.text(catName, x + 4, ry + 2.5);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(
      `${formatPdfMoney(item.spent, currency)} (${item.sharePercent.toFixed(0)}%)`,
      x + width - 4,
      ry + 2.5,
      { align: 'right' }
    );

    const trackY = ry + 4.2;
    const trackW = width - 8;
    doc.setFillColor(226, 232, 240);
    doc.roundedRect(x + 4, trackY, trackW, 2.2, 1, 1, 'F');

    const [r, g, b] = hexToRgb(item.color);
    doc.setFillColor(r, g, b);
    const fillW = Math.max(2, (item.spent / maxSpent) * trackW);
    doc.roundedRect(x + 4, trackY, fillW, 2.2, 1, 1, 'F');
  });
}

/**
 * Generates a clean, branded, printable A4 PDF financial report with summary KPIs,
 * native vector charts, category breakdown, budget utilization, and full transaction ledger.
 */
export function generateReportPdfBytes(report: FinancialReportDataset): Uint8Array {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  // 1. Branded Executive Banner (#0B1020 + #8B5CF6 accent bar)
  doc.setFillColor(11, 16, 32);
  doc.rect(0, 0, pageWidth, 38, 'F');
  doc.setFillColor(139, 92, 246);
  doc.rect(0, 38, pageWidth, 1.4, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(248, 250, 252);
  doc.text('SpendSense AI', margin, 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(167, 139, 250);
  doc.text('FINANCIAL REPORT & EXPORT CENTER', margin, 19.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(255, 255, 255);
  doc.text(report.window.reportTitle, margin, 29);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `Period: ${report.window.label} (${report.window.startDate} to ${report.window.endDate})`,
    margin,
    34.2
  );

  // Right-side metadata block in banner
  const generatedLabel = new Date(report.generatedAtIso).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  doc.setFontSize(8);
  doc.setTextColor(203, 213, 225);
  doc.text(`Account: ${report.userName}`, pageWidth - margin, 14, { align: 'right' });
  if (report.userEmail) {
    doc.setTextColor(148, 163, 184);
    doc.text(report.userEmail, pageWidth - margin, 19, { align: 'right' });
  }
  doc.text(`Generated: ${generatedLabel}`, pageWidth - margin, 29, { align: 'right' });
  doc.text(
    `Currency: ${report.currency} · Filter: ${
      report.typeFilter === 'all'
        ? 'All'
        : report.typeFilter === 'income'
        ? 'Income Only'
        : 'Expenses Only'
    }`,
    pageWidth - margin,
    34.2,
    { align: 'right' }
  );

  let y = 46;

  // 2. Executive KPI Summary Grid (4 cards)
  const cardGap = 3.5;
  const cardW = (contentWidth - cardGap * 3) / 4;
  const cardH = 22;

  const kpis: Array<{
    label: string;
    value: string;
    sub: string;
    accentRgb: [number, number, number];
  }> = [
    {
      label: 'TOTAL INCOME',
      value: formatPdfMoney(report.summary.totalIncome, report.currency),
      sub: `${report.summary.incomeCount} inflow(s)`,
      accentRgb: [22, 163, 74],
    },
    {
      label: 'TOTAL EXPENSES',
      value: formatPdfMoney(report.summary.totalExpenses, report.currency),
      sub: `${report.summary.expenseCount} outflow(s)`,
      accentRgb: [79, 70, 229],
    },
    {
      label: 'NET BALANCE',
      value: `${report.summary.netBalance >= 0 ? '+' : ''}${formatPdfMoney(
        report.summary.netBalance,
        report.currency
      )}`,
      sub: 'Income minus Expenses',
      accentRgb: report.summary.netBalance >= 0 ? [22, 163, 74] : [225, 29, 72],
    },
    {
      label: 'TOTAL SAVINGS',
      value: formatPdfMoney(report.summary.totalSavings, report.currency),
      sub:
        report.summary.totalIncome > 0
          ? `${Math.max(0, report.summary.savingsRatePercent).toFixed(1)}% savings rate`
          : 'No income in period',
      accentRgb: [124, 58, 237],
    },
  ];

  kpis.forEach((kpi, idx) => {
    const cx = margin + idx * (cardW + cardGap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(cx, y, cardW, cardH, 2, 2, 'FD');

    doc.setFillColor(...kpi.accentRgb);
    doc.rect(cx, y, cardW, 1.2, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(kpi.label, cx + 3, y + 6);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(kpi.value, cx + 3, y + 13.5, { maxWidth: cardW - 6 });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    doc.text(kpi.sub, cx + 3, y + 19, { maxWidth: cardW - 6 });
  });

  y += cardH + 4;

  // Scope & Category Filter line
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Categories: ${report.categoryFilterSummary} · Matching Records: ${report.summary.transactionCount} · Avg Daily Spend: ${formatPdfMoney(
      report.summary.avgDailySpend,
      report.currency
    )}`,
    margin,
    y + 2
  );

  y += 6.5;

  // 3. Visual Charts Row (Side-by-side vector charts)
  const chartGap = 4;
  const leftChartW = contentWidth * 0.56;
  const rightChartW = contentWidth - leftChartW - chartGap;
  const chartH = 54;

  drawPdfComparisonChart(
    doc,
    report.comparisonSeries,
    report.currency,
    margin,
    y,
    leftChartW,
    chartH
  );
  drawPdfCategoryBars(
    doc,
    report.categoryBreakdown,
    report.currency,
    margin + leftChartW + chartGap,
    y,
    rightChartW,
    chartH
  );

  y += chartH + 8;

  // 4. Category-Wise Expense Breakdown Table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Category-Wise Expense Breakdown', margin, y);
  y += 3;

  if (report.categoryBreakdown.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text('No expense categories matched the selected filters and date range.', margin, y + 4);
    y += 11;
  } else {
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['Category', 'Transactions', 'Share', 'Avg / Tx', 'Total Spent']],
      body: [
        ...report.categoryBreakdown.map((c) => [
          c.category,
          String(c.count),
          `${c.sharePercent.toFixed(1)}%`,
          formatPdfMoney(c.avgPerTx, report.currency),
          formatPdfMoney(c.spent, report.currency),
        ]),
        [
          'Total Expenses',
          String(report.summary.expenseCount),
          '100.0%',
          '',
          formatPdfMoney(report.summary.totalExpenses, report.currency),
        ],
      ],
      theme: 'striped',
      headStyles: {
        fillColor: [17, 24, 39],
        textColor: [248, 250, 252],
        fontSize: 8,
        fontStyle: 'bold',
      },
      styles: {
        fontSize: 8,
        cellPadding: 2.5,
        textColor: [30, 41, 59],
      },
      columnStyles: {
        1: { halign: 'right' },
        2: { halign: 'right' },
        3: { halign: 'right' },
        4: { halign: 'right', fontStyle: 'bold' },
      },
      didParseCell: (hookData) => {
        if (hookData.section === 'body' && hookData.row.index === report.categoryBreakdown.length) {
          hookData.cell.styles.fontStyle = 'bold';
          hookData.cell.styles.fillColor = [241, 245, 249];
        }
      },
    });
    const lastY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY;
    y = (lastY ?? y + 30) + 8;
  }

  // 5. Budget Utilization Table
  if (y > pageHeight - 45) {
    doc.addPage();
    y = margin + 4;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Budget Utilization', margin, y);
  y += 3;

  if (report.budgetUtilization.rows.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text('No monthly budgets were configured for the selected reporting period.', margin, y + 4);
    y += 11;
  } else {
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['Category', 'Budget Limit', 'Actual Spent', 'Remaining', 'Used', 'Status']],
      body: [
        ...report.budgetUtilization.rows.map((b) => [
          b.category,
          formatPdfMoney(b.budgetLimit, report.currency),
          formatPdfMoney(b.spent, report.currency),
          formatPdfMoney(b.remaining, report.currency),
          `${b.utilizationPercent.toFixed(1)}%`,
          b.status === 'exceeded'
            ? 'Exceeded'
            : b.status === 'approaching'
            ? 'Approaching'
            : 'On Track',
        ]),
        [
          'Overall Total',
          formatPdfMoney(report.budgetUtilization.totalBudgeted, report.currency),
          formatPdfMoney(report.budgetUtilization.totalSpentAgainstBudgets, report.currency),
          formatPdfMoney(report.budgetUtilization.totalRemaining, report.currency),
          `${report.budgetUtilization.overallUtilizationPercent.toFixed(1)}%`,
          report.budgetUtilization.exceededCount > 0
            ? `${report.budgetUtilization.exceededCount} Over`
            : 'Healthy',
        ],
      ],
      theme: 'striped',
      headStyles: {
        fillColor: [17, 24, 39],
        textColor: [248, 250, 252],
        fontSize: 8,
        fontStyle: 'bold',
      },
      styles: {
        fontSize: 8,
        cellPadding: 2.5,
        textColor: [30, 41, 59],
      },
      columnStyles: {
        1: { halign: 'right' },
        2: { halign: 'right' },
        3: { halign: 'right' },
        4: { halign: 'right' },
        5: { halign: 'center', fontStyle: 'bold' },
      },
      didParseCell: (hookData) => {
        if (hookData.section === 'body' && hookData.column.index === 5) {
          const text = String(hookData.cell.raw ?? '');
          if (text === 'Exceeded' || text.includes('Over')) {
            hookData.cell.styles.textColor = [225, 29, 72];
          } else if (text === 'Approaching') {
            hookData.cell.styles.textColor = [180, 83, 9];
          } else {
            hookData.cell.styles.textColor = [22, 163, 74];
          }
        }
        if (
          hookData.section === 'body' &&
          hookData.row.index === report.budgetUtilization.rows.length
        ) {
          hookData.cell.styles.fontStyle = 'bold';
          hookData.cell.styles.fillColor = [241, 245, 249];
        }
      },
    });
    const lastY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY;
    y = (lastY ?? y + 30) + 8;
  }

  // 6. Complete Transaction History Table
  if (y > pageHeight - 45) {
    doc.addPage();
    y = margin + 4;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`Complete Transaction History (${report.transactions.length})`, margin, y);
  y += 3;

  if (report.transactions.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'No transactions matched the selected report period and filters. No sample values were added.',
      margin,
      y + 4
    );
  } else {
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin, bottom: 16 },
      head: [['Date', 'Description', 'Category', 'Type', 'Payment Method', 'Amount']],
      body: report.transactions.map((tx) => [
        tx.date,
        tx.title,
        tx.category,
        tx.type === 'income' ? 'Income' : 'Expense',
        tx.paymentMethod,
        `${tx.type === 'income' ? '+' : '-'}${formatPdfMoney(tx.amount, report.currency)}`,
      ]),
      theme: 'striped',
      headStyles: {
        fillColor: [17, 24, 39],
        textColor: [248, 250, 252],
        fontSize: 7.8,
        fontStyle: 'bold',
      },
      styles: {
        fontSize: 7.5,
        cellPadding: 2.2,
        textColor: [30, 41, 59],
        overflow: 'linebreak',
      },
      columnStyles: {
        0: { cellWidth: 21 },
        1: { cellWidth: 50 },
        2: { cellWidth: 28 },
        3: { cellWidth: 16 },
        4: { cellWidth: 28 },
        5: { halign: 'right', fontStyle: 'bold' },
      },
      didParseCell: (hookData) => {
        if (hookData.section === 'body' && hookData.column.index === 5) {
          const val = String(hookData.cell.raw ?? '');
          if (val.startsWith('+')) {
            hookData.cell.styles.textColor = [22, 163, 74];
          }
        }
      },
    });
  }

  // Running Footer across all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(margin, pageHeight - 11, pageWidth - margin, pageHeight - 11);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `SpendSense AI · Personal Financial Report (${report.window.startDate} to ${report.window.endDate})`,
      margin,
      pageHeight - 6.5
    );
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - margin, pageHeight - 6.5, {
      align: 'right',
    });
  }

  const out = doc.output('arraybuffer');
  return new Uint8Array(out);
}

/**
 * Browser helper to trigger a clean binary/text file download without memory leaks.
 */
export function triggerFileDownload(
  data: Uint8Array | string,
  fileName: string,
  mimeType: string
): void {
  let blobPart: BlobPart;
  if (typeof data === 'string') {
    blobPart = data;
  } else {
    const bufferCopy = new ArrayBuffer(data.byteLength);
    new Uint8Array(bufferCopy).set(data);
    blobPart = bufferCopy;
  }
  const blob = new Blob([blobPart], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
