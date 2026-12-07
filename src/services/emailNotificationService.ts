import type { User } from 'firebase/auth';
import { doc, serverTimestamp, writeBatch, type Unsubscribe } from 'firebase/firestore';
import type {
  EmailCategory,
  EmailDeliveryStatus,
  EmailDispatchResult,
  EmailEventType,
  EmailNotificationLog,
  EmailNotificationLogInput,
  EmailTemplatePayload,
} from '../types/finance';
import { OperationType, handleFirestoreError } from '../utils/firestoreErrors';
import {
  FIRESTORE_PATHS,
  createFirestoreDoc,
  db,
  deleteFirestoreDoc,
  extractIsoTimestamp,
  generateSafeDocId,
  subscribeOwnerCollection,
  updateFirestoreDoc,
} from './firebaseService';
import { getCachedGmailAccessToken, markGmailTokenExpired } from './gmailAuthService';

const VALID_EVENT_TYPES: EmailEventType[] = [
  'welcome',
  'account_verification',
  'password_reset_notice',
  'monthly_summary',
  'budget_warning',
  'budget_exceeded',
  'security_update',
  'account_activity',
  'financial_report',
  'test_email',
];

const VALID_CATEGORIES: EmailCategory[] = [
  'account',
  'security',
  'budget',
  'summary',
  'activity',
];

const VALID_STATUSES: EmailDeliveryStatus[] = ['sent', 'failed', 'skipped', 'auth_required'];

export function getEmailCategoryForEvent(eventType: EmailEventType): EmailCategory {
  switch (eventType) {
    case 'welcome':
    case 'account_verification':
    case 'test_email':
      return 'account';
    case 'password_reset_notice':
    case 'security_update':
      return 'security';
    case 'budget_warning':
    case 'budget_exceeded':
      return 'budget';
    case 'monthly_summary':
    case 'financial_report':
      return 'summary';
    case 'account_activity':
      return 'activity';
  }
}

export function sanitizeEmailEventKey(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_:\-]/g, '_').slice(0, 96);
  return cleaned || `email_${Date.now()}`;
}

export function toDeterministicEmailLogId(eventKey: string): string {
  const safe = eventKey.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 108);
  return `emaillog_${safe}`;
}

export function subscribeToEmailLogs(
  userId: string,
  onData: (items: EmailNotificationLog[]) => void,
  onError: (err: Error) => void,
  maxCount = 50
): Unsubscribe {
  return subscribeOwnerCollection<EmailNotificationLog>(
    FIRESTORE_PATHS.emailLogs(userId),
    userId,
    maxCount,
    (id, data) => ({
      id,
      userId: String(data.userId),
      eventType: (VALID_EVENT_TYPES.includes(data.eventType as EmailEventType)
        ? data.eventType
        : 'security_update') as EmailEventType,
      category: (VALID_CATEGORIES.includes(data.category as EmailCategory)
        ? data.category
        : 'account') as EmailCategory,
      subject: String(data.subject ?? 'SpendSense AI Notification'),
      recipient: String(data.recipient ?? ''),
      status: (VALID_STATUSES.includes(data.status as EmailDeliveryStatus)
        ? data.status
        : 'failed') as EmailDeliveryStatus,
      read: Boolean(data.read),
      eventKey: String(data.eventKey ?? id),
      gmailMessageId:
        typeof data.gmailMessageId === 'string' && data.gmailMessageId.trim().length > 0
          ? data.gmailMessageId
          : undefined,
      errorSummary:
        typeof data.errorSummary === 'string' && data.errorSummary.trim().length > 0
          ? data.errorSummary
          : undefined,
      createdAt: extractIsoTimestamp(data.createdAt) ?? new Date().toISOString(),
    }),
    onData,
    onError,
    (a, b) => b.createdAt.localeCompare(a.createdAt)
  );
}

export async function createEmailLogDoc(
  userId: string,
  input: EmailNotificationLogInput,
  deterministicId?: string
): Promise<string> {
  const safeEventKey = sanitizeEmailEventKey(input.eventKey);
  const docId = deterministicId
    ? toDeterministicEmailLogId(deterministicId)
    : generateSafeDocId('emaillog');

  const safeSubject =
    input.subject.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 160) || 'SpendSense AI Notification';
  const safeRecipient =
    input.recipient.replace(/[\r\n\t]+/g, '').trim().slice(0, 160) || 'member@spendsense.local';
  const safeEventType: EmailEventType = VALID_EVENT_TYPES.includes(input.eventType)
    ? input.eventType
    : 'security_update';
  const safeCategory: EmailCategory = VALID_CATEGORIES.includes(input.category)
    ? input.category
    : getEmailCategoryForEvent(safeEventType);
  const safeStatus: EmailDeliveryStatus = VALID_STATUSES.includes(input.status)
    ? input.status
    : 'failed';

  const payload: Record<string, unknown> = {
    userId,
    eventType: safeEventType,
    category: safeCategory,
    subject: safeSubject,
    recipient: safeRecipient,
    status: safeStatus,
    read: false,
    eventKey: safeEventKey,
  };

  const trimmedMessageId = input.gmailMessageId?.trim().slice(0, 128);
  if (trimmedMessageId) {
    payload.gmailMessageId = trimmedMessageId;
  }

  const trimmedError = input.errorSummary?.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 240);
  if (trimmedError) {
    payload.errorSummary = trimmedError;
  }

  await createFirestoreDoc(FIRESTORE_PATHS.emailLogDoc(userId, docId), payload);
  return docId;
}

export async function setEmailLogReadDoc(
  userId: string,
  logId: string,
  read: boolean
): Promise<void> {
  await updateFirestoreDoc(FIRESTORE_PATHS.emailLogDoc(userId, logId), {
    read,
  });
}

export async function markAllEmailLogsReadBatch(
  userId: string,
  unreadIds: string[]
): Promise<void> {
  if (unreadIds.length === 0) return;
  const path = FIRESTORE_PATHS.emailLogs(userId);
  const batch = writeBatch(db);
  for (const id of unreadIds.slice(0, 200)) {
    batch.update(doc(db, FIRESTORE_PATHS.emailLogDoc(userId, id)), {
      read: true,
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteEmailLogDoc(userId: string, logId: string): Promise<void> {
  await deleteFirestoreDoc(FIRESTORE_PATHS.emailLogDoc(userId, logId));
}

export async function clearAllEmailLogsBatch(
  userId: string,
  logIds: string[]
): Promise<void> {
  if (logIds.length === 0) return;
  const path = FIRESTORE_PATHS.emailLogs(userId);
  const batch = writeBatch(db);
  for (const id of logIds.slice(0, 200)) {
    batch.delete(doc(db, FIRESTORE_PATHS.emailLogDoc(userId, id)));
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface DispatchSpendSenseEmailParams {
  user: User;
  eventType: EmailEventType;
  eventKey: string;
  payload: EmailTemplatePayload;
  fallbackSubject: string;
  deterministicLog?: boolean;
  recordAuthRequiredLog?: boolean;
}

/**
 * Calls server-side `/api/email/send` using the user's verified Firebase ID token
 * and in-memory Gmail OAuth access token, then logs the verified delivery outcome to Firestore.
 */
export async function dispatchSpendSenseEmail(
  params: DispatchSpendSenseEmailParams
): Promise<EmailDispatchResult> {
  const { user, eventType, payload, fallbackSubject } = params;
  const safeKey = sanitizeEmailEventKey(params.eventKey);
  const recipient = user.email?.trim().toLowerCase() ?? '';
  const category = getEmailCategoryForEvent(eventType);

  if (!recipient) {
    return {
      ok: false,
      status: 'failed',
      code: 'MISSING_RECIPIENT',
      message: 'Your account does not have an email address configured.',
    };
  }

  const gmailAccessToken = getCachedGmailAccessToken(user.uid);
  if (!gmailAccessToken) {
    const msg = 'Connect Gmail in Notification Center to send email notifications.';
    if (params.recordAuthRequiredLog) {
      try {
        await createEmailLogDoc(
          user.uid,
          {
            eventType,
            category,
            subject: fallbackSubject,
            recipient,
            status: 'auth_required',
            eventKey: safeKey,
            errorSummary: msg,
          },
          params.deterministicLog ? safeKey : undefined
        );
      } catch {
        // Ignore secondary log write failure
      }
    }
    return {
      ok: false,
      status: 'auth_required',
      code: 'GMAIL_TOKEN_MISSING',
      message: msg,
    };
  }

  let firebaseIdToken: string;
  try {
    firebaseIdToken = await user.getIdToken();
  } catch {
    return {
      ok: false,
      status: 'failed',
      code: 'UNAUTHENTICATED',
      message: 'Unable to verify your SpendSense session. Please sign in again.',
    };
  }

  try {
    const response = await fetch('/api/email/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${firebaseIdToken}`,
        'X-Gmail-Access-Token': gmailAccessToken,
      },
      body: JSON.stringify({
        eventType,
        recipient,
        eventKey: safeKey,
        payload: {
          ...payload,
          appUrl: payload.appUrl ?? window.location.origin,
        },
      }),
    });

    const data = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      subject?: string;
      messageId?: string;
      duplicateSuppressed?: boolean;
      error?: string;
      code?: string;
    };

    if (response.ok && data.ok) {
      const finalSubject = data.subject || fallbackSubject;
      try {
        await createEmailLogDoc(
          user.uid,
          {
            eventType,
            category,
            subject: finalSubject,
            recipient,
            status: 'sent',
            eventKey: safeKey,
            gmailMessageId: data.messageId,
          },
          params.deterministicLog ? safeKey : undefined
        );
      } catch {
        // Delivery succeeded even if audit log write failed
      }

      return {
        ok: true,
        status: 'sent',
        subject: finalSubject,
        messageId: data.messageId,
        duplicateSuppressed: Boolean(data.duplicateSuppressed),
        message: data.duplicateSuppressed
          ? 'This notification email was already sent recently (duplicate prevented).'
          : `Email sent to ${recipient}.`,
      };
    }

    const code = data.code || 'DELIVERY_FAILED';
    const errorMsg =
      data.error || 'Email delivery could not be completed. Please try again shortly.';

    if (code === 'GMAIL_TOKEN_EXPIRED' || code === 'GMAIL_SCOPE_MISSING') {
      markGmailTokenExpired(user.uid);
    }

    const status: EmailDeliveryStatus =
      code === 'GMAIL_TOKEN_EXPIRED' ||
      code === 'GMAIL_TOKEN_MISSING' ||
      code === 'GMAIL_SCOPE_MISSING'
        ? 'auth_required'
        : 'failed';

    try {
      await createEmailLogDoc(
        user.uid,
        {
          eventType,
          category,
          subject: fallbackSubject,
          recipient,
          status,
          eventKey: safeKey,
          errorSummary: errorMsg,
        },
        params.deterministicLog ? safeKey : undefined
      );
    } catch {
      // Ignore secondary log write failure
    }

    return {
      ok: false,
      status,
      code,
      message: errorMsg,
    };
  } catch {
    const networkMsg =
      'Network error while reaching the SpendSense email server. Check your connection and retry.';
    try {
      await createEmailLogDoc(
        user.uid,
        {
          eventType,
          category,
          subject: fallbackSubject,
          recipient,
          status: 'failed',
          eventKey: safeKey,
          errorSummary: networkMsg,
        },
        params.deterministicLog ? safeKey : undefined
      );
    } catch {
      // Ignore secondary log write failure
    }

    return {
      ok: false,
      status: 'failed',
      code: 'NETWORK_ERROR',
      message: networkMsg,
    };
  }
}
