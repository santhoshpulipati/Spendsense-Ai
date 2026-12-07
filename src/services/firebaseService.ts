import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type DocumentData,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, googleProvider, testFirestoreConnection } from '../config/firebase';
import { OperationType, handleFirestoreError } from '../utils/firestoreErrors';

export { auth, db, googleProvider, testFirestoreConnection };

export const FIRESTORE_PATHS = {
  user: (userId: string) => `users/${userId}`,
  transactions: (userId: string) => `users/${userId}/transactions`,
  transactionDoc: (userId: string, transactionId: string) =>
    `users/${userId}/transactions/${transactionId}`,
  budgets: (userId: string) => `users/${userId}/budgets`,
  budgetDoc: (userId: string, budgetId: string) =>
    `users/${userId}/budgets/${budgetId}`,
  savingsGoals: (userId: string) => `users/${userId}/savingsGoals`,
  savingsGoalDoc: (userId: string, goalId: string) =>
    `users/${userId}/savingsGoals/${goalId}`,
  preferences: (userId: string) => `users/${userId}/preferences`,
  preferenceDoc: (userId: string, preferenceId = 'default') =>
    `users/${userId}/preferences/${preferenceId}`,
  notifications: (userId: string) => `users/${userId}/notifications`,
  notificationDoc: (userId: string, notificationId: string) =>
    `users/${userId}/notifications/${notificationId}`,
  emailLogs: (userId: string) => `users/${userId}/emailLogs`,
  emailLogDoc: (userId: string, logId: string) =>
    `users/${userId}/emailLogs/${logId}`,
  reportExports: (userId: string) => `users/${userId}/reportExports`,
  reportExportDoc: (userId: string, exportId: string) =>
    `users/${userId}/reportExports/${exportId}`,
} as const;

export function generateSafeDocId(prefix: string): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 14);
  return `${prefix}_${Date.now()}_${randomPart}`;
}

export function extractIsoTimestamp(value: unknown): string | undefined {
  if (!value) return undefined;
  if (typeof value === 'string') return value;
  if (
    typeof value === 'object' &&
    value !== null &&
    'toDate' in value &&
    typeof (value as { toDate: () => Date }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return undefined;
}

export function mapFirestoreUserError(error: unknown, fallbackMessage: string): string {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  const lower = raw.toLowerCase();

  if (lower.includes('quota exceeded') || lower.includes('resource-exhausted')) {
    return 'Firestore daily quota reached. Please try again tomorrow after midnight Pacific.';
  }
  if (
    lower.includes('client is offline') ||
    lower.includes('unavailable') ||
    lower.includes('network') ||
    lower.includes('failed to get document because the client is offline')
  ) {
    return 'Network connection unavailable. Check your internet connection and retry.';
  }
  if (lower.includes('permission-denied') || lower.includes('missing or insufficient permissions')) {
    return 'Permission denied by Cloud Firestore security rules. Please verify your inputs and make sure you are signed in to your own account.';
  }
  if (lower.includes('unauthenticated')) {
    return 'Your session has expired. Please sign in again to continue.';
  }
  return fallbackMessage;
}

/**
 * Reusable owner-scoped real-time collection listener.
 * Always filters by `where('userId', '==', userId)` and bounds query with `limit(...)`.
 */
export function subscribeOwnerCollection<T>(
  collectionPath: string,
  userId: string,
  maxDocs: number,
  mapper: (id: string, data: DocumentData) => T,
  onData: (items: T[]) => void,
  onError: (err: Error) => void,
  sorter?: (a: T, b: T) => number
): Unsubscribe {
  const safeLimit = Math.max(10, Math.min(500, Math.floor(maxDocs)));
  const q = query(
    collection(db, collectionPath),
    where('userId', '==', userId),
    limit(safeLimit)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const mapped = snapshot.docs.map((docSnap) => mapper(docSnap.id, docSnap.data()));
      if (sorter) {
        mapped.sort(sorter);
      }
      onData(mapped);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, collectionPath);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

/**
 * Reusable single-document read with structured Firestore error reporting.
 */
export async function getFirestoreDoc<T>(
  docPath: string,
  mapper: (id: string, data: DocumentData) => T
): Promise<T | null> {
  try {
    const ref = doc(db, docPath);
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    return mapper(snap.id, snap.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }
}

/**
 * Reusable document creation helper injecting serverTimestamp() for createdAt & updatedAt.
 */
export async function createFirestoreDoc(
  docPath: string,
  payload: Record<string, unknown>
): Promise<void> {
  try {
    await setDoc(doc(db, docPath), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

/**
 * Reusable targeted update helper injecting serverTimestamp() for updatedAt.
 */
export async function updateFirestoreDoc(
  docPath: string,
  patch: Record<string, unknown>
): Promise<void> {
  try {
    await updateDoc(doc(db, docPath), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

/**
 * Reusable document deletion helper with structured Firestore error reporting.
 */
export async function deleteFirestoreDoc(docPath: string): Promise<void> {
  try {
    await deleteDoc(doc(db, docPath));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}
