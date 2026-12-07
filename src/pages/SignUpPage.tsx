import { Check, Eye, EyeOff, Loader2 } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { AuthLayout, GoogleAuthButton } from '../components/auth/AuthLayout';
import { ErrorBanner } from '../components/common/StateFeedback';
import { Button } from '../components/ui/Button';
import { FormField, TextInput } from '../components/ui/Input';
import { useAuth } from '../hooks/useAuth';
import {
  evaluatePasswordStrength,
  validateConfirmPassword,
  validateEmailAddress,
  validateFullName,
  validateNewPassword,
} from '../utils/authValidation';

interface SignUpPageProps {
  onSuccessRedirect: () => void;
  onNavigateLogin: () => void;
  onNavigateHome: () => void;
  onExplorePreview: () => void;
}

export function SignUpPage({
  onSuccessRedirect,
  onNavigateLogin,
  onNavigateHome,
  onExplorePreview,
}: SignUpPageProps) {
  const { authBusy, authError, clearAuthError, signUpWithEmail, signInWithGoogle } =
    useAuth();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    fullName?: string;
    email?: string;
    password?: string;
    confirmPassword?: string;
  }>({});

  const strength = evaluatePasswordStrength(password);
  const submitLockRef = useRef(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (authBusy || submitLockRef.current) return;
    clearAuthError();

    const nameErr = validateFullName(fullName);
    const emailErr = validateEmailAddress(email);
    const passErr = validateNewPassword(password);
    const confirmErr = validateConfirmPassword(password, confirmPassword);

    if (nameErr || emailErr || passErr || confirmErr) {
      setFieldErrors({
        fullName: nameErr ?? undefined,
        email: emailErr ?? undefined,
        password: passErr ?? undefined,
        confirmPassword: confirmErr ?? undefined,
      });
      return;
    }

    setFieldErrors({});
    submitLockRef.current = true;
    try {
      const ok = await signUpWithEmail(fullName, email, password);
      if (ok) {
        onSuccessRedirect();
      }
    } finally {
      submitLockRef.current = false;
    }
  };

  const handleGoogleSignUp = async () => {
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
      title="Create your account"
      subtitle="Start tracking your income, expenses, budgets, and savings privately."
      onNavigateHome={onNavigateHome}
      footer={
        <div className="space-y-2">
          <p>
            Already have an account?{' '}
            <button
              type="button"
              onClick={onNavigateLogin}
              className="font-medium text-violet-600 dark:text-[#A78BFA] hover:text-violet-800 dark:hover:text-white transition-colors"
            >
              Sign in
            </button>
          </p>
          <p>
            Prefer to inspect first?{' '}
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
      {authError && <ErrorBanner message={authError} onDismiss={clearAuthError} />}

      <GoogleAuthButton
        label={authBusy ? 'Connecting...' : 'Sign up with Google'}
        disabled={authBusy}
        onClick={() => void handleGoogleSignUp()}
      />

      <div className="relative flex items-center py-1" aria-hidden="true">
        <div className="flex-1 border-t border-slate-200 dark:border-white/[0.08]" />
        <span className="px-3 text-[11px] text-slate-500 dark:text-[#64748B]">
          or register with email
        </span>
        <div className="flex-1 border-t border-slate-200 dark:border-white/[0.08]" />
      </div>

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <FormField label="Full name" htmlFor="signup-name" error={fieldErrors.fullName} required>
          <TextInput
            id="signup-name"
            type="text"
            autoComplete="name"
            maxLength={80}
            value={fullName}
            hasError={Boolean(fieldErrors.fullName)}
            aria-describedby={fieldErrors.fullName ? 'signup-name-error' : undefined}
            onChange={(e) => {
              setFullName(e.target.value);
              if (fieldErrors.fullName) {
                setFieldErrors((prev) => ({ ...prev, fullName: undefined }));
              }
            }}
            placeholder="e.g., Aarav Sharma"
            disabled={authBusy}
          />
        </FormField>

        <FormField label="Email address" htmlFor="signup-email" error={fieldErrors.email} required>
          <TextInput
            id="signup-email"
            type="email"
            autoComplete="email"
            value={email}
            hasError={Boolean(fieldErrors.email)}
            aria-describedby={fieldErrors.email ? 'signup-email-error' : undefined}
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

        <FormField
          label="Password"
          htmlFor="signup-password"
          error={fieldErrors.password}
          required
        >
          <div className="relative">
            <TextInput
              id="signup-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={password}
              hasError={Boolean(fieldErrors.password)}
              aria-describedby={fieldErrors.password ? 'signup-password-error' : undefined}
              onChange={(e) => {
                setPassword(e.target.value);
                if (fieldErrors.password) {
                  setFieldErrors((prev) => ({ ...prev, password: undefined }));
                }
              }}
              placeholder="Create a strong password"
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

          {/* Live Password Requirements Checklist */}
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
          label="Confirm password"
          htmlFor="signup-confirm"
          error={fieldErrors.confirmPassword}
          required
        >
          <TextInput
            id="signup-confirm"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            value={confirmPassword}
            hasError={Boolean(fieldErrors.confirmPassword)}
            aria-describedby={fieldErrors.confirmPassword ? 'signup-confirm-error' : undefined}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              if (fieldErrors.confirmPassword) {
                setFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }));
              }
            }}
            placeholder="Re-enter your password"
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
            authBusy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : undefined
          }
        >
          {authBusy ? 'Creating account...' : 'Create Account'}
        </Button>
      </form>
    </AuthLayout>
  );
}
