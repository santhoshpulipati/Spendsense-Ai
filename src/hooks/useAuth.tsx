import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { auth } from '../config/firebase';
import {
  completePasswordReset,
  deleteCurrentUserAccount,
  ensureUserPreferencesDoc,
  ensureUserProfileDoc,
  refreshCurrentUserSession,
  registerWithEmailPassword,
  requestPasswordReset,
  resendVerificationEmailForCurrentUser,
  signInWithEmailPassword,
  signInWithGoogleAccount,
  signOutAccount,
  updateUserCurrency,
  updateUserDisplayName,
  updateUserPreferences,
  verifyResetCode,
} from '../services/authService';
import { mapFirestoreUserError } from '../services/firebaseService';
import {
  clearCachedGmailToken,
  connectGmailWithPopup,
  getGmailSessionSnapshot,
  subscribeGmailTokenState,
  type GmailSessionSnapshot,
} from '../services/gmailAuthService';
import type {
  CurrencyCode,
  DateFormatPreference,
  ThemePreference,
  UserPreferences,
  UserPreferencesPatch,
  UserProfile,
} from '../types/finance';
import { mapFirebaseAuthError } from '../utils/authValidation';
import { setActiveDateFormat } from '../utils/formatters';

const THEME_STORAGE_KEY = 'spendsense_theme_pref';

const DEFAULT_LOCAL_PREFERENCES: UserPreferences = {
  id: 'default',
  userId: 'preview',
  currency: 'INR',
  monthlyIncomeTarget: 0,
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

function readInitialCachedTheme(): ThemePreference {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'dark' || stored === 'light' || stored === 'system') {
      return stored;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'dark';
}

function resolveEffectiveTheme(pref: ThemePreference): 'dark' | 'light' {
  if (pref === 'light') return 'light';
  if (pref === 'dark') return 'dark';
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'dark';
}

function applyThemeToDocument(pref: ThemePreference): 'dark' | 'light' {
  const effective = resolveEffectiveTheme(pref);
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    if (effective === 'dark') {
      root.classList.add('dark');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      root.style.colorScheme = 'light';
    }
  }
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, pref);
  } catch {
    // Ignore storage access errors
  }
  return effective;
}

function clearUserSessionCaches(): void {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i += 1) {
      const key = window.sessionStorage.key(i);
      if (key && key.startsWith('spendsense_notif_seen_')) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      window.sessionStorage.removeItem(key);
    }
  } catch {
    // Ignore storage access errors
  }
}

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  preferences: UserPreferences | null;
  effectivePreferences: UserPreferences;
  resolvedTheme: 'dark' | 'light';
  dateFormat: DateFormatPreference;
  authReady: boolean;
  authBusy: boolean;
  authError: string | null;
  needsEmailVerification: boolean;
  gmailConnected: boolean;
  gmailTokenExpired: boolean;
  gmailBusy: boolean;
  gmailError: string | null;
  connectGmail: () => Promise<{ ok: boolean; error?: string }>;
  disconnectGmail: () => void;
  clearGmailError: () => void;
  signInWithGoogle: () => Promise<boolean>;
  signInWithEmail: (email: string, password: string) => Promise<boolean>;
  signUpWithEmail: (
    fullName: string,
    email: string,
    password: string
  ) => Promise<boolean>;
  sendPasswordReset: (email: string) => Promise<boolean>;
  verifyPasswordResetOobCode: (oobCode: string) => Promise<string>;
  confirmPasswordResetWithCode: (oobCode: string, newPassword: string) => Promise<boolean>;
  resendVerificationEmail: () => Promise<boolean>;
  refreshVerificationStatus: () => Promise<boolean>;
  signOut: () => Promise<void>;
  updateDisplayName: (displayName: string) => Promise<{ ok: boolean; error?: string }>;
  deleteAccount: (options?: { password?: string }) => Promise<{ ok: boolean; error?: string }>;
  changeCurrency: (currency: CurrencyCode) => Promise<void>;
  savePreferences: (patch: UserPreferencesPatch) => Promise<{ ok: boolean; error?: string }>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [preferences, setPreferences] = useState<UserPreferences | null>(null);
  const [previewPreferences, setPreviewPreferences] = useState<UserPreferences>(() => ({
    ...DEFAULT_LOCAL_PREFERENCES,
    theme: readInitialCachedTheme(),
  }));
  const [resolvedTheme, setResolvedTheme] = useState<'dark' | 'light'>(() =>
    applyThemeToDocument(readInitialCachedTheme())
  );
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [gmailSnapshot, setGmailSnapshot] = useState<GmailSessionSnapshot>(() =>
    getGmailSessionSnapshot(null)
  );
  const [gmailBusy, setGmailBusy] = useState(false);
  const [gmailError, setGmailError] = useState<string | null>(null);

  const effectivePreferences = preferences ?? previewPreferences;

  // Keep global date formatter synchronized with active preferences
  setActiveDateFormat(effectivePreferences.dateFormat);

  // Sync Tailwind .dark class on <html> and listen for OS preference changes in 'system' mode
  useEffect(() => {
    const currentTheme = effectivePreferences.theme;
    setResolvedTheme(applyThemeToDocument(currentTheme));

    if (
      currentTheme !== 'system' ||
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return;
    }

    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => {
      setResolvedTheme(applyThemeToDocument('system'));
    };
    media.addEventListener('change', handleChange);
    return () => media.removeEventListener('change', handleChange);
  }, [effectivePreferences.theme]);

  useEffect(() => {
    const uid = user?.uid ?? null;
    const sync = () => setGmailSnapshot(getGmailSessionSnapshot(uid));
    sync();
    const unsub = subscribeGmailTokenState(sync);
    const timer = window.setInterval(sync, 60_000);
    return () => {
      unsub();
      window.clearInterval(timer);
    };
  }, [user?.uid]);

  const hydrateUserProfile = useCallback(
    async (nextUser: User | null, explicitDisplayName?: string) => {
      if (!nextUser || nextUser.isAnonymous) {
        clearCachedGmailToken();
        setGmailError(null);
        setUser(null);
        setProfile(null);
        setPreferences(null);
        setAuthReady(true);
        return;
      }

      // Immediately isolate previous user's profile/preferences/Gmail token when switching accounts
      setProfile((prev) => {
        if (prev && prev.uid !== nextUser.uid) {
          clearCachedGmailToken();
          return null;
        }
        return prev;
      });
      setPreferences((prev) => (prev && prev.userId !== nextUser.uid ? null : prev));
      setUser(nextUser);

      try {
        const ensuredProfile = await ensureUserProfileDoc(nextUser, explicitDisplayName);
        if (auth.currentUser?.uid !== nextUser.uid) return;
        setProfile(ensuredProfile);

        const ensuredPrefs = await ensureUserPreferencesDoc(
          nextUser,
          ensuredProfile.currency,
          ensuredProfile.monthlyIncomeTarget
        );
        if (auth.currentUser?.uid !== nextUser.uid) return;
        setPreferences(ensuredPrefs);
        setAuthError(null);
      } catch (err) {
        if (auth.currentUser?.uid !== nextUser.uid) return;
        setAuthError(
          mapFirestoreUserError(
            err,
            'Signed in, but could not load your cloud profile and preferences. Please refresh or retry.'
          )
        );
      } finally {
        setAuthReady(true);
      }
    },
    []
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      void hydrateUserProfile(nextUser);
    });
    return unsubscribe;
  }, [hydrateUserProfile]);

  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithGoogleAccount();
      return true;
    } catch (err) {
      const friendly = mapFirebaseAuthError(err);
      if (!friendly.includes('cancelled')) {
        setAuthError(friendly);
      }
      return false;
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<boolean> => {
      setAuthBusy(true);
      setAuthError(null);
      try {
        await signInWithEmailPassword(email, password);
        return true;
      } catch (err) {
        setAuthError(mapFirebaseAuthError(err));
        return false;
      } finally {
        setAuthBusy(false);
      }
    },
    []
  );

  const signUpWithEmail = useCallback(
    async (fullName: string, email: string, password: string): Promise<boolean> => {
      setAuthBusy(true);
      setAuthError(null);
      try {
        const created = await registerWithEmailPassword(fullName, email, password);
        await hydrateUserProfile(created, fullName);
        return true;
      } catch (err) {
        setAuthError(mapFirebaseAuthError(err));
        return false;
      } finally {
        setAuthBusy(false);
      }
    },
    [hydrateUserProfile]
  );

  const sendPasswordReset = useCallback(async (email: string): Promise<boolean> => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await requestPasswordReset(email);
      return true;
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
      return false;
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const verifyPasswordResetOobCode = useCallback(async (oobCode: string): Promise<string> => {
    try {
      return await verifyResetCode(oobCode);
    } catch (err) {
      throw new Error(mapFirebaseAuthError(err));
    }
  }, []);

  const confirmPasswordResetWithCode = useCallback(
    async (oobCode: string, newPassword: string): Promise<boolean> => {
      setAuthBusy(true);
      setAuthError(null);
      try {
        await completePasswordReset(oobCode, newPassword);
        return true;
      } catch (err) {
        setAuthError(mapFirebaseAuthError(err));
        return false;
      } finally {
        setAuthBusy(false);
      }
    },
    []
  );

  const resendVerificationEmail = useCallback(async (): Promise<boolean> => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await resendVerificationEmailForCurrentUser();
      return true;
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
      return false;
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const refreshVerificationStatus = useCallback(async (): Promise<boolean> => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const refreshed = await refreshCurrentUserSession();
      await hydrateUserProfile(refreshed);
      return Boolean(refreshed?.emailVerified);
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
      return false;
    } finally {
      setAuthBusy(false);
    }
  }, [hydrateUserProfile]);

  const signOut = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      clearCachedGmailToken();
      setGmailError(null);
      await signOutAccount();
      setUser(null);
      setProfile(null);
      setPreferences(null);
      clearUserSessionCaches();
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const connectGmail = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    if (!user || user.isAnonymous) {
      const msg = 'Sign in to your SpendSense AI account to connect Gmail notifications.';
      setGmailError(msg);
      return { ok: false, error: msg };
    }
    setGmailBusy(true);
    setGmailError(null);
    try {
      const result = await connectGmailWithPopup(user);
      if (!result.ok && result.error && !result.error.toLowerCase().includes('cancelled')) {
        setGmailError(result.error);
      }
      return result;
    } finally {
      setGmailBusy(false);
    }
  }, [user]);

  const disconnectGmail = useCallback(() => {
    clearCachedGmailToken();
    setGmailError(null);
  }, []);

  const clearGmailError = useCallback(() => setGmailError(null), []);

  const updateDisplayName = useCallback(
    async (displayName: string): Promise<{ ok: boolean; error?: string }> => {
      if (!user) {
        return { ok: false, error: 'Sign in to update your profile name.' };
      }
      setAuthBusy(true);
      setAuthError(null);
      try {
        const cleanName = await updateUserDisplayName(displayName);
        setProfile((prev) => (prev ? { ...prev, displayName: cleanName } : prev));
        return { ok: true };
      } catch (err) {
        const message = mapFirestoreUserError(
          err,
          mapFirebaseAuthError(err) || 'Could not update your display name.'
        );
        return { ok: false, error: message };
      } finally {
        setAuthBusy(false);
      }
    },
    [user]
  );

  const deleteAccount = useCallback(
    async (options?: { password?: string }): Promise<{ ok: boolean; error?: string }> => {
      if (!user) {
        return { ok: false, error: 'You must be signed in to delete an account.' };
      }
      setAuthBusy(true);
      setAuthError(null);
      try {
        clearCachedGmailToken();
        setGmailError(null);
        await deleteCurrentUserAccount(options);
        setUser(null);
        setProfile(null);
        setPreferences(null);
        clearUserSessionCaches();
        return { ok: true };
      } catch (err) {
        const authMsg = mapFirebaseAuthError(err);
        const message =
          authMsg && !authMsg.includes('Authentication failed')
            ? authMsg
            : mapFirestoreUserError(
                err,
                'Could not delete your account right now. Please try again.'
              );
        return { ok: false, error: message };
      } finally {
        setAuthBusy(false);
      }
    },
    [user]
  );

  const savePreferences = useCallback(
    async (patch: UserPreferencesPatch): Promise<{ ok: boolean; error?: string }> => {
      if (!user) {
        setPreviewPreferences((prev) => ({ ...prev, ...patch }));
        return { ok: true };
      }

      const prevPrefs = preferences;
      const prevProfile = profile;

      setPreferences((prev) =>
        prev
          ? { ...prev, ...patch }
          : {
              ...DEFAULT_LOCAL_PREFERENCES,
              userId: user.uid,
              ...patch,
            }
      );

      if (patch.currency || typeof patch.monthlyIncomeTarget === 'number') {
        setProfile((prev) =>
          prev
            ? {
                ...prev,
                currency: patch.currency ?? prev.currency,
                monthlyIncomeTarget:
                  typeof patch.monthlyIncomeTarget === 'number'
                    ? patch.monthlyIncomeTarget
                    : prev.monthlyIncomeTarget,
              }
            : prev
        );
      }

      try {
        await updateUserPreferences(user.uid, patch);
        return { ok: true };
      } catch (err) {
        setPreferences(prevPrefs);
        setProfile(prevProfile);
        const message = mapFirestoreUserError(
          err,
          'Could not save preferences to Cloud Firestore.'
        );
        setAuthError(message);
        return { ok: false, error: message };
      }
    },
    [user, preferences, profile]
  );

  const changeCurrency = useCallback(
    async (currency: CurrencyCode) => {
      if (!user) {
        setPreviewPreferences((prev) => ({ ...prev, currency }));
        return;
      }
      const prevPrefs = preferences;
      const prevProfile = profile;

      setPreferences((prev) => (prev ? { ...prev, currency } : prev));
      setProfile((prev) => (prev ? { ...prev, currency } : prev));

      try {
        await updateUserCurrency(user.uid, currency);
      } catch (err) {
        setPreferences(prevPrefs);
        setProfile(prevProfile);
        setAuthError(
          mapFirestoreUserError(err, 'Could not save currency preference.')
        );
      }
    },
    [user, preferences, profile]
  );

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const needsEmailVerification = Boolean(user && !user.emailVerified);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      preferences,
      effectivePreferences,
      resolvedTheme,
      dateFormat: effectivePreferences.dateFormat,
      authReady,
      authBusy,
      authError,
      needsEmailVerification,
      gmailConnected: gmailSnapshot.connected,
      gmailTokenExpired: gmailSnapshot.expired,
      gmailBusy,
      gmailError,
      connectGmail,
      disconnectGmail,
      clearGmailError,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      sendPasswordReset,
      verifyPasswordResetOobCode,
      confirmPasswordResetWithCode,
      resendVerificationEmail,
      refreshVerificationStatus,
      signOut,
      updateDisplayName,
      deleteAccount,
      changeCurrency,
      savePreferences,
      clearAuthError,
    }),
    [
      user,
      profile,
      preferences,
      effectivePreferences,
      resolvedTheme,
      authReady,
      authBusy,
      authError,
      needsEmailVerification,
      gmailSnapshot.connected,
      gmailSnapshot.expired,
      gmailBusy,
      gmailError,
      connectGmail,
      disconnectGmail,
      clearGmailError,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      sendPasswordReset,
      verifyPasswordResetOobCode,
      confirmPasswordResetWithCode,
      resendVerificationEmail,
      refreshVerificationStatus,
      signOut,
      updateDisplayName,
      deleteAccount,
      changeCurrency,
      savePreferences,
      clearAuthError,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider.');
  }
  return ctx;
}
