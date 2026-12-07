import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  clearAllEmailLogsBatch,
  createEmailLogDoc,
  deleteEmailLogDoc,
  dispatchSpendSenseEmail,
  markAllEmailLogsReadBatch,
  sanitizeEmailEventKey,
  setEmailLogReadDoc,
  subscribeToEmailLogs,
} from '../services/emailNotificationService';
import { mapFirestoreUserError } from '../services/firebaseService';
import {
  clearAllNotificationsBatch,
  createNotificationDoc,
  deleteNotificationDoc,
  markAllNotificationsReadBatch,
  sanitizeNotificationEventKey,
  setNotificationReadDoc,
  subscribeToNotifications,
} from '../services/notificationService';
import type {
  AppNotification,
  AppNotificationInput,
  Budget,
  CurrencyCode,
  EmailDispatchResult,
  EmailNotificationLog,
  EmailTemplatePayload,
  SavingsGoal,
  Transaction,
  TransactionType,
} from '../types/finance';
import { evaluateBudgetStatus, getMonthDateBounds } from '../utils/financeAnalytics';
import { formatCurrency, formatMonthLabel, formatPercent } from '../utils/formatters';
import { useAuth } from './useAuth';

interface UseNotificationsParams {
  forceSamplePreview: boolean;
  financeLoading: boolean;
  transactions: Transaction[];
  budgets: Budget[];
  goals: SavingsGoal[];
  currency: CurrencyCode;
}

const GOAL_APPROACHING_DAYS = 14;

function loadSeenKeys(storagePrefix: string, scopeKey: string): Set<string> {
  try {
    const raw = window.sessionStorage.getItem(`${storagePrefix}${scopeKey}`);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((x) => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function saveSeenKeys(storagePrefix: string, scopeKey: string, keys: Set<string>) {
  try {
    window.sessionStorage.setItem(
      `${storagePrefix}${scopeKey}`,
      JSON.stringify(Array.from(keys).slice(-200))
    );
  } catch {
    // Ignore storage quota errors
  }
}

function computeDaysUntilDate(isoDate: string): number | null {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const targetUtc = Date.UTC(parts[0], parts[1] - 1, parts[2]);
  return Math.round((targetUtc - todayUtc) / (1000 * 60 * 60 * 24));
}

export function useNotifications({
  forceSamplePreview,
  financeLoading,
  transactions,
  budgets,
  goals,
  currency,
}: UseNotificationsParams) {
  const { user, profile, authReady, effectivePreferences, gmailConnected } = useAuth();
  const uid = forceSamplePreview ? null : (user?.uid ?? null);
  const canPersistToFirestore = Boolean(uid && user && !user.isAnonymous);
  const scopeKey = uid ?? 'preview';
  const displayName = profile?.displayName || user?.displayName || 'SpendSense Member';

  const {
    notifyBudgetAlerts,
    notifyGoalDeadlines,
    notifyTransactionActivity,
    notifyReportReady: allowReportReadyNotifications,
    budgetAlertThreshold,
    emailNotificationsEnabled,
    emailWelcome,
    emailMonthlySummary,
    emailBudgetWarnings,
    emailBudgetExceeded,
    emailSecurityUpdates,
    emailAccountActivity,
  } = effectivePreferences;

  const [liveNotifications, setLiveNotifications] = useState<AppNotification[]>([]);
  const [previewNotifications, setPreviewNotifications] = useState<AppNotification[]>([]);
  const [notificationsLoaded, setNotificationsLoaded] = useState(false);

  const [liveEmailLogs, setLiveEmailLogs] = useState<EmailNotificationLog[]>([]);
  const [emailLogsLoaded, setEmailLogsLoaded] = useState(false);
  const [emailSendBusy, setEmailSendBusy] = useState(false);

  const [notificationError, setNotificationError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Track already-emitted or user-cleared deterministic keys to prevent duplicate writes/emails
  const seenKeysRef = useRef<Set<string>>(new Set());
  const inFlightKeysRef = useRef<Set<string>>(new Set());
  const emailSeenKeysRef = useRef<Set<string>>(new Set());
  const emailInFlightKeysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    seenKeysRef.current = loadSeenKeys('spendsense_notif_seen_', scopeKey);
    inFlightKeysRef.current = new Set();
    emailSeenKeysRef.current = loadSeenKeys('spendsense_email_seen_', scopeKey);
    emailInFlightKeysRef.current = new Set();
  }, [scopeKey]);

  // Subscribe to in-app notifications
  useEffect(() => {
    if (!authReady) return;

    if (!uid) {
      setLiveNotifications([]);
      setNotificationsLoaded(true);
      setNotificationError(null);
      return;
    }

    setLiveNotifications([]);
    setNotificationsLoaded(false);
    setNotificationError(null);

    const unsubscribe = subscribeToNotifications(
      uid,
      (items) => {
        setLiveNotifications(items);
        setNotificationsLoaded(true);
      },
      (err) => {
        setNotificationError(
          mapFirestoreUserError(err, 'Unable to load notifications right now.')
        );
        setNotificationsLoaded(true);
      },
      50
    );

    return () => unsubscribe();
  }, [authReady, uid]);

  // Subscribe to verified email delivery logs
  useEffect(() => {
    if (!authReady) return;

    if (!uid) {
      setLiveEmailLogs([]);
      setEmailLogsLoaded(true);
      return;
    }

    setLiveEmailLogs([]);
    setEmailLogsLoaded(false);

    const unsubscribe = subscribeToEmailLogs(
      uid,
      (items) => {
        setLiveEmailLogs(items);
        setEmailLogsLoaded(true);
      },
      (err) => {
        setNotificationError(
          mapFirestoreUserError(err, 'Unable to load email notification history.')
        );
        setEmailLogsLoaded(true);
      },
      50
    );

    return () => unsubscribe();
  }, [authReady, uid]);

  const notifications = uid ? liveNotifications : previewNotifications;
  const emailLogs = uid ? liveEmailLogs : [];

  const unreadCount = useMemo(
    () => notifications.filter((item) => !item.read).length,
    [notifications]
  );

  const unreadEmailCount = useMemo(
    () => emailLogs.filter((item) => !item.read).length,
    [emailLogs]
  );

  const pushNotification = useCallback(
    async (input: AppNotificationInput, options?: { deterministic?: boolean }) => {
      const safeKey = sanitizeNotificationEventKey(input.eventKey);

      if (options?.deterministic) {
        if (
          seenKeysRef.current.has(safeKey) ||
          inFlightKeysRef.current.has(safeKey) ||
          notifications.some((n) => n.eventKey === safeKey)
        ) {
          return;
        }
        inFlightKeysRef.current.add(safeKey);
      }

      try {
        if (canPersistToFirestore && uid) {
          await createNotificationDoc(
            uid,
            { ...input, eventKey: safeKey },
            options?.deterministic ? safeKey : undefined
          );
        } else {
          const localItem: AppNotification = {
            id: options?.deterministic
              ? `local_${safeKey}`
              : `local_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            userId: 'preview',
            type: input.type,
            title: input.title,
            message: input.message,
            read: false,
            targetRoute: input.targetRoute,
            eventKey: safeKey,
            createdAt: new Date().toISOString(),
          };
          setPreviewNotifications((prev) => {
            if (options?.deterministic && prev.some((p) => p.eventKey === safeKey)) {
              return prev;
            }
            return [localItem, ...prev].slice(0, 50);
          });
        }

        if (options?.deterministic) {
          seenKeysRef.current.add(safeKey);
          saveSeenKeys('spendsense_notif_seen_', scopeKey, seenKeysRef.current);
        }
      } catch (err) {
        setNotificationError(
          mapFirestoreUserError(err, 'Could not save notification to Firestore.')
        );
      } finally {
        if (options?.deterministic) {
          inFlightKeysRef.current.delete(safeKey);
        }
      }
    },
    [canPersistToFirestore, uid, notifications, scopeKey]
  );

  // Deduplicated background automated email trigger (only runs when Gmail is connected AND user opted in)
  const triggerAutomatedEmail = useCallback(
    async (params: {
      eventType:
        | 'budget_warning'
        | 'budget_exceeded'
        | 'security_update'
        | 'account_activity'
        | 'welcome';
      eventKey: string;
      payload: EmailTemplatePayload;
      fallbackSubject: string;
      deterministic?: boolean;
    }) => {
      if (!canPersistToFirestore || !user || !gmailConnected || !emailNotificationsEnabled) {
        return;
      }

      const safeKey = sanitizeEmailEventKey(params.eventKey);
      if (params.deterministic) {
        if (
          emailSeenKeysRef.current.has(safeKey) ||
          emailInFlightKeysRef.current.has(safeKey) ||
          emailLogs.some((log) => log.eventKey === safeKey && log.status === 'sent')
        ) {
          return;
        }
        emailInFlightKeysRef.current.add(safeKey);
      }

      try {
        const result = await dispatchSpendSenseEmail({
          user,
          eventType: params.eventType,
          eventKey: safeKey,
          payload: {
            displayName,
            currency,
            ...params.payload,
          },
          fallbackSubject: params.fallbackSubject,
          deterministicLog: params.deterministic,
          recordAuthRequiredLog: false,
        });

        if (params.deterministic && result.ok) {
          emailSeenKeysRef.current.add(safeKey);
          saveSeenKeys('spendsense_email_seen_', scopeKey, emailSeenKeysRef.current);
        }
      } finally {
        if (params.deterministic) {
          emailInFlightKeysRef.current.delete(safeKey);
        }
      }
    },
    [
      canPersistToFirestore,
      user,
      gmailConnected,
      emailNotificationsEnabled,
      emailLogs,
      displayName,
      currency,
      scopeKey,
    ]
  );

  // Event-driven evaluator for real Budget 80%/Exceeded & Goal Approaching Target Date conditions
  useEffect(() => {
    if (!authReady || financeLoading || !notificationsLoaded || !emailLogsLoaded) return;

    const pendingAlerts: AppNotificationInput[] = [];
    const pendingBudgetEmails: Array<{
      eventType: 'budget_warning' | 'budget_exceeded';
      eventKey: string;
      fallbackSubject: string;
      payload: EmailTemplatePayload;
    }> = [];

    // 1. Budgets reaching warning threshold (default 80%) or exceeding > 100%
    const warnThreshold = Math.max(50, Math.min(100, budgetAlertThreshold || 80));
    for (const budget of budgets) {
      const bounds = getMonthDateBounds(budget.monthKey);
      const spent = transactions
        .filter(
          (tx) =>
            tx.type === 'expense' &&
            tx.category === budget.category &&
            tx.date >= bounds.startDate &&
            tx.date <= bounds.endDate
        )
        .reduce((sum, tx) => sum + tx.amount, 0);

      const evalRes = evaluateBudgetStatus(spent, budget.monthlyLimit);
      const monthLabel = formatMonthLabel(budget.monthKey);

      if (evalRes.statusKey === 'exceeded') {
        const key = sanitizeNotificationEventKey(
          `budget_over_${budget.category}_${budget.monthKey}`
        );
        if (notifyBudgetAlerts) {
          pendingAlerts.push({
            type: 'budget_exceeded',
            title: `${budget.category} budget exceeded`,
            message: `Spent ${formatCurrency(evalRes.spent, currency)} of ${formatCurrency(
              evalRes.limit,
              currency
            )} in ${monthLabel} (exceeded by ${formatCurrency(evalRes.exceededBy, currency)}).`,
            targetRoute: 'budgets',
            eventKey: key,
          });
        }

        if (emailNotificationsEnabled && emailBudgetExceeded && gmailConnected) {
          pendingBudgetEmails.push({
            eventType: 'budget_exceeded',
            eventKey: `email_${key}`,
            fallbackSubject: `Budget Exceeded: ${budget.category}`,
            payload: {
              category: budget.category,
              spentAmount: evalRes.spent,
              budgetLimit: evalRes.limit,
              percentUsed: Math.round(evalRes.percentUsed),
              thresholdPercent: warnThreshold,
            },
          });
        }
      } else if (evalRes.percentUsed >= warnThreshold) {
        const key = sanitizeNotificationEventKey(
          `budget_${warnThreshold}_${budget.category}_${budget.monthKey}`
        );
        if (notifyBudgetAlerts) {
          pendingAlerts.push({
            type: 'budget_approaching',
            title: `${budget.category} reached ${formatPercent(evalRes.percentUsed, 0)} of budget`,
            message: `${formatCurrency(evalRes.remaining, currency)} remaining of your ${formatCurrency(
              evalRes.limit,
              currency
            )} ${monthLabel} cap.`,
            targetRoute: 'budgets',
            eventKey: key,
          });
        }

        if (emailNotificationsEnabled && emailBudgetWarnings && gmailConnected) {
          pendingBudgetEmails.push({
            eventType: 'budget_warning',
            eventKey: `email_${key}`,
            fallbackSubject: `Budget Warning: ${budget.category} at ${Math.round(evalRes.percentUsed)}%`,
            payload: {
              category: budget.category,
              spentAmount: evalRes.spent,
              budgetLimit: evalRes.limit,
              percentUsed: Math.round(evalRes.percentUsed),
              thresholdPercent: warnThreshold,
            },
          });
        }
      }
    }

    // 2. Active savings goals approaching target date (within 14 days, not yet funded)
    if (notifyGoalDeadlines) {
      for (const goal of goals) {
        if (goal.status !== 'active' || goal.currentAmount >= goal.targetAmount) continue;
        const daysLeft = computeDaysUntilDate(goal.targetDate);
        if (daysLeft === null || daysLeft > GOAL_APPROACHING_DAYS || daysLeft < -7) continue;

        const remaining = Math.max(0, goal.targetAmount - goal.currentAmount);
        const key = sanitizeNotificationEventKey(`goal_due_${goal.id}_${goal.targetDate}`);
        const timingText =
          daysLeft < 0
            ? `target date passed ${Math.abs(daysLeft)} day${Math.abs(daysLeft) === 1 ? '' : 's'} ago`
            : daysLeft === 0
              ? 'target date is today'
              : `target date in ${daysLeft} day${daysLeft === 1 ? '' : 's'}`;

        pendingAlerts.push({
          type: 'goal_deadline',
          title: `${goal.name} target date approaching`,
          message: `${goal.name} ${timingText}, with ${formatCurrency(
            remaining,
            currency
          )} remaining to reach ${formatCurrency(goal.targetAmount, currency)}.`,
          targetRoute: 'goals',
          eventKey: key,
        });
      }
    }

    // Emit any new threshold/deadline in-app notifications
    for (const alert of pendingAlerts) {
      if (
        !seenKeysRef.current.has(alert.eventKey) &&
        !inFlightKeysRef.current.has(alert.eventKey) &&
        !notifications.some((n) => n.eventKey === alert.eventKey)
      ) {
        void pushNotification(alert, { deterministic: true });
      }
    }

    // Emit deduplicated automated budget emails (strictly when user opted in & connected Gmail)
    for (const emailJob of pendingBudgetEmails) {
      const safeEmailKey = sanitizeEmailEventKey(emailJob.eventKey);
      if (
        !emailSeenKeysRef.current.has(safeEmailKey) &&
        !emailInFlightKeysRef.current.has(safeEmailKey) &&
        !emailLogs.some((log) => log.eventKey === safeEmailKey && log.status === 'sent')
      ) {
        void triggerAutomatedEmail({
          eventType: emailJob.eventType,
          eventKey: safeEmailKey,
          payload: emailJob.payload,
          fallbackSubject: emailJob.fallbackSubject,
          deterministic: true,
        });
      }
    }
  }, [
    authReady,
    financeLoading,
    notificationsLoaded,
    emailLogsLoaded,
    notifyBudgetAlerts,
    notifyGoalDeadlines,
    budgetAlertThreshold,
    emailNotificationsEnabled,
    emailBudgetWarnings,
    emailBudgetExceeded,
    gmailConnected,
    budgets,
    transactions,
    goals,
    currency,
    notifications,
    emailLogs,
    pushNotification,
    triggerAutomatedEmail,
  ]);

  // 3. Explicit real transaction event trigger (added, edited, deleted)
  const notifyTransactionEvent = useCallback(
    (
      action: 'added' | 'edited' | 'deleted',
      tx: {
        title: string;
        amount: number;
        type: TransactionType;
        category: string;
        date?: string;
        source?: string;
      }
    ) => {
      if (notifyTransactionActivity) {
        const verbTitle =
          action === 'added'
            ? 'Transaction added'
            : action === 'edited'
              ? 'Transaction updated'
              : 'Transaction deleted';
        const direction = tx.type === 'income' ? 'income' : 'expense';
        void pushNotification({
          type: 'transaction_activity',
          title: `${verbTitle}: ${tx.title}`,
          message: `${formatCurrency(tx.amount, currency)} ${direction} in ${tx.category} was ${action}.`,
          targetRoute: 'transactions',
          eventKey: `tx_${action}_${Date.now()}`,
        });
      }

      if (
        action === 'added' &&
        emailNotificationsEnabled &&
        emailAccountActivity &&
        gmailConnected
      ) {
        void triggerAutomatedEmail({
          eventType: 'account_activity',
          eventKey: `email_tx_add_${Date.now()}`,
          fallbackSubject: `SpendSense AI Activity — ${tx.type === 'income' ? 'Income' : 'Expense'} Recorded`,
          payload: {
            activityKind: tx.type,
            activityTitle: tx.title,
            activityCategory: tx.category,
            activityAmount: tx.amount,
            activityDate: tx.date ?? new Date().toISOString().slice(0, 10),
            activitySource: tx.source ?? 'Manual',
          },
          deterministic: false,
        });
      }
    },
    [
      notifyTransactionActivity,
      currency,
      pushNotification,
      emailNotificationsEnabled,
      emailAccountActivity,
      gmailConnected,
      triggerAutomatedEmail,
    ]
  );

  // 4. Explicit real AI insight or report ready trigger
  const notifyInsightReady = useCallback(
    (periodLabel: string) => {
      if (!allowReportReadyNotifications) return;
      void pushNotification({
        type: 'report_ready',
        title: `AI Insights ready for ${periodLabel}`,
        message: `Your Gemini spending summary, budget observations, and category analysis for ${periodLabel} are ready to view.`,
        targetRoute: 'insights',
        eventKey: `ai_insight_${Date.now()}`,
      });
    },
    [allowReportReadyNotifications, pushNotification]
  );

  const notifyReportReady = useCallback(
    (reportLabel: string, recordCount: number) => {
      if (!allowReportReadyNotifications) return;
      void pushNotification({
        type: 'report_ready',
        title: `Report ready: ${reportLabel}`,
        message: `Exported ${recordCount} recorded transaction${
          recordCount === 1 ? '' : 's'
        } for ${reportLabel} as CSV.`,
        targetRoute: 'reports',
        eventKey: `csv_report_${Date.now()}`,
      });
    },
    [allowReportReadyNotifications, pushNotification]
  );

  // 5. Security & auth event notification (display name update, password reset, verification email)
  const notifySecurityEvent = useCallback(
    async (
      actionLabel: string,
      options?: {
        eventType?: 'security_update' | 'password_reset_notice' | 'account_verification';
        sentViaFirebaseAuth?: boolean;
      }
    ) => {
      const eventType = options?.eventType ?? 'security_update';
      const nowKey = `sec_${eventType}_${Date.now()}`;

      void pushNotification({
        type: 'security_update',
        title: actionLabel,
        message: options?.sentViaFirebaseAuth
          ? `${actionLabel}. Firebase Authentication dispatched the secure action link to your email address.`
          : `${actionLabel} on your SpendSense AI account.`,
        targetRoute: 'settings',
        eventKey: nowKey,
      });

      if (canPersistToFirestore && uid && user?.email && options?.sentViaFirebaseAuth) {
        try {
          await createEmailLogDoc(uid, {
            eventType,
            category: eventType === 'account_verification' ? 'account' : 'security',
            subject:
              eventType === 'account_verification'
                ? 'Firebase Auth — Account verification email sent'
                : 'Firebase Auth — Password reset email sent',
            recipient: user.email,
            status: 'sent',
            eventKey: `fbauth_${nowKey}`,
          });
        } catch {
          // Non-fatal audit log failure
        }
        return;
      }

      if (
        emailNotificationsEnabled &&
        emailSecurityUpdates &&
        gmailConnected &&
        eventType === 'security_update'
      ) {
        await triggerAutomatedEmail({
          eventType: 'security_update',
          eventKey: `email_${nowKey}`,
          fallbackSubject: `SpendSense AI Security Update — ${actionLabel}`,
          payload: {
            securityAction: actionLabel,
            occurredAt: new Date().toUTCString(),
          },
          deterministic: false,
        });
      }
    },
    [
      pushNotification,
      canPersistToFirestore,
      uid,
      user?.email,
      emailNotificationsEnabled,
      emailSecurityUpdates,
      gmailConnected,
      triggerAutomatedEmail,
    ]
  );

  // 6. Explicit user-confirmed email dispatches (Test Email, Monthly Summary, Welcome Email)
  const sendTestEmail = useCallback(async (): Promise<EmailDispatchResult> => {
    if (!canPersistToFirestore || !user) {
      return {
        ok: false,
        status: 'auth_required',
        message: 'Sign in with a SpendSense AI account to send a test email.',
      };
    }
    setEmailSendBusy(true);
    try {
      return await dispatchSpendSenseEmail({
        user,
        eventType: 'test_email',
        eventKey: `test_${Date.now()}`,
        fallbackSubject: 'SpendSense AI — Gmail notification delivery verified',
        payload: {
          displayName,
          currency,
          occurredAt: new Date().toUTCString(),
        },
        deterministicLog: false,
        recordAuthRequiredLog: true,
      });
    } finally {
      setEmailSendBusy(false);
    }
  }, [canPersistToFirestore, user, displayName, currency]);

  const sendMonthlySummaryEmail = useCallback(
    async (summaryPayload: EmailTemplatePayload): Promise<EmailDispatchResult> => {
      if (!canPersistToFirestore || !user) {
        return {
          ok: false,
          status: 'auth_required',
          message: 'Sign in with a SpendSense AI account to send a monthly summary email.',
        };
      }
      setEmailSendBusy(true);
      try {
        const result = await dispatchSpendSenseEmail({
          user,
          eventType: 'monthly_summary',
          eventKey: `summary_${Date.now()}`,
          fallbackSubject: `SpendSense AI Monthly Summary — ${summaryPayload.monthLabel ?? 'Current Period'}`,
          payload: {
            displayName,
            currency,
            ...summaryPayload,
          },
          deterministicLog: false,
          recordAuthRequiredLog: true,
        });

        if (result.ok) {
          void pushNotification({
            type: 'monthly_summary',
            title: `Monthly summary emailed (${summaryPayload.monthLabel ?? 'Current Period'})`,
            message: `Sent your financial overview to ${user.email ?? 'your inbox'} via Gmail.`,
            targetRoute: 'notifications',
            eventKey: `notif_summary_${Date.now()}`,
          });
        }
        return result;
      } finally {
        setEmailSendBusy(false);
      }
    },
    [canPersistToFirestore, user, displayName, currency, pushNotification]
  );

  const sendWelcomeEmail = useCallback(async (): Promise<EmailDispatchResult> => {
    if (!canPersistToFirestore || !user) {
      return {
        ok: false,
        status: 'auth_required',
        message: 'Sign in with a SpendSense AI account to send a welcome email.',
      };
    }
    if (!emailWelcome && emailNotificationsEnabled) {
      // Allow explicit manual trigger even if automated welcome toggle is off
    }
    setEmailSendBusy(true);
    try {
      const result = await dispatchSpendSenseEmail({
        user,
        eventType: 'welcome',
        eventKey: `welcome_manual_${Date.now()}`,
        fallbackSubject: 'Welcome to SpendSense AI — Your financial workspace is ready',
        payload: {
          displayName,
          currency,
        },
        deterministicLog: false,
        recordAuthRequiredLog: true,
      });

      if (result.ok) {
        void pushNotification({
          type: 'welcome',
          title: 'Welcome email sent',
          message: `Delivered your SpendSense AI onboarding email to ${user.email ?? 'your inbox'}.`,
          targetRoute: 'notifications',
          eventKey: `notif_welcome_${Date.now()}`,
        });
      }
      return result;
    } finally {
      setEmailSendBusy(false);
    }
  }, [
    canPersistToFirestore,
    user,
    displayName,
    currency,
    emailWelcome,
    emailNotificationsEnabled,
    pushNotification,
  ]);

  // In-app Notification Read / Unread / Clear mutations
  const markAsRead = useCallback(
    async (notificationId: string, read = true) => {
      const target = notifications.find((n) => n.id === notificationId);
      if (!target || target.read === read) return;

      if (canPersistToFirestore && uid) {
        try {
          await setNotificationReadDoc(uid, notificationId, read);
        } catch (err) {
          setNotificationError(
            mapFirestoreUserError(err, 'Unable to update notification status.')
          );
        }
      } else {
        setPreviewNotifications((prev) =>
          prev.map((item) => (item.id === notificationId ? { ...item, read } : item))
        );
      }
    },
    [canPersistToFirestore, uid, notifications]
  );

  const markAllRead = useCallback(async () => {
    const unreadIds = notifications.filter((n) => !n.read).map((n) => n.id);
    if (unreadIds.length === 0) return;

    setBusy(true);
    try {
      if (canPersistToFirestore && uid) {
        await markAllNotificationsReadBatch(uid, unreadIds);
      } else {
        setPreviewNotifications((prev) => prev.map((item) => ({ ...item, read: true })));
      }
    } catch (err) {
      setNotificationError(
        mapFirestoreUserError(err, 'Unable to mark all notifications as read.')
      );
    } finally {
      setBusy(false);
    }
  }, [canPersistToFirestore, uid, notifications]);

  const clearNotification = useCallback(
    async (notificationId: string) => {
      const target = notifications.find((n) => n.id === notificationId);
      if (target) {
        seenKeysRef.current.add(target.eventKey);
        saveSeenKeys('spendsense_notif_seen_', scopeKey, seenKeysRef.current);
      }

      if (canPersistToFirestore && uid) {
        try {
          await deleteNotificationDoc(uid, notificationId);
        } catch (err) {
          setNotificationError(
            mapFirestoreUserError(err, 'Unable to clear notification.')
          );
        }
      } else {
        setPreviewNotifications((prev) => prev.filter((item) => item.id !== notificationId));
      }
    },
    [canPersistToFirestore, uid, notifications, scopeKey]
  );

  const clearAllNotifications = useCallback(async () => {
    if (notifications.length === 0) return;

    for (const item of notifications) {
      seenKeysRef.current.add(item.eventKey);
    }
    saveSeenKeys('spendsense_notif_seen_', scopeKey, seenKeysRef.current);

    setBusy(true);
    try {
      if (canPersistToFirestore && uid) {
        await clearAllNotificationsBatch(
          uid,
          notifications.map((n) => n.id)
        );
      } else {
        setPreviewNotifications([]);
      }
    } catch (err) {
      setNotificationError(
        mapFirestoreUserError(err, 'Unable to clear notifications right now.')
      );
    } finally {
      setBusy(false);
    }
  }, [canPersistToFirestore, uid, notifications, scopeKey]);

  // Email log Read / Unread / Clear mutations
  const markEmailLogAsRead = useCallback(
    async (logId: string, read = true) => {
      const target = emailLogs.find((item) => item.id === logId);
      if (!target || target.read === read || !canPersistToFirestore || !uid) return;
      try {
        await setEmailLogReadDoc(uid, logId, read);
      } catch (err) {
        setNotificationError(mapFirestoreUserError(err, 'Unable to update email record.'));
      }
    },
    [emailLogs, canPersistToFirestore, uid]
  );

  const markAllEmailLogsRead = useCallback(async () => {
    if (!canPersistToFirestore || !uid) return;
    const unreadIds = emailLogs.filter((item) => !item.read).map((item) => item.id);
    if (unreadIds.length === 0) return;
    setBusy(true);
    try {
      await markAllEmailLogsReadBatch(uid, unreadIds);
    } catch (err) {
      setNotificationError(mapFirestoreUserError(err, 'Unable to mark email history as read.'));
    } finally {
      setBusy(false);
    }
  }, [canPersistToFirestore, uid, emailLogs]);

  const deleteEmailLog = useCallback(
    async (logId: string) => {
      if (!canPersistToFirestore || !uid) return;
      try {
        await deleteEmailLogDoc(uid, logId);
      } catch (err) {
        setNotificationError(mapFirestoreUserError(err, 'Unable to remove email log entry.'));
      }
    },
    [canPersistToFirestore, uid]
  );

  const clearAllEmailLogs = useCallback(async () => {
    if (!canPersistToFirestore || !uid || emailLogs.length === 0) return;
    setBusy(true);
    try {
      await clearAllEmailLogsBatch(
        uid,
        emailLogs.map((item) => item.id)
      );
    } catch (err) {
      setNotificationError(mapFirestoreUserError(err, 'Unable to clear email history.'));
    } finally {
      setBusy(false);
    }
  }, [canPersistToFirestore, uid, emailLogs]);

  return {
    notifications,
    emailLogs,
    unreadCount,
    unreadEmailCount,
    totalUnreadCount: unreadCount + unreadEmailCount,
    busy,
    emailSendBusy,
    notificationError,
    dismissNotificationError: () => setNotificationError(null),
    notifyTransactionEvent,
    notifyInsightReady,
    notifyReportReady,
    notifySecurityEvent,
    sendTestEmail,
    sendMonthlySummaryEmail,
    sendWelcomeEmail,
    markAsRead,
    markAllRead,
    clearNotification,
    clearAllNotifications,
    markEmailLogAsRead,
    markAllEmailLogsRead,
    deleteEmailLog,
    clearAllEmailLogs,
    emailMonthlySummaryEnabled: emailMonthlySummary,
  };
}
