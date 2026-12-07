import { Loader2 } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { BrandLogo } from '../ui/BrandLogo';

export function AuthLoadingScreen({
  message = 'Checking your session...',
}: {
  message?: string;
}) {
  return (
    <div
      className="min-h-screen bg-[#F6F8FB] dark:bg-[#0B1020] text-slate-900 dark:text-[#F8FAFC] flex flex-col items-center justify-center p-6 gap-5"
      role="status"
      aria-live="polite"
    >
      <BrandLogo />
      <div className="flex items-center gap-2.5 text-sm text-slate-600 dark:text-[#94A3B8]">
        <Loader2 className="w-4 h-4 text-[#8B5CF6] animate-spin" aria-hidden="true" />
        <span>{message}</span>
      </div>
    </div>
  );
}

interface ProtectedRouteProps {
  currentPath: string;
  onRedirectToLogin: (targetUrl: string) => void;
  children: ReactNode;
}

export function ProtectedRoute({
  currentPath,
  onRedirectToLogin,
  children,
}: ProtectedRouteProps) {
  const { user, authReady } = useAuth();
  const isAuthenticatedMember = Boolean(user && !user.isAnonymous);

  useEffect(() => {
    if (authReady && !isAuthenticatedMember) {
      const encoded = encodeURIComponent(currentPath);
      onRedirectToLogin(`/login?redirect=${encoded}`);
    }
  }, [authReady, isAuthenticatedMember, currentPath, onRedirectToLogin]);

  if (!authReady) {
    return <AuthLoadingScreen message="Verifying authentication..." />;
  }

  if (!isAuthenticatedMember) {
    return <AuthLoadingScreen message="Redirecting to sign in..." />;
  }

  return <>{children}</>;
}
