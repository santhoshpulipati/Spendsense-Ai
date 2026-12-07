import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { AuthLayout, GoogleAuthButton } from '../components/auth/AuthLayout';
import { ErrorBanner } from '../components/common/StateFeedback';
import { Button } from '../components/ui/Button';
import { FormField, TextInput } from '../components/ui/Input';
import { useAuth } from '../hooks/useAuth';
import {
  validateEmailAddress,
  validateLoginPassword,
} from '../utils/authValidation';

interface LoginPageProps {
  redirectNotice?: string | null;
  onSuccessRedirect: () => void;
  onNavigateSignUp: () => void;
  onNavigateForgotPassword: () => void;
  onNavigateHome: () => void;
  onExplorePreview: () => void;
}

export function LoginPage({
  redirectNotice,
  onSuccessRedirect,
  onNavigateSignUp,
  onNavigateForgotPassword,
  onNavigateHome,
  onExplorePreview,
}: LoginPageProps) {
  const { authBusy, authError, clearAuthError, signInWithEmail, signInWithGoogle } =
    useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const submitLockRef = useRef(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (authBusy || submitLockRef.current) return;
    clearAuthError();

    const emailErr = validateEmailAddress(email);
    const passwordErr = validateLoginPassword(password);
    if (emailErr || passwordErr) {
      setFieldErrors({
        email: emailErr ?? undefined,
        password: passwordErr ?? undefined,
      });
      return;
    }

    setFieldErrors({});
    submitLockRef.current = true;
    try {
      const ok = await signInWithEmail(email, password);
      if (ok) {
        onSuccessRedirect();
      }
    } finally {
      submitLockRef.current = false;
    }
  };

  const handleGoogleLogin = async () => {
    if (authBusy || submitLockRef.current) return;
    clearAuthError();
    submitLockRef.current = true;
    try {
      const ok = await signInWithGoogle();
      if (ok) {
        onSuccessRedirect();
      }
    } finally {
      submitLockRef.current = false;
    }
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to access your private SpendSense AI dashboard."
      onNavigateHome={onNavigateHome}
      footer={
        <div className="space-y-2">
          <p>
            Don&apos;t have an account yet?{' '}
            <button
              type="button"
              onClick={onNavigateSignUp}
              className="font-medium text-violet-600 dark:text-[#A78BFA] hover:text-violet-800 dark:hover:text-white transition-colors"
            >
              Create an account
            </button>
          </p>
          <p>
            Want to look around first?{' '}
            <button
              type="button"
              onClick={onExplorePreview}
              className="font-medium text-slate-700 dark:text-[#CBD5E1] hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Explore synthetic sample preview
            </button>
          </p>
        </div>
      }
    >
      {redirectNotice && (
        <div
          role="status"
          className="px-3.5 py-2.5 rounded-lg bg-blue-50 dark:bg-[#3B82F6]/10 border border-blue-200 dark:border-[#3B82F6]/25 text-xs text-blue-800 dark:text-[#BFDBFE] leading-relaxed"
        >
          {redirectNotice}
        </div>
      )}

      {authError && <ErrorBanner message={authError} onDismiss={clearAuthError} />}

      <GoogleAuthButton
        label={authBusy ? 'Connecting...' : 'Continue with Google'}
        disabled={authBusy}
        onClick={() => void handleGoogleLogin()}
      />

      <div className="relative flex items-center py-1" aria-hidden="true">
        <div className="flex-1 border-t border-slate-200 dark:border-white/[0.08]" />
        <span className="px-3 text-[11px] text-slate-500 dark:text-[#64748B]">
          or sign in with email
        </span>
        <div className="flex-1 border-t border-slate-200 dark:border-white/[0.08]" />
      </div>

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <FormField label="Email address" htmlFor="login-email" error={fieldErrors.email} required>
          <TextInput
            id="login-email"
            type="email"
            autoComplete="email"
            value={email}
            hasError={Boolean(fieldErrors.email)}
            aria-describedby={fieldErrors.email ? 'login-email-error' : undefined}
            onChange={(e) => {
              setEmail(e.target.value);
              if (fieldErrors.email) {
                setFieldErrors((prev) => ({ ...prev, email: undefined }));
              }
            }}
            placeholder="you@example.com"
            disabled={authBusy}
          />
        </FormField>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="login-password"
              className="text-xs font-medium text-slate-700 dark:text-[#CBD5E1]"
            >
              Password
              <span className="text-rose-500 dark:text-rose-400 ml-0.5" aria-hidden="true">
                *
              </span>
            </label>
            <button
              type="button"
              onClick={onNavigateForgotPassword}
              className="text-xs font-medium text-violet-600 dark:text-[#A78BFA] hover:text-violet-800 dark:hover:text-white transition-colors"
            >
              Forgot password?
            </button>
          </div>
          <div className="relative">
            <TextInput
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              hasError={Boolean(fieldErrors.password)}
              aria-describedby={fieldErrors.password ? 'login-password-error' : undefined}
              onChange={(e) => {
                setPassword(e.target.value);
                if (fieldErrors.password) {
                  setFieldErrors((prev) => ({ ...prev, password: undefined }));
                }
              }}
              placeholder="Enter your password"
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
          {fieldErrors.password && (
            <p
              id="login-password-error"
              className="mt-1.5 text-xs text-rose-600 dark:text-rose-400"
              role="alert"
            >
              {fieldErrors.password}
            </p>
          )}
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          fullWidth
          disabled={authBusy}
          leftIcon={
            authBusy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : undefined
          }
        >
          {authBusy ? 'Signing in...' : 'Sign In'}
        </Button>
      </form>
    </AuthLayout>
  );
}
