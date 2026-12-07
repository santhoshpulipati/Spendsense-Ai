import {
  EmailAuthProvider,
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  deleteUser,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  verifyPasswordResetCode,
  type User,
} from 'firebase/auth';
import {
  collection,
  getDocs,
  limit,
  query,
  where,
  writeBatch,
} from 'firebase/firestore';
import type {
  CurrencyCode,
  DateFilterPreset,
  DateFormatPreference,
  ThemePreference,
  UserPreferences,
  UserPreferencesPatch,
  UserProfile,
} from '../types/finance';
import { SCHEMA_LIMITS } from '../utils/formatters';
import {
  FIRESTORE_PATHS,
  auth,
  createFirestoreDoc,
  db,
  deleteFirestoreDoc,
  getFirestoreDoc,
  googleProvider,
  updateFirestoreDoc,
} from './firebaseService';

export async function signInWithGoogleAccount(): Promise<User> {
  const credential = await signInWithPopup(auth, googleProvider);
  return credential.user;
}

export async function registerWithEmailPassword(
  fullName: string,
  email: string,
  password: string
): Promise<User> {
  const cleanName = fullName.trim().slice(0, SCHEMA_LIMITS.displayNameMax);
  const cleanEmail = email.trim();

  const credential = await createUserWithEmailAndPassword(auth, cleanEmail, password);
  if (cleanName) {
    pendingDisplayNames.set(credential.user.uid, cleanName);
    try {
      await updateProfile(credential.user, { displayName: cleanName });
    } catch {
      // Keep pendingDisplayNames entry so Firestore profile still receives cleanName
    }
  }

  // Send Firebase email verification so email/password users satisfy verified-email Firestore rules
  try {
    await sendEmailVerification(credential.user, {
      url: `${window.location.origin}/dashboard`,
    });
  } catch (err: unknown) {
    const code =
      err && typeof err === 'object' && 'code' in err && typeof err.code === 'string'
        ? err.code
        : 'unknown';
    console.warn(`SpendSense AI: Could not send initial verification email (${code}).`);
  }

  return credential.user;
}

export async function signInWithEmailPassword(
  email: string,
  password: string
): Promise<User> {
  const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
  return credential.user;
}

export async function requestPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim(), {
    url: `${window.location.origin}/login`,
  });
}

export async function verifyResetCode(oobCode: string): Promise<string> {
  return verifyPasswordResetCode(auth, oobCode.trim());
}

export async function completePasswordReset(
  oobCode: string,
  newPassword: string
): Promise<void> {
  await confirmPasswordReset(auth, oobCode.trim(), newPassword);
}

export async function resendVerificationEmailForCurrentUser(): Promise<void> {
  const current = auth.currentUser;
  if (!current) {
    throw new Error('You must be signed in to request a verification email.');
  }
  await sendEmailVerification(current, {
    url: `${window.location.origin}/dashboard`,
  });
}

export async function refreshCurrentUserSession(): Promise<User | null> {
  const current = auth.currentUser;
  if (!current) return null;
  await current.reload();
  await current.getIdToken(true);
  return auth.currentUser;
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

export function getAuthProviderSummary(user: User | null): {
  hasPasswordProvider: boolean;
  hasGoogleProvider: boolean;
  providerLabels: string[];
} {
  if (!user) {
    return { hasPasswordProvider: false, hasGoogleProvider: false, providerLabels: [] };
  }
  const ids = user.providerData.map((p) => p.providerId);
  const hasPasswordProvider = ids.includes('password');
  const hasGoogleProvider = ids.includes('google.com');
  const providerLabels: string[] = [];
  if (hasGoogleProvider) providerLabels.push('Google');
  if (hasPasswordProvider) providerLabels.push('Email & Password');
  if (providerLabels.length === 0) providerLabels.push('Firebase Account');
  return { hasPasswordProvider, hasGoogleProvider, providerLabels };
}

/**
 * Updates display name in both Firebase Authentication and Firestore user profile.
 */
export async function updateUserDisplayName(displayName: string): Promise<string> {
  const current = auth.currentUser;
  if (!current) {
    throw new Error('You must be signed in to update your display name.');
  }
  const cleanName = displayName.trim().slice(0, SCHEMA_LIMITS.displayNameMax);
  if (cleanName.length < 2) {
    throw new Error('Display name must be at least 2 characters long.');
  }

  await updateProfile(current, { displayName: cleanName });
  await updateFirestoreDoc(FIRESTORE_PATHS.user(current.uid), {
    displayName: cleanName,
  });

  return cleanName;
}

async function deleteOwnedSubcollection(collectionPath: string, userId: string): Promise<void> {
  // Delete in bounded batches until the subcollection is empty
  for (let pass = 0; pass < 25; pass += 1) {
    const q = query(
      collection(db, collectionPath),
      where('userId', '==', userId),
      limit(300)
    );
    const snap = await getDocs(q);
    if (snap.empty) break;

    const batch = writeBatch(db);
    snap.docs.forEach((docSnap) => {
      batch.delete(docSnap.ref);
    });
    await batch.commit();
    if (snap.size < 300) break;
  }
}

/**
 * Permanently deletes the signed-in user's Firestore records and Firebase Auth account.
 * Re-authenticates first to satisfy Firebase's recent-login requirement.
 */
export async function deleteCurrentUserAccount(options?: {
  password?: string;
}): Promise<void> {
  const current = auth.currentUser;
  if (!current) {
    throw new Error('You must be signed in to delete your account.');
  }

  const { hasPasswordProvider, hasGoogleProvider } = getAuthProviderSummary(current);

  // Step 1: Re-authenticate so Firebase allows sensitive account deletion
  if (hasPasswordProvider) {
    const password = options?.password ?? '';
    if (!password) {
      throw new Error('Please enter your current password to confirm account deletion.');
    }
    if (!current.email) {
      throw new Error('Account email is missing and cannot be re-authenticated.');
    }
    const credential = EmailAuthProvider.credential(current.email, password);
    await reauthenticateWithCredential(current, credential);
  } else if (hasGoogleProvider) {
    await reauthenticateWithPopup(current, googleProvider);
  }

  const uid = current.uid;

  // Step 2: Delete all private subcollections while /users/{uid} still exists
  await deleteOwnedSubcollection(FIRESTORE_PATHS.transactions(uid), uid);
  await deleteOwnedSubcollection(FIRESTORE_PATHS.budgets(uid), uid);
  await deleteOwnedSubcollection(FIRESTORE_PATHS.savingsGoals(uid), uid);
  await deleteOwnedSubcollection(FIRESTORE_PATHS.notifications(uid), uid);
  await deleteOwnedSubcollection(FIRESTORE_PATHS.emailLogs(uid), uid);
  await deleteOwnedSubcollection(FIRESTORE_PATHS.preferences(uid), uid);

  // Step 3: Delete the root profile document
  await deleteFirestoreDoc(FIRESTORE_PATHS.user(uid));

  // Step 4: Permanently delete the Firebase Authentication user
  await deleteUser(current);
}

const inFlightProfileEnsures = new Map<string, Promise<UserProfile>>();
const inFlightPreferenceEnsures = new Map<string, Promise<UserPreferences>>();
const pendingDisplayNames = new Map<string, string>();

const VALID_THEMES: ThemePreference[] = ['dark', 'light', 'system'];
const VALID_DATE_FORMATS: DateFormatPreference[] = [
  'DD/MM/YYYY',
  'MM/DD/YYYY',
  'YYYY-MM-DD',
  'DD MMM YYYY',
  'MMM DD, YYYY',
];

function normalizeTheme(raw: unknown): ThemePreference {
  return typeof raw === 'string' && VALID_THEMES.includes(raw as ThemePreference)
    ? (raw as ThemePreference)
    : 'dark';
}

function normalizeDateFormat(raw: unknown): DateFormatPreference {
  return typeof raw === 'string' && VALID_DATE_FORMATS.includes(raw as DateFormatPreference)
    ? (raw as DateFormatPreference)
    : 'DD/MM/YYYY';
}

export async function ensureUserProfileDoc(
  user: User,
  explicitDisplayName?: string
): Promise<UserProfile> {
  const pending = inFlightProfileEnsures.get(user.uid);
  if (pending) return pending;

  const task = (async (): Promise<UserProfile> => {
    const preferredName =
      explicitDisplayName?.trim() ||
      pendingDisplayNames.get(user.uid) ||
      user.displayName?.trim() ||
      '';
    const sanitizedName = (preferredName || 'SpendSense Member').slice(
      0,
      SCHEMA_LIMITS.displayNameMax
    );
    const sanitizedEmail = (user.email?.trim() || 'member@spendsense.local').slice(0, 160);

    const userPath = FIRESTORE_PATHS.user(user.uid);
    const existing = await getFirestoreDoc<UserProfile>(userPath, (_id, data) => ({
      uid: String(data.uid ?? user.uid),
      displayName: String(data.displayName ?? sanitizedName),
      email: String(data.email ?? sanitizedEmail),
      currency: (data.currency as CurrencyCode) ?? 'INR',
      monthlyIncomeTarget: Number(data.monthlyIncomeTarget ?? 0),
      sampleSeeded: Boolean(data.sampleSeeded ?? false),
    }));

    if (existing) {
      // If an immediate onAuthStateChanged tick created the profile with the placeholder
      // name before email/password updateProfile finished, sync the registered name once
      // without touching any other fields or user records.
      if (
        preferredName &&
        existing.displayName === 'SpendSense Member' &&
        preferredName !== existing.displayName
      ) {
        const syncedName = preferredName.slice(0, SCHEMA_LIMITS.displayNameMax);
        try {
          await updateFirestoreDoc(userPath, { displayName: syncedName });
          pendingDisplayNames.delete(user.uid);
          return { ...existing, displayName: syncedName };
        } catch {
          return existing;
        }
      }
      pendingDisplayNames.delete(user.uid);
      return existing;
    }

    await createFirestoreDoc(userPath, {
      uid: user.uid,
      displayName: sanitizedName,
      email: sanitizedEmail,
      currency: 'INR',
      monthlyIncomeTarget: 0,
      sampleSeeded: false,
    });
    pendingDisplayNames.delete(user.uid);

    return {
      uid: user.uid,
      displayName: sanitizedName,
      email: sanitizedEmail,
      currency: 'INR',
      monthlyIncomeTarget: 0,
      sampleSeeded: false,
    };
  })();

  inFlightProfileEnsures.set(user.uid, task);
  try {
    return await task;
  } finally {
    inFlightProfileEnsures.delete(user.uid);
  }
}

function mapPreferenceDoc(
  id: string,
  userId: string,
  data: Record<string, unknown>,
  fallbackCurrency: CurrencyCode = 'INR',
  fallbackIncomeTarget = 0
): UserPreferences {
  return {
    id,
    userId: String(data.userId ?? userId),
    currency: (data.currency as CurrencyCode) ?? fallbackCurrency,
    monthlyIncomeTarget: Number(data.monthlyIncomeTarget ?? fallbackIncomeTarget),
    defaultDatePreset: (data.defaultDatePreset as DateFilterPreset) ?? 'this_month',
    budgetAlertThreshold: Number(data.budgetAlertThreshold ?? 80),
    theme: normalizeTheme(data.theme),
    dateFormat: normalizeDateFormat(data.dateFormat),
    notifyBudgetAlerts:
      typeof data.notifyBudgetAlerts === 'boolean' ? data.notifyBudgetAlerts : true,
    notifyGoalDeadlines:
      typeof data.notifyGoalDeadlines === 'boolean' ? data.notifyGoalDeadlines : true,
    notifyTransactionActivity:
      typeof data.notifyTransactionActivity === 'boolean'
        ? data.notifyTransactionActivity
        : true,
    notifyReportReady:
      typeof data.notifyReportReady === 'boolean' ? data.notifyReportReady : true,
    emailNotificationsEnabled:
      typeof data.emailNotificationsEnabled === 'boolean'
        ? data.emailNotificationsEnabled
        : false,
    emailWelcome: typeof data.emailWelcome === 'boolean' ? data.emailWelcome : true,
    emailMonthlySummary:
      typeof data.emailMonthlySummary === 'boolean' ? data.emailMonthlySummary : true,
    emailBudgetWarnings:
      typeof data.emailBudgetWarnings === 'boolean' ? data.emailBudgetWarnings : true,
    emailBudgetExceeded:
      typeof data.emailBudgetExceeded === 'boolean' ? data.emailBudgetExceeded : true,
    emailSecurityUpdates:
      typeof data.emailSecurityUpdates === 'boolean' ? data.emailSecurityUpdates : true,
    emailAccountActivity:
      typeof data.emailAccountActivity === 'boolean' ? data.emailAccountActivity : false,
  };
}

/**
 * Ensures the user's preferences document exists at users/{userId}/preferences/default.
 */
export async function ensureUserPreferencesDoc(
  user: User,
  fallbackCurrency: CurrencyCode = 'INR',
  fallbackIncomeTarget = 0
): Promise<UserPreferences> {
  const pending = inFlightPreferenceEnsures.get(user.uid);
  if (pending) return pending;

  const task = (async (): Promise<UserPreferences> => {
    const defaults: UserPreferences = {
      id: 'default',
      userId: user.uid,
      currency: fallbackCurrency,
      monthlyIncomeTarget: fallbackIncomeTarget,
      defaultDatePreset: 'this_month',
      budgetAlertThreshold: 80,
      theme: 'dark',
      dateFormat: 'DD/MM/YYYY',
      notifyBudgetAlerts: true,
      notifyGoalDeadlines: true,
      notifyTransactionActivity: true,
      notifyReportReady: true,
      emailNotificationsEnabled: false,
      emailWelcome: true,
      emailMonthlySummary: true,
      emailBudgetWarnings: true,
      emailBudgetExceeded: true,
      emailSecurityUpdates: true,
      emailAccountActivity: false,
    };

    const prefPath = FIRESTORE_PATHS.preferenceDoc(user.uid, 'default');
    const existing = await getFirestoreDoc<UserPreferences>(prefPath, (id, data) =>
      mapPreferenceDoc(id, user.uid, data, fallbackCurrency, fallbackIncomeTarget)
    );

    if (existing) {
      return existing;
    }

    await createFirestoreDoc(prefPath, {
      userId: user.uid,
      currency: defaults.currency,
      monthlyIncomeTarget: defaults.monthlyIncomeTarget,
      defaultDatePreset: defaults.defaultDatePreset,
      budgetAlertThreshold: defaults.budgetAlertThreshold,
      theme: defaults.theme,
      dateFormat: defaults.dateFormat,
      notifyBudgetAlerts: defaults.notifyBudgetAlerts,
      notifyGoalDeadlines: defaults.notifyGoalDeadlines,
      notifyTransactionActivity: defaults.notifyTransactionActivity,
      notifyReportReady: defaults.notifyReportReady,
      emailNotificationsEnabled: defaults.emailNotificationsEnabled,
      emailWelcome: defaults.emailWelcome,
      emailMonthlySummary: defaults.emailMonthlySummary,
      emailBudgetWarnings: defaults.emailBudgetWarnings,
      emailBudgetExceeded: defaults.emailBudgetExceeded,
      emailSecurityUpdates: defaults.emailSecurityUpdates,
      emailAccountActivity: defaults.emailAccountActivity,
    });

    return defaults;
  })();

  inFlightPreferenceEnsures.set(user.uid, task);
  try {
    return await task;
  } finally {
    inFlightPreferenceEnsures.delete(user.uid);
  }
}

export async function updateUserPreferences(
  userId: string,
  patch: UserPreferencesPatch
): Promise<void> {
  const prefPath = FIRESTORE_PATHS.preferenceDoc(userId, 'default');
  const existing = await getFirestoreDoc<UserPreferences>(prefPath, (id, data) =>
    mapPreferenceDoc(id, userId, data)
  );

  const cleanPatch: Record<string, unknown> = {};
  if (patch.currency !== undefined) cleanPatch.currency = patch.currency;
  if (typeof patch.monthlyIncomeTarget === 'number') {
    cleanPatch.monthlyIncomeTarget = Math.max(
      0,
      Math.min(SCHEMA_LIMITS.maxAmount, Math.round(patch.monthlyIncomeTarget * 100) / 100)
    );
  }
  if (patch.defaultDatePreset !== undefined) {
    cleanPatch.defaultDatePreset = patch.defaultDatePreset;
  }
  if (typeof patch.budgetAlertThreshold === 'number') {
    cleanPatch.budgetAlertThreshold = Math.max(
      50,
      Math.min(100, Math.round(patch.budgetAlertThreshold))
    );
  }
  if (patch.theme !== undefined) cleanPatch.theme = normalizeTheme(patch.theme);
  if (patch.dateFormat !== undefined) {
    cleanPatch.dateFormat = normalizeDateFormat(patch.dateFormat);
  }
  if (typeof patch.notifyBudgetAlerts === 'boolean') {
    cleanPatch.notifyBudgetAlerts = patch.notifyBudgetAlerts;
  }
  if (typeof patch.notifyGoalDeadlines === 'boolean') {
    cleanPatch.notifyGoalDeadlines = patch.notifyGoalDeadlines;
  }
  if (typeof patch.notifyTransactionActivity === 'boolean') {
    cleanPatch.notifyTransactionActivity = patch.notifyTransactionActivity;
  }
  if (typeof patch.notifyReportReady === 'boolean') {
    cleanPatch.notifyReportReady = patch.notifyReportReady;
  }
  if (typeof patch.emailNotificationsEnabled === 'boolean') {
    cleanPatch.emailNotificationsEnabled = patch.emailNotificationsEnabled;
  }
  if (typeof patch.emailWelcome === 'boolean') {
    cleanPatch.emailWelcome = patch.emailWelcome;
  }
  if (typeof patch.emailMonthlySummary === 'boolean') {
    cleanPatch.emailMonthlySummary = patch.emailMonthlySummary;
  }
  if (typeof patch.emailBudgetWarnings === 'boolean') {
    cleanPatch.emailBudgetWarnings = patch.emailBudgetWarnings;
  }
  if (typeof patch.emailBudgetExceeded === 'boolean') {
    cleanPatch.emailBudgetExceeded = patch.emailBudgetExceeded;
  }
  if (typeof patch.emailSecurityUpdates === 'boolean') {
    cleanPatch.emailSecurityUpdates = patch.emailSecurityUpdates;
  }
  if (typeof patch.emailAccountActivity === 'boolean') {
    cleanPatch.emailAccountActivity = patch.emailAccountActivity;
  }

  if (existing) {
    await updateFirestoreDoc(prefPath, cleanPatch);
  } else {
    await createFirestoreDoc(prefPath, {
      userId,
      currency: (cleanPatch.currency as CurrencyCode) ?? 'INR',
      monthlyIncomeTarget: (cleanPatch.monthlyIncomeTarget as number) ?? 0,
      defaultDatePreset: (cleanPatch.defaultDatePreset as DateFilterPreset) ?? 'this_month',
      budgetAlertThreshold: (cleanPatch.budgetAlertThreshold as number) ?? 80,
      theme: (cleanPatch.theme as ThemePreference) ?? 'dark',
      dateFormat: (cleanPatch.dateFormat as DateFormatPreference) ?? 'DD/MM/YYYY',
      notifyBudgetAlerts:
        typeof cleanPatch.notifyBudgetAlerts === 'boolean'
          ? cleanPatch.notifyBudgetAlerts
          : true,
      notifyGoalDeadlines:
        typeof cleanPatch.notifyGoalDeadlines === 'boolean'
          ? cleanPatch.notifyGoalDeadlines
          : true,
      notifyTransactionActivity:
        typeof cleanPatch.notifyTransactionActivity === 'boolean'
          ? cleanPatch.notifyTransactionActivity
          : true,
      notifyReportReady:
        typeof cleanPatch.notifyReportReady === 'boolean'
          ? cleanPatch.notifyReportReady
          : true,
      emailNotificationsEnabled:
        typeof cleanPatch.emailNotificationsEnabled === 'boolean'
          ? cleanPatch.emailNotificationsEnabled
          : false,
      emailWelcome:
        typeof cleanPatch.emailWelcome === 'boolean' ? cleanPatch.emailWelcome : true,
      emailMonthlySummary:
        typeof cleanPatch.emailMonthlySummary === 'boolean'
          ? cleanPatch.emailMonthlySummary
          : true,
      emailBudgetWarnings:
        typeof cleanPatch.emailBudgetWarnings === 'boolean'
          ? cleanPatch.emailBudgetWarnings
          : true,
      emailBudgetExceeded:
        typeof cleanPatch.emailBudgetExceeded === 'boolean'
          ? cleanPatch.emailBudgetExceeded
          : true,
      emailSecurityUpdates:
        typeof cleanPatch.emailSecurityUpdates === 'boolean'
          ? cleanPatch.emailSecurityUpdates
          : true,
      emailAccountActivity:
        typeof cleanPatch.emailAccountActivity === 'boolean'
          ? cleanPatch.emailAccountActivity
          : false,
    });
  }

  // Keep user profile currency/income target synchronized if changed
  const profilePatch: Record<string, unknown> = {};
  if (cleanPatch.currency) profilePatch.currency = cleanPatch.currency;
  if (typeof cleanPatch.monthlyIncomeTarget === 'number') {
    profilePatch.monthlyIncomeTarget = cleanPatch.monthlyIncomeTarget;
  }
  if (Object.keys(profilePatch).length > 0) {
    await updateFirestoreDoc(FIRESTORE_PATHS.user(userId), profilePatch);
  }
}

export async function updateUserCurrency(
  userId: string,
  currency: CurrencyCode
): Promise<void> {
  await updateUserPreferences(userId, { currency });
}
