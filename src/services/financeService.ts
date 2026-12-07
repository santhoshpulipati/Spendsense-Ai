import { type Unsubscribe } from 'firebase/firestore';
import { auth } from '../config/firebase';
import type {
  Budget,
  BudgetInput,
  SavingsGoal,
  SavingsGoalInput,
  Transaction,
  TransactionInput,
} from '../types/finance';
import {
  validateBudgetInput,
  validateGoalInput,
  validateTransactionInput,
} from '../utils/financeAnalytics';
import { SCHEMA_LIMITS } from '../utils/formatters';
import {
  FIRESTORE_PATHS,
  createFirestoreDoc,
  deleteFirestoreDoc,
  extractIsoTimestamp,
  generateSafeDocId,
  subscribeOwnerCollection,
  updateFirestoreDoc,
} from './firebaseService';

function assertOwnerSession(userId: string): void {
  const current = auth.currentUser;
  if (!current || current.isAnonymous || current.uid !== userId) {
    throw new Error('Authentication required to modify your private financial records.');
  }
}

function assertValidResult(result: { valid: boolean; errors: Record<string, string> }, fallback: string): void {
  if (!result.valid) {
    const firstMsg = Object.values(result.errors).find(Boolean);
    throw new Error(firstMsg || fallback);
  }
}

export function subscribeToTransactions(
  userId: string,
  onData: (items: Transaction[]) => void,
  onError: (err: Error) => void,
  maxCount = 500
): Unsubscribe {
  return subscribeOwnerCollection<Transaction>(
    FIRESTORE_PATHS.transactions(userId),
    userId,
    maxCount,
    (id, data) => ({
      id,
      userId: String(data.userId),
      type: data.type as Transaction['type'],
      title: String(data.title),
      category: data.category as Transaction['category'],
      amount: Number(data.amount),
      date: String(data.date),
      note: String(data.note ?? ''),
      source: data.source === 'SmartSnap AI' ? 'SmartSnap AI' : 'Manual',
      createdAt: extractIsoTimestamp(data.createdAt),
    }),
    onData,
    onError,
    (a, b) => {
      const dateDiff = b.date.localeCompare(a.date);
      if (dateDiff !== 0) return dateDiff;
      return (b.createdAt ?? '').localeCompare(a.createdAt ?? '');
    }
  );
}

export function subscribeToBudgets(
  userId: string,
  onData: (items: Budget[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  return subscribeOwnerCollection<Budget>(
    FIRESTORE_PATHS.budgets(userId),
    userId,
    50,
    (id, data) => ({
      id,
      userId: String(data.userId),
      category: data.category as Budget['category'],
      monthlyLimit: Number(data.monthlyLimit),
      monthKey: String(data.monthKey),
    }),
    onData,
    onError
  );
}

export function subscribeToGoals(
  userId: string,
  onData: (items: SavingsGoal[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  return subscribeOwnerCollection<SavingsGoal>(
    FIRESTORE_PATHS.savingsGoals(userId),
    userId,
    50,
    (id, data) => ({
      id,
      userId: String(data.userId),
      name: String(data.name),
      targetAmount: Number(data.targetAmount),
      currentAmount: Number(data.currentAmount),
      monthlyContribution: Number(data.monthlyContribution),
      targetDate: String(data.targetDate),
      status: (data.status === 'completed' ? 'completed' : 'active') as SavingsGoal['status'],
    }),
    onData,
    onError
  );
}

export async function createTransactionDoc(
  userId: string,
  input: TransactionInput
): Promise<string> {
  assertOwnerSession(userId);
  assertValidResult(validateTransactionInput(input), 'Invalid transaction input.');
  const docId = generateSafeDocId('tx');
  const source: Transaction['source'] =
    input.source === 'SmartSnap AI' ? 'SmartSnap AI' : 'Manual';
  await createFirestoreDoc(FIRESTORE_PATHS.transactionDoc(userId, docId), {
    userId,
    type: input.type,
    title: input.title.trim().slice(0, SCHEMA_LIMITS.titleMax),
    category: input.category,
    amount: Math.round(input.amount * 100) / 100,
    date: input.date,
    note: input.note.trim().slice(0, SCHEMA_LIMITS.noteMax),
    source,
  });
  return docId;
}

export async function updateTransactionDoc(
  userId: string,
  transactionId: string,
  input: TransactionInput
): Promise<void> {
  assertOwnerSession(userId);
  assertValidResult(validateTransactionInput(input), 'Invalid transaction input.');
  await updateFirestoreDoc(FIRESTORE_PATHS.transactionDoc(userId, transactionId), {
    type: input.type,
    title: input.title.trim().slice(0, SCHEMA_LIMITS.titleMax),
    category: input.category,
    amount: Math.round(input.amount * 100) / 100,
    date: input.date,
    note: input.note.trim().slice(0, SCHEMA_LIMITS.noteMax),
  });
}

export async function deleteTransactionDoc(
  userId: string,
  transactionId: string
): Promise<void> {
  assertOwnerSession(userId);
  await deleteFirestoreDoc(FIRESTORE_PATHS.transactionDoc(userId, transactionId));
}

export async function createBudgetDoc(
  userId: string,
  input: BudgetInput
): Promise<string> {
  assertOwnerSession(userId);
  assertValidResult(validateBudgetInput(input), 'Invalid budget input.');
  const docId = generateSafeDocId('bud');
  await createFirestoreDoc(FIRESTORE_PATHS.budgetDoc(userId, docId), {
    userId,
    category: input.category,
    monthlyLimit: Math.round(input.monthlyLimit * 100) / 100,
    monthKey: input.monthKey,
  });
  return docId;
}

export async function updateBudgetDoc(
  userId: string,
  budgetId: string,
  input: BudgetInput
): Promise<void> {
  assertOwnerSession(userId);
  assertValidResult(validateBudgetInput(input), 'Invalid budget input.');
  await updateFirestoreDoc(FIRESTORE_PATHS.budgetDoc(userId, budgetId), {
    category: input.category,
    monthlyLimit: Math.round(input.monthlyLimit * 100) / 100,
    monthKey: input.monthKey,
  });
}

export async function deleteBudgetDoc(userId: string, budgetId: string): Promise<void> {
  assertOwnerSession(userId);
  await deleteFirestoreDoc(FIRESTORE_PATHS.budgetDoc(userId, budgetId));
}

export async function createGoalDoc(
  userId: string,
  input: SavingsGoalInput
): Promise<string> {
  assertOwnerSession(userId);
  assertValidResult(validateGoalInput(input), 'Invalid savings goal input.');
  const docId = generateSafeDocId('goal');
  const status = input.currentAmount >= input.targetAmount ? 'completed' : 'active';
  await createFirestoreDoc(FIRESTORE_PATHS.savingsGoalDoc(userId, docId), {
    userId,
    name: input.name.trim().slice(0, SCHEMA_LIMITS.goalNameMax),
    targetAmount: Math.round(input.targetAmount * 100) / 100,
    currentAmount: Math.round(input.currentAmount * 100) / 100,
    monthlyContribution: Math.round(input.monthlyContribution * 100) / 100,
    targetDate: input.targetDate,
    status,
  });
  return docId;
}

export async function updateGoalDoc(
  userId: string,
  goalId: string,
  input: SavingsGoalInput
): Promise<void> {
  assertOwnerSession(userId);
  assertValidResult(validateGoalInput(input), 'Invalid savings goal input.');
  const status = input.currentAmount >= input.targetAmount ? 'completed' : 'active';
  await updateFirestoreDoc(FIRESTORE_PATHS.savingsGoalDoc(userId, goalId), {
    name: input.name.trim().slice(0, SCHEMA_LIMITS.goalNameMax),
    targetAmount: Math.round(input.targetAmount * 100) / 100,
    currentAmount: Math.round(input.currentAmount * 100) / 100,
    monthlyContribution: Math.round(input.monthlyContribution * 100) / 100,
    targetDate: input.targetDate,
    status,
  });
}

export async function contributeToGoalDoc(
  userId: string,
  goal: SavingsGoal,
  delta: number
): Promise<void> {
  assertOwnerSession(userId);
  if (goal.status === 'completed') {
    throw new Error('Completed savings goals cannot be modified.');
  }
  if (!Number.isFinite(delta) || delta <= 0 || delta > SCHEMA_LIMITS.maxAmount) {
    throw new Error('Contribution amount must be a valid number greater than zero.');
  }
  const nextAmount = Math.min(
    SCHEMA_LIMITS.maxAmount,
    Math.round((goal.currentAmount + delta) * 100) / 100
  );
  const nextStatus = nextAmount >= goal.targetAmount ? 'completed' : 'active';
  await updateFirestoreDoc(FIRESTORE_PATHS.savingsGoalDoc(userId, goal.id), {
    currentAmount: nextAmount,
    status: nextStatus,
  });
}

export async function deleteGoalDoc(userId: string, goalId: string): Promise<void> {
  assertOwnerSession(userId);
  await deleteFirestoreDoc(FIRESTORE_PATHS.savingsGoalDoc(userId, goalId));
}
