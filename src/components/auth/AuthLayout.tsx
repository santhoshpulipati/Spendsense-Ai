import { ArrowLeft, Lock, ShieldCheck, Sparkles } from 'lucide-react';
import type { ReactNode } from 'react';
import { BrandLogo } from '../ui/BrandLogo';
import { Button } from '../ui/Button';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  onNavigateHome: () => void;
  footer?: ReactNode;
  children: ReactNode;
}

export function GoogleAuthButton({
  label = 'Continue with Google',
  disabled = false,
  onClick,
}: {
  label?: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      variant="secondary"
      size="lg"
      fullWidth
      disabled={disabled}
      onClick={onClick}
      leftIcon={
        <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
          <path d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.46-1.74 4.29-5.27 4.29-3.17 0-5.76-2.63-5.76-5.87s2.59-5.87 5.76-5.87c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.79 4.1 14.69 3.2 12.17 3.2 7.21 3.2 3.2 7.21 3.2 12.5s4.01 9.3 8.97 9.3c5.18 0 8.61-3.64 8.61-8.77 0-.59-.07-1.04-.15-1.93z" />
        </svg>
      }
    >
      {label}
    </Button>
  );
}

export function AuthLayout({
  title,
  subtitle,
  onNavigateHome,
  footer,
  children,
}: AuthLayoutProps) {
  return (
    <div className="min-h-screen bg-[#F6F8FB] dark:bg-[#0B1020] text-slate-900 dark:text-[#F8FAFC] flex flex-col lg:grid lg:grid-cols-12">
      <a
        href="#auth-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[#8B5CF6] focus:text-white focus:text-sm focus:font-medium"
      >
        Skip to sign in form
      </a>

      {/* Left Brand & Trust Column (Desktop) */}
      <aside className="hidden lg:flex lg:col-span-5 xl:col-span-5 flex-col justify-between p-10 xl:p-12 bg-white dark:bg-[#111827] border-r border-slate-200/85 dark:border-white/[0.075] relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none hidden dark:block absolute -top-24 -left-24 w-96 h-96 rounded-full bg-violet-600/[0.08] blur-3xl"
        />
        <div>
          <button
            type="button"
            onClick={onNavigateHome}
            className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] rounded-md"
          >
            <BrandLogo />
          </button>
        </div>

        <div className="space-y-8 max-w-md">
          <div className="space-y-3">
            <h2 className="text-2xl xl:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white text-balance leading-snug">
              Take Control of Your Money. Understand Every Rupee.
            </h2>
            <p className="text-sm text-slate-600 dark:text-[#94A3B8] leading-relaxed">
              Your private SpendSense AI workspace keeps income, expenses, budgets, and
              savings goals synchronized in real time with owner-isolated security.
            </p>
          </div>

          <div className="space-y-4 pt-6 border-t border-slate-200 dark:border-white/[0.07] text-xs text-slate-600 dark:text-[#CBD5E1]">
            <div className="flex items-start gap-3">
              <ShieldCheck
                className="w-4 h-4 text-emerald-600 dark:text-[#22C55E] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <p className="leading-relaxed">
                <span className="font-semibold text-slate-900 dark:text-white">
                  Verified Firebase Auth.
                </span>{' '}
                Your financial ledger is strictly scoped to your authenticated account.
              </p>
            </div>
            <div className="flex items-start gap-3">
              <Lock
                className="w-4 h-4 text-blue-600 dark:text-[#3B82F6] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <p className="leading-relaxed">
                <span className="font-semibold text-slate-900 dark:text-white">
                  No bank credentials required.
                </span>{' '}
                You control every entry and can export your ledger to CSV anytime.
              </p>
            </div>
            <div className="flex items-start gap-3">
              <Sparkles
                className="w-4 h-4 text-violet-600 dark:text-[#8B5CF6] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <p className="leading-relaxed">
                <span className="font-semibold text-slate-900 dark:text-white">
                  Educational AI insights.
                </span>{' '}
                Server-side Gemini analysis highlights spending trends and savings pacing.
              </p>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-500 dark:text-[#64748B]">
          © {new Date().getFullYear()} SpendSense AI · Educational personal finance platform
        </p>
      </aside>

      {/* Right Authentication Form Area */}
      <div className="flex-1 lg:col-span-7 xl:col-span-7 flex flex-col justify-between px-3.5 sm:px-6 lg:px-12 py-5 sm:py-10">
        <div className="flex items-center justify-between gap-2 max-w-md w-full mx-auto lg:max-w-none">
          <button
            type="button"
            onClick={onNavigateHome}
            className="inline-flex items-center gap-1.5 sm:gap-2 text-xs font-medium text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white transition-colors min-h-[44px] shrink-0"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to Home</span>
          </button>
          <div className="lg:hidden shrink-0">
            <BrandLogo size="sm" />
          </div>
        </div>

        <main id="auth-main" className="w-full max-w-md mx-auto my-5 sm:my-10">
          <div className="bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.085] shadow-sm dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.045),0_20px_48px_-24px_rgba(0,0,0,0.7)] rounded-2xl p-5 sm:p-8 space-y-5 sm:space-y-6">
            <div className="space-y-1.5">
              <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
                {title}
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-[#94A3B8] leading-relaxed">
                {subtitle}
              </p>
            </div>

            {children}
          </div>

          {footer && (
            <div className="mt-5 text-center text-xs text-slate-600 dark:text-[#94A3B8]">
              {footer}
            </div>
          )}
        </main>

        <div className="h-4" aria-hidden="true" />
      </div>
    </div>
  );
}
