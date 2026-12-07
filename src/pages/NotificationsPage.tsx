import {
  AlertCircle,
  AlertTriangle,
  ArrowLeftRight,
  Bell,
  CalendarClock,
  Check,
  CheckCheck,
  CheckCircle2,
  Eye,
  FileBarChart2,
  KeyRound,
  LogIn,
  Mail,
  MailCheck,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlink,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Modal } from '../components/common/Modal';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardHeader } from '../components/ui/Card';
import { useAuth } from '../hooks/useAuth';
import type {
  AppNotification,
  AppRoute,
  CategorySpendPoint,
  CurrencyCode,
  DataMode,
  EmailDispatchResult,
  EmailEventType,
  EmailNotificationLog,
  EmailTemplatePayload,
  FinancialSummary,
  UserPreferencesPatch,
} from '../types/finance';
import { formatCurrency, formatPercent } from '../utils/formatters';

interface NotificationsPageProps {
  dataMode: DataMode;
  currency: CurrencyCode;
  summary: FinancialSummary;
  categoryBreakdown: CategorySpendPoint[];
  periodTransactionCount: number;
  notifications: AppNotification[];
  emailLogs: EmailNotificationLog[];
  busy: boolean;
  emailSendBusy: boolean;
  onNavigate: (route: AppRoute) => void;
  onSignInClick: () => void;
  onMarkNotificationRead: (notificationId: string, read?: boolean) => void;
  onMarkAllNotificationsRead: () => void;
  onClearNotification: (notificationId: string) => void;
  onClearAllNotifications: () => void;
  onMarkEmailLogRead: (logId: string, read?: boolean) => void;
  onMarkAllEmailLogsRead: () => void;
  onDeleteEmailLog: (logId: string) => void;
  onClearAllEmailLogs: () => void;
  onSendTestEmail: () => Promise<EmailDispatchResult>;
  onSendMonthlySummaryEmail: (payload: EmailTemplatePayload) => Promise<EmailDispatchResult>;
  onSendWelcomeEmail: () => Promise<EmailDispatchResult>;
  onNotifySecurityEvent: (
    actionLabel: string,
    options?: {
      eventType?: 'security_update' | 'password_reset_notice' | 'account_verification';
      sentViaFirebaseAuth?: boolean;
    }
  ) => Promise<void>;
  onFeedback?: (message: string) => void;
}

type HistoryFilter = 'all' | 'unread' | 'emails' | 'budgets' | 'security' | 'activity';

type PendingEmailAction = 'test_email' | 'monthly_summary' | 'welcome' | null;

const PREVIEW_TEMPLATES: {
  id: EmailEventType;
  label: string;
  badge: string;
  tone: 'violet' | 'emerald' | 'amber' | 'rose' | 'slate';
}[] = [
  { id: 'monthly_summary', label: 'Monthly Summary', badge: 'Monthly Summary', tone: 'violet' },
  { id: 'budget_warning', label: 'Budget Warning', badge: 'Budget Warning', tone: 'amber' },
  { id: 'budget_exceeded', label: 'Budget Exceeded', badge: 'Budget Exceeded', tone: 'rose' },
  { id: 'welcome', label: 'Welcome Email', badge: 'Welcome', tone: 'violet' },
  { id: 'account_verification', label: 'Verification', badge: 'Verification', tone: 'emerald' },
  { id: 'password_reset_notice', label: 'Password Reset', badge: 'Security Alert', tone: 'amber' },
  { id: 'security_update', label: 'Security Update', badge: 'Security Update', tone: 'amber' },
  { id: 'account_activity', label: 'Account Activity', badge: 'Account Activity', tone: 'slate' },
];

function GoogleColorIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
      />
    </svg>
  );
}

function ToggleRow({
  id,
  label,
  description,
  checked,
  disabled,
  onChange,
  metaAction,
}: {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
  metaAction?: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3 sm:gap-4 py-3.5 first:pt-0 last:pb-0">
      <div className="space-y-1 min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <label
            htmlFor={id}
            className="text-sm font-medium text-slate-900 dark:text-white cursor-pointer"
          >
            {label}
          </label>
          {metaAction}
        </div>
        <p className="text-xs text-slate-500 dark:text-[#94A3B8] leading-relaxed">
          {description}
        </p>
      </div>
      <div className="py-1 -my-1 shrink-0">
        <button
          id={id}
          type="button"
          role="switch"
          aria-checked={checked}
          disabled={disabled}
          onClick={() => onChange(!checked)}
          className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] disabled:opacity-45 ${
            checked
              ? 'bg-[#8B5CF6] border-transparent'
              : 'bg-slate-200 border-slate-300 dark:bg-[#080D18] dark:border-white/[0.15]'
          }`}
        >
          <span className="sr-only">{label}</span>
          <span
            className={`inline-block h-5 w-5 rounded-full bg-white shadow-xs transform transition-transform duration-150 ${
              checked ? 'translate-x-5.5' : 'translate-x-1'
            }`}
          />
        </button>
      </div>
    </div>
  );
}

function formatRelativeTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

interface UnifiedHistoryItem {
  key: string;
  kind: 'in_app' | 'email';
  id: string;
  title: string;
  subtitle: string;
  read: boolean;
  createdAt: string;
  categoryGroup: 'budgets' | 'security' | 'activity' | 'summary' | 'account';
  status?: EmailNotificationLog['status'];
  gmailMessageId?: string;
  targetRoute?: AppRoute;
  notificationType?: AppNotification['type'];
  eventType?: EmailEventType;
}

export function NotificationsPage({
  dataMode,
  currency,
  summary,
  categoryBreakdown,
  periodTransactionCount,
  notifications,
  emailLogs,
  busy,
  emailSendBusy,
  onNavigate,
  onSignInClick,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onClearNotification,
  onClearAllNotifications,
  onMarkEmailLogRead,
  onMarkAllEmailLogsRead,
  onDeleteEmailLog,
  onClearAllEmailLogs,
  onSendTestEmail,
  onSendMonthlySummaryEmail,
  onSendWelcomeEmail,
  onNotifySecurityEvent,
  onFeedback,
}: NotificationsPageProps) {
  const {
    user,
    profile,
    effectivePreferences,
    needsEmailVerification,
    authBusy,
    gmailConnected,
    gmailTokenExpired,
    gmailBusy,
    gmailError,
    connectGmail,
    disconnectGmail,
    clearGmailError,
    savePreferences,
    resendVerificationEmail,
  } = useAuth();

  const isSignedIn = Boolean(user && !user.isAnonymous);
  const displayName = profile?.displayName || user?.displayName || 'SpendSense Member';

  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('all');
  const [selectedPreview, setSelectedPreview] = useState<EmailEventType>('monthly_summary');
  const [pendingAction, setPendingAction] = useState<PendingEmailAction>(null);
  const [actionBanner, setActionBanner] = useState<{
    tone: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  const applyPref = async (
    key: string,
    patch: UserPreferencesPatch,
    successMessage: string
  ) => {
    setSavingKey(key);
    const result = await savePreferences(patch);
    setSavingKey(null);
    if (result.ok) {
      onFeedback?.(successMessage);
    }
  };

  const handleConnectGmail = async () => {
    setActionBanner(null);
    clearGmailError();
    const res = await connectGmail();
    if (res.ok) {
      setActionBanner({
        tone: 'success',
        text: `Gmail connected for ${user?.email ?? 'your account'} with least-privilege send permission.`,
      });
      onFeedback?.('Gmail delivery connected.');
      void onNotifySecurityEvent('Gmail notification delivery connected');
    } else if (res.error) {
      setActionBanner({ tone: 'error', text: res.error });
    }
  };

  const handleDisconnectGmail = () => {
    disconnectGmail();
    setActionBanner({
      tone: 'info',
      text: 'Gmail session token cleared from memory. Automated email delivery is paused until you reconnect.',
    });
    void onNotifySecurityEvent('Gmail delivery session disconnected');
  };

  const handleResendFirebaseVerification = async () => {
    setActionBanner(null);
    const ok = await resendVerificationEmail();
    if (ok) {
      setActionBanner({
        tone: 'success',
        text: `Firebase Authentication verification email sent to ${user?.email ?? 'your inbox'}.`,
      });
      void onNotifySecurityEvent('Account verification email requested', {
        eventType: 'account_verification',
        sentViaFirebaseAuth: true,
      });
    }
  };

  const monthlySummaryPayload = useMemo<EmailTemplatePayload>(
    () => ({
      displayName,
      currency,
      monthLabel: summary.activeMonthLabel,
      totalIncome: summary.monthlyIncome,
      totalExpenses: summary.monthlyExpenses,
      netBalance: summary.netCashflow,
      savingsRate: Math.round(summary.savingsRatePercent),
      transactionCount: periodTransactionCount,
      topCategories: categoryBreakdown
        .filter((c) => c.spent > 0)
        .slice(0, 4)
        .map((c) => ({
          category: c.category,
          amount: c.spent,
          sharePct: Math.round(c.sharePercent),
        })),
    }),
    [displayName, currency, summary, periodTransactionCount, categoryBreakdown]
  );

  const handleConfirmEmailDispatch = async () => {
    const action = pendingAction;
    if (!action) return;
    setPendingAction(null);
    setActionBanner(null);

    let result: EmailDispatchResult;
    if (action === 'test_email') {
      result = await onSendTestEmail();
    } else if (action === 'monthly_summary') {
      result = await onSendMonthlySummaryEmail(monthlySummaryPayload);
    } else {
      result = await onSendWelcomeEmail();
    }

    if (result.ok) {
      setActionBanner({
        tone: 'success',
        text: result.messageId
          ? `${result.message} (Gmail ID: ${result.messageId.slice(0, 12)})`
          : result.message,
      });
      onFeedback?.(result.message);
    } else {
      setActionBanner({
        tone: 'error',
        text: result.message,
      });
    }
  };

  // Combine in-app notifications + email logs into unified chronological feed
  const unifiedHistory = useMemo<UnifiedHistoryItem[]>(() => {
    const inAppItems: UnifiedHistoryItem[] = notifications.map((item) => {
      const categoryGroup: UnifiedHistoryItem['categoryGroup'] =
        item.type === 'budget_approaching' || item.type === 'budget_exceeded'
          ? 'budgets'
          : item.type === 'security_update'
            ? 'security'
            : item.type === 'monthly_summary'
              ? 'summary'
              : item.type === 'welcome'
                ? 'account'
                : 'activity';

      return {
        key: `inapp_${item.id}`,
        kind: 'in_app',
        id: item.id,
        title: item.title,
        subtitle: item.message,
        read: item.read,
        createdAt: item.createdAt,
        categoryGroup,
        targetRoute: item.targetRoute,
        notificationType: item.type,
      };
    });

    const emailItems: UnifiedHistoryItem[] = emailLogs.map((log) => {
      const categoryGroup: UnifiedHistoryItem['categoryGroup'] =
        log.category === 'budget'
          ? 'budgets'
          : log.category === 'security'
            ? 'security'
            : log.category === 'summary'
              ? 'summary'
              : log.category === 'activity'
                ? 'activity'
                : 'account';

      const subtitle =
        log.status === 'sent'
          ? `Delivered to ${log.recipient}${log.gmailMessageId ? ` · ID ${log.gmailMessageId.slice(0, 10)}` : ''}`
          : log.errorSummary || `Delivery status: ${log.status}`;

      return {
        key: `email_${log.id}`,
        kind: 'email',
        id: log.id,
        title: log.subject,
        subtitle,
        read: log.read,
        createdAt: log.createdAt,
        categoryGroup,
        status: log.status,
        gmailMessageId: log.gmailMessageId,
        eventType: log.eventType,
      };
    });

    return [...inAppItems, ...emailItems].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
  }, [notifications, emailLogs]);

  const filteredHistory = useMemo(() => {
    return unifiedHistory.filter((item) => {
      if (historyFilter === 'all') return true;
      if (historyFilter === 'unread') return !item.read;
      if (historyFilter === 'emails') return item.kind === 'email';
      if (historyFilter === 'budgets') return item.categoryGroup === 'budgets';
      if (historyFilter === 'security') return item.categoryGroup === 'security';
      if (historyFilter === 'activity') return item.categoryGroup === 'activity';
      return true;
    });
  }, [unifiedHistory, historyFilter]);

  const totalUnread = useMemo(
    () => unifiedHistory.filter((item) => !item.read).length,
    [unifiedHistory]
  );

  const sentEmailCount = useMemo(
    () => emailLogs.filter((l) => l.status === 'sent').length,
    [emailLogs]
  );

  // Sample real-data preview content for the interactive email previewer
  const topBudgetExample = categoryBreakdown.find((c) => c.budgetLimit && c.budgetLimit > 0);
  const previewContent = useMemo(() => {
    const threshold = effectivePreferences.budgetAlertThreshold || 80;
    const catName = topBudgetExample?.category ?? 'Dining & Groceries';
    const catSpent = topBudgetExample?.spent ?? summary.monthlyExpenses;
    const catLimit = topBudgetExample?.budgetLimit ?? Math.max(catSpent, 10000);
    const pct = catLimit > 0 ? Math.round((catSpent / catLimit) * 100) : 82;

    switch (selectedPreview) {
      case 'welcome':
        return {
          subject: 'Welcome to SpendSense AI — Your financial workspace is ready',
          headline: 'Welcome to SpendSense AI',
          intro:
            'Your personal SpendSense AI workspace has been initialized with a clean slate so every figure reflects your real financial activity.',
          stats: [
            { label: 'Preferred Currency', value: currency },
            { label: 'Data Isolation', value: 'Private Cloud Firestore' },
            { label: 'Email Alerts', value: 'Configurable Anytime' },
          ],
          cta: 'Open SpendSense Dashboard',
        };
      case 'account_verification':
        return {
          subject: 'SpendSense AI — Account verification confirmation',
          headline: 'Verify Your SpendSense Account',
          intro:
            'A Firebase Authentication verification link has been requested for your account. Open the official Firebase email to complete verification.',
          stats: [
            { label: 'Verification Channel', value: 'Firebase Authentication' },
            { label: 'Status', value: needsEmailVerification ? 'Pending Verification' : 'Verified' },
          ],
          cta: 'Review Account Security',
        };
      case 'password_reset_notice':
        return {
          subject: 'SpendSense AI Security Notice — Password reset requested',
          headline: 'Password Reset Requested',
          intro:
            'A password reset email was triggered for your SpendSense AI account through Firebase Authentication. SpendSense never asks for passwords via email.',
          stats: [
            { label: 'Security Event', value: 'Password Reset Link Sent' },
            { label: 'Account', value: user?.email ?? 'your-account@email.com' },
          ],
          cta: 'Open Security Settings',
        };
      case 'budget_warning':
        return {
          subject: `Budget Warning: ${catName} reached ${Math.max(threshold, pct)}% of monthly limit`,
          headline: `${catName} Budget Approaching Limit`,
          intro: `Your monthly spending in ${catName} crossed your ${threshold}% alert threshold.`,
          stats: [
            { label: 'Category', value: catName },
            { label: 'Spent So Far', value: formatCurrency(catSpent, currency) },
            { label: 'Monthly Cap', value: formatCurrency(catLimit, currency) },
            { label: 'Utilization', value: formatPercent(Math.max(threshold, pct), 0) },
          ],
          cta: 'Review Monthly Budgets',
        };
      case 'budget_exceeded':
        return {
          subject: `Budget Exceeded: ${catName} is over monthly limit`,
          headline: `${catName} Monthly Cap Exceeded`,
          intro: `Your ${catName} spending has exceeded 100% of your monthly budget cap.`,
          stats: [
            { label: 'Category', value: catName },
            { label: 'Total Spent', value: formatCurrency(Math.max(catSpent, catLimit * 1.1), currency) },
            { label: 'Monthly Cap', value: formatCurrency(catLimit, currency) },
          ],
          cta: 'Inspect Category Budget',
        };
      case 'security_update':
        return {
          subject: 'SpendSense AI Security Update — Account settings updated',
          headline: 'Important Account Security Update',
          intro:
            'We are notifying you of a recent security or account preference change made on your SpendSense AI profile.',
          stats: [
            { label: 'Security Event', value: 'Profile or Gmail Access Updated' },
            { label: 'Account', value: user?.email ?? 'your-account@email.com' },
          ],
          cta: 'Open Account Settings',
        };
      case 'account_activity':
        return {
          subject: `SpendSense AI Activity — New Ledger Entry`,
          headline: 'Expense Recorded',
          intro:
            'A new entry was saved to your SpendSense AI ledger. Private notes are omitted from email alerts to protect your financial privacy.',
          stats: [
            { label: 'Category', value: catName },
            { label: 'Source', value: 'Manual / SmartSnap AI' },
            { label: 'Currency', value: currency },
          ],
          cta: 'View Ledger Activity',
        };
      case 'monthly_summary':
      default:
        return {
          subject: `SpendSense AI Monthly Summary — ${summary.activeMonthLabel}`,
          headline: `${summary.activeMonthLabel} Financial Summary`,
          intro: `Here is your verified ${summary.activeMonthLabel} cashflow overview generated directly from your recorded SpendSense AI transactions.`,
          stats: [
            { label: 'Total Income', value: formatCurrency(summary.monthlyIncome, currency) },
            { label: 'Total Expenses', value: formatCurrency(summary.monthlyExpenses, currency) },
            { label: 'Net Cashflow', value: formatCurrency(summary.netCashflow, currency) },
            { label: 'Savings Rate', value: `${Math.round(summary.savingsRatePercent)}%` },
            { label: 'Recorded Entries', value: String(periodTransactionCount) },
          ],
          cta: 'View Full Monthly Report',
        };
    }
  }, [
    selectedPreview,
    effectivePreferences.budgetAlertThreshold,
    topBudgetExample,
    summary,
    currency,
    needsEmailVerification,
    user?.email,
    periodTransactionCount,
  ]);

  const activePreviewMeta =
    PREVIEW_TEMPLATES.find((t) => t.id === selectedPreview) ?? PREVIEW_TEMPLATES[0];

  return (
    <div className="space-y-6 max-w-6xl min-w-0">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Notification Center &amp; Email Delivery
          </h2>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-[#94A3B8]">
            <span>
              {gmailConnected ? 'Gmail API Connected' : 'Gmail Not Connected'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{totalUnread} unread</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {sentEmailCount} verified email{sentEmailCount === 1 ? '' : 's'} logged
            </span>
          </div>
        </div>

        {isSignedIn ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Send className="w-3.5 h-3.5" />}
              disabled={!gmailConnected || emailSendBusy}
              onClick={() => setPendingAction('test_email')}
            >
              Send Test Email
            </Button>
            <Button
              variant="primary"
              size="sm"
              leftIcon={<FileBarChart2 className="w-3.5 h-3.5" />}
              disabled={!gmailConnected || emailSendBusy}
              onClick={() => setPendingAction('monthly_summary')}
            >
              Email Monthly Summary
            </Button>
          </div>
        ) : (
          <Button
            variant="primary"
            size="sm"
            leftIcon={<LogIn className="w-4 h-4" />}
            onClick={onSignInClick}
          >
            Sign In to Enable Email Alerts
          </Button>
        )}
      </div>

      {/* Inline Action Feedback Banner */}
      {(actionBanner || gmailError) && (
        <div
          role="status"
          className={`flex items-start justify-between gap-3 px-4 py-3 rounded-xl border text-xs leading-relaxed ${
            gmailError || actionBanner?.tone === 'error'
              ? 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/25 text-rose-800 dark:text-rose-200'
              : actionBanner?.tone === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/25 text-emerald-800 dark:text-emerald-200'
                : 'bg-violet-50 dark:bg-[#8B5CF6]/10 border-violet-200 dark:border-[#8B5CF6]/25 text-violet-900 dark:text-[#DDD6FE]'
          }`}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            {gmailError || actionBanner?.tone === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            ) : actionBanner?.tone === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <Mail className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <span>{gmailError || actionBanner?.text}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setActionBanner(null);
              clearGmailError();
            }}
            aria-label="Dismiss notice"
            className="p-1 rounded-md opacity-70 hover:opacity-100 transition-opacity shrink-0"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Preview Mode Notice */}
      {!isSignedIn && (
        <Card
          padding="sm"
          className="bg-violet-50/70 dark:bg-[#8B5CF6]/[0.08] border-violet-200 dark:border-[#8B5CF6]/25"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                Preview Mode — Email delivery requires an authenticated account
              </p>
              <p className="text-xs text-slate-600 dark:text-[#CBD5E1] leading-relaxed">
                Sign in with your SpendSense AI account to connect Gmail via OAuth 2.0, customize email delivery preferences, and view verified delivery logs.
              </p>
            </div>
            <Button variant="primary" size="sm" onClick={onSignInClick}>
              Sign In
            </Button>
          </div>
        </Card>
      )}

      {/* 1. Gmail OAuth 2.0 Connection Card */}
      <Card>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-violet-100 dark:bg-[#8B5CF6]/15 border border-violet-200 dark:border-[#8B5CF6]/25 flex items-center justify-center shrink-0">
                <MailCheck
                  className="w-4.5 h-4.5 text-violet-700 dark:text-[#A78BFA]"
                  aria-hidden="true"
                />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    Gmail API Notification Delivery
                  </h3>
                  <Badge
                    tone={
                      gmailConnected ? 'green' : gmailTokenExpired ? 'amber' : 'neutral'
                    }
                  >
                    {gmailConnected
                      ? 'Connected'
                      : gmailTokenExpired
                        ? 'Session Expired'
                        : 'Not Connected'}
                  </Badge>
                </div>
                <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
                  {isSignedIn
                    ? `Recipient locked strictly to your verified account: ${user?.email}`
                    : 'Sign in to authorize secure server-side Gmail delivery.'}
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-[#94A3B8] leading-relaxed max-w-2xl">
              SpendSense AI uses least-privilege Google OAuth 2.0 (
              <code className="font-mono text-[11px] text-slate-800 dark:text-[#CBD5E1]">
                gmail.send
              </code>
              ) to deliver alerts strictly to your own inbox. We never read your Gmail messages, never request your Google password, and keep OAuth session tokens in memory only.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {isSignedIn && gmailConnected ? (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                  disabled={gmailBusy}
                  onClick={() => void handleConnectGmail()}
                >
                  {gmailBusy ? 'Refreshing...' : 'Refresh Session'}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  leftIcon={<Unlink className="w-3.5 h-3.5" />}
                  onClick={handleDisconnectGmail}
                >
                  Disconnect
                </Button>
              </>
            ) : (
              <button
                type="button"
                disabled={!isSignedIn || gmailBusy}
                onClick={() => void handleConnectGmail()}
                className="inline-flex items-center justify-center gap-2.5 min-h-[42px] px-4 py-2 rounded-lg text-sm font-medium bg-white text-[#1F1F1F] border border-[#747775]/45 hover:bg-slate-50 active:bg-slate-100 shadow-xs transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <GoogleColorIcon />
                <span>
                  {gmailBusy
                    ? 'Connecting Gmail...'
                    : gmailTokenExpired
                      ? 'Reconnect Gmail'
                      : 'Connect Gmail'}
                </span>
              </button>
            )}
          </div>
        </div>
      </Card>

      {/* 2. Preferences + Interactive Email Template Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Granular Email Notification Controls */}
        <Card className="xl:col-span-7">
          <CardHeader
            title="Email Notification Channels"
            description="Control which automated SpendSense alerts are emailed to your inbox."
            action={
              <Badge tone={effectivePreferences.emailNotificationsEnabled ? 'violet' : 'neutral'}>
                {effectivePreferences.emailNotificationsEnabled ? 'Active' : 'Paused'}
              </Badge>
            }
          />

          <div className="mt-5 space-y-5">
            {/* Master Opt-In Switch */}
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B101D] border border-slate-200/80 dark:border-white/[0.07]">
              <ToggleRow
                id="email-master-toggle"
                label="Enable automated email notifications"
                description={
                  gmailConnected
                    ? 'Master opt-in switch for automatic budget alerts, security notices, and activity emails via Gmail.'
                    : 'Turn on to save your opt-in preference. Connect Gmail above to deliver automated emails.'
                }
                checked={effectivePreferences.emailNotificationsEnabled}
                disabled={savingKey === 'emailNotificationsEnabled'}
                onChange={(next) =>
                  void applyPref(
                    'emailNotificationsEnabled',
                    { emailNotificationsEnabled: next },
                    `Automated email notifications ${next ? 'enabled' : 'paused'}.`
                  )
                }
              />
            </div>

            {/* Category Switches */}
            <div className="divide-y divide-slate-200 dark:divide-white/[0.07]">
              <ToggleRow
                id="email-pref-budget-warn"
                label="Budget limit warnings"
                description={`Email when category spending reaches your ${effectivePreferences.budgetAlertThreshold}% monthly warning threshold.`}
                checked={effectivePreferences.emailBudgetWarnings}
                disabled={
                  !effectivePreferences.emailNotificationsEnabled ||
                  savingKey === 'emailBudgetWarnings'
                }
                onChange={(next) =>
                  void applyPref(
                    'emailBudgetWarnings',
                    { emailBudgetWarnings: next },
                    `Budget warning emails ${next ? 'enabled' : 'disabled'}.`
                  )
                }
              />

              <ToggleRow
                id="email-pref-budget-exceeded"
                label="Budget exceeded alerts"
                description="Email immediately when monthly spending crosses 100% of a category cap (deduplicated per category and month)."
                checked={effectivePreferences.emailBudgetExceeded}
                disabled={
                  !effectivePreferences.emailNotificationsEnabled ||
                  savingKey === 'emailBudgetExceeded'
                }
                onChange={(next) =>
                  void applyPref(
                    'emailBudgetExceeded',
                    { emailBudgetExceeded: next },
                    `Budget exceeded emails ${next ? 'enabled' : 'disabled'}.`
                  )
                }
              />

              <ToggleRow
                id="email-pref-monthly-summary"
                label="Monthly financial summary"
                description="Structured digest with your actual monthly income, expenses, savings rate, and top spending categories."
                checked={effectivePreferences.emailMonthlySummary}
                disabled={
                  !effectivePreferences.emailNotificationsEnabled ||
                  savingKey === 'emailMonthlySummary'
                }
                onChange={(next) =>
                  void applyPref(
                    'emailMonthlySummary',
                    { emailMonthlySummary: next },
                    `Monthly summary emails ${next ? 'enabled' : 'disabled'}.`
                  )
                }
                metaAction={
                  isSignedIn ? (
                    <button
                      type="button"
                      disabled={!gmailConnected || emailSendBusy}
                      onClick={() => setPendingAction('monthly_summary')}
                      className="text-[11px] font-medium text-violet-700 dark:text-[#A78BFA] hover:underline disabled:opacity-40 cursor-pointer"
                    >
                      Send now
                    </button>
                  ) : null
                }
              />

              <ToggleRow
                id="email-pref-security"
                label="Important account security updates"
                description="Email confirmations for profile changes, password reset requests, and Gmail permission updates."
                checked={effectivePreferences.emailSecurityUpdates}
                disabled={
                  !effectivePreferences.emailNotificationsEnabled ||
                  savingKey === 'emailSecurityUpdates'
                }
                onChange={(next) =>
                  void applyPref(
                    'emailSecurityUpdates',
                    { emailSecurityUpdates: next },
                    `Security update emails ${next ? 'enabled' : 'disabled'}.`
                  )
                }
              />

              <ToggleRow
                id="email-pref-activity"
                label="New account activity notifications"
                description="Email a compact confirmation whenever a new income or expense entry is recorded (private notes omitted)."
                checked={effectivePreferences.emailAccountActivity}
                disabled={
                  !effectivePreferences.emailNotificationsEnabled ||
                  savingKey === 'emailAccountActivity'
                }
                onChange={(next) =>
                  void applyPref(
                    'emailAccountActivity',
                    { emailAccountActivity: next },
                    `Account activity emails ${next ? 'enabled' : 'disabled'}.`
                  )
                }
              />

              <ToggleRow
                id="email-pref-welcome"
                label="Welcome & onboarding email"
                description="Send a SpendSense AI onboarding summary with your currency and privacy setup."
                checked={effectivePreferences.emailWelcome}
                disabled={
                  !effectivePreferences.emailNotificationsEnabled ||
                  savingKey === 'emailWelcome'
                }
                onChange={(next) =>
                  void applyPref(
                    'emailWelcome',
                    { emailWelcome: next },
                    `Welcome email preference ${next ? 'enabled' : 'disabled'}.`
                  )
                }
                metaAction={
                  isSignedIn ? (
                    <button
                      type="button"
                      disabled={!gmailConnected || emailSendBusy}
                      onClick={() => setPendingAction('welcome')}
                      className="text-[11px] font-medium text-violet-700 dark:text-[#A78BFA] hover:underline disabled:opacity-40 cursor-pointer"
                    >
                      Send welcome email
                    </button>
                  ) : null
                }
              />
            </div>

            {/* Native Firebase Auth Security Emails (Verification + Password Reset) */}
            <div className="pt-3 border-t border-slate-200 dark:border-white/[0.07] space-y-2.5">
              <div className="flex items-center gap-2">
                <ShieldCheck
                  className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                  aria-hidden="true"
                />
                <h4 className="text-xs font-semibold uppercase tracking-[0.06em] text-slate-600 dark:text-[#94A3B8]">
                  Firebase Auth Security Emails (Always Protected)
                </h4>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0B101D] border border-slate-200/80 dark:border-white/[0.07] space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-900 dark:text-white">
                      Account Verification
                    </span>
                    <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                      {!isSignedIn
                        ? 'Sign in required'
                        : needsEmailVerification
                          ? 'Pending'
                          : 'Verified'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] leading-relaxed">
                    Signed verification links are dispatched directly by Firebase Authentication.
                  </p>
                  {isSignedIn && needsEmailVerification && (
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={() => void handleResendFirebaseVerification()}
                      className="text-[11px] font-medium text-violet-700 dark:text-[#A78BFA] hover:underline disabled:opacity-50"
                    >
                      Resend verification email
                    </button>
                  )}
                </div>

                <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0B101D] border border-slate-200/80 dark:border-white/[0.07] space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-900 dark:text-white">
                      Password Reset
                    </span>
                    <KeyRound
                      className="w-3.5 h-3.5 text-slate-400 dark:text-[#64748B]"
                      aria-hidden="true"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] leading-relaxed">
                    Cryptographic reset emails are issued securely via Firebase Auth from Settings or Login.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('settings')}
                    className="text-[11px] font-medium text-violet-700 dark:text-[#A78BFA] hover:underline"
                  >
                    Manage password in Settings
                  </button>
                </div>
              </div>
            </div>
          </div>
        </Card>

        {/* Right: Premium Responsive Email Template Preview */}
        <Card className="xl:col-span-5">
          <CardHeader
            title="Email Template Preview"
            description="Inspect how SpendSense AI formats responsive HTML notifications."
            action={
              <Eye className="w-4 h-4 text-slate-400 dark:text-[#64748B]" aria-hidden="true" />
            }
          />

          <div className="mt-4 space-y-4">
            {/* Template Selector */}
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Email templates">
              {PREVIEW_TEMPLATES.map((tpl) => {
                const active = selectedPreview === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedPreview(tpl.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-violet-600 text-white dark:bg-[#8B5CF6] dark:text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80 dark:bg-white/[0.05] dark:text-[#94A3B8] dark:hover:text-white'
                    }`}
                  >
                    {tpl.label}
                  </button>
                );
              })}
            </div>

            {/* Subject Metadata Bar */}
            <div className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#080D18] border border-slate-200 dark:border-white/[0.07] space-y-0.5 text-[11px]">
              <p className="text-slate-500 dark:text-[#64748B]">
                To:{' '}
                <span className="font-mono text-slate-800 dark:text-[#CBD5E1]">
                  {user?.email || 'your-account@gmail.com'}
                </span>
              </p>
              <p className="text-slate-500 dark:text-[#64748B] truncate">
                Subject:{' '}
                <span className="font-medium text-slate-900 dark:text-white">
                  {previewContent.subject}
                </span>
              </p>
            </div>

            {/* Authentic Visual Email Card Preview (Pure React JSX, Zero dangerouslySetInnerHTML) */}
            <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-white/[0.1] bg-[#0B101D] text-white">
              <div className="px-4 py-3 bg-[#0D1322] border-b border-white/[0.07] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-md bg-[#7C3AED] text-white text-xs font-bold flex items-center justify-center">
                    S
                  </span>
                  <span className="text-xs font-semibold tracking-tight text-white">
                    SpendSense <span className="text-[#A78BFA]">AI</span>
                  </span>
                </div>
                <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[#A78BFA]">
                  {activePreviewMeta.badge}
                </span>
              </div>

              <div className="p-4 space-y-3">
                <div className="space-y-1">
                  <h4 className="text-sm font-semibold text-white tracking-tight">
                    {previewContent.headline}
                  </h4>
                  <p className="text-xs text-[#CBD5E1]">Hi {displayName},</p>
                  <p className="text-xs text-[#94A3B8] leading-relaxed">
                    {previewContent.intro}
                  </p>
                </div>

                <div className="rounded-lg bg-[#0D1322] border border-white/[0.07] divide-y divide-white/[0.06] px-3">
                  {previewContent.stats.map((row) => (
                    <div
                      key={row.label}
                      className="py-2 flex items-center justify-between gap-3 text-xs"
                    >
                      <span className="text-[#94A3B8]">{row.label}</span>
                      <span className="font-mono tabular-nums font-semibold text-white text-right">
                        {row.value}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="pt-1">
                  <span className="inline-flex items-center px-3 py-1.5 rounded-lg bg-[#7C3AED] text-white text-[11px] font-semibold">
                    {previewContent.cta}
                  </span>
                </div>
              </div>

              <div className="px-4 py-2.5 bg-[#080C17] border-t border-white/[0.06] text-[10px] text-[#64748B] leading-relaxed">
                Responsive HTML + plain-text fallback · Private transaction notes and credentials are never included.
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* 3. Unified Notification & Email Delivery History */}
      <Card>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-white/[0.07]">
          <div className="space-y-0.5">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Notification &amp; Email History
            </h3>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
              Real-time log of in-app alerts, verified Gmail deliveries, and Firebase Auth security emails.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              leftIcon={<CheckCheck className="w-3.5 h-3.5" />}
              disabled={busy || totalUnread === 0}
              onClick={() => {
                onMarkAllNotificationsRead();
                onMarkAllEmailLogsRead();
              }}
            >
              Mark all read
            </Button>
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<Trash2 className="w-3.5 h-3.5" />}
              disabled={busy || unifiedHistory.length === 0}
              onClick={() => {
                onClearAllNotifications();
                onClearAllEmailLogs();
              }}
            >
              Clear history
            </Button>
          </div>
        </div>

        {/* Category Filters */}
        <div className="mt-4 flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: `All (${unifiedHistory.length})` },
              { id: 'unread', label: `Unread (${totalUnread})` },
              { id: 'emails', label: `Email Deliveries (${emailLogs.length})` },
              { id: 'budgets', label: 'Budgets' },
              { id: 'security', label: 'Security' },
              { id: 'activity', label: 'Activity' },
            ] as { id: HistoryFilter; label: string }[]
          ).map((tab) => {
            const active = historyFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setHistoryFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-[#1A2236] dark:text-white dark:ring-1 dark:ring-white/[0.1]'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-[#8A99B3] dark:hover:text-white dark:hover:bg-white/[0.04]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* History Feed */}
        {filteredHistory.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-white/[0.05] mx-auto flex items-center justify-center">
              <Bell className="w-5 h-5 text-slate-400 dark:text-[#64748B]" aria-hidden="true" />
            </div>
            <p className="text-sm font-medium text-slate-900 dark:text-white">
              {historyFilter === 'unread'
                ? 'All caught up'
                : historyFilter === 'emails'
                  ? 'No email deliveries recorded yet'
                  : 'No notifications yet'}
            </p>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8] max-w-md mx-auto leading-relaxed">
              {historyFilter === 'emails'
                ? 'Connect Gmail above and send a test email or enable automated budget & security alerts to see verified delivery logs here.'
                : 'Real account alerts for budget thresholds, savings goals, security updates, and Gmail deliveries will appear here automatically.'}
            </p>
          </div>
        ) : (
          <ul className="mt-4 divide-y divide-slate-200 dark:divide-white/[0.06]">
            {filteredHistory.map((item) => {
              const isUnread = !item.read;
              const Icon =
                item.kind === 'email'
                  ? Mail
                  : item.notificationType === 'budget_exceeded'
                    ? AlertCircle
                    : item.notificationType === 'budget_approaching'
                      ? AlertTriangle
                      : item.notificationType === 'goal_deadline'
                        ? CalendarClock
                        : item.notificationType === 'security_update'
                          ? ShieldCheck
                          : item.notificationType === 'transaction_activity'
                            ? ArrowLeftRight
                            : Sparkles;

              const iconTone =
                item.kind === 'email'
                  ? item.status === 'sent'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : item.status === 'auth_required'
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-rose-600 dark:text-rose-400'
                  : item.notificationType === 'budget_exceeded'
                    ? 'text-rose-600 dark:text-rose-400'
                    : item.notificationType === 'budget_approaching'
                      ? 'text-amber-600 dark:text-amber-400'
                      : item.notificationType === 'security_update'
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-violet-600 dark:text-[#A78BFA]';

              return (
                <li
                  key={item.key}
                  className={`py-3.5 px-2 -mx-2 rounded-lg flex items-start justify-between gap-3 transition-colors ${
                    isUnread
                      ? 'bg-violet-50/50 dark:bg-[#8B5CF6]/[0.06]'
                      : 'hover:bg-slate-50/80 dark:hover:bg-white/[0.02]'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className="mt-0.5 shrink-0">
                      <Icon className={`w-4 h-4 ${iconTone}`} aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <p
                          className={`text-sm leading-snug ${
                            isUnread
                              ? 'font-semibold text-slate-900 dark:text-white'
                              : 'font-medium text-slate-700 dark:text-[#CBD5E1]'
                          }`}
                        >
                          {item.title}
                        </p>
                        {item.kind === 'email' && item.status && (
                          <Badge
                            tone={
                              item.status === 'sent'
                                ? 'green'
                                : item.status === 'auth_required'
                                  ? 'amber'
                                  : 'rose'
                            }
                          >
                            {item.status === 'sent'
                              ? 'Sent'
                              : item.status === 'auth_required'
                                ? 'Reconnect Gmail'
                                : 'Failed'}
                          </Badge>
                        )}
                      </div>

                      <p className="text-xs text-slate-600 dark:text-[#94A3B8] leading-relaxed">
                        {item.subtitle}
                      </p>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400 dark:text-[#64748B]">
                        <span>
                          {item.kind === 'email' ? 'Email Delivery' : 'In-App Notification'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {formatRelativeTimestamp(item.createdAt)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            isUnread
                              ? 'text-violet-700 dark:text-[#A78BFA] font-medium'
                              : undefined
                          }
                        >
                          {isUnread ? 'Unread' : 'Read'}
                        </span>
                        {item.targetRoute && item.kind === 'in_app' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <button
                              type="button"
                              onClick={() => {
                                if (isUnread) onMarkNotificationRead(item.id, true);
                                onNavigate(item.targetRoute!);
                              }}
                              className="text-violet-700 dark:text-[#A78BFA] hover:underline font-medium"
                            >
                              Open view
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Per-Row Controls */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        item.kind === 'email'
                          ? onMarkEmailLogRead(item.id, isUnread)
                          : onMarkNotificationRead(item.id, isUnread)
                      }
                      title={isUnread ? 'Mark as read' : 'Mark as unread'}
                      aria-label={isUnread ? 'Mark as read' : 'Mark as unread'}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md text-slate-500 dark:text-[#8A99B3] hover:text-violet-700 dark:hover:text-[#A78BFA] hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
                    >
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        item.kind === 'email'
                          ? onDeleteEmailLog(item.id)
                          : onClearNotification(item.id)
                      }
                      title="Delete entry"
                      aria-label="Delete notification entry"
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md text-slate-400 dark:text-[#64748B] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {/* Mandatory Explicit Confirmation Modal Before Sending Email via Gmail API */}
      <Modal
        open={pendingAction !== null}
        title={
          pendingAction === 'test_email'
            ? 'Confirm Test Email Delivery'
            : pendingAction === 'monthly_summary'
              ? 'Send Monthly Financial Summary?'
              : 'Send SpendSense Welcome Email?'
        }
        subtitle="SpendSense AI will send this email via your connected Gmail account."
        onClose={() => {
          if (!emailSendBusy) setPendingAction(null);
        }}
      >
        <div className="space-y-4">
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B101D] border border-slate-200 dark:border-white/[0.08] space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-[#94A3B8]">Recipient</span>
              <span className="font-mono text-slate-900 dark:text-white break-all">
                {user?.email}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-[#94A3B8]">Delivery Channel</span>
              <span className="font-medium text-slate-900 dark:text-white">
                Gmail API (OAuth 2.0)
              </span>
            </div>
            {pendingAction === 'monthly_summary' && (
              <>
                <div className="pt-2 border-t border-slate-200 dark:border-white/[0.07] flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-[#94A3B8]">Period</span>
                  <span className="font-medium text-slate-900 dark:text-white">
                    {summary.activeMonthLabel}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-[#94A3B8]">Income / Expenses</span>
                  <span className="font-mono tabular-nums text-slate-900 dark:text-white">
                    {formatCurrency(summary.monthlyIncome, currency)} /{' '}
                    {formatCurrency(summary.monthlyExpenses, currency)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-[#94A3B8]">Recorded Entries</span>
                  <span className="font-mono tabular-nums text-slate-900 dark:text-white">
                    {periodTransactionCount}
                  </span>
                </div>
              </>
            )}
          </div>

          <p className="text-xs text-slate-500 dark:text-[#94A3B8] leading-relaxed">
            Private transaction notes and credentials are never included in emails. Confirm below to dispatch this message immediately.
          </p>

          <div className="flex flex-wrap justify-end gap-2.5 pt-1">
            <Button
              variant="outline"
              disabled={emailSendBusy}
              onClick={() => setPendingAction(null)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              leftIcon={<Send className="w-3.5 h-3.5" />}
              disabled={emailSendBusy}
              onClick={() => void handleConfirmEmailDispatch()}
            >
              {emailSendBusy ? 'Sending via Gmail...' : 'Confirm & Send Email'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
