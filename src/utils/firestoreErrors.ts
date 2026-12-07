import { auth } from '../config/firebase';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  code?: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    authenticated: boolean;
    emailVerified: boolean;
    isAnonymous: boolean;
  };
}

function redactUidFromPath(path: string | null): string | null {
  if (!path) return null;
  return path.replace(/^users\/[^/]+/, 'users/<uid>');
}

function extractSafeErrorCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error && typeof error.code === 'string') {
    return error.code;
  }
  const msg = error instanceof Error ? error.message : String(error ?? '');
  const lower = msg.toLowerCase();
  if (lower.includes('permission-denied') || lower.includes('missing or insufficient permissions')) {
    return 'permission-denied';
  }
  if (lower.includes('unavailable') || lower.includes('network') || lower.includes('offline')) {
    return 'unavailable';
  }
  if (lower.includes('resource-exhausted')) {
    return 'resource-exhausted';
  }
  if (lower.includes('unauthenticated')) {
    return 'unauthenticated';
  }
  return 'firestore-error';
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const code = extractSafeErrorCode(error);
  const redactedPath = redactUidFromPath(path);

  const errInfo: FirestoreErrorInfo = {
    error: code,
    code,
    authInfo: {
      authenticated: Boolean(auth.currentUser),
      emailVerified: Boolean(auth.currentUser?.emailVerified),
      isAnonymous: Boolean(auth.currentUser?.isAnonymous),
    },
    operationType,
    path: redactedPath,
  };

  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
