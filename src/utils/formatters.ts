import type {
  CurrencyCode,
  DateFormatPreference,
  ExpenseCategory,
  IncomeCategory,
  TransactionCategory,
} from '../types/finance';

// Validation constants synchronized verbatim with firebase-blueprint.json
export const SCHEMA_LIMITS = {
  idRegex: /^[a-zA-Z0-9_-]+$/,
  dateRegex: /^\d{4}-\d{2}-\d{2}$/,
  monthKeyRegex: /^\d{4}-\d{2}$/,
  displayNameMax: 80,
  titleMax: 80,
  noteMax: 200,
  goalNameMax: 64,
  maxAmount: 100_000_000,
} as const;

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Housing',
  'Dining & Groceries',
  'Transport',
  'Utilities',
  'Subscriptions',
  'Healthcare',
  'Lifestyle',
  'Other',
];

export const INCOME_CATEGORIES: IncomeCategory[] = [
  'Salary',
  'Freelance',
  'Investments',
  'Other',
];

export const ALL_CATEGORIES: TransactionCategory[] = [
  'Salary',
  'Freelance',
  'Investments',
  'Housing',
  'Dining & Groceries',
  'Transport',
  'Utilities',
  'Subscriptions',
  'Healthcare',
  'Lifestyle',
  'Other',
];

export const CATEGORY_COLORS: Record<ExpenseCategory, string> = {
  Housing: '#8B5CF6',
  'Dining & Groceries': '#3B82F6',
  Transport: '#22C55E',
  Utilities: '#38BDF8',
  Subscriptions: '#A78BFA',
  Healthcare: '#34D399',
  Lifestyle: '#60A5FA',
  Other: '#64748B',
};

export const CURRENCY_OPTIONS: {
  code: CurrencyCode;
  symbol: string;
  label: string;
  regionHint: string;
}[] = [
  { code: 'INR', symbol: '₹', label: 'Indian Rupee (INR)', regionHint: 'Default' },
  { code: 'USD', symbol: '$', label: 'US Dollar (USD)', regionHint: 'Display only' },
  { code: 'EUR', symbol: '€', label: 'Euro (EUR)', regionHint: 'Display only' },
  { code: 'GBP', symbol: '£', label: 'British Pound (GBP)', regionHint: 'Display only' },
  { code: 'CAD', symbol: 'C$', label: 'Canadian Dollar (CAD)', regionHint: 'Display only' },
  { code: 'AUD', symbol: 'A$', label: 'Australian Dollar (AUD)', regionHint: 'Display only' },
];

export const DATE_FORMAT_OPTIONS: {
  value: DateFormatPreference;
  label: string;
  example: string;
}[] = [
  { value: 'DD/MM/YYYY', label: 'DD/MM/YYYY', example: '05/12/2026' },
  { value: 'MM/DD/YYYY', label: 'MM/DD/YYYY', example: '12/05/2026' },
  { value: 'YYYY-MM-DD', label: 'YYYY-MM-DD (ISO)', example: '2026-12-05' },
  { value: 'DD MMM YYYY', label: 'DD MMM YYYY', example: '05 Dec 2026' },
  { value: 'MMM DD, YYYY', label: 'MMM DD, YYYY', example: 'Dec 5, 2026' },
];

let activeDateFormat: DateFormatPreference = 'DD/MM/YYYY';

export function setActiveDateFormat(format: DateFormatPreference): void {
  activeDateFormat = format;
}

export function getActiveDateFormat(): DateFormatPreference {
  return activeDateFormat;
}

export function formatCurrency(amount: number, currency: CurrencyCode = 'INR'): string {
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatCurrencyExact(amount: number, currency: CurrencyCode = 'INR'): string {
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatCompactCurrency(amount: number, currency: CurrencyCode = 'INR'): string {
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    notation: Math.abs(amount) >= 10000 ? 'compact' : 'standard',
    maximumFractionDigits: Math.abs(amount) >= 10000 ? 1 : 0,
  }).format(amount);
}

export function formatPercent(value: number, digits = 1): string {
  return `${value.toFixed(digits)}%`;
}

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export function formatDisplayDate(
  isoDate: string,
  formatOverride?: DateFormatPreference
): string {
  if (!SCHEMA_LIMITS.dateRegex.test(isoDate)) return isoDate;
  const [year, month, day] = isoDate.split('-').map(Number);
  const dd = String(day).padStart(2, '0');
  const mm = String(month).padStart(2, '0');
  const monthShort = SHORT_MONTHS[month - 1] ?? mm;
  const fmt = formatOverride ?? activeDateFormat;

  switch (fmt) {
    case 'DD/MM/YYYY':
      return `${dd}/${mm}/${year}`;
    case 'MM/DD/YYYY':
      return `${mm}/${dd}/${year}`;
    case 'YYYY-MM-DD':
      return `${year}-${mm}-${dd}`;
    case 'DD MMM YYYY':
      return `${dd} ${monthShort} ${year}`;
    case 'MMM DD, YYYY':
    default:
      return `${monthShort} ${day}, ${year}`;
  }
}

export function formatMonthLabel(monthKey: string): string {
  if (!SCHEMA_LIMITS.monthKeyRegex.test(monthKey)) return monthKey;
  const [year, month] = monthKey.split('-').map(Number);
  const date = new Date(year, month - 1, 1);
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function formatShortMonthLabel(monthKey: string): string {
  if (!SCHEMA_LIMITS.monthKeyRegex.test(monthKey)) return monthKey;
  const [year, month] = monthKey.split('-').map(Number);
  const date = new Date(year, month - 1, 1);
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    year: '2-digit',
  }).format(date);
}

export function formatCreatedTimestamp(isoTimestamp?: string): string {
  if (!isoTimestamp) return 'Recorded';
  const parsed = new Date(isoTimestamp);
  if (Number.isNaN(parsed.getTime())) return 'Recorded';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(parsed);
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentMonthKey(): string {
  return getTodayIsoDate().slice(0, 7);
}
