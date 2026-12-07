import { Check, CheckCircle2, Eye, EyeOff, KeyRound, Loader2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { AuthLayout } from '../components/auth/AuthLayout';
import { ErrorBanner } from '../components/common/StateFeedback';
import { Button } from '../components/ui/Button';
import { FormField, TextInput } from '../components/ui/Input';
import { useAuth } from '../hooks/useAuth';
import {
  evaluatePasswordStrength,
  validateConfirmPassword,
  validateNewPassword,
} from '../utils/authValidation';

interface ResetPasswordPageProps {
  initialOobCode: string | null;
  onNavigateLogin: () => void;
  onNavigateForgotPassword: () => void;
  onNavigateHome: () => void;
}

export function ResetPasswordPage({
  initialOobCode,
  onNavigateLogin,
  onNavigateForgotPassword,
  onNavigateHome,
}: ResetPasswordPageProps) {
  const {
    authBusy,
    authError,
    clearAuthError,
    verifyPasswordResetOobCode,
    confirmPasswordResetWithCode,
  } = useAuth();

  const [oobCode, setOobCode] = useState(initialOobCode ?? '');
  const [verifying, setVerifying] = useState(Boolean(initialOobCode));
  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    oobCode?: string;
    password?: string;
    confirmPassword?: string;
  }>({});
  const [completed, setCompleted] = useState(false);

  useEffect(() => {
    if (!initialOobCode) {
      setVerifying(false);
      return;
    }

    let cancelled = false;
    setVerifying(true);
    setCodeError(null);

    verifyPasswordResetOobCode(initialOobCode)
      .then((email) => {
        if (!cancelled) {
          setVerifiedEmail(email);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setCodeError(
            err instanceof Error
              ? err.message
              : 'This reset link is invalid or expired.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setVerifying(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [initialOobCode, verifyPasswordResetOobCode]);

  const strength = evaluatePasswordStrength(newPassword);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    clearAuthError();

    const trimmedCode = oobCode.trim();
    const passErr = validateNewPassword(newPassword);
    const confirmErr = validateConfirmPassword(newPassword, confirmPassword);
    const missingCodeErr = !trimmedCode
      ? 'Enter the password reset code from your email link.'
      : undefined;

    if (missingCodeErr || passErr || confirmErr) {
      setFieldErrors({
        oobCode: missingCodeErr,
        password: passErr ?? undefined,
        confirmPassword: confirmErr ?? undefined,
      });
      return;
    }

    setFieldErrors({});
    const ok = await confirmPasswordResetWithCode(trimmedCode, newPassword);
    if (ok) {
      setCompleted(true);
    }
  };

  return (
    <AuthLayout
      title="Choose a new password"
      subtitle={
        verifiedEmail
          ? `Setting a new password for ${verifiedEmail}.`
          : 'Complete your password reset using the verification code from your Firebase reset email.'
      }
      onNavigateHome={onNavigateHome}
      footer={
        <p>
          Need a fresh reset link?{' '}
          <button
            type="button"
            onClick={onNavigateForgotPassword}
            className="font-medium text-violet-600 dark:text-[#A78BFA] hover:text-violet-800 dark:hover:text-white transition-colors"
          >
            Request reset email
          </button>
        </p>
      }
    >
      {verifying ? (
        <div
          role="status"
          className="py-8 flex flex-col items-center gap-3 text-xs text-slate-600 dark:text-[#94A3B8]"
        >
          <Loader2 className="w-5 h-5 text-[#8B5CF6] animate-spin" aria-hidden="true" />
          <span>Verifying your reset link...</span>
        </div>
      ) : completed ? (
        <div className="space-y-5">
          <div
            role="status"
            className="p-4 rounded-xl bg-emerald-50 dark:bg-[#22C55E]/10 border border-emerald-200 dark:border-[#22C55E]/25 space-y-2"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-[#86EFAC]">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Password updated</span>
            </div>
            <p className="text-xs text-slate-700 dark:text-[#CBD5E1] leading-relaxed">
              Your SpendSense AI password has been reset. You can now sign in with your new
              credentials.
            </p>
          </div>
          <Button variant="primary" size="lg" fullWidth onClick={onNavigateLogin}>
            Continue to Sign In
          </Button>
        </div>
      ) : codeError ? (
        <div className="space-y-5">
          <ErrorBanner message={codeError} />
          <div className="space-y-2.5">
            <Button variant="primary" size="lg" fullWidth onClick={onNavigateForgotPassword}>
              Request a New Reset Link
            </Button>
            <Button variant="ghost" size="md" fullWidth onClick={onNavigateLogin}>
              Back to Sign In
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {authError && <ErrorBanner message={authError} onDismiss={clearAuthError} />}

          {!initialOobCode && (
            <FormField
              label="Reset code (oobCode)"
              htmlFor="reset-code"
              error={fieldErrors.oobCode}
              hint="Paste the oobCode value from your Firebase reset link."
              required
            >
              <TextInput
                id="reset-code"
                type="text"
                value={oobCode}
                hasError={Boolean(fieldErrors.oobCode)}
                aria-describedby={
                  fieldErrors.oobCode ? 'reset-code-error' : 'reset-code-hint'
                }
                onChange={(e) => {
                  setOobCode(e.target.value);
                  if (fieldErrors.oobCode) {
                    setFieldErrors((prev) => ({ ...prev, oobCode: undefined }));
                  }
                }}
                placeholder="Paste reset code"
                disabled={authBusy}
                className="font-mono text-xs"
              />
            </FormField>
          )}

          <FormField
            label="New password"
            htmlFor="reset-password"
            error={fieldErrors.password}
            required
          >
            <div className="relative">
              <TextInput
                id="reset-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={newPassword}
                hasError={Boolean(fieldErrors.password)}
                aria-describedby={fieldErrors.password ? 'reset-password-error' : undefined}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  if (fieldErrors.password) {
                    setFieldErrors((prev) => ({ ...prev, password: undefined }));
                  }
                }}
                placeholder="Enter a strong new password"
                disabled={authBusy}
                className="pr-11"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-md text-slate-500 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>

            <div className="mt-2.5 grid grid-cols-1 min-[375px]:grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
              {[
                { ok: strength.minLength, label: '8+ characters' },
                { ok: strength.hasUppercase, label: 'Uppercase letter' },
                { ok: strength.hasLowercase, label: 'Lowercase letter' },
                { ok: strength.hasNumber, label: 'At least 1 number' },
              ].map((req) => (
                <span
                  key={req.label}
                  className={`inline-flex items-center gap-1.5 ${
                    req.ok
                      ? 'text-emerald-600 dark:text-[#22C55E] font-medium'
                      : 'text-slate-500 dark:text-[#64748B]'
                  }`}
                >
                  <Check className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>{req.label}</span>
                </span>
              ))}
            </div>
          </FormField>

          <FormField
            label="Confirm new password"
            htmlFor="reset-confirm"
            error={fieldErrors.confirmPassword}
            required
          >
            <TextInput
              id="reset-confirm"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={confirmPassword}
              hasError={Boolean(fieldErrors.confirmPassword)}
              aria-describedby={
                fieldErrors.confirmPassword ? 'reset-confirm-error' : undefined
              }
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (fieldErrors.confirmPassword) {
                  setFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                }
              }}
              placeholder="Re-enter your new password"
              disabled={authBusy}
            />
          </FormField>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            fullWidth
            disabled={authBusy}
            leftIcon={
              authBusy ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <KeyRound className="w-4 h-4" aria-hidden="true" />
              )
            }
          >
            {authBusy ? 'Updating password...' : 'Update Password'}
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
