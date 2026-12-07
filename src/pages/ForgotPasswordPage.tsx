import { CheckCircle2, Loader2, Mail } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { AuthLayout } from '../components/auth/AuthLayout';
import { ErrorBanner } from '../components/common/StateFeedback';
import { Button } from '../components/ui/Button';
import { FormField, TextInput } from '../components/ui/Input';
import { useAuth } from '../hooks/useAuth';
import { validateEmailAddress } from '../utils/authValidation';

interface ForgotPasswordPageProps {
  onNavigateLogin: () => void;
  onNavigateResetWithCode: () => void;
  onNavigateHome: () => void;
}

export function ForgotPasswordPage({
  onNavigateLogin,
  onNavigateResetWithCode,
  onNavigateHome,
}: ForgotPasswordPageProps) {
  const { authBusy, authError, clearAuthError, sendPasswordReset } = useAuth();

  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | undefined>(undefined);
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    clearAuthError();

    const err = validateEmailAddress(email);
    if (err) {
      setEmailError(err);
      return;
    }

    setEmailError(undefined);
    const ok = await sendPasswordReset(email);
    if (ok) {
      setSubmittedEmail(email.trim());
    }
  };

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter the email address associated with your SpendSense AI account and we will send a secure password reset link."
      onNavigateHome={onNavigateHome}
      footer={
        <p>
          Remembered your password?{' '}
          <button
            type="button"
            onClick={onNavigateLogin}
            className="font-medium text-violet-600 dark:text-[#A78BFA] hover:text-violet-800 dark:hover:text-white transition-colors"
          >
            Back to Sign In
          </button>
        </p>
      }
    >
      {authError && <ErrorBanner message={authError} onDismiss={clearAuthError} />}

      {submittedEmail ? (
        <div className="space-y-5">
          <div
            role="status"
            className="p-4 rounded-xl bg-emerald-50 dark:bg-[#22C55E]/10 border border-emerald-200 dark:border-[#22C55E]/25 space-y-2"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-[#86EFAC]">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Reset link sent</span>
            </div>
            <p className="text-xs text-slate-700 dark:text-[#CBD5E1] leading-relaxed">
              If an email/password account exists for{' '}
              <span className="font-semibold text-slate-900 dark:text-white">
                {submittedEmail}
              </span>
              , a password reset email is on its way. Check your inbox and spam folder.
            </p>
          </div>

          <div className="space-y-2.5">
            <Button variant="primary" size="lg" fullWidth onClick={onNavigateLogin}>
              Return to Sign In
            </Button>
            <Button
              variant="outline"
              size="md"
              fullWidth
              onClick={onNavigateResetWithCode}
            >
              Already have a reset code?
            </Button>
            <Button
              variant="ghost"
              size="sm"
              fullWidth
              disabled={authBusy}
              onClick={() => {
                setSubmittedEmail(null);
              }}
            >
              Use a different email address
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <FormField label="Email address" htmlFor="forgot-email" error={emailError} required>
            <TextInput
              id="forgot-email"
              type="email"
              autoComplete="email"
              value={email}
              hasError={Boolean(emailError)}
              aria-describedby={emailError ? 'forgot-email-error' : undefined}
              onChange={(e) => {
                setEmail(e.target.value);
                if (emailError) setEmailError(undefined);
              }}
              placeholder="you@example.com"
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
                <Mail className="w-4 h-4" aria-hidden="true" />
              )
            }
          >
            {authBusy ? 'Sending reset link...' : 'Send Reset Link'}
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
