import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AppRoute } from '../types/finance';

export interface RouteLocation {
  pathname: string;
  search: string;
}

export const PRIVATE_ROUTE_PREFIX = '/dashboard';

export const DASHBOARD_PATHS: Record<AppRoute, string> = {
  overview: '/dashboard',
  transactions: '/dashboard/transactions',
  smartsnap: '/dashboard/smartsnap',
  budgets: '/dashboard/budgets',
  goals: '/dashboard/goals',
  simulator: '/dashboard/simulator',
  reports: '/dashboard/reports',
  insights: '/dashboard/insights',
  assistant: '/dashboard/assistant',
  notifications: '/dashboard/notifications',
  settings: '/dashboard/settings',
};

export function resolveDashboardSection(pathname: string): AppRoute {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  if (normalized === '/dashboard/transactions') return 'transactions';
  if (normalized === '/dashboard/smartsnap') return 'smartsnap';
  if (normalized === '/dashboard/budgets') return 'budgets';
  if (normalized === '/dashboard/goals') return 'goals';
  if (normalized === '/dashboard/simulator') return 'simulator';
  if (normalized === '/dashboard/reports') return 'reports';
  if (normalized === '/dashboard/insights') return 'insights';
  if (normalized === '/dashboard/assistant') return 'assistant';
  if (normalized === '/dashboard/notifications') return 'notifications';
  if (normalized === '/dashboard/settings') return 'settings';
  return 'overview';
}

export function isPrivatePath(pathname: string): boolean {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  return (
    normalized === PRIVATE_ROUTE_PREFIX ||
    normalized.startsWith(`${PRIVATE_ROUTE_PREFIX}/`)
  );
}

function readCurrentLocation(): RouteLocation {
  return {
    pathname: window.location.pathname || '/',
    search: window.location.search || '',
  };
}

export function useRouter() {
  const [location, setLocation] = useState<RouteLocation>(() => readCurrentLocation());

  useEffect(() => {
    const handlePopState = () => {
      setLocation(readCurrentLocation());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = useCallback(
    (to: string, options?: { replace?: boolean }) => {
      let targetUrl: URL;
      try {
        targetUrl = new URL(to, window.location.origin);
      } catch {
        targetUrl = new URL('/', window.location.origin);
      }
      if (targetUrl.origin !== window.location.origin) {
        targetUrl = new URL('/', window.location.origin);
      }
      const nextPathWithSearch = `${targetUrl.pathname}${targetUrl.search}`;
      const currentPathWithSearch = `${window.location.pathname}${window.location.search}`;

      if (nextPathWithSearch !== currentPathWithSearch) {
        if (options?.replace) {
          window.history.replaceState({}, '', nextPathWithSearch);
        } else {
          window.history.pushState({}, '', nextPathWithSearch);
        }
      }
      setLocation({
        pathname: targetUrl.pathname,
        search: targetUrl.search,
      });
      window.scrollTo({ top: 0, behavior: 'instant' });
    },
    []
  );

  const searchParams = useMemo(
    () => new URLSearchParams(location.search),
    [location.search]
  );

  const normalizedPathname = location.pathname.replace(/\/+$/, '') || '/';

  return {
    pathname: normalizedPathname,
    search: location.search,
    searchParams,
    navigate,
  };
}
