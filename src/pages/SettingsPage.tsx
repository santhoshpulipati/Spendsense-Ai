import {
  AlertTriangle,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  Globe,
  KeyRound,
  LogIn,
  LogOut,
  Mail,
  Monitor,
  Moon,
  RefreshCw,
  ShieldAlert,
  Sliders,
  Sun,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Modal } from '../components/common/Modal';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardHeader } from '../components/ui/Card';
import { FormField, SelectInput, TextInput } from '../components/ui/Input';
import { useAuth } from '../hooks/useAuth';
import { getAuthProviderSummary } from '../services/authService';
import type {
  CurrencyCode,
  DataMode,
  DateFilterPreset,
  DateFormatPreference,
  ThemePreference,
  UserPreferencesPatch,
} from '../types/finance';
import { validateFullName } from '../utils/authValidation';
import {
  CURRENCY_OPTIONS,
  DATE_FORMAT_OPTIONS,
  formatCurrency,
  formatDisplayDate,
  getTodayIsoDate,
} from '../utils/formatters';

interface SettingsPageProps {
  dataMode: DataMode;
  transactionCount: number;
  budgetCount: number;
  goalCount: number;
  onSignInClick: () => void;
  onAfterSignOut: () => void;
  onAfterDeleteAccount: () => void;
  onPreferenceSaved?: (message: string) => void;
}

interface SwitchRowProps {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}

function PreferenceSwitchRow({
  id,
  label,
  description,
  checked,
  disabled,
  onChange,
}: SwitchRowProps) {
  return (
    <div className="flex items-start justify-between gap-3 sm:gap-4 py-3.5 first:pt-0 last:pb-0">
      <div className="space-y-0.5 min-w-0">
        <label
          htmlFor={id}
          className="text-sm font-medium text-slate-900 dark:text-white cursor-pointer"
        >
          {label}
        </label>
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
          className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] disabled:opacity-50 ${
            checked
              ? 'bg-[#8B5CF6] border-transparent'
              : 'bg-slate-200 border-slate-300 dark:bg-[#0B1020] dark:border-white/[0.15]'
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

const THEME_OPTIONS: {
  value: ThemePreference;
  label: string;
  description: string;
  icon: typeof Moon;
}[] = [
  {
    value: 'dark',
    label: 'Dark',
    description: 'Deep navy workspace for low-glare reading',
    icon: Moon,
  },
  {
    value: 'light',
    label: 'Light',
    description: 'Crisp high-contrast daylight canvas',
    icon: Sun,
  },
  {
    value: 'system',
    label: 'System',
    description: 'Automatically match your device setting',
    icon: Monitor,
  },
];

const DATE_PRESET_OPTIONS: { value: DateFilterPreset; label: string }[] = [
  { value: 'this_month', label: 'This Month' },
  { value: 'last_month', label: 'Last Month' },
  { value: 'custom', label: 'Custom Range' },
];

export function SettingsPage({
  dataMode,
  transactionCount,
  budgetCount,
  goalCount,
  onSignInClick,
  onAfterSignOut,
  onAfterDeleteAccount,
  onPreferenceSaved,
}: SettingsPageProps) {
  const {
    user,
    profile,
    effectivePreferences,
    resolvedTheme,
    authBusy,
    needsEmailVerification,
    updateDisplayName,
    savePreferences,
    resendVerificationEmail,
    refreshVerificationStatus,
    sendPasswordReset,
    signOut,
    deleteAccount,
  } = useAuth();

  const isSignedIn = Boolean(user && !user.isAnonymous);
  const providerInfo = useMemo(() => getAuthProviderSummary(user), [user]);
  const todayIso = useMemo(() => getTodayIsoDate(), []);

  // Profile form state
  const currentDisplayName = profile?.displayName || user?.displayName || '';
  const [nameInput, setNameInput] = useState(currentDisplayName);
  const [nameError, setNameError] = useState<string | null>(null);
  const [nameStatus, setNameStatus] = useState<string | null>(null);
  const [savingName, setSavingName] = useState(false);

  // Planning preferences form state
  const [incomeTargetInput, setIncomeTargetInput] = useState(
    String(effectivePreferences.monthlyIncomeTarget ?? 0)
  );
  const [thresholdInput, setThresholdInput] = useState(
    effectivePreferences.budgetAlertThreshold ?? 80
  );
  const [savingPlanning, setSavingPlanning] = useState(false);
  const [planningStatus, setPlanningStatus] = useState<string | null>(null);
  const [planningError, setPlanningError] = useState<string | null>(null);

  // Instant preference saving indicator
  const [savingKey, setSavingKey] = useState<string | null>(null);

  // Verification / Password reset feedback
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);
  const [resetPasswordModalOpen, setResetPasswordModalOpen] = useState(false);
  const [resetPasswordNotice, setResetPasswordNotice] = useState<string | null>(null);

  // Sensitive action modals
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteAcknowledged, setDeleteAcknowledged] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deletingAccount, setDeletingAccount] = useState(false);

  useEffect(() => {
    setNameInput(currentDisplayName);
  }, [currentDisplayName]);

  useEffect(() => {
    setIncomeTargetInput(String(effectivePreferences.monthlyIncomeTarget ?? 0));
    setThresholdInput(effectivePreferences.budgetAlertThreshold ?? 80);
  }, [
    effectivePreferences.monthlyIncomeTarget,
    effectivePreferences.budgetAlertThreshold,
  ]);

  const memberSince = useMemo(() => {
    const raw = user?.metadata?.creationTime;
    if (!raw) return null;
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) return null;
    const iso = `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(parsed.getDate()).padStart(2, '0')}`;
    return formatDisplayDate(iso, effectivePreferences.dateFormat);
  }, [user?.metadata?.creationTime, effectivePreferences.dateFormat]);

  const userInitials = useMemo(() => {
    const source = currentDisplayName || user?.email || 'SS';
    return source
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('');
  }, [currentDisplayName, user?.email]);

  const handleSaveDisplayName = async (event: FormEvent) => {
    event.preventDefault();
    setNameStatus(null);
    const validationErr = validateFullName(nameInput);
    if (validationErr) {
      setNameError(validationErr);
      return;
    }
    setNameError(null);
    setSavingName(true);
    const result = await updateDisplayName(nameInput);
    setSavingName(false);
    if (result.ok) {
      setNameStatus('Display name updated in Firebase Authentication and your profile.');
      onPreferenceSaved?.('Display name updated.');
    } else {
      setNameError(result.error || 'Could not update display name.');
    }
  };

  const applyQuickPreference = async (
    key: string,
    patch: UserPreferencesPatch,
    successMessage: string
  ) => {
    setSavingKey(key);
    const result = await savePreferences(patch);
    setSavingKey(null);
    if (result.ok) {
      onPreferenceSaved?.(successMessage);
    }
  };

  const handleSavePlanningPrefs = async (event: FormEvent) => {
    event.preventDefault();
    setPlanningError(null);
    setPlanningStatus(null);

    const parsedIncome = Number(incomeTargetInput);
    if (!Number.isFinite(parsedIncome) || parsedIncome < 0 || parsedIncome > 100_000_000) {
      setPlanningError('Enter a valid monthly income benchmark between 0 and 100,000,000.');
      return;
    }
    const clampedThreshold = Math.max(50, Math.min(100, Math.round(thresholdInput)));

    setSavingPlanning(true);
    const result = await savePreferences({
      monthlyIncomeTarget: parsedIncome,
      budgetAlertThreshold: clampedThreshold,
    });
    setSavingPlanning(false);

    if (result.ok) {
      setPlanningStatus('Planning preferences saved.');
      onPreferenceSaved?.('Profile planning preferences saved.');
    } else {
      setPlanningError(result.error || 'Unable to save planning preferences.');
    }
  };

  const handleResendVerification = async () => {
    setVerifyNotice(null);
    const ok = await resendVerificationEmail();
    if (ok) {
      setVerifyNotice('Verification email sent. Check your inbox and spam folder.');
    }
  };

  const handleRefreshVerification = async () => {
    setVerifyNotice(null);
    const verified = await refreshVerificationStatus();
    setVerifyNotice(
      verified
        ? 'Your email address is now verified.'
        : 'Email is still unverified. Click the link in your inbox, then refresh again.'
    );
  };

  const handleConfirmPasswordReset = async () => {
    if (!user?.email) return;
    const ok = await sendPasswordReset(user.email);
    setResetPasswordModalOpen(false);
    if (ok) {
      setResetPasswordNotice(
        `Password reset link sent to ${user.email}. Follow the instructions in your inbox.`
      );
      onPreferenceSaved?.('Password reset email sent.');
    }
  };

  const handleConfirmLogout = async () => {
    setLogoutModalOpen(false);
    await signOut();
    onAfterSignOut();
  };

  const resetDeleteModalState = () => {
    setDeleteAcknowledged(false);
    setDeleteConfirmText('');
    setDeletePassword('');
    setDeleteError(null);
  };

  const openDeleteModal = () => {
    resetDeleteModalState();
    setDeleteModalOpen(true);
  };

  const canSubmitDelete =
    deleteAcknowledged &&
    deleteConfirmText.trim().toUpperCase() === 'DELETE' &&
    (!providerInfo.hasPasswordProvider || deletePassword.length > 0) &&
    !deletingAccount;

  const handleConfirmDeleteAccount = async (event: FormEvent) => {
    event.preventDefault();
    if (!canSubmitDelete) return;
    setDeleteError(null);
    setDeletingAccount(true);

    const result = await deleteAccount(
      providerInfo.hasPasswordProvider ? { password: deletePassword } : undefined
    );

    setDeletingAccount(false);

    if (result.ok) {
      setDeleteModalOpen(false);
      onAfterDeleteAccount();
    } else {
      setDeleteError(
        result.error || 'Could not complete account deletion. Please verify and try again.'
      );
    }
  };

  const activeCurrencyMeta =
    CURRENCY_OPTIONS.find((c) => c.code === effectivePreferences.currency) ??
    CURRENCY_OPTIONS[0];

  return (
    <div className="space-y-6 max-w-5xl min-w-0">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Profile &amp; Settings
          </h2>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-[#94A3B8]">
            <span>
              {dataMode === 'live'
                ? 'Synced with Firebase Authentication & Cloud Firestore'
                : 'Preview session preferences'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Currency: {activeCurrencyMeta.code} ({activeCurrencyMeta.symbol})
            </span>
            <span aria-hidden="true">·</span>
            <span className="capitalize">
              Theme: {effectivePreferences.theme}
              {effectivePreferences.theme === 'system' ? ` (${resolvedTheme})` : ''}
            </span>
          </div>
        </div>

        {!isSignedIn && (
          <Button
            variant="primary"
            size="sm"
            leftIcon={<LogIn className="w-4 h-4" />}
            onClick={onSignInClick}
          >
            Sign In to Sync Account
          </Button>
        )}
      </div>

      {/* Preview Mode Info Notice */}
      {!isSignedIn && (
        <Card padding="sm" className="bg-violet-50/70 dark:bg-[#8B5CF6]/[0.08] border-violet-200 dark:border-[#8B5CF6]/25">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                You are exploring in Preview Mode
              </p>
              <p className="text-xs text-slate-600 dark:text-[#CBD5E1] leading-relaxed">
                Theme, display currency, date format, and notification toggles work immediately for this preview session. Sign in to manage your Firebase account profile and persist preferences to Cloud Firestore.
              </p>
            </div>
            <Button variant="primary" size="sm" onClick={onSignInClick}>
              Sign In
            </Button>
          </div>
        </Card>
      )}

      {/* 1. Account Profile & Identity */}
      <Card>
        <CardHeader
          title="Account Profile"
          description="Your Firebase Authentication identity and profile details."
          action={
            isSignedIn ? (
              <Badge tone={needsEmailVerification ? 'amber' : 'green'}>
                {needsEmailVerification ? 'Email Unverified' : 'Verified Account'}
              </Badge>
            ) : (
              <Badge tone="violet">Guest Preview</Badge>
            )
          }
        />

        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Identity Summary */}
          <div className="lg:col-span-5 space-y-4">
            <div className="flex items-center gap-3.5">
              {user?.photoURL && /^https:\/\//i.test(user.photoURL) ? (
                <img
                  src={user.photoURL}
                  alt={currentDisplayName || 'Account avatar'}
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 rounded-full object-cover border border-slate-200 dark:border-white/[0.12] shrink-0"
                />
              ) : (
                <div className="w-14 h-14 rounded-full bg-violet-100 dark:bg-[#1A2236] border border-violet-200 dark:border-white/[0.12] flex items-center justify-center text-lg font-semibold text-violet-800 dark:text-white shrink-0">
                  {isSignedIn ? userInitials : <UserIcon className="w-6 h-6" />}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-base font-semibold text-slate-900 dark:text-white truncate">
                  {isSignedIn ? currentDisplayName || 'SpendSense Member' : 'Preview Guest'}
                </p>
                <p className="text-xs text-slate-500 dark:text-[#94A3B8] break-all sm:truncate">
                  {isSignedIn ? user?.email : 'Not signed in'}
                </p>
              </div>
            </div>

            <dl className="divide-y divide-slate-200 dark:divide-white/[0.07] border-t border-slate-200 dark:border-white/[0.07] text-xs">
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-slate-500 dark:text-[#94A3B8] shrink-0">Sign-in method</dt>
                <dd className="font-medium text-slate-900 dark:text-white text-right truncate">
                  {isSignedIn ? providerInfo.providerLabels.join(', ') : 'None (Demo)'}
                </dd>
              </div>
              {memberSince && (
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="text-slate-500 dark:text-[#94A3B8] shrink-0">Account created</dt>
                  <dd className="font-mono tabular-nums text-slate-900 dark:text-white">
                    {memberSince}
                  </dd>
                </div>
              )}
              {isSignedIn && user?.uid && (
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="text-slate-500 dark:text-[#94A3B8] shrink-0">User ID</dt>
                  <dd className="font-mono text-[11px] text-slate-600 dark:text-[#CBD5E1] truncate max-w-[140px] sm:max-w-[200px]">
                    {user.uid}
                  </dd>
                </div>
              )}
            </dl>
          </div>

          {/* Display Name & Email Controls */}
          <div className="lg:col-span-7 space-y-5 lg:pl-6 lg:border-l lg:border-slate-200 dark:lg:border-white/[0.07]">
            <form onSubmit={(e) => void handleSaveDisplayName(e)} className="space-y-3">
              <FormField
                label="Display Name"
                htmlFor="settings-display-name"
                error={nameError ?? undefined}
                hint="Shown in your dashboard header and stored on your Firebase profile."
              >
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <TextInput
                    id="settings-display-name"
                    type="text"
                    maxLength={80}
                    value={nameInput}
                    hasError={Boolean(nameError)}
                    aria-describedby={nameError ? 'settings-display-name-error' : 'settings-display-name-hint'}
                    disabled={!isSignedIn || savingName}
                    onChange={(e) => {
                      setNameInput(e.target.value);
                      if (nameError) setNameError(null);
                      if (nameStatus) setNameStatus(null);
                    }}
                    placeholder="Enter your name"
                  />
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={
                      !isSignedIn ||
                      savingName ||
                      nameInput.trim() === currentDisplayName.trim()
                    }
                    className="sm:shrink-0"
                  >
                    {savingName ? 'Saving...' : 'Save Name'}
                  </Button>
                </div>
              </FormField>

              {nameStatus && (
                <p className="text-xs text-emerald-600 dark:text-[#22C55E] flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  {nameStatus}
                </p>
              )}
            </form>

            {/* Email Address Read-Only + Verification / Password Reset */}
            <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-white/[0.07]">
              <FormField
                label="Email Address"
                htmlFor="settings-email"
                hint="Managed by Firebase Authentication. Email credentials remain private to your account."
              >
                <div className="relative">
                  <TextInput
                    id="settings-email"
                    type="email"
                    value={isSignedIn ? user?.email || '' : 'Sign in to connect an email address'}
                    readOnly
                    disabled
                    className="pr-10"
                  />
                  <Mail
                    className="w-4 h-4 text-slate-400 dark:text-[#64748B] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                </div>
              </FormField>

              {isSignedIn && needsEmailVerification && (
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={authBusy}
                    onClick={() => void handleResendVerification()}
                  >
                    Resend Verification Email
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                    disabled={authBusy}
                    onClick={() => void handleRefreshVerification()}
                  >
                    Refresh Status
                  </Button>
                </div>
              )}

              {verifyNotice && (
                <p className="text-xs text-slate-600 dark:text-[#CBD5E1]">{verifyNotice}</p>
              )}

              {isSignedIn && providerInfo.hasPasswordProvider && (
                <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-slate-900 dark:text-white">
                      Account Password
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                      Send a secure Firebase password reset link to your email address.
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    leftIcon={<KeyRound className="w-3.5 h-3.5" />}
                    disabled={authBusy}
                    onClick={() => setResetPasswordModalOpen(true)}
                  >
                    Reset Password
                  </Button>
                </div>
              )}

              {resetPasswordNotice && (
                <p className="text-xs text-emerald-600 dark:text-[#22C55E] flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  {resetPasswordNotice}
                </p>
              )}
            </div>
          </div>
        </div>
      </Card>

      {/* 2. Display Preferences: Currency, Theme, Date Format */}
      <Card>
        <CardHeader
          title="Display & Regional Preferences"
          description="Customize how currency symbols, colors, and dates appear across SpendSense AI."
        />

        <div className="mt-6 space-y-7">
          {/* Currency Selection */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-5 space-y-1">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-violet-600 dark:text-[#A78BFA]" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Display Currency
                </h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8] leading-relaxed">
                Defaults to Indian Rupee (INR ₹). Select another display currency symbol if you record figures in a different currency.
              </p>
            </div>

            <div className="lg:col-span-7 space-y-3">
              <div className="grid grid-cols-1 min-[375px]:grid-cols-2 sm:grid-cols-3 gap-2.5" role="radiogroup" aria-label="Display currency">
                {CURRENCY_OPTIONS.map((opt) => {
                  const selected = effectivePreferences.currency === opt.code;
                  return (
                    <button
                      key={opt.code}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={savingKey === 'currency'}
                      onClick={() =>
                        void applyQuickPreference(
                          'currency',
                          { currency: opt.code as CurrencyCode },
                          `Display currency set to ${opt.code} (${opt.symbol}).`
                        )
                      }
                      className={`min-h-[54px] text-left px-3 py-2.5 rounded-lg border transition-colors ${
                        selected
                          ? 'bg-violet-50 border-violet-400 text-slate-900 dark:bg-[#8B5CF6]/15 dark:border-[#8B5CF6] dark:text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300 dark:bg-[#0B1020] dark:border-white/[0.08] dark:text-[#CBD5E1] dark:hover:border-white/[0.18]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-sm font-semibold font-mono tabular-nums">
                          {opt.symbol} {opt.code}
                        </span>
                        {selected && (
                          <Check
                            className="w-3.5 h-3.5 text-violet-600 dark:text-[#A78BFA] shrink-0"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] mt-0.5 truncate">
                        {opt.code === 'INR' ? 'Indian Rupee · Default' : opt.label.split(' (')[0]}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#0B1020] border border-slate-200 dark:border-white/[0.08] text-xs text-slate-600 dark:text-[#94A3B8] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span>
                  Display formatting only — existing transaction, budget, and goal numbers are <strong className="font-medium text-slate-800 dark:text-[#E2E8F0]">not converted</strong> using exchange rates.
                </span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-white shrink-0">
                  Preview: {formatCurrency(24500, effectivePreferences.currency)}
                </span>
              </div>
            </div>
          </div>

          <hr className="border-slate-200 dark:border-white/[0.07]" />

          {/* Theme Selection */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-5 space-y-1">
              <div className="flex items-center gap-2">
                {resolvedTheme === 'dark' ? (
                  <Moon className="w-4 h-4 text-violet-600 dark:text-[#A78BFA]" aria-hidden="true" />
                ) : (
                  <Sun className="w-4 h-4 text-violet-600 dark:text-[#A78BFA]" aria-hidden="true" />
                )}
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Appearance Theme
                </h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8] leading-relaxed">
                Switch between dark, light, or automatic system appearance. Saved to your account preferences.
              </p>
            </div>

            <div className="lg:col-span-7">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5" role="radiogroup" aria-label="Theme preference">
                {THEME_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const selected = effectivePreferences.theme === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={savingKey === 'theme'}
                      onClick={() =>
                        void applyQuickPreference(
                          'theme',
                          { theme: opt.value },
                          `Theme switched to ${opt.label}.`
                        )
                      }
                      className={`text-left p-3.5 rounded-lg border transition-colors space-y-1.5 ${
                        selected
                          ? 'bg-violet-50 border-violet-400 text-slate-900 dark:bg-[#8B5CF6]/15 dark:border-[#8B5CF6] dark:text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300 dark:bg-[#0B1020] dark:border-white/[0.08] dark:text-[#CBD5E1] dark:hover:border-white/[0.18]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2 text-sm font-semibold">
                          <Icon
                            className={`w-4 h-4 ${
                              selected
                                ? 'text-violet-600 dark:text-[#A78BFA]'
                                : 'text-slate-400 dark:text-[#64748B]'
                            }`}
                            aria-hidden="true"
                          />
                          {opt.label}
                        </span>
                        {selected && (
                          <Check
                            className="w-3.5 h-3.5 text-violet-600 dark:text-[#A78BFA]"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] leading-snug">
                        {opt.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <hr className="border-slate-200 dark:border-white/[0.07]" />

          {/* Date Format Selection */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-5 space-y-1">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-violet-600 dark:text-[#A78BFA]" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Date Format
                </h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8] leading-relaxed">
                Controls how transaction dates, goal target dates, and report date ranges are displayed across the workspace.
              </p>
            </div>

            <div className="lg:col-span-7 space-y-2.5">
              <SelectInput
                id="settings-date-format"
                aria-label="Date format preference"
                value={effectivePreferences.dateFormat}
                disabled={savingKey === 'dateFormat'}
                onChange={(e) => {
                  const next = e.target.value as DateFormatPreference;
                  void applyQuickPreference(
                    'dateFormat',
                    { dateFormat: next },
                    `Date format updated to ${next}.`
                  );
                }}
              >
                {DATE_FORMAT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label} — e.g. {formatDisplayDate(todayIso, opt.value)}
                  </option>
                ))}
              </SelectInput>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                Today&apos;s date preview:{' '}
                <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-white">
                  {formatDisplayDate(todayIso, effectivePreferences.dateFormat)}
                </span>
              </p>
            </div>
          </div>
        </div>
      </Card>

      {/* 3. Profile Planning Preferences */}
      <Card>
        <CardHeader
          title="Profile & Planning Preferences"
          description="Set default reporting period, monthly income reference, and budget warning threshold."
        />

        <form onSubmit={(e) => void handleSavePlanningPrefs(e)} className="mt-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <FormField
              label={`Monthly Income Target (${activeCurrencyMeta.symbol})`}
              htmlFor="settings-income-target"
              hint="Optional planning benchmark used for context."
            >
              <TextInput
                id="settings-income-target"
                type="number"
                min={0}
                max={100000000}
                step="100"
                hasError={Boolean(planningError)}
                aria-describedby="settings-income-target-hint"
                value={incomeTargetInput}
                onChange={(e) => {
                  setIncomeTargetInput(e.target.value);
                  setPlanningStatus(null);
                  setPlanningError(null);
                }}
              />
            </FormField>

            <FormField
              label="Default Dashboard Period"
              htmlFor="settings-default-period"
              hint="Initial reporting range when you open Overview."
            >
              <SelectInput
                id="settings-default-period"
                value={effectivePreferences.defaultDatePreset}
                disabled={savingKey === 'defaultDatePreset'}
                onChange={(e) =>
                  void applyQuickPreference(
                    'defaultDatePreset',
                    { defaultDatePreset: e.target.value as DateFilterPreset },
                    'Default reporting period updated.'
                  )
                }
              >
                {DATE_PRESET_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </SelectInput>
            </FormField>

            <FormField
              label={`Budget Warning Threshold (${thresholdInput}%)`}
              htmlFor="settings-budget-threshold"
              hint="Notify when category spending reaches this percentage."
            >
              <div className="pt-2 space-y-1.5">
                <input
                  id="settings-budget-threshold"
                  type="range"
                  min={50}
                  max={100}
                  step={5}
                  value={thresholdInput}
                  onChange={(e) => {
                    setThresholdInput(Number(e.target.value));
                    setPlanningStatus(null);
                  }}
                  className="w-full h-2.5 accent-[#8B5CF6] cursor-pointer"
                />
                <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-[#64748B]">
                  <span>50%</span>
                  <span className="text-slate-900 dark:text-white font-semibold">
                    {thresholdInput}%
                  </span>
                  <span>100%</span>
                </div>
              </div>
            </FormField>
          </div>

          {planningError && (
            <p className="text-xs text-rose-600 dark:text-rose-400" role="alert">
              {planningError}
            </p>
          )}
          {planningStatus && (
            <p className="text-xs text-emerald-600 dark:text-[#22C55E] flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              {planningStatus}
            </p>
          )}

          <div className="flex justify-end">
            <Button
              type="submit"
              variant="secondary"
              leftIcon={<Sliders className="w-4 h-4" />}
              disabled={savingPlanning}
              className="w-full sm:w-auto"
            >
              {savingPlanning ? 'Saving...' : 'Save Planning Preferences'}
            </Button>
          </div>
        </form>
      </Card>

      {/* 4. Notification Preferences */}
      <Card>
        <CardHeader
          title="Notification Preferences"
          description="Choose which real application events appear in your in-app notification panel."
          action={
            <Bell className="w-4 h-4 text-slate-400 dark:text-[#64748B]" aria-hidden="true" />
          }
        />

        <div className="mt-5 divide-y divide-slate-200 dark:divide-white/[0.07]">
          <PreferenceSwitchRow
            id="pref-notify-budgets"
            label="Budget threshold & limit alerts"
            description={`Alert when a monthly budget reaches ${effectivePreferences.budgetAlertThreshold}% or exceeds 100% based on your actual transactions.`}
            checked={effectivePreferences.notifyBudgetAlerts}
            disabled={savingKey === 'notifyBudgetAlerts'}
            onChange={(next) =>
              void applyQuickPreference(
                'notifyBudgetAlerts',
                { notifyBudgetAlerts: next },
                `Budget alerts ${next ? 'enabled' : 'paused'}.`
              )
            }
          />

          <PreferenceSwitchRow
            id="pref-notify-goals"
            label="Savings goal target date reminders"
            description="Notify when an active savings goal is within 14 days of its target date."
            checked={effectivePreferences.notifyGoalDeadlines}
            disabled={savingKey === 'notifyGoalDeadlines'}
            onChange={(next) =>
              void applyQuickPreference(
                'notifyGoalDeadlines',
                { notifyGoalDeadlines: next },
                `Savings goal deadline alerts ${next ? 'enabled' : 'paused'}.`
              )
            }
          />

          <PreferenceSwitchRow
            id="pref-notify-transactions"
            label="Transaction activity confirmations"
            description="Record an in-app notification whenever a transaction is added, updated, or deleted."
            checked={effectivePreferences.notifyTransactionActivity}
            disabled={savingKey === 'notifyTransactionActivity'}
            onChange={(next) =>
              void applyQuickPreference(
                'notifyTransactionActivity',
                { notifyTransactionActivity: next },
                `Transaction activity alerts ${next ? 'enabled' : 'paused'}.`
              )
            }
          />

          <PreferenceSwitchRow
            id="pref-notify-reports"
            label="Reports & AI Insights ready"
            description="Notify when a CSV transaction export completes or a Gemini AI Insights analysis is ready."
            checked={effectivePreferences.notifyReportReady}
            disabled={savingKey === 'notifyReportReady'}
            onChange={(next) =>
              void applyQuickPreference(
                'notifyReportReady',
                { notifyReportReady: next },
                `Report & AI Insight alerts ${next ? 'enabled' : 'paused'}.`
              )
            }
          />
        </div>
      </Card>

      {/* 5. Session & Sensitive Account Actions */}
      <Card className="border-rose-200/80 dark:border-rose-500/20">
        <CardHeader
          title="Session & Account Management"
          description="Manage your active Firebase session or permanently delete your account and stored data."
          action={
            <ShieldAlert
              className="w-4 h-4 text-rose-500 dark:text-rose-400"
              aria-hidden="true"
            />
          }
        />

        <div className="mt-5 divide-y divide-slate-200 dark:divide-white/[0.07]">
          {/* Logout Row */}
          <div className="py-4 first:pt-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-0.5">
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                Sign out of SpendSense AI
              </p>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8] leading-relaxed">
                Ends your current Firebase session on this browser. All your records remain safely stored in your private Firestore workspace.
              </p>
            </div>
            {isSignedIn ? (
              <Button
                variant="outline"
                size="sm"
                leftIcon={<LogOut className="w-4 h-4" />}
                disabled={authBusy}
                onClick={() => setLogoutModalOpen(true)}
                className="sm:shrink-0"
              >
                Sign Out
              </Button>
            ) : (
              <Button
                variant="primary"
                size="sm"
                leftIcon={<LogIn className="w-4 h-4" />}
                onClick={onSignInClick}
                className="sm:shrink-0"
              >
                Sign In
              </Button>
            )}
          </div>

          {/* Delete Account Row */}
          <div className="pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-rose-700 dark:text-rose-300">
                Delete Account Permanently
              </p>
              <p className="text-xs text-slate-600 dark:text-[#94A3B8] leading-relaxed">
                Permanently deletes your Firebase Authentication account and removes all transactions, budgets, savings goals, notifications, and preferences from Cloud Firestore. This cannot be undone.
              </p>
            </div>
            <Button
              variant="danger"
              size="sm"
              leftIcon={<Trash2 className="w-4 h-4" />}
              disabled={!isSignedIn || authBusy}
              onClick={openDeleteModal}
              className="sm:shrink-0"
            >
              Delete Account
            </Button>
          </div>
        </div>
      </Card>

      {/* Password Reset Confirmation Modal */}
      <Modal
        open={resetPasswordModalOpen}
        title="Send password reset email?"
        subtitle="Firebase Authentication will email you a secure link to set a new password."
        onClose={() => setResetPasswordModalOpen(false)}
      >
        <div className="space-y-5">
          <p className="text-sm text-slate-600 dark:text-[#CBD5E1] leading-relaxed">
            A password reset link will be sent to{' '}
            <span className="font-medium text-slate-900 dark:text-white break-all">
              {user?.email}
            </span>
            .
          </p>
          <div className="flex flex-wrap justify-end gap-2.5">
            <Button variant="outline" onClick={() => setResetPasswordModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={authBusy}
              onClick={() => void handleConfirmPasswordReset()}
            >
              {authBusy ? 'Sending...' : 'Send Reset Link'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Sign Out Confirmation Modal */}
      <Modal
        open={logoutModalOpen}
        title="Confirm Sign Out"
        subtitle="Are you sure you want to end your current session?"
        onClose={() => setLogoutModalOpen(false)}
      >
        <div className="space-y-5">
          <p className="text-sm text-slate-600 dark:text-[#CBD5E1] leading-relaxed">
            You are signed in as{' '}
            <span className="font-medium text-slate-900 dark:text-white break-all">
              {user?.email || currentDisplayName}
            </span>
            . You will need to sign in again to view or modify your private financial data.
          </p>
          <div className="flex flex-wrap justify-end gap-2.5">
            <Button
              variant="outline"
              onClick={() => setLogoutModalOpen(false)}
              disabled={authBusy}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              leftIcon={<LogOut className="w-4 h-4" />}
              onClick={() => void handleConfirmLogout()}
              disabled={authBusy}
            >
              {authBusy ? 'Signing out...' : 'Yes, Sign Out'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Account Deletion Multi-Step Confirmation & Re-Authentication Modal */}
      <Modal
        open={deleteModalOpen}
        title="Permanently Delete Account"
        subtitle="This action removes all your Cloud Firestore data and Firebase login permanently."
        onClose={() => {
          if (!deletingAccount) setDeleteModalOpen(false);
        }}
      >
        <form onSubmit={(e) => void handleConfirmDeleteAccount(e)} className="space-y-4">
          <div className="p-3.5 rounded-lg bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/25 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-rose-700 dark:text-rose-200">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Permanent, irreversible deletion</span>
            </div>
            <p className="text-xs text-rose-700/90 dark:text-rose-200/90 leading-relaxed">
              Deleting <strong className="font-semibold break-all">{user?.email}</strong> will immediately erase your Firebase account and all private Firestore records:
            </p>
            <ul className="text-xs text-rose-700/90 dark:text-rose-200/90 list-disc pl-5 space-y-0.5 font-mono tabular-nums">
              <li>{transactionCount} recorded transaction{transactionCount === 1 ? '' : 's'}</li>
              <li>{budgetCount} monthly budget{budgetCount === 1 ? '' : 's'}</li>
              <li>{goalCount} savings goal{goalCount === 1 ? '' : 's'}</li>
              <li>All saved notifications, preferences, and profile data</li>
            </ul>
          </div>

          <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-[#CBD5E1] cursor-pointer">
            <input
              type="checkbox"
              checked={deleteAcknowledged}
              disabled={deletingAccount}
              onChange={(e) => setDeleteAcknowledged(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 dark:border-white/20 accent-rose-600"
            />
            <span className="leading-relaxed">
              I understand that deleting my account permanently erases all my financial records and cannot be recovered.
            </span>
          </label>

          <FormField
            label='Type "DELETE" to confirm'
            htmlFor="confirm-delete-phrase"
            required
          >
            <TextInput
              id="confirm-delete-phrase"
              type="text"
              autoComplete="off"
              disabled={deletingAccount}
              hasError={Boolean(deleteError && deleteConfirmText.trim() !== 'DELETE')}
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder="DELETE"
            />
          </FormField>

          {providerInfo.hasPasswordProvider ? (
            <FormField
              label="Current Password (Required for Re-Authentication)"
              htmlFor="confirm-delete-password"
              required
              hint="Firebase requires recent identity verification before deleting an account."
            >
              <TextInput
                id="confirm-delete-password"
                type="password"
                autoComplete="current-password"
                disabled={deletingAccount}
                hasError={Boolean(deleteError && !deletePassword)}
                aria-describedby="confirm-delete-password-hint"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                placeholder="Enter your current password"
              />
            </FormField>
          ) : (
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0B1020] border border-slate-200 dark:border-white/[0.08] text-xs text-slate-600 dark:text-[#94A3B8] leading-relaxed">
              Because you signed in with <strong className="text-slate-900 dark:text-white">Google</strong>, clicking delete will open a Google verification window to confirm your identity before permanently removing your account.
            </div>
          )}

          {deleteError && (
            <p className="text-xs text-rose-600 dark:text-rose-400" role="alert">
              {deleteError}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
            <Button
              variant="outline"
              disabled={deletingAccount}
              onClick={() => setDeleteModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="danger"
              leftIcon={<Trash2 className="w-4 h-4" />}
              disabled={!canSubmitDelete}
            >
              {deletingAccount ? 'Deleting Account...' : 'Permanently Delete Account'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
