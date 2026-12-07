import { CheckCircle2, Loader2, MailCheck, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { Button } from '../ui/Button';

export function EmailVerificationBanner() {
  const {
    user,
    authBusy,
    needsEmailVerification,
    resendVerificationEmail,
    refreshVerificationStatus,
  } = useAuth();
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  if (!user || !needsEmailVerification) {
    return null;
  }

  const handleResend = async () => {
    setStatusMessage(null);
    const ok = await resendVerificationEmail();
    if (ok) {
      setStatusMessage(
        `Verification link sent to ${user.email}. Check your inbox and spam folder.`
      );
    }
  };

  const handleRefresh = async () => {
    setStatusMessage(null);
    const verified = await refreshVerificationStatus();
    if (!verified) {
      setStatusMessage(
        'Email is not marked verified yet. Click the link in your inbox, then tap Refresh.'
      );
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-2xl bg-amber-50/70 dark:bg-[#151C2E] border border-amber-300 dark:border-amber-500/30 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
    >
      <div className="flex items-start gap-3 min-w-0">
        <div className="w-9 h-9 rounded-lg bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0 mt-0.5">
          <MailCheck className="w-4 h-4" aria-hidden="true" />
        </div>
        <div className="space-y-1 min-w-0">
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            Verify your email address to secure your account
          </p>
          <p className="text-xs text-slate-600 dark:text-[#94A3B8] leading-relaxed">
            We sent a verification link to{' '}
            <span className="text-slate-900 dark:text-white font-medium break-all">
              {user.email}
            </span>
            . Your Cloud Firestore ledger is already active — confirming your email helps protect
            account recovery and password resets.
          </p>
          {statusMessage && (
            <p className="text-xs text-violet-700 dark:text-[#A78BFA] flex items-start gap-1.5 pt-1">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{statusMessage}</span>
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 shrink-0">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={authBusy}
          leftIcon={
            authBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : undefined
          }
          onClick={() => void handleResend()}
          className="w-full sm:w-auto"
        >
          Resend link
        </Button>
        <Button
          type="button"
          variant="primary"
          size="sm"
          disabled={authBusy}
          leftIcon={<RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />}
          onClick={() => void handleRefresh()}
          className="w-full sm:w-auto"
        >
          I&apos;ve verified — Refresh
        </Button>
      </div>
    </div>
  );
}
