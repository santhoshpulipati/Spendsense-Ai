import {
  GoogleAuthProvider,
  linkWithPopup,
  reauthenticateWithPopup,
  type User,
} from 'firebase/auth';
import { GMAIL_SEND_SCOPE, gmailAuthProvider } from '../config/firebase';

const TOKEN_TTL_MS = 55 * 60 * 1000; // Refresh proactively before Google's 60-minute expiry

interface GmailTokenCache {
  uid: string;
  accessToken: string;
  grantedAt: number;
  expiresAt: number;
}

export interface GmailSessionSnapshot {
  connected: boolean;
  expired: boolean;
  grantedAt: number | null;
  scope: string;
}

// Strictly in-memory OAuth access token storage (never persisted to localStorage, sessionStorage, or Firestore)
let cachedToken: GmailTokenCache | null = null;
let lastExpiredUid: string | null = null;

type Listener = () => void;
const listeners = new Set<Listener>();

function emitChange(): void {
  listeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // Ignore listener errors
    }
  });
}

export function subscribeGmailTokenState(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getGmailSessionSnapshot(uid: string | null): GmailSessionSnapshot {
  if (!uid) {
    return {
      connected: false,
      expired: false,
      grantedAt: null,
      scope: GMAIL_SEND_SCOPE,
    };
  }

  if (cachedToken && cachedToken.uid === uid) {
    if (Date.now() < cachedToken.expiresAt) {
      return {
        connected: true,
        expired: false,
        grantedAt: cachedToken.grantedAt,
        scope: GMAIL_SEND_SCOPE,
      };
    }
    // Token has passed proactive expiry window
    cachedToken = null;
    lastExpiredUid = uid;
    return {
      connected: false,
      expired: true,
      grantedAt: null,
      scope: GMAIL_SEND_SCOPE,
    };
  }

  return {
    connected: false,
    expired: lastExpiredUid === uid,
    grantedAt: null,
    scope: GMAIL_SEND_SCOPE,
  };
}

export function getCachedGmailAccessToken(uid: string | null): string | null {
  if (!uid || !cachedToken || cachedToken.uid !== uid) {
    return null;
  }
  if (Date.now() >= cachedToken.expiresAt) {
    cachedToken = null;
    lastExpiredUid = uid;
    emitChange();
    return null;
  }
  return cachedToken.accessToken;
}

export function markGmailTokenExpired(uid: string | null): void {
  if (cachedToken && (!uid || cachedToken.uid === uid)) {
    cachedToken = null;
  }
  if (uid) {
    lastExpiredUid = uid;
  }
  emitChange();
}

export function clearCachedGmailToken(): void {
  const hadState = cachedToken !== null || lastExpiredUid !== null;
  cachedToken = null;
  lastExpiredUid = null;
  if (hadState) {
    emitChange();
  }
}

function mapGmailOAuthError(error: unknown): string {
  const code =
    error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
      ? error.code
      : '';

  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Gmail connection cancelled before permission was granted.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the Google authorization popup. Please allow popups for this site and try again.';
    case 'auth/credential-already-in-use':
      return 'That Google account is already linked to a different SpendSense AI account. Sign in with that Google account directly or link another Gmail account.';
    case 'auth/provider-already-linked':
      return 'Google is already linked to your account. Please retry to refresh Gmail send permission.';
    case 'auth/user-mismatch':
      return 'Please select the same Google account that is signed in to SpendSense AI.';
    case 'auth/network-request-failed':
      return 'Network error while connecting to Google. Check your connection and try again.';
    default:
      if (error instanceof Error && error.message) {
        return error.message;
      }
      return 'Unable to connect Gmail right now. Please try again.';
  }
}

/**
 * Prompts the signed-in user to authorize least-privilege `gmail.send` via Google OAuth 2.0 popup.
 * Stores the resulting OAuth access token strictly in memory for the current session.
 */
export async function connectGmailWithPopup(
  currentUser: User
): Promise<{ ok: boolean; error?: string }> {
  if (!currentUser || currentUser.isAnonymous) {
    return { ok: false, error: 'Sign in with a verified SpendSense AI account first.' };
  }

  const hasGoogleLinked = currentUser.providerData.some(
    (provider) => provider.providerId === 'google.com'
  );

  try {
    const result = hasGoogleLinked
      ? await reauthenticateWithPopup(currentUser, gmailAuthProvider)
      : await linkWithPopup(currentUser, gmailAuthProvider);

    const credential = GoogleAuthProvider.credentialFromResult(result);
    const accessToken = credential?.accessToken?.trim();

    if (!accessToken) {
      return {
        ok: false,
        error:
          'Google sign-in completed, but Gmail send permission was not granted. Please approve the Gmail send permission in the consent window.',
      };
    }

    const now = Date.now();
    cachedToken = {
      uid: currentUser.uid,
      accessToken,
      grantedAt: now,
      expiresAt: now + TOKEN_TTL_MS,
    };
    lastExpiredUid = null;
    emitChange();

    return { ok: true };
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
        ? error.code
        : '';

    // Handle edge case where providerData was stale and Google is already linked
    if (code === 'auth/provider-already-linked') {
      try {
        const retryResult = await reauthenticateWithPopup(currentUser, gmailAuthProvider);
        const retryCred = GoogleAuthProvider.credentialFromResult(retryResult);
        const retryToken = retryCred?.accessToken?.trim();
        if (retryToken) {
          const now = Date.now();
          cachedToken = {
            uid: currentUser.uid,
            accessToken: retryToken,
            grantedAt: now,
            expiresAt: now + TOKEN_TTL_MS,
          };
          lastExpiredUid = null;
          emitChange();
          return { ok: true };
        }
      } catch (retryErr) {
        return { ok: false, error: mapGmailOAuthError(retryErr) };
      }
    }

    return { ok: false, error: mapGmailOAuthError(error) };
  }
}
