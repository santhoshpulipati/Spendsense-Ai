import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  CalendarRange,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileBarChart2,
  FileSpreadsheet,
  FileText,
  Filter,
  Loader2,
  Mail,
  PieChart as PieChartIcon,
  PiggyBank,
  Plus,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Table2,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { MetricCard } from '../components/common/MetricCard';
import { DashboardSkeleton, EmptyState } from '../components/common/StateFeedback';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import {
  AnimatedProgressBar,
  MotionSection,
  StaggerItem,
} from '../components/ui/MotionPrimitives';
import { useAuth } from '../hooks/useAuth';
import { dispatchSpendSenseEmail } from '../services/emailNotificationService';
import {
  connectGmailWithPopup,
  getGmailSessionSnapshot,
  subscribeGmailTokenState,
  type GmailSessionSnapshot,
} from '../services/gmailAuthService';
import {
  createReportExportDoc,
  deleteReportExportDoc,
  subscribeToReportExports,
} from '../services/reportExportHistoryService';
import type {
  Budget,
  CurrencyCode,
  DataMode,
  ExpenseCategory,
  IncomeCategory,
  ReportExportFormat,
  ReportExportRecord,
  ReportPeriodType,
  ReportTypeFilter,
  Transaction,
  TransactionCategory,
  TransactionType,
} from '../types/finance';
import { getChartTheme } from '../utils/chartTheme';
import {
  CATEGORY_COLORS,
  formatCompactCurrency,
  formatCurrency,
  formatDisplayDate,
  formatPercent,
  getCurrentMonthKey,
  getTodayIsoDate,
} from '../utils/formatters';
import {
  buildExportFileName,
  buildFinancialReportDataset,
  generateReportCsv,
  generateReportPdfBytes,
  generateReportXlsxBytes,
  resolveReportDateRange,
  triggerFileDownload,
} from '../utils/reportEngine';

interface ReportsPageProps {
  loading: boolean;
  transactions: Transaction[];
  budgets: Budget[];
  currency: CurrencyCode;
  dataMode: DataMode;
  onAddTransaction: (defaultType?: TransactionType) => void;
  onReportExported?: (reportLabel: string, recordCount: number) => void;
}

const REPORT_PERIOD_OPTIONS: {
  id: ReportPeriodType;
  label: string;
  description: string;
}[] = [
  { id: 'daily', label: 'Daily', description: 'Single-day cashflow statement' },
  { id: 'weekly', label: 'Weekly', description: 'Mon–Sun 7-day breakdown' },
  { id: 'monthly', label: 'Monthly', description: 'Full calendar month review' },
  { id: 'yearly', label: 'Yearly', description: 'Annual financial summary' },
  { id: 'custom', label: 'Custom', description: 'Any start & end date range' },
];

const EXPORT_FORMAT_OPTIONS: {
  id: ReportExportFormat;
  label: string;
  subtitle: string;
  extension: string;
  icon: typeof FileText;
}[] = [
  {
    id: 'pdf',
    label: 'PDF Report',
    subtitle: 'Branded layout, KPIs, charts & ledger',
    extension: '.pdf',
    icon: FileText,
  },
  {
    id: 'xlsx',
    label: 'Excel Workbook',
    subtitle: '4 formatted sheets with INR currency',
    extension: '.xlsx',
    icon: FileSpreadsheet,
  },
  {
    id: 'csv',
    label: 'CSV Spreadsheet',
    subtitle: 'Clean tabular export with payment method',
    extension: '.csv',
    icon: Table2,
  },
  {
    id: 'email',
    label: 'Email Report',
    subtitle: 'Deliver summary via secure Gmail API',
    extension: 'Gmail',
    icon: Mail,
  },
];

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Housing',
  'Dining & Groceries',
  'Transport',
  'Utilities',
  'Subscriptions',
  'Healthcare',
  'Lifestyle',
  'Other',
];

const INCOME_CATEGORIES: IncomeCategory[] = [
  'Salary',
  'Freelance',
  'Investments',
  'Other',
];

const ALL_CATEGORIES: TransactionCategory[] = [
  ...EXPENSE_CATEGORIES,
  ...INCOME_CATEGORIES.filter((cat) => cat !== 'Other'),
];

const PAGE_SIZE = 10;

interface BannerNotice {
  tone: 'success' | 'error' | 'info';
  title: string;
  detail: string;
}

function formatExportTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getFormatBadgeTone(format: ReportExportFormat): 'violet' | 'green' | 'blue' | 'amber' {
  switch (format) {
    case 'pdf':
      return 'violet';
    case 'xlsx':
      return 'green';
    case 'csv':
      return 'blue';
    case 'email':
      return 'amber';
  }
}

export function ReportsPage({
  loading,
  transactions,
  budgets,
  currency,
  dataMode,
  onAddTransaction,
  onReportExported,
}: ReportsPageProps) {
  const { user, profile, preferences, resolvedTheme } = useAuth();
  const chartTheme = getChartTheme(resolvedTheme);

  const todayIso = useMemo(() => getTodayIsoDate(), []);
  const currentMonthKey = useMemo(() => getCurrentMonthKey(), []);
  const currentYear = useMemo(
    () => Number(todayIso.slice(0, 4)) || new Date().getFullYear(),
    [todayIso]
  );

  // Report Period Controls
  const [reportType, setReportType] = useState<ReportPeriodType>('monthly');
  const [dailyDate, setDailyDate] = useState<string>(todayIso);
  const [weeklyAnchorDate, setWeeklyAnchorDate] = useState<string>(todayIso);
  const [monthKey, setMonthKey] = useState<string>(currentMonthKey);
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [customStart, setCustomStart] = useState<string>(`${currentMonthKey}-01`);
  const [customEnd, setCustomEnd] = useState<string>(todayIso);

  // Custom Filters
  const [typeFilter, setTypeFilter] = useState<ReportTypeFilter>('all');
  const [selectedCategories, setSelectedCategories] = useState<TransactionCategory[]>([]);
  const [tableSearch, setTableSearch] = useState('');
  const [page, setPage] = useState(1);

  // Export Format & Status
  const [selectedFormat, setSelectedFormat] = useState<ReportExportFormat>('pdf');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isConnectingGmail, setIsConnectingGmail] = useState(false);
  const [notice, setNotice] = useState<BannerNotice | null>(null);
  const generateLockRef = useRef(false);

  // Persistent Download History (Firestore for authenticated users, local state for demo)
  const [exportHistory, setExportHistory] = useState<ReportExportRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState<boolean>(false);
  const [deletingExportId, setDeletingExportId] = useState<string | null>(null);

  const isLiveAuthenticated = dataMode === 'live' && Boolean(user) && !user?.isAnonymous;

  // Gmail Session State
  const [gmailState, setGmailState] = useState<GmailSessionSnapshot>(() =>
    getGmailSessionSnapshot(user?.uid ?? null)
  );

  useEffect(() => {
    setGmailState(getGmailSessionSnapshot(user?.uid ?? null));
    const unsubscribe = subscribeGmailTokenState(() => {
      setGmailState(getGmailSessionSnapshot(user?.uid ?? null));
    });
    return unsubscribe;
  }, [user?.uid]);

  // Subscribe to Firestore report export history for the authenticated user
  useEffect(() => {
    if (!isLiveAuthenticated || !user) {
      setHistoryLoading(false);
      return;
    }

    setHistoryLoading(true);
    const unsubscribe = subscribeToReportExports(
      user.uid,
      (items) => {
        setExportHistory(items);
        setHistoryLoading(false);
      },
      () => {
        setHistoryLoading(false);
      },
      25
    );

    return () => {
      unsubscribe();
    };
  }, [isLiveAuthenticated, user]);

  // Available Years derived from user's real transactions plus current/previous year
  const availableYears = useMemo(() => {
    const years = new Set<number>([currentYear, currentYear - 1]);
    for (const tx of transactions) {
      const y = Number(tx.date.slice(0, 4));
      if (Number.isInteger(y) && y >= 2000 && y <= 2100) {
        years.add(y);
      }
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [transactions, currentYear]);

  // Categories shown in the multi-select chip bar based on transaction type filter
  const availableCategories = useMemo<TransactionCategory[]>(() => {
    if (typeFilter === 'income') return INCOME_CATEGORIES;
    if (typeFilter === 'expense') return EXPENSE_CATEGORIES;
    return ALL_CATEGORIES;
  }, [typeFilter]);

  // Resolve exact report date window
  const reportWindow = useMemo(
    () =>
      resolveReportDateRange(reportType, {
        dailyDate,
        weeklyAnchorDate,
        monthKey,
        year: selectedYear,
        customStart,
        customEnd,
      }),
    [reportType, dailyDate, weeklyAnchorDate, monthKey, selectedYear, customStart, customEnd]
  );

  // Build single-source-of-truth Financial Report Dataset
  const reportDataset = useMemo(
    () =>
      buildFinancialReportDataset({
        transactions,
        budgets,
        window: reportWindow,
        typeFilter,
        selectedCategories,
        currency,
        userName: profile?.displayName || user?.displayName || 'SpendSense Member',
        userEmail: user?.email || profile?.email || '',
        alertThresholdPercent: preferences?.budgetAlertThreshold ?? 80,
      }),
    [
      transactions,
      budgets,
      reportWindow,
      typeFilter,
      selectedCategories,
      currency,
      profile?.displayName,
      profile?.email,
      user?.displayName,
      user?.email,
      preferences?.budgetAlertThreshold,
    ]
  );

  // Client-side table search & pagination on top of reportDataset.transactions
  const searchedTransactions = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    if (!q) return reportDataset.transactions;
    return reportDataset.transactions.filter(
      (tx) =>
        tx.title.toLowerCase().includes(q) ||
        tx.category.toLowerCase().includes(q) ||
        tx.paymentMethod.toLowerCase().includes(q) ||
        tx.note.toLowerCase().includes(q) ||
        tx.date.includes(q)
    );
  }, [reportDataset.transactions, tableSearch]);

  const totalPages = Math.max(1, Math.ceil(searchedTransactions.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedTransactions = useMemo(() => {
    const startIdx = (safePage - 1) * PAGE_SIZE;
    return searchedTransactions.slice(startIdx, startIdx + PAGE_SIZE);
  }, [searchedTransactions, safePage]);

  const hasActiveCustomFilters =
    typeFilter !== 'all' || selectedCategories.length > 0 || tableSearch.trim().length > 0;

  const handlePeriodChange = (nextType: ReportPeriodType) => {
    if (nextType === 'custom' && reportType !== 'custom') {
      setCustomStart(reportWindow.startDate);
      setCustomEnd(reportWindow.endDate);
    }
    setReportType(nextType);
    setPage(1);
    setNotice(null);
  };

  const handleTypeFilterChange = (nextFilter: ReportTypeFilter) => {
    setTypeFilter(nextFilter);
    setSelectedCategories((prev) => {
      if (nextFilter === 'income') {
        return prev.filter((c) => INCOME_CATEGORIES.includes(c as IncomeCategory));
      }
      if (nextFilter === 'expense') {
        return prev.filter((c) => EXPENSE_CATEGORIES.includes(c as ExpenseCategory));
      }
      return prev;
    });
    setPage(1);
  };

  const handleToggleCategory = (category: TransactionCategory) => {
    setSelectedCategories((prev) =>
      prev.includes(category) ? prev.filter((c) => c !== category) : [...prev, category]
    );
    setPage(1);
  };

  const handleResetFilters = () => {
    setTypeFilter('all');
    setSelectedCategories([]);
    setTableSearch('');
    setPage(1);
    setNotice(null);
  };

  const handleJumpToAllDataRange = () => {
    if (transactions.length === 0) return;
    const sortedDates = transactions.map((tx) => tx.date).sort();
    setCustomStart(sortedDates[0]);
    setCustomEnd(sortedDates[sortedDates.length - 1]);
    setReportType('custom');
    setTypeFilter('all');
    setSelectedCategories([]);
    setTableSearch('');
    setPage(1);
  };

  const recordExportAudit = async (params: {
    format: ReportExportFormat;
    fileName: string;
    status: 'completed' | 'emailed' | 'failed';
  }) => {
    const entryBase = {
      reportType: reportDataset.window.reportType,
      format: params.format,
      periodLabel: reportDataset.window.label,
      startDate: reportDataset.window.startDate,
      endDate: reportDataset.window.endDate,
      typeFilter: reportDataset.typeFilter,
      categoryFilterSummary: reportDataset.categoryFilterSummary,
      transactionCount: reportDataset.summary.transactionCount,
      totalIncome: reportDataset.summary.totalIncome,
      totalExpenses: reportDataset.summary.totalExpenses,
      netBalance: reportDataset.summary.netBalance,
      fileName: params.fileName,
      status: params.status,
    };

    if (isLiveAuthenticated && user) {
      try {
        await createReportExportDoc(user.uid, entryBase);
      } catch {
        // Primary export succeeded even if history write fails
      }
    } else {
      const localRecord: ReportExportRecord = {
        id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        userId: 'demo',
        ...entryBase,
        createdAt: new Date().toISOString(),
      };
      setExportHistory((prev) => [localRecord, ...prev].slice(0, 25));
    }
  };

  const handleConnectGmail = async (): Promise<boolean> => {
    if (!isLiveAuthenticated || !user) {
      setNotice({
        tone: 'info',
        title: 'Sign in required for Email Reports',
        detail:
          'Create or sign into your SpendSense AI account to connect Gmail and email verified financial reports.',
      });
      return false;
    }

    setIsConnectingGmail(true);
    setNotice(null);
    try {
      const result = await connectGmailWithPopup(user);
      if (!result.ok) {
        setNotice({
          tone: 'error',
          title: 'Gmail authorization incomplete',
          detail: result.error || 'Could not authorize Gmail send permission.',
        });
        return false;
      }
      setNotice({
        tone: 'success',
        title: 'Gmail connected for this session',
        detail: `Ready to email financial reports securely to ${user.email}.`,
      });
      return true;
    } finally {
      setIsConnectingGmail(false);
    }
  };

  const handleGenerateReport = async (overrideFormat?: ReportExportFormat) => {
    if (generateLockRef.current) return;
    const format = overrideFormat ?? selectedFormat;

    generateLockRef.current = true;
    setIsGenerating(true);
    setNotice(null);

    try {
      if (format === 'pdf') {
        const fileName = buildExportFileName(reportDataset, 'pdf');
        const pdfBytes = generateReportPdfBytes(reportDataset);
        triggerFileDownload(pdfBytes, fileName, 'application/pdf');

        await recordExportAudit({ format: 'pdf', fileName, status: 'completed' });
        onReportExported?.(`${reportDataset.window.reportTitle} (PDF)`, reportDataset.summary.transactionCount);
        setNotice({
          tone: 'success',
          title: 'PDF financial report downloaded',
          detail: `${fileName} generated with ${reportDataset.summary.transactionCount} transaction${reportDataset.summary.transactionCount === 1 ? '' : 's'} (${formatCurrency(reportDataset.summary.totalIncome, currency)} income, ${formatCurrency(reportDataset.summary.totalExpenses, currency)} expenses).`,
        });
      } else if (format === 'xlsx') {
        const fileName = buildExportFileName(reportDataset, 'xlsx');
        const xlsxBytes = generateReportXlsxBytes(reportDataset);
        triggerFileDownload(
          xlsxBytes,
          fileName,
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );

        await recordExportAudit({ format: 'xlsx', fileName, status: 'completed' });
        onReportExported?.(`${reportDataset.window.reportTitle} (Excel)`, reportDataset.summary.transactionCount);
        setNotice({
          tone: 'success',
          title: 'Excel workbook (.xlsx) downloaded',
          detail: `${fileName} saved with Summary, Transactions, Category Breakdown, and Budget Utilization sheets.`,
        });
      } else if (format === 'csv') {
        const fileName = buildExportFileName(reportDataset, 'csv');
        const csvContent = generateReportCsv(reportDataset);
        triggerFileDownload(csvContent, fileName, 'text/csv;charset=utf-8;');

        await recordExportAudit({ format: 'csv', fileName, status: 'completed' });
        onReportExported?.(`${reportDataset.window.reportTitle} (CSV)`, reportDataset.summary.transactionCount);
        setNotice({
          tone: 'success',
          title: 'CSV report downloaded',
          detail: `${fileName} exported with ${reportDataset.summary.transactionCount} transaction row${reportDataset.summary.transactionCount === 1 ? '' : 's'} and INR currency formatting.`,
        });
      } else if (format === 'email') {
        if (!isLiveAuthenticated || !user || !user.email) {
          setNotice({
            tone: 'info',
            title: 'Sign in required to email reports',
            detail:
              'Email delivery uses your authenticated Firebase identity and Gmail OAuth 2.0. Sign in to send reports to your inbox.',
          });
          return;
        }

        let hasToken = getGmailSessionSnapshot(user.uid).connected;
        if (!hasToken) {
          hasToken = await handleConnectGmail();
          if (!hasToken) return;
        }

        const filterParts: string[] = [];
        if (reportDataset.typeFilter !== 'all') {
          filterParts.push(
            reportDataset.typeFilter === 'income' ? 'Income only' : 'Expenses only'
          );
        }
        if (reportDataset.selectedCategories.length > 0) {
          filterParts.push(`Categories: ${reportDataset.categoryFilterSummary}`);
        }
        const filterSummary =
          filterParts.length > 0 ? filterParts.join(' · ') : 'All transactions & categories';

        const emailTargetName = `emailed-to-${user.email}`;
        const dispatchResult = await dispatchSpendSenseEmail({
          user,
          eventType: 'financial_report',
          eventKey: `financial_report:${reportDataset.window.reportType}:${reportDataset.window.startDate}:${reportDataset.window.endDate}:${Date.now()}`,
          fallbackSubject: `SpendSense AI — ${reportDataset.window.reportTitle} (${reportDataset.window.label})`,
          payload: {
            displayName: reportDataset.userName,
            currency,
            reportTypeLabel: reportDataset.window.reportTitle,
            dateRangeLabel: `${formatDisplayDate(reportDataset.window.startDate)} – ${formatDisplayDate(reportDataset.window.endDate)}`,
            monthLabel: reportDataset.window.label,
            totalIncome: reportDataset.summary.totalIncome,
            totalExpenses: reportDataset.summary.totalExpenses,
            netBalance: reportDataset.summary.netBalance,
            totalSavings: reportDataset.summary.totalSavings,
            savingsRate: reportDataset.summary.savingsRatePercent,
            transactionCount: reportDataset.summary.transactionCount,
            budgetUsedPercent:
              reportDataset.budgetUtilization.totalBudgeted > 0
                ? reportDataset.budgetUtilization.overallUtilizationPercent
                : undefined,
            filterSummary,
            topCategories: reportDataset.categoryBreakdown.slice(0, 5).map((item) => ({
              category: item.category,
              amount: item.spent,
              sharePct: item.sharePercent,
            })),
          },
        });

        if (dispatchResult.ok) {
          await recordExportAudit({
            format: 'email',
            fileName: emailTargetName,
            status: 'emailed',
          });
          onReportExported?.(
            `${reportDataset.window.reportTitle} (Emailed)`,
            reportDataset.summary.transactionCount
          );
          setNotice({
            tone: 'success',
            title: 'Financial report emailed via Gmail',
            detail: dispatchResult.message,
          });
        } else {
          await recordExportAudit({
            format: 'email',
            fileName: emailTargetName,
            status: 'failed',
          });
          setNotice({
            tone: 'error',
            title: 'Could not send report email',
            detail: dispatchResult.message,
          });
        }
      }
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'An unexpected error occurred while generating your financial report.';
      setNotice({
        tone: 'error',
        title: 'Report generation failed',
        detail: msg,
      });
    } finally {
      generateLockRef.current = false;
      setIsGenerating(false);
    }
  };

  const handleDeleteExportRecord = async (recordId: string) => {
    setDeletingExportId(recordId);
    try {
      if (isLiveAuthenticated && user) {
        await deleteReportExportDoc(user.uid, recordId);
      } else {
        setExportHistory((prev) => prev.filter((item) => item.id !== recordId));
      }
    } catch {
      setNotice({
        tone: 'error',
        title: 'Unable to remove history entry',
        detail: 'Please refresh and try again.',
      });
    } finally {
      setDeletingExportId(null);
    }
  };

  if (loading) {
    return <DashboardSkeleton />;
  }

  const { summary, categoryBreakdown, comparisonSeries, budgetUtilization } = reportDataset;
  const hasComparisonActivity = comparisonSeries.some((b) => b.income > 0 || b.expenses > 0);
  const selectedFormatMeta =
    EXPORT_FORMAT_OPTIONS.find((opt) => opt.id === selectedFormat) ?? EXPORT_FORMAT_OPTIONS[0];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <MotionSection
        aria-label="Financial Report Export Center header"
        className="flex flex-col lg:flex-row lg:items-center justify-between gap-4"
      >
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-lg sm:text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
              Financial Reports &amp; Export Center
            </h2>
            {dataMode === 'sample' ? (
              <Badge tone="violet">Demo Preview</Badge>
            ) : (
              <Badge tone="green">Live Firestore Data</Badge>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-[#94A3B8]">
            Generate audited Daily, Weekly, Monthly, Yearly, or Custom reports in PDF, Excel, or CSV
            directly from your recorded ledger.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onAddTransaction('income')}
            leftIcon={<TrendingUp className="w-4 h-4 text-[#22C55E]" aria-hidden="true" />}
          >
            Add Income
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => onAddTransaction('expense')}
            leftIcon={<Plus className="w-4 h-4" aria-hidden="true" />}
          >
            Add Expense
          </Button>
        </div>
      </MotionSection>

      {/* Notification Banner */}
      {notice && (
        <div
          role={notice.tone === 'error' ? 'alert' : 'status'}
          className={`rounded-2xl border px-4 py-3.5 flex items-start justify-between gap-3 text-xs sm:text-sm ${
            notice.tone === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-500/[0.08] border-emerald-200 dark:border-emerald-500/25 text-emerald-900 dark:text-emerald-200'
              : notice.tone === 'error'
                ? 'bg-rose-50 dark:bg-rose-500/[0.08] border-rose-200 dark:border-rose-500/25 text-rose-900 dark:text-rose-200'
                : 'bg-violet-50 dark:bg-[#8B5CF6]/[0.1] border-violet-200 dark:border-[#8B5CF6]/25 text-violet-900 dark:text-[#E9D5FF]'
          }`}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            {notice.tone === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0 mt-0.5" aria-hidden="true" />
            ) : notice.tone === 'error' ? (
              <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-[#8B5CF6] shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <div className="space-y-0.5 min-w-0">
              <p className="font-semibold">{notice.title}</p>
              <p className="opacity-85 break-words">{notice.detail}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss notification"
            className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Report Builder & Export Control Center */}
      <MotionSection
        delay={0.04}
        aria-label="Report configuration and export center"
        className="bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.24)] rounded-2xl p-4 sm:p-6 space-y-5"
      >
        {/* Row 1: Report Type Selector + Period Input */}
        <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
          <div className="space-y-2.5 min-w-0 flex-1">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-[#94A3B8]">
              <CalendarRange className="w-4 h-4 text-[#8B5CF6]" aria-hidden="true" />
              <span>Report Period Type</span>
            </div>
            <div
              role="tablist"
              aria-label="Report period types"
              className="grid grid-cols-2 min-[420px]:grid-cols-3 sm:grid-cols-5 gap-1.5"
            >
              {REPORT_PERIOD_OPTIONS.map((option) => {
                const active = reportType === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => handlePeriodChange(option.id)}
                    className={`px-3 py-2 rounded-xl text-xs font-medium transition-all text-center border ${
                      active
                        ? 'bg-[#8B5CF6] text-white border-[#8B5CF6] shadow-xs'
                        : 'bg-slate-50 dark:bg-[#0B1020] text-slate-600 dark:text-[#94A3B8] border-slate-200 dark:border-white/[0.07] hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-white/[0.15]'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Contextual Date / Period Picker */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 xl:w-[360px] shrink-0">
            {reportType === 'daily' && (
              <label className="sm:col-span-2 block space-y-1">
                <span className="text-[11px] font-medium text-slate-500 dark:text-[#94A3B8]">
                  Select Date
                </span>
                <input
                  type="date"
                  value={dailyDate}
                  onChange={(e) => {
                    setDailyDate(e.target.value || todayIso);
                    setPage(1);
                  }}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B1020] border border-slate-300 dark:border-white/[0.1] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/20"
                />
              </label>
            )}

            {reportType === 'weekly' && (
              <label className="sm:col-span-2 block space-y-1">
                <span className="text-[11px] font-medium text-slate-500 dark:text-[#94A3B8]">
                  Any Date in Target Week (Mon–Sun)
                </span>
                <input
                  type="date"
                  value={weeklyAnchorDate}
                  onChange={(e) => {
                    setWeeklyAnchorDate(e.target.value || todayIso);
                    setPage(1);
                  }}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B1020] border border-slate-300 dark:border-white/[0.1] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/20"
                />
              </label>
            )}

            {reportType === 'monthly' && (
              <label className="sm:col-span-2 block space-y-1">
                <span className="text-[11px] font-medium text-slate-500 dark:text-[#94A3B8]">
                  Select Month
                </span>
                <input
                  type="month"
                  value={monthKey}
                  onChange={(e) => {
                    setMonthKey(e.target.value || currentMonthKey);
                    setPage(1);
                  }}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B1020] border border-slate-300 dark:border-white/[0.1] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/20"
                />
              </label>
            )}

            {reportType === 'yearly' && (
              <label className="sm:col-span-2 block space-y-1">
                <span className="text-[11px] font-medium text-slate-500 dark:text-[#94A3B8]">
                  Select Year
                </span>
                <select
                  value={selectedYear}
                  onChange={(e) => {
                    setSelectedYear(Number(e.target.value) || currentYear);
                    setPage(1);
                  }}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B1020] border border-slate-300 dark:border-white/[0.1] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/20"
                >
                  {availableYears.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr} (Jan 1 – Dec 31)
                    </option>
                  ))}
                </select>
              </label>
            )}

            {reportType === 'custom' && (
              <>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-[#94A3B8]">
                    Start Date
                  </span>
                  <input
                    type="date"
                    value={customStart}
                    onChange={(e) => {
                      setCustomStart(e.target.value);
                      setPage(1);
                    }}
                    className="w-full min-h-[40px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B1020] border border-slate-300 dark:border-white/[0.1] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/20"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-[#94A3B8]">
                    End Date
                  </span>
                  <input
                    type="date"
                    value={customEnd}
                    onChange={(e) => {
                      setCustomEnd(e.target.value);
                      setPage(1);
                    }}
                    className="w-full min-h-[40px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B1020] border border-slate-300 dark:border-white/[0.1] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/20"
                  />
                </label>
              </>
            )}
          </div>
        </div>

        {/* Active Window Summary Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0B1020]/90 border border-slate-200/80 dark:border-white/[0.06] text-xs">
          <div className="flex flex-wrap items-center gap-2 text-slate-600 dark:text-[#94A3B8]">
            <Calendar className="w-3.5 h-3.5 text-[#8B5CF6] shrink-0" aria-hidden="true" />
            <span className="font-medium text-slate-900 dark:text-white">
              {reportWindow.reportTitle}:
            </span>
            <span className="font-mono text-slate-700 dark:text-[#CBD5E1]">
              {formatDisplayDate(reportWindow.startDate)} – {formatDisplayDate(reportWindow.endDate)}
            </span>
            <span className="text-slate-400 dark:text-[#64748B]">•</span>
            <span className="font-mono">
              {reportWindow.dayCount} day{reportWindow.dayCount === 1 ? '' : 's'}
            </span>
          </div>
          <div className="font-mono text-slate-700 dark:text-[#CBD5E1]">
            <span className="font-semibold text-slate-900 dark:text-white">
              {summary.transactionCount}
            </span>{' '}
            matched record{summary.transactionCount === 1 ? '' : 's'}
          </div>
        </div>

        {/* Row 2: Custom Filters (Transaction Type + Multi-Select Categories) */}
        <div className="pt-4 border-t border-slate-200 dark:border-white/[0.07] space-y-3.5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-[#94A3B8]">
              <Filter className="w-4 h-4 text-[#8B5CF6]" aria-hidden="true" />
              <span>Custom Filters</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                role="group"
                aria-label="Filter by transaction type"
                className="inline-flex items-center rounded-xl bg-slate-100 dark:bg-[#0B1020] p-1 border border-slate-200 dark:border-white/[0.07]"
              >
                {(
                  [
                    { id: 'all', label: 'All Transactions' },
                    { id: 'income', label: 'Income Only' },
                    { id: 'expense', label: 'Expenses Only' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleTypeFilterChange(item.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      typeFilter === item.id
                        ? 'bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {hasActiveCustomFilters && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleResetFilters}
                  leftIcon={<RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />}
                >
                  Reset Filters
                </Button>
              )}
            </div>
          </div>

          {/* Specific Categories Multi-Select */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-[#94A3B8]">
              <span>
                Filter Categories{' '}
                {selectedCategories.length > 0
                  ? `(${selectedCategories.length} selected)`
                  : '(All categories included)'}
              </span>
              {selectedCategories.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategories([]);
                    setPage(1);
                  }}
                  className="text-violet-600 dark:text-[#A78BFA] hover:underline font-medium"
                >
                  Select All
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {availableCategories.map((cat) => {
                const isSelected = selectedCategories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => handleToggleCategory(cat)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-all ${
                      isSelected
                        ? 'bg-[#8B5CF6]/15 dark:bg-[#8B5CF6]/20 border-[#8B5CF6] text-violet-700 dark:text-[#DDD6FE]'
                        : 'bg-slate-50 dark:bg-[#0B1020] border-slate-200 dark:border-white/[0.07] text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-white/[0.14]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Row 3: Export Format Selection + Primary Generate Action */}
        <div className="pt-4 border-t border-slate-200 dark:border-white/[0.07] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-[#94A3B8]">
              <Download className="w-4 h-4 text-[#8B5CF6]" aria-hidden="true" />
              <span>Export Format</span>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
              All figures calculated in{' '}
              <span className="font-mono font-medium text-slate-800 dark:text-white">
                {currency} ({currency === 'INR' ? '₹' : currency})
              </span>
            </span>
          </div>

          <div
            role="radiogroup"
            aria-label="Export format options"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
          >
            {EXPORT_FORMAT_OPTIONS.map((option) => {
              const Icon = option.icon;
              const active = selectedFormat === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    setSelectedFormat(option.id);
                    setNotice(null);
                  }}
                  className={`text-left p-3.5 rounded-xl border transition-all flex items-start gap-3 ${
                    active
                      ? 'bg-[#8B5CF6]/[0.08] dark:bg-[#8B5CF6]/[0.14] border-[#8B5CF6] shadow-xs'
                      : 'bg-slate-50/70 dark:bg-[#0B1020]/80 border-slate-200 dark:border-white/[0.07] hover:border-slate-300 dark:hover:border-white/[0.15]'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border ${
                      active
                        ? 'bg-[#8B5CF6] text-white border-[#8B5CF6]'
                        : 'bg-white dark:bg-[#151C2E] text-slate-600 dark:text-[#94A3B8] border-slate-200 dark:border-white/[0.08]'
                    }`}
                  >
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {option.label}
                      </span>
                      <span className="text-[10px] font-mono uppercase text-slate-500 dark:text-[#94A3B8]">
                        {option.extension}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] leading-snug text-slate-500 dark:text-[#94A3B8]">
                      {option.subtitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Action Footer */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1">
            <div className="text-xs text-slate-500 dark:text-[#94A3B8] space-y-0.5">
              {selectedFormat === 'email' ? (
                <p>
                  {isLiveAuthenticated ? (
                    gmailState.connected ? (
                      <span>
                        Gmail connected · Sending securely via server-side Gmail API to{' '}
                        <span className="font-mono text-slate-900 dark:text-white">
                          {user?.email}
                        </span>
                      </span>
                    ) : (
                      <span>
                        Uses least-privilege Google OAuth (<span className="font-mono">gmail.send</span>
                        ) to email your summary to{' '}
                        <span className="font-mono text-slate-900 dark:text-white">
                          {user?.email}
                        </span>
                        .
                      </span>
                    )
                  ) : (
                    <span>Sign into a SpendSense AI account to email reports to your inbox.</span>
                  )}
                </p>
              ) : (
                <p>
                  Ready to generate{' '}
                  <span className="font-medium text-slate-900 dark:text-white">
                    {reportWindow.reportTitle}
                  </span>{' '}
                  as <span className="font-mono">{selectedFormatMeta.extension}</span> (
                  {summary.transactionCount} transaction{summary.transactionCount === 1 ? '' : 's'}).
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {selectedFormat === 'email' && isLiveAuthenticated && !gmailState.connected && (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={isConnectingGmail || isGenerating}
                  onClick={handleConnectGmail}
                  leftIcon={
                    isConnectingGmail ? (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Mail className="w-4 h-4 text-[#8B5CF6]" aria-hidden="true" />
                    )
                  }
                >
                  {isConnectingGmail ? 'Connecting Gmail…' : 'Connect Gmail'}
                </Button>
              )}

              <Button
                variant="primary"
                size="md"
                disabled={isGenerating || isConnectingGmail}
                onClick={() => handleGenerateReport()}
                leftIcon={
                  isGenerating ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : selectedFormat === 'email' ? (
                    <Send className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Download className="w-4 h-4" aria-hidden="true" />
                  )
                }
              >
                {isGenerating
                  ? selectedFormat === 'email'
                    ? 'Sending Report…'
                    : 'Generating Report…'
                  : selectedFormat === 'email'
                    ? gmailState.connected
                      ? 'Email Financial Report'
                      : 'Connect Gmail & Email Report'
                    : `Generate ${selectedFormatMeta.label}`}
              </Button>
            </div>
          </div>
        </div>
      </MotionSection>

      {/* Account-Wide Empty State (0 recorded transactions in Firestore) */}
      {transactions.length === 0 ? (
        <EmptyState
          title="No transactions recorded yet"
          description="Your Financial Report Center calculates every metric, chart, budget utilization score, and PDF/Excel/CSV export strictly from your real Firestore transactions. Add your first income or expense entry to populate your statements."
          action={
            <Button
              variant="primary"
              onClick={() => onAddTransaction('expense')}
              leftIcon={<Plus className="w-4 h-4" aria-hidden="true" />}
            >
              Add Expense
            </Button>
          }
          secondaryAction={
            <Button
              variant="secondary"
              onClick={() => onAddTransaction('income')}
              leftIcon={<TrendingUp className="w-4 h-4 text-[#22C55E]" aria-hidden="true" />}
            >
              Add Income
            </Button>
          }
        />
      ) : (
        <>
          {/* 4 Executive Summary KPI Cards */}
          <section
            aria-label="Financial report summary cards"
            className="grid grid-cols-1 min-[375px]:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4"
          >
            <StaggerItem index={0}>
              <MetricCard
                label="Total Income"
                value={formatCurrency(summary.totalIncome, currency)}
                contextText={`${summary.incomeCount} income entr${summary.incomeCount === 1 ? 'y' : 'ies'}`}
                icon={<TrendingUp className="w-4 h-4" />}
                accentTone="green"
              />
            </StaggerItem>
            <StaggerItem index={1}>
              <MetricCard
                label="Total Expenses"
                value={formatCurrency(summary.totalExpenses, currency)}
                contextText={`${summary.expenseCount} expense entr${summary.expenseCount === 1 ? 'y' : 'ies'}`}
                icon={<TrendingDown className="w-4 h-4" />}
                accentTone="blue"
              />
            </StaggerItem>
            <StaggerItem index={2}>
              <MetricCard
                label="Net Balance"
                value={`${summary.netBalance >= 0 ? '+' : ''}${formatCurrency(
                  summary.netBalance,
                  currency
                )}`}
                contextText="Income minus expenses"
                icon={<Wallet className="w-4 h-4" />}
                accentTone="violet"
                trend={{
                  direction: summary.netBalance >= 0 ? 'up' : 'down',
                  label: summary.netBalance >= 0 ? 'Surplus' : 'Deficit',
                  tone: summary.netBalance >= 0 ? 'positive' : 'negative',
                }}
              />
            </StaggerItem>
            <StaggerItem index={3}>
              <MetricCard
                label="Total Savings"
                value={formatCurrency(summary.totalSavings, currency)}
                contextText={
                  summary.totalIncome > 0
                    ? `${formatPercent(Math.max(0, summary.savingsRatePercent), 1)} savings rate`
                    : 'No income in selected range'
                }
                icon={<PiggyBank className="w-4 h-4" />}
                accentTone={summary.totalSavings > 0 ? 'green' : 'neutral'}
              />
            </StaggerItem>
          </section>

          {/* Filtered Empty State (User has records, but none in selected window/filters) */}
          {summary.transactionCount === 0 ? (
            <section className="bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] rounded-2xl p-8 text-center space-y-4">
              <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-white/[0.05] border border-slate-200 dark:border-white/[0.08] flex items-center justify-center mx-auto text-slate-500 dark:text-[#94A3B8]">
                <FileBarChart2 className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="space-y-1 max-w-lg mx-auto">
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  No transactions match the selected period and filters
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-[#94A3B8]">
                  You have {transactions.length} recorded transaction
                  {transactions.length === 1 ? '' : 's'} in your account, but zero match{' '}
                  <span className="font-mono text-slate-800 dark:text-white">
                    {formatDisplayDate(reportWindow.startDate)} –{' '}
                    {formatDisplayDate(reportWindow.endDate)}
                  </span>{' '}
                  with your current filters.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {hasActiveCustomFilters && (
                  <Button variant="secondary" size="sm" onClick={handleResetFilters}>
                    Reset Filters
                  </Button>
                )}
                <Button variant="primary" size="sm" onClick={handleJumpToAllDataRange}>
                  Cover All Recorded Dates
                </Button>
              </div>
            </section>
          ) : (
            <>
              {/* Row 1: Income vs Expense Comparison + Category-Wise Expense Breakdown */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                {/* Income vs Expense Comparison */}
                <MotionSection
                  delay={0.08}
                  aria-label="Income versus expense comparison"
                  className="lg:col-span-7 bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.24)] rounded-2xl p-4 sm:p-6 flex flex-col justify-between gap-5 min-w-0"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                        Income vs. Expense Comparison
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-[#94A3B8]">
                        Cash inflows, outflows, and net trajectory across {reportWindow.label}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-[#94A3B8]">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-xs bg-[#22C55E]" />
                        Income
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-xs bg-[#3B82F6]" />
                        Expenses
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-0.5 bg-[#8B5CF6]" />
                        Net
                      </span>
                    </div>
                  </div>

                  {!hasComparisonActivity ? (
                    <div className="h-[250px] flex items-center justify-center text-xs text-slate-500 dark:text-[#94A3B8]">
                      No cashflow activity recorded in this window.
                    </div>
                  ) : (
                    <div className="h-[260px] sm:h-[280px] w-full min-w-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart
                          data={comparisonSeries}
                          margin={{ top: 8, right: 6, left: -8, bottom: 0 }}
                        >
                          <CartesianGrid
                            strokeDasharray="3 3"
                            stroke={chartTheme.gridStroke}
                            vertical={false}
                          />
                          <XAxis
                            dataKey="label"
                            stroke={chartTheme.axisTickFill}
                            fontSize={11}
                            tickLine={false}
                            axisLine={false}
                          />
                          <YAxis
                            stroke={chartTheme.axisTickFill}
                            fontSize={11}
                            tickLine={false}
                            axisLine={false}
                            width={54}
                            tickFormatter={(val: number) => formatCompactCurrency(val, currency)}
                          />
                          <Tooltip
                            cursor={{ fill: chartTheme.cursorFill }}
                            content={({ active, payload }) => {
                              if (!active || !payload?.length) return null;
                              const row = payload[0].payload as (typeof comparisonSeries)[number];
                              return (
                                <div className="bg-white dark:bg-[#0B1020] border border-slate-200 dark:border-white/[0.12] rounded-xl px-3.5 py-2.5 shadow-xl text-xs space-y-1.5">
                                  <p className="font-semibold text-slate-900 dark:text-white">
                                    {row.label}
                                  </p>
                                  <div className="flex items-center justify-between gap-5 font-mono tabular-nums">
                                    <span className="text-slate-500 dark:text-[#94A3B8]">
                                      Income
                                    </span>
                                    <span className="text-emerald-600 dark:text-[#22C55E] font-medium">
                                      {formatCurrency(row.income, currency)}
                                    </span>
                                  </div>
                                  <div className="flex items-center justify-between gap-5 font-mono tabular-nums">
                                    <span className="text-slate-500 dark:text-[#94A3B8]">
                                      Expenses
                                    </span>
                                    <span className="text-blue-600 dark:text-[#3B82F6] font-medium">
                                      {formatCurrency(row.expenses, currency)}
                                    </span>
                                  </div>
                                  <div className="pt-1 border-t border-slate-200 dark:border-white/[0.08] flex items-center justify-between gap-5 font-mono tabular-nums">
                                    <span className="text-slate-700 dark:text-[#CBD5E1]">Net</span>
                                    <span
                                      className={
                                        row.net >= 0
                                          ? 'text-violet-600 dark:text-[#A78BFA] font-semibold'
                                          : 'text-rose-600 dark:text-rose-400 font-semibold'
                                      }
                                    >
                                      {row.net >= 0 ? '+' : ''}
                                      {formatCurrency(row.net, currency)}
                                    </span>
                                  </div>
                                </div>
                              );
                            }}
                          />
                          <Bar
                            dataKey="income"
                            name="Income"
                            fill="#22C55E"
                            radius={[4, 4, 0, 0]}
                            maxBarSize={26}
                          />
                          <Bar
                            dataKey="expenses"
                            name="Expenses"
                            fill="#3B82F6"
                            radius={[4, 4, 0, 0]}
                            maxBarSize={26}
                          />
                          <Line
                            type="monotone"
                            dataKey="net"
                            name="Net"
                            stroke="#8B5CF6"
                            strokeWidth={2.2}
                            dot={{ r: 3, fill: '#8B5CF6', strokeWidth: 0 }}
                            activeDot={{ r: 5 }}
                          />
                        </ComposedChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </MotionSection>

                {/* Category-Wise Expense Breakdown */}
                <MotionSection
                  delay={0.12}
                  aria-label="Category-wise expense breakdown"
                  className="lg:col-span-5 bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.24)] rounded-2xl p-4 sm:p-6 flex flex-col gap-5 min-w-0"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <PieChartIcon className="w-4 h-4 text-[#8B5CF6]" aria-hidden="true" />
                        <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                          Category Breakdown
                        </h3>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-[#94A3B8]">
                        Expense share across active categories
                      </p>
                    </div>
                    <span className="text-xs font-mono text-slate-500 dark:text-[#94A3B8]">
                      {categoryBreakdown.length} categor
                      {categoryBreakdown.length === 1 ? 'y' : 'ies'}
                    </span>
                  </div>

                  {categoryBreakdown.length === 0 ? (
                    <div className="flex-1 py-10 flex items-center justify-center text-xs text-slate-500 dark:text-[#94A3B8] text-center">
                      No expense categories matched your current report filters.
                    </div>
                  ) : (
                    <div className="space-y-4 flex-1 flex flex-col justify-between">
                      <div className="h-[190px] w-full min-w-0 relative">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={categoryBreakdown}
                              dataKey="spent"
                              nameKey="category"
                              cx="50%"
                              cy="50%"
                              innerRadius={54}
                              outerRadius={78}
                              paddingAngle={2}
                              stroke="none"
                            >
                              {categoryBreakdown.map((item) => (
                                <Cell
                                  key={item.category}
                                  fill={CATEGORY_COLORS[item.category] ?? item.color}
                                />
                              ))}
                            </Pie>
                            <Tooltip
                              content={({ active, payload }) => {
                                if (!active || !payload?.length) return null;
                                const item = payload[0].payload as (typeof categoryBreakdown)[number];
                                return (
                                  <div className="bg-white dark:bg-[#0B1020] border border-slate-200 dark:border-white/[0.12] rounded-xl px-3 py-2 shadow-xl text-xs space-y-0.5">
                                    <p className="font-semibold text-slate-900 dark:text-white">
                                      {item.category}
                                    </p>
                                    <p className="font-mono tabular-nums text-slate-700 dark:text-[#CBD5E1]">
                                      {formatCurrency(item.spent, currency)} (
                                      {formatPercent(item.sharePercent, 1)})
                                    </p>
                                  </div>
                                );
                              }}
                            />
                          </PieChart>
                        </ResponsiveContainer>
                        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-3">
                          <span className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-[#94A3B8]">
                            Expenses
                          </span>
                          <span className="text-sm font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5 max-w-[100px] truncate">
                            {formatCompactCurrency(summary.totalExpenses, currency)}
                          </span>
                        </div>
                      </div>

                      <ul className="space-y-2 max-h-[155px] overflow-y-auto pr-1">
                        {categoryBreakdown.map((item) => (
                          <li
                            key={item.category}
                            className="flex items-center justify-between gap-2 text-xs min-w-0"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: item.color }}
                                aria-hidden="true"
                              />
                              <span className="text-slate-700 dark:text-[#CBD5E1] font-medium truncate">
                                {item.category}
                              </span>
                              <span className="text-[11px] text-slate-400 dark:text-[#64748B] shrink-0">
                                ({item.count})
                              </span>
                            </div>
                            <div className="flex items-center gap-2 font-mono tabular-nums shrink-0">
                              <span className="text-slate-900 dark:text-white font-medium">
                                {formatCurrency(item.spent, currency)}
                              </span>
                              <span className="text-[11px] text-slate-500 dark:text-[#94A3B8] w-11 text-right">
                                {formatPercent(item.sharePercent, 1)}
                              </span>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </MotionSection>
              </div>

              {/* Row 2: Budget Utilization */}
              <MotionSection
                delay={0.14}
                aria-label="Budget utilization for selected period"
                className="bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.24)] rounded-2xl p-4 sm:p-6 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                      Budget Utilization
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-[#94A3B8]">
                      Category limits matched against spending across covered month
                      {reportWindow.coveredMonthKeys.length === 1 ? '' : 's'}
                    </p>
                  </div>

                  {budgetUtilization.rows.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums">
                      <Badge
                        tone={
                          budgetUtilization.overallUtilizationPercent > 100
                            ? 'rose'
                            : budgetUtilization.overallUtilizationPercent >= 80
                              ? 'amber'
                              : 'green'
                        }
                      >
                        {formatPercent(budgetUtilization.overallUtilizationPercent, 1)} Used
                      </Badge>
                      <span className="text-slate-600 dark:text-[#CBD5E1]">
                        {formatCurrency(budgetUtilization.totalSpentAgainstBudgets, currency)} /{' '}
                        {formatCurrency(budgetUtilization.totalBudgeted, currency)}
                      </span>
                    </div>
                  )}
                </div>

                {budgetUtilization.rows.length === 0 ? (
                  <div className="rounded-xl bg-slate-50 dark:bg-[#0B1020] border border-slate-200/80 dark:border-white/[0.06] px-4 py-6 text-center text-xs text-slate-500 dark:text-[#94A3B8]">
                    No monthly budgets are configured for the months in this report period. Create
                    category budgets in the Budgets page to track utilization here and in your PDF /
                    Excel exports.
                  </div>
                ) : (
                  <div className="space-y-4">
                    <AnimatedProgressBar
                      percent={budgetUtilization.overallUtilizationPercent}
                      ariaLabel="Overall budget utilization"
                      heightClassName="h-2.5"
                      barClassName={
                        budgetUtilization.overallUtilizationPercent > 100
                          ? 'bg-rose-500'
                          : budgetUtilization.overallUtilizationPercent >= 80
                            ? 'bg-amber-500'
                            : 'bg-[#8B5CF6]'
                      }
                    />

                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                      {budgetUtilization.rows.map((row) => (
                        <div
                          key={row.category}
                          className="rounded-xl bg-slate-50/80 dark:bg-[#0B1020]/90 border border-slate-200/80 dark:border-white/[0.06] p-3.5 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                              {row.category}
                            </span>
                            <Badge
                              tone={
                                row.status === 'exceeded'
                                  ? 'rose'
                                  : row.status === 'approaching'
                                    ? 'amber'
                                    : 'green'
                              }
                            >
                              {row.status === 'exceeded'
                                ? 'Exceeded'
                                : row.status === 'approaching'
                                  ? 'Approaching'
                                  : 'On Track'}
                            </Badge>
                          </div>

                          <AnimatedProgressBar
                            percent={row.utilizationPercent}
                            ariaLabel={`${row.category} budget utilization`}
                            heightClassName="h-1.5"
                            barClassName={
                              row.status === 'exceeded'
                                ? 'bg-rose-500'
                                : row.status === 'approaching'
                                  ? 'bg-amber-500'
                                  : 'bg-[#22C55E]'
                            }
                          />

                          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-600 dark:text-[#94A3B8]">
                            <span>
                              Spent:{' '}
                              <strong className="text-slate-900 dark:text-white">
                                {formatCurrency(row.spent, currency)}
                              </strong>
                            </span>
                            <span>Limit: {formatCurrency(row.budgetLimit, currency)}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </MotionSection>

              {/* Row 3: Complete Transaction History */}
              <MotionSection
                delay={0.16}
                aria-label="Complete transaction history for report"
                className="bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.24)] rounded-2xl overflow-hidden"
              >
                <div className="p-4 sm:p-6 border-b border-slate-200 dark:border-white/[0.07] flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                      Complete Transaction History ({searchedTransactions.length})
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-[#94A3B8]">
                      Exact records included in your PDF, Excel, and CSV exports
                    </p>
                  </div>

                  <div className="relative w-full md:w-72">
                    <Search
                      className="w-4 h-4 text-slate-400 dark:text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={tableSearch}
                      onChange={(e) => {
                        setTableSearch(e.target.value);
                        setPage(1);
                      }}
                      placeholder="Search description, category, payment…"
                      className="w-full min-h-[38px] pl-9 pr-3 rounded-xl bg-slate-50 dark:bg-[#0B1020] border border-slate-200 dark:border-white/[0.08] text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-[#64748B] focus:outline-none focus:border-[#8B5CF6]"
                    />
                  </div>
                </div>

                {paginatedTransactions.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500 dark:text-[#94A3B8]">
                    No transactions match “{tableSearch}”.
                  </div>
                ) : (
                  <>
                    {/* Mobile Card List */}
                    <div className="md:hidden divide-y divide-slate-200 dark:divide-white/[0.06]">
                      {paginatedTransactions.map((tx) => (
                        <div key={tx.id} className="p-4 space-y-1.5">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                                {tx.title}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                                {formatDisplayDate(tx.date)} · {tx.category} · {tx.paymentMethod}
                              </p>
                            </div>
                            <span
                              className={`text-sm font-semibold font-mono tabular-nums shrink-0 ${
                                tx.type === 'income'
                                  ? 'text-emerald-600 dark:text-[#22C55E]'
                                  : 'text-slate-900 dark:text-white'
                              }`}
                            >
                              {tx.type === 'income' ? '+' : '-'}
                              {formatCurrency(tx.amount, currency)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Desktop Table */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 dark:bg-[#0B1020]/80 border-b border-slate-200 dark:border-white/[0.07] text-[11px] uppercase tracking-wider text-slate-500 dark:text-[#94A3B8]">
                            <th className="py-3 px-5 font-medium">Date</th>
                            <th className="py-3 px-4 font-medium">Description</th>
                            <th className="py-3 px-4 font-medium">Category</th>
                            <th className="py-3 px-4 font-medium">Type</th>
                            <th className="py-3 px-4 font-medium">Payment Method</th>
                            <th className="py-3 px-5 font-medium text-right">Amount</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/80 dark:divide-white/[0.06]">
                          {paginatedTransactions.map((tx) => (
                            <tr
                              key={tx.id}
                              className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02] transition-colors"
                            >
                              <td className="py-3 px-5 font-mono text-slate-600 dark:text-[#CBD5E1] whitespace-nowrap">
                                {formatDisplayDate(tx.date)}
                              </td>
                              <td className="py-3 px-4">
                                <p className="font-medium text-slate-900 dark:text-white">
                                  {tx.title}
                                </p>
                                {tx.note && (
                                  <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] truncate max-w-[280px]">
                                    {tx.note}
                                  </p>
                                )}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap text-slate-700 dark:text-[#CBD5E1]">
                                {tx.category}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center gap-1 font-medium ${
                                    tx.type === 'income'
                                      ? 'text-emerald-600 dark:text-[#22C55E]'
                                      : 'text-slate-600 dark:text-[#94A3B8]'
                                  }`}
                                >
                                  {tx.type === 'income' ? (
                                    <ArrowDownLeft className="w-3.5 h-3.5" aria-hidden="true" />
                                  ) : (
                                    <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                                  )}
                                  {tx.type === 'income' ? 'Income' : 'Expense'}
                                </span>
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap text-slate-600 dark:text-[#94A3B8]">
                                {tx.paymentMethod}
                              </td>
                              <td
                                className={`py-3 px-5 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                                  tx.type === 'income'
                                    ? 'text-emerald-600 dark:text-[#22C55E]'
                                    : 'text-slate-900 dark:text-white'
                                }`}
                              >
                                {tx.type === 'income' ? '+' : '-'}
                                {formatCurrency(tx.amount, currency)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Pagination Controls */}
                    {totalPages > 1 && (
                      <div className="px-4 sm:px-6 py-3 border-t border-slate-200 dark:border-white/[0.07] flex items-center justify-between text-xs text-slate-500 dark:text-[#94A3B8]">
                        <span>
                          Page <strong className="text-slate-900 dark:text-white">{safePage}</strong>{' '}
                          of {totalPages}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={safePage <= 1}
                            onClick={() => setPage((p) => Math.max(1, p - 1))}
                            leftIcon={<ChevronLeft className="w-3.5 h-3.5" />}
                          >
                            Prev
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={safePage >= totalPages}
                            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                            rightIcon={<ChevronRight className="w-3.5 h-3.5" />}
                          >
                            Next
                          </Button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </MotionSection>
            </>
          )}
        </>
      )}

      {/* Persistent Download & Email Export History */}
      <MotionSection
        delay={0.18}
        aria-label="Report download history"
        className="bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.24)] rounded-2xl p-4 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Clock className="w-4 h-4 text-[#8B5CF6]" aria-hidden="true" />
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Download &amp; Delivery History
              </h3>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                {isLiveAuthenticated
                  ? 'Saved securely in your private Firestore audit log'
                  : 'Recent exports generated during this preview session'}
              </p>
            </div>
          </div>
          <span className="text-xs font-mono text-slate-500 dark:text-[#94A3B8]">
            {exportHistory.length} record{exportHistory.length === 1 ? '' : 's'}
          </span>
        </div>

        {historyLoading ? (
          <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-[#94A3B8]">
            <Loader2 className="w-4 h-4 animate-spin text-[#8B5CF6]" />
            <span>Loading export history…</span>
          </div>
        ) : exportHistory.length === 0 ? (
          <div className="rounded-xl bg-slate-50 dark:bg-[#0B1020] border border-slate-200/80 dark:border-white/[0.06] px-4 py-7 text-center text-xs text-slate-500 dark:text-[#94A3B8]">
            No reports exported yet. Choose PDF, Excel, CSV, or Email Report above to generate your
            first financial statement.
          </div>
        ) : (
          <div className="divide-y divide-slate-200/80 dark:divide-white/[0.06] border border-slate-200/80 dark:border-white/[0.06] rounded-xl overflow-hidden">
            {exportHistory.map((item) => (
              <div
                key={item.id}
                className="p-3.5 sm:px-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white dark:bg-[#0B1020]/50 hover:bg-slate-50/70 dark:hover:bg-white/[0.02] transition-colors"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={getFormatBadgeTone(item.format)}>
                      {item.format.toUpperCase()}
                    </Badge>
                    <span className="text-xs font-semibold text-slate-900 dark:text-white capitalize">
                      {item.reportType} · {item.periodLabel}
                    </span>
                    <Badge
                      tone={
                        item.status === 'failed'
                          ? 'rose'
                          : item.status === 'emailed'
                            ? 'violet'
                            : 'green'
                      }
                    >
                      {item.status === 'emailed'
                        ? 'Emailed'
                        : item.status === 'failed'
                          ? 'Failed'
                          : 'Downloaded'}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] truncate">
                    <span className="font-mono">{item.fileName}</span> · {item.transactionCount}{' '}
                    tx · {item.categoryFilterSummary}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between lg:justify-end gap-4 shrink-0">
                  <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums">
                    <span className="text-emerald-600 dark:text-[#22C55E]">
                      In: {formatCompactCurrency(item.totalIncome, currency)}
                    </span>
                    <span className="text-blue-600 dark:text-[#3B82F6]">
                      Out: {formatCompactCurrency(item.totalExpenses, currency)}
                    </span>
                    <span className="text-slate-700 dark:text-[#CBD5E1]">
                      Net: {item.netBalance >= 0 ? '+' : ''}
                      {formatCompactCurrency(item.netBalance, currency)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-slate-400 dark:text-[#64748B] whitespace-nowrap">
                      {formatExportTimestamp(item.createdAt)}
                    </span>
                    <button
                      type="button"
                      disabled={deletingExportId === item.id}
                      onClick={() => handleDeleteExportRecord(item.id)}
                      aria-label={`Remove export history item ${item.fileName}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors disabled:opacity-50"
                    >
                      {deletingExportId === item.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </MotionSection>
    </div>
  );
}
