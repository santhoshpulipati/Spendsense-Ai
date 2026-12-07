import { doc, serverTimestamp, writeBatch, type Unsubscribe } from 'firebase/firestore';
import type {
  AppNotification,
  AppNotificationInput,
  AppRoute,
  NotificationType,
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

const VALID_TYPES: NotificationType[] = [
  'budget_approaching',
  'budget_exceeded',
  'goal_deadline',
  'transaction_activity',
  'report_ready',
  'security_update',
  'monthly_summary',
  'welcome',
];

const VALID_ROUTES: AppRoute[] = [
  'overview',
  'transactions',
  'budgets',
  'goals',
  'reports',
  'simulator',
  'insights',
  'assistant',
  'notifications',
  'settings',
];

const TITLE_MAX = 100;
const MESSAGE_MAX = 240;
const EVENT_KEY_MAX = 96;

export function sanitizeNotificationEventKey(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_:\-]/g, '_').slice(0, EVENT_KEY_MAX);
  return cleaned || `evt_${Date.now()}`;
}

export function toDeterministicDocId(eventKey: string): string {
  const safe = eventKey.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 110);
  return `notif_${safe}`;
}

export function subscribeToNotifications(
  userId: string,
  onData: (items: AppNotification[]) => void,
  onError: (err: Error) => void,
  maxCount = 50
): Unsubscribe {
  return subscribeOwnerCollection<AppNotification>(
    FIRESTORE_PATHS.notifications(userId),
    userId,
    maxCount,
    (id, data) => ({
      id,
      userId: String(data.userId),
      type: (VALID_TYPES.includes(data.type as NotificationType)
        ? data.type
        : 'transaction_activity') as NotificationType,
      title: String(data.title ?? ''),
      message: String(data.message ?? ''),
      read: Boolean(data.read),
      targetRoute: (VALID_ROUTES.includes(data.targetRoute as AppRoute)
        ? data.targetRoute
        : 'overview') as AppRoute,
      eventKey: String(data.eventKey ?? id),
      createdAt: extractIsoTimestamp(data.createdAt) ?? new Date().toISOString(),
    }),
    onData,
    onError,
    (a, b) => b.createdAt.localeCompare(a.createdAt)
  );
}

export async function createNotificationDoc(
  userId: string,
  input: AppNotificationInput,
  deterministicId?: string
): Promise<string> {
  const safeEventKey = sanitizeNotificationEventKey(input.eventKey);
  const docId = deterministicId
    ? toDeterministicDocId(deterministicId)
    : generateSafeDocId('notif');

  const safeTitle = input.title.replace(/[\r\n\t]+/g, ' ').trim().slice(0, TITLE_MAX) || 'Update';
  const safeMessage =
    input.message.replace(/[\r\n\t]+/g, ' ').trim().slice(0, MESSAGE_MAX) || 'New account event.';
  const safeType: NotificationType = VALID_TYPES.includes(input.type)
    ? input.type
    : 'transaction_activity';
  const safeRoute: AppRoute = VALID_ROUTES.includes(input.targetRoute)
    ? input.targetRoute
    : 'overview';

  await createFirestoreDoc(FIRESTORE_PATHS.notificationDoc(userId, docId), {
    userId,
    type: safeType,
    title: safeTitle,
    message: safeMessage,
    read: false,
    targetRoute: safeRoute,
    eventKey: safeEventKey,
  });

  return docId;
}

export async function setNotificationReadDoc(
  userId: string,
  notificationId: string,
  read: boolean
): Promise<void> {
  await updateFirestoreDoc(FIRESTORE_PATHS.notificationDoc(userId, notificationId), {
    read,
  });
}

export async function markAllNotificationsReadBatch(
  userId: string,
  unreadIds: string[]
): Promise<void> {
  if (unreadIds.length === 0) return;
  const path = FIRESTORE_PATHS.notifications(userId);
  const batch = writeBatch(db);
  for (const id of unreadIds.slice(0, 200)) {
    batch.update(doc(db, FIRESTORE_PATHS.notificationDoc(userId, id)), {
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

export async function deleteNotificationDoc(
  userId: string,
  notificationId: string
): Promise<void> {
  await deleteFirestoreDoc(FIRESTORE_PATHS.notificationDoc(userId, notificationId));
}

export async function clearAllNotificationsBatch(
  userId: string,
  notificationIds: string[]
): Promise<void> {
  if (notificationIds.length === 0) return;
  const path = FIRESTORE_PATHS.notifications(userId);
  const batch = writeBatch(db);
  for (const id of notificationIds.slice(0, 200)) {
    batch.delete(doc(db, FIRESTORE_PATHS.notificationDoc(userId, id)));
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
