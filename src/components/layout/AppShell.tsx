import {
  AlertCircle,
  AlertTriangle,
  ArrowLeftRight,
  Bell,
  BellOff,
  CalendarClock,
  Check,
  CheckCheck,
  FileBarChart2,
  Globe,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  PiggyBank,
  ScanLine,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Target,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { motionTokens } from '../../design/tokens';
import { useAuth } from '../../hooks/useAuth';
import type {
  AppNotification,
  AppRoute,
  Budget,
  CurrencyCode,
  DataMode,
  SavingsGoal,
  Transaction,
} from '../../types/finance';
import {
  CURRENCY_OPTIONS,
  formatCurrency,
  formatDisplayDate,
} from '../../utils/formatters';
import { Modal } from '../common/Modal';
import { Badge } from '../ui/Badge';
import { BrandLogo } from '../ui/BrandLogo';
import { Button } from '../ui/Button';
import { PageTransition } from '../ui/MotionPrimitives';

interface AppShellProps {
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  onOpenLanding: () => void;
  onSignInClick: () => void;
  onAfterSignOut: () => void;
  dataMode: DataMode;
  currency: CurrencyCode;
  activeMonthLabel: string;
  notifications: AppNotification[];
  unreadCount: number;
  notificationsBusy: boolean;
  onMarkNotificationRead: (notificationId: string, read?: boolean) => void;
  onMarkAllNotificationsRead: () => void;
  onClearNotification: (notificationId: string) => void;
  onClearAllNotifications: () => void;
  transactions?: Transaction[];
  budgets?: Budget[];
  goals?: SavingsGoal[];
  children: ReactNode;
}

type NotificationFilterTab = 'all' | 'unread' | 'budgets' | 'activity';

function formatNotificationTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

interface NavItemConfig {
  id: AppRoute;
  label: string;
  mobileLabel: string;
  icon: typeof LayoutDashboard;
  group: 'workspace' | 'intelligence' | 'planning';
}

const NAV_ITEMS: NavItemConfig[] = [
  {
    id: 'overview',
    label: 'Overview',
    mobileLabel: 'Overview',
    icon: LayoutDashboard,
    group: 'workspace',
  },
  {
    id: 'transactions',
    label: 'Ledger',
    mobileLabel: 'Ledger',
    icon: ArrowLeftRight,
    group: 'workspace',
  },
  {
    id: 'budgets',
    label: 'Budgets',
    mobileLabel: 'Budgets',
    icon: PiggyBank,
    group: 'workspace',
  },
  {
    id: 'smartsnap',
    label: 'SmartSnap AI',
    mobileLabel: 'SmartSnap',
    icon: ScanLine,
    group: 'workspace',
  },
  {
    id: 'insights',
    label: 'AI Insights',
    mobileLabel: 'Insights',
    icon: Sparkles,
    group: 'intelligence',
  },
  {
    id: 'assistant',
    label: 'SpendSense AI',
    mobileLabel: 'AI Chat',
    icon: MessageSquare,
    group: 'intelligence',
  },
  {
    id: 'reports',
    label: 'Reports',
    mobileLabel: 'Reports',
    icon: FileBarChart2,
    group: 'intelligence',
  },
  {
    id: 'simulator',
    label: 'What-If Simulator',
    mobileLabel: 'Simulate',
    icon: SlidersHorizontal,
    group: 'intelligence',
  },
  {
    id: 'goals',
    label: 'Savings Goals',
    mobileLabel: 'Goals',
    icon: Target,
    group: 'planning',
  },
  {
    id: 'settings',
    label: 'Settings',
    mobileLabel: 'Settings',
    icon: Settings,
    group: 'planning',
  },
];

const NAV_GROUPS: { id: NavItemConfig['group']; heading: string }[] = [
  { id: 'workspace', heading: 'Workspace' },
  { id: 'intelligence', heading: 'Intelligence' },
  { id: 'planning', heading: 'Planning & Account' },
];

const MOBILE_PRIMARY_ROUTES: AppRoute[] = [
  'overview',
  'transactions',
  'budgets',
  'insights',
  'assistant',
];

const ROUTE_TITLES: Record<AppRoute, string> = {
  overview: 'Overview',
  transactions: 'Ledger & Transactions',
  smartsnap: 'SmartSnap AI',
  budgets: 'Budgets',
  goals: 'Savings Goals',
  reports: 'Reports & Export Center',
  simulator: 'What-If Simulator',
  insights: 'AI Insights',
  assistant: 'SpendSense AI',
  notifications: 'Notification Center',
  settings: 'Profile & Settings',
};

export function AppShell({
  activeRoute,
  onNavigate,
  onOpenLanding,
  onSignInClick,
  onAfterSignOut,
  dataMode,
  currency,
  activeMonthLabel,
  notifications,
  unreadCount,
  notificationsBusy,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onClearNotification,
  onClearAllNotifications,
  transactions = [],
  budgets = [],
  goals = [],
  children,
}: AppShellProps) {
  const {
    user,
    profile,
    authBusy,
    resolvedTheme,
    signOut,
    changeCurrency,
    savePreferences,
  } = useAuth();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [signOutConfirmOpen, setSignOutConfirmOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notificationTab, setNotificationTab] = useState<NotificationFilterTab>('all');
  const [profileOpen, setProfileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const notificationsRef = useRef<HTMLDivElement | null>(null);
  const profileRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const displayName =
    profile?.displayName ||
    user?.displayName ||
    (user ? 'SpendSense Member' : 'Preview Guest');

  const requestSignOut = () => {
    setProfileOpen(false);
    setMobileDrawerOpen(false);
    setSignOutConfirmOpen(true);
  };

  const confirmSignOut = async () => {
    setSignOutConfirmOpen(false);
    await signOut();
    onAfterSignOut();
  };

  const toggleTheme = () => {
    const nextTheme = resolvedTheme === 'dark' ? 'light' : 'dark';
    void savePreferences({ theme: nextTheme });
  };

  const handleOpenAssistantQuick = () => {
    if (activeRoute === 'overview') {
      const assistantEl = document.getElementById('dashboard-ai-assistant');
      const promptInput = document.getElementById('dashboard-ai-prompt') as HTMLInputElement | null;
      if (assistantEl) {
        assistantEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        window.setTimeout(() => promptInput?.focus(), 260);
        return;
      }
    }
    onNavigate('assistant');
  };

  // Close popovers on outside click or Escape, plus Cmd/Ctrl+K global search shortcut
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (notificationsRef.current && !notificationsRef.current.contains(target)) {
        setNotificationsOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(target)) {
        setProfileOpen(false);
      }
      if (searchRef.current && !searchRef.current.contains(target)) {
        setSearchOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen(true);
        setNotificationsOpen(false);
        setProfileOpen(false);
        window.setTimeout(() => searchInputRef.current?.focus(), 20);
        return;
      }
      if (event.key === 'Escape') {
        setNotificationsOpen(false);
        setProfileOpen(false);
        setSearchOpen(false);
        setMobileDrawerOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matchedRoutes = NAV_ITEMS.filter(
      (item) => !q || item.label.toLowerCase().includes(q)
    ).slice(0, q ? 5 : 4);

    const matchedTransactions = q
      ? transactions
          .filter(
            (tx) =>
              tx.title.toLowerCase().includes(q) ||
              tx.category.toLowerCase().includes(q) ||
              (tx.note && tx.note.toLowerCase().includes(q))
          )
          .slice(0, 5)
      : transactions.slice(0, 3);

    const matchedBudgets = q
      ? budgets.filter((b) => b.category.toLowerCase().includes(q)).slice(0, 3)
      : [];

    const matchedGoals = q
      ? goals.filter((g) => g.name.toLowerCase().includes(q)).slice(0, 3)
      : [];

    return {
      routes: matchedRoutes,
      transactions: matchedTransactions,
      budgets: matchedBudgets,
      goals: matchedGoals,
      hasAny:
        matchedRoutes.length > 0 ||
        matchedTransactions.length > 0 ||
        matchedBudgets.length > 0 ||
        matchedGoals.length > 0,
    };
  }, [searchQuery, transactions, budgets, goals]);

  const notificationCounts = useMemo(() => {
    let budgets = 0;
    let activity = 0;
    for (const item of notifications) {
      if (item.type === 'budget_exceeded' || item.type === 'budget_approaching') {
        budgets += 1;
      } else {
        activity += 1;
      }
    }
    return {
      all: notifications.length,
      unread: unreadCount,
      budgets,
      activity,
    };
  }, [notifications, unreadCount]);

  const visibleNotifications = useMemo(() => {
    if (notificationTab === 'unread') {
      return notifications.filter((item) => !item.read);
    }
    if (notificationTab === 'budgets') {
      return notifications.filter(
        (item) => item.type === 'budget_exceeded' || item.type === 'budget_approaching'
      );
    }
    if (notificationTab === 'activity') {
      return notifications.filter(
        (item) => item.type !== 'budget_exceeded' && item.type !== 'budget_approaching'
      );
    }
    return notifications;
  }, [notifications, notificationTab]);

  const userInitials = useMemo(() => {
    if (!user) return 'SS';
    const parts = displayName.trim().split(/\s+/);
    return parts
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('');
  }, [user, displayName]);

  return (
    <div className="min-h-screen bg-[#F6F8FC] text-slate-900 dark:bg-transparent dark:text-[#F8FAFC] flex transition-colors duration-150">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-xl focus:bg-[#8B5CF6] focus:text-white focus:text-sm focus:font-medium"
      >
        Skip to main content
      </a>

      {/* Collapsible Desktop Sidebar */}
      <aside
        className={`hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 bg-white/95 dark:bg-[#0B1224]/92 dark:backdrop-blur-2xl border-r border-slate-200/85 dark:border-white/[0.075] z-30 transition-[width] duration-200 ease-out ${
          sidebarCollapsed ? 'lg:w-[76px]' : 'lg:w-[256px]'
        }`}
        aria-label="Desktop sidebar"
      >
        {/* Sidebar Header */}
        <div
          className={`h-16 flex items-center border-b border-slate-200/80 dark:border-white/[0.065] shrink-0 ${
            sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <button
            type="button"
            onClick={() => onNavigate('overview')}
            aria-label="SpendSense AI Overview"
            className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] rounded-lg"
          >
            <BrandLogo showWordmark={!sidebarCollapsed} />
          </button>

          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(true)}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="p-2 rounded-lg text-slate-400 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
            >
              <PanelLeftClose className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Grouped Navigation Links with Animated Active Indicator */}
        <nav
          className={`flex-1 px-2.5 py-4 space-y-5 ${
            sidebarCollapsed ? 'overflow-visible' : 'overflow-y-auto'
          }`}
          aria-label="Workspace navigation"
        >
          {NAV_GROUPS.map((group) => {
            const items = NAV_ITEMS.filter((item) => item.group === group.id);
            return (
              <div key={group.id} className="space-y-1">
                {!sidebarCollapsed && (
                  <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.09em] text-slate-400 dark:text-[#64748B] select-none">
                    {group.heading}
                  </p>
                )}
                {items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeRoute === item.id;
                  return (
                    <div key={item.id} className="relative group/nav">
                      <button
                        type="button"
                        onClick={() => onNavigate(item.id)}
                        aria-current={isActive ? 'page' : undefined}
                        aria-label={sidebarCollapsed ? item.label : undefined}
                        className={`relative w-full flex items-center rounded-xl text-[13px] font-medium transition-colors duration-150 whitespace-nowrap ${
                          sidebarCollapsed
                            ? 'justify-center px-2 py-2.5'
                            : 'gap-2.5 px-3 py-2.5'
                        } ${
                          isActive
                            ? 'text-blue-950 dark:text-white'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 dark:text-[#94A3B8] dark:hover:text-white dark:hover:bg-white/[0.045]'
                        }`}
                      >
                        {isActive && (
                          <motion.span
                            layoutId="desktop-nav-active-bg"
                            transition={motionTokens.springSnappy}
                            className="absolute inset-0 rounded-xl bg-gradient-to-r from-blue-50 via-indigo-50/90 to-violet-50/80 ring-1 ring-inset ring-indigo-200/85 dark:from-[#3B82F6]/[0.16] dark:via-[#6366F1]/[0.16] dark:to-[#8B5CF6]/[0.14] dark:ring-[#6366F1]/35"
                            aria-hidden="true"
                          />
                        )}
                        {isActive && !sidebarCollapsed && (
                          <motion.span
                            layoutId="desktop-nav-active-bar"
                            transition={motionTokens.springSnappy}
                            className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-4 rounded-r-full bg-gradient-to-b from-[#38BDF8] to-[#8B5CF6] z-10"
                            aria-hidden="true"
                          />
                        )}
                        <Icon
                          className={`relative z-10 w-4 h-4 shrink-0 transition-colors ${
                            isActive
                              ? 'text-blue-600 dark:text-[#60A5FA]'
                              : 'text-slate-400 group-hover/nav:text-slate-700 dark:text-[#64748B] dark:group-hover/nav:text-[#E2E8F0]'
                          }`}
                          aria-hidden="true"
                        />
                        {!sidebarCollapsed && (
                          <span className="relative z-10 truncate">{item.label}</span>
                        )}
                      </button>

                      {/* Clean Floating Tooltip when Collapsed */}
                      {sidebarCollapsed && (
                        <span
                          role="tooltip"
                          className="pointer-events-none absolute left-full top-1/2 -translate-y-1/2 ml-2.5 px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-[#151C2E] text-white text-xs font-medium whitespace-nowrap shadow-xl border border-slate-800 dark:border-white/[0.12] opacity-0 -translate-x-1 group-hover/nav:opacity-100 group-hover/nav:translate-x-0 group-focus-within/nav:opacity-100 group-focus-within/nav:translate-x-0 transition-[opacity,transform] duration-150 z-50"
                        >
                          {item.label}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </nav>

        {/* Sidebar Footer */}
        <div className="p-2.5 border-t border-slate-200/80 dark:border-white/[0.065] space-y-1.5">
          {sidebarCollapsed ? (
            <>
              <button
                type="button"
                onClick={() => setSidebarCollapsed(false)}
                aria-label="Expand sidebar"
                title="Expand sidebar"
                className="w-full flex items-center justify-center p-2.5 rounded-xl text-slate-500 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
              >
                <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onOpenLanding}
                aria-label="View landing page"
                title="View landing page"
                className="w-full flex items-center justify-center p-2.5 rounded-xl text-slate-500 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
              >
                <Globe className="w-4 h-4" aria-hidden="true" />
              </button>
              {user && (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={requestSignOut}
                  aria-label="Sign out"
                  title="Sign out"
                  className="w-full flex items-center justify-center p-2.5 rounded-xl text-rose-600 dark:text-[#FCA5A5] hover:bg-rose-50 dark:hover:bg-[#F87171]/12 transition-colors disabled:opacity-50"
                >
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </>
          ) : (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="w-full flex items-center gap-2.5 p-2 rounded-xl bg-slate-50/90 hover:bg-slate-100 dark:bg-[#151C2E]/90 dark:hover:bg-[#1B243B] border border-slate-200/80 dark:border-white/[0.075] transition-colors text-left"
              >
                {user?.photoURL && /^https:\/\//i.test(user.photoURL) ? (
                  <img
                    src={user.photoURL}
                    alt={displayName}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-white/[0.12] shrink-0"
                  />
                ) : (
                  <span className="w-8 h-8 rounded-full bg-violet-100 dark:bg-[#8B5CF6]/20 border border-violet-200 dark:border-[#8B5CF6]/35 flex items-center justify-center text-xs font-semibold text-violet-700 dark:text-[#C4B5FD] shrink-0">
                    {user ? userInitials : <UserIcon className="w-3.5 h-3.5" />}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-slate-900 dark:text-[#F8FAFC] truncate">
                    {displayName}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] truncate">
                    {dataMode === 'live' ? 'Cloud Synced' : 'Demo Preview'}
                  </p>
                </div>
              </button>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={onOpenLanding}
                  className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
                >
                  <Globe className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Home</span>
                </button>
                {user ? (
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={requestSignOut}
                    className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-rose-600 dark:text-[#FCA5A5] hover:bg-rose-50 dark:hover:bg-[#F87171]/12 transition-colors disabled:opacity-50"
                  >
                    <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{authBusy ? 'Signing out' : 'Sign Out'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onSignInClick}
                    className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-violet-700 dark:text-[#A78BFA] hover:bg-violet-50 dark:hover:bg-[#8B5CF6]/15 transition-colors"
                  >
                    <LogIn className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Sign In</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Shell */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-[padding] duration-200 ease-out ${
          sidebarCollapsed ? 'lg:pl-[76px]' : 'lg:pl-[256px]'
        }`}
      >
        {/* Top Navigation Header: Title + Search + AI Assistant + Notifications + Profile */}
        <header className="sticky top-0 z-20 h-14 sm:h-16 bg-white/88 dark:bg-[#080E1E]/82 backdrop-blur-2xl border-b border-slate-200/80 dark:border-white/[0.075] px-3.5 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-1.5 rounded-xl text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center shrink-0"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('overview')}
              aria-label="SpendSense AI Overview"
              className="lg:hidden shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] rounded-md"
            >
              <BrandLogo showWordmark={false} size="sm" />
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <h1 className="text-[15px] sm:text-[17px] font-semibold tracking-[-0.02em] text-slate-900 dark:text-white truncate">
                {ROUTE_TITLES[activeRoute]}
              </h1>
              <span
                className="text-slate-300 dark:text-white/20 hidden xl:inline"
                aria-hidden="true"
              >
                /
              </span>
              <span className="text-xs font-medium text-slate-500 dark:text-[#94A3B8] hidden xl:inline whitespace-nowrap">
                {activeMonthLabel}
              </span>
            </div>
          </div>

          {/* Center-Right Global Live Search Bar */}
          <div className="relative flex-1 max-w-md hidden md:block" ref={searchRef}>
            <div className="relative flex items-center">
              <Search
                className="pointer-events-none absolute left-3.5 w-3.5 h-3.5 text-slate-400 dark:text-[#64748B]"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onFocus={() => {
                  setSearchOpen(true);
                  setNotificationsOpen(false);
                  setProfileOpen(false);
                }}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                aria-label="Search transactions, budgets, goals, or pages"
                placeholder="Search transactions, budgets, or pages..."
                className="w-full h-9 pl-9 pr-14 rounded-xl bg-slate-100/80 hover:bg-slate-100 focus:bg-white dark:bg-[#11192E]/85 dark:hover:bg-[#15203A] dark:focus:bg-[#131C34] border border-slate-200/85 dark:border-white/[0.085] focus:border-blue-400 dark:focus:border-[#6366F1]/60 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-[#64748B] focus:outline-none transition-colors"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="absolute right-2.5 p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              ) : (
                <kbd className="pointer-events-none absolute right-2.5 px-1.5 py-0.5 rounded-md bg-white dark:bg-white/[0.06] border border-slate-200/90 dark:border-white/[0.1] text-[10px] font-mono text-slate-400 dark:text-[#94A3B8]">
                  ⌘K
                </kbd>
              )}
            </div>

            <AnimatePresence>
              {searchOpen && (
                <motion.div
                  key="global-search-popover"
                  initial={{ opacity: 0, y: -6, scale: 0.985 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.985 }}
                  transition={{
                    duration: motionTokens.durationFast,
                    ease: motionTokens.easeOutExpo,
                  }}
                  role="dialog"
                  aria-label="Quick search results"
                  className="absolute left-0 right-0 mt-2 bg-white dark:bg-[#11192E]/98 dark:backdrop-blur-2xl border border-slate-200/90 dark:border-white/[0.12] rounded-2xl shadow-2xl dark:shadow-[0_28px_64px_-14px_rgba(0,0,0,0.88)] overflow-hidden z-40"
                >
                  {!searchResults.hasAny ? (
                    <div className="px-4 py-8 text-center space-y-1">
                      <p className="text-xs font-semibold text-slate-800 dark:text-white">
                        No matches for "{searchQuery}"
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                        Try searching by merchant name, category, budget, or section.
                      </p>
                    </div>
                  ) : (
                    <div className="max-h-[380px] overflow-y-auto divide-y divide-slate-200/75 dark:divide-white/[0.065]">
                      {searchResults.routes.length > 0 && (
                        <div className="p-2.5 space-y-1">
                          <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400 dark:text-[#64748B]">
                            Sections
                          </p>
                          {searchResults.routes.map((route) => {
                            const RouteIcon = route.icon;
                            return (
                              <button
                                key={route.id}
                                type="button"
                                onClick={() => {
                                  onNavigate(route.id);
                                  setSearchOpen(false);
                                  setSearchQuery('');
                                }}
                                className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-[#E2E8F0] hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors text-left"
                              >
                                <RouteIcon className="w-3.5 h-3.5 text-blue-600 dark:text-[#60A5FA] shrink-0" aria-hidden="true" />
                                <span className="truncate">{route.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {searchResults.transactions.length > 0 && (
                        <div className="p-2.5 space-y-1">
                          <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400 dark:text-[#64748B]">
                            {searchQuery ? 'Matching Transactions' : 'Recent Transactions'}
                          </p>
                          {searchResults.transactions.map((tx) => (
                            <button
                              key={tx.id}
                              type="button"
                              onClick={() => {
                                onNavigate('transactions');
                                setSearchOpen(false);
                                setSearchQuery('');
                              }}
                              className="w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors text-left"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-medium text-slate-900 dark:text-white truncate">
                                  {tx.title}
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] truncate">
                                  {tx.category} · {formatDisplayDate(tx.date)}
                                </p>
                              </div>
                              <span
                                className={`text-xs font-mono tabular-nums font-semibold shrink-0 ${
                                  tx.type === 'income'
                                    ? 'text-emerald-600 dark:text-[#4ADE80]'
                                    : 'text-slate-900 dark:text-white'
                                }`}
                              >
                                {tx.type === 'income' ? '+' : '−'}
                                {formatCurrency(tx.amount, currency)}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}

                      {(searchResults.budgets.length > 0 || searchResults.goals.length > 0) && (
                        <div className="p-2.5 space-y-1">
                          <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400 dark:text-[#64748B]">
                            Budgets &amp; Goals
                          </p>
                          {searchResults.budgets.map((budget) => (
                            <button
                              key={budget.id}
                              type="button"
                              onClick={() => {
                                onNavigate('budgets');
                                setSearchOpen(false);
                                setSearchQuery('');
                              }}
                              className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors text-left"
                            >
                              <span className="font-medium text-slate-800 dark:text-[#E2E8F0] truncate">
                                {budget.category} Budget
                              </span>
                              <span className="font-mono tabular-nums text-slate-500 dark:text-[#94A3B8]">
                                {formatCurrency(budget.monthlyLimit, currency)}
                              </span>
                            </button>
                          ))}
                          {searchResults.goals.map((goal) => (
                            <button
                              key={goal.id}
                              type="button"
                              onClick={() => {
                                onNavigate('goals');
                                setSearchOpen(false);
                                setSearchQuery('');
                              }}
                              className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors text-left"
                            >
                              <span className="font-medium text-slate-800 dark:text-[#E2E8F0] truncate">
                                {goal.name}
                              </span>
                              <span className="font-mono tabular-nums text-slate-500 dark:text-[#94A3B8]">
                                {formatCurrency(goal.currentAmount, currency)} /{' '}
                                {formatCurrency(goal.targetAmount, currency)}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Right Controls: AI Assistant Button, Theme Toggle, Notifications & Profile */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {/* Copilot-inspired AI Assistant Action Button */}
            <button
              type="button"
              onClick={handleOpenAssistantQuick}
              aria-label="Open SpendSense AI Assistant"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-[#2563EB] via-[#6366F1] to-[#7C3AED] hover:from-[#3B82F6] hover:via-[#7C3AED] hover:to-[#8B5CF6] shadow-[0_6px_18px_-6px_rgba(99,102,241,0.6)] border border-white/15 transition-[transform,box-shadow,opacity] duration-150 hover:-translate-y-[0.5px] active:scale-[0.98] whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">AI Assistant</span>
            </button>

            {/* Quick Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} theme`}
              title={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} mode`}
              className="p-2 rounded-xl text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors min-h-[40px] min-w-[40px] flex items-center justify-center"
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4" aria-hidden="true" />
              )}
            </button>

            {/* Smart Notifications Trigger & Animated Popover */}
            <div className="relative" ref={notificationsRef}>
              <button
                type="button"
                onClick={() => {
                  setNotificationsOpen((prev) => !prev);
                  setProfileOpen(false);
                  setSearchOpen(false);
                }}
                aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
                aria-expanded={notificationsOpen}
                className="relative p-2 rounded-xl text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors min-h-[40px] min-w-[40px] flex items-center justify-center"
              >
                <Bell className="w-4 h-4 sm:w-[17px] sm:h-[17px]" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#8B5CF6] text-[10px] font-semibold text-white flex items-center justify-center font-mono tabular-nums ring-2 ring-white dark:ring-[#0B1020]">
                    {unreadCount}
                  </span>
                )}
              </button>

              <AnimatePresence>
                {notificationsOpen && (
                  <motion.div
                    key="notifications-popover"
                    initial={{ opacity: 0, y: -6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.98 }}
                    transition={{
                      duration: motionTokens.durationFast,
                      ease: motionTokens.easeOutExpo,
                    }}
                    role="dialog"
                    aria-label="In-app notifications"
                    className="fixed inset-x-3 top-16 sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-[404px] sm:max-w-[calc(100vw-2rem)] bg-white dark:bg-[#151C2E] border border-slate-200/90 dark:border-white/[0.11] rounded-2xl shadow-2xl dark:shadow-[0_28px_64px_-14px_rgba(0,0,0,0.82)] overflow-hidden z-40"
                  >
                    {/* Panel Header */}
                    <div className="px-4 py-3.5 border-b border-slate-200/80 dark:border-white/[0.075] space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900 dark:text-[#F8FAFC]">
                            Notifications
                          </span>
                          <span className="text-xs text-slate-500 dark:text-[#94A3B8] font-mono tabular-nums">
                            · {unreadCount} unread
                          </span>
                        </div>
                        {notifications.length > 0 && (
                          <div className="flex items-center gap-2.5 text-[11px]">
                            <button
                              type="button"
                              disabled={notificationsBusy || unreadCount === 0}
                              onClick={onMarkAllNotificationsRead}
                              className="inline-flex items-center gap-1 font-medium text-violet-700 dark:text-[#A78BFA] hover:text-violet-900 dark:hover:text-white transition-colors disabled:opacity-40"
                            >
                              <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                              Read all
                            </button>
                            <button
                              type="button"
                              disabled={notificationsBusy}
                              onClick={onClearAllNotifications}
                              className="inline-flex items-center gap-1 font-medium text-slate-500 dark:text-[#94A3B8] hover:text-rose-600 dark:hover:text-[#F87171] transition-colors disabled:opacity-40"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              Clear
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Categorized Notification Filter Tabs */}
                      <div
                        role="group"
                        aria-label="Filter notifications by category"
                        className="grid grid-cols-4 items-center p-1 rounded-xl bg-slate-100 dark:bg-[#0B1020] border border-slate-200/80 dark:border-white/[0.07]"
                      >
                        {(
                          [
                            { id: 'all', label: 'All', count: notificationCounts.all },
                            { id: 'unread', label: 'Unread', count: notificationCounts.unread },
                            { id: 'budgets', label: 'Budgets', count: notificationCounts.budgets },
                            { id: 'activity', label: 'Activity', count: notificationCounts.activity },
                          ] as const
                        ).map((tab) => {
                          const active = notificationTab === tab.id;
                          return (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => setNotificationTab(tab.id)}
                              aria-pressed={active}
                              className={`px-2 py-1.5 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap truncate ${
                                active
                                  ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1B243B] dark:text-[#F8FAFC]'
                                  : 'text-slate-600 hover:text-slate-900 dark:text-[#94A3B8] dark:hover:text-white'
                              }`}
                            >
                              {tab.label}
                              {tab.count > 0 ? ` (${tab.count})` : ''}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Notification List */}
                    {visibleNotifications.length === 0 ? (
                      <div className="px-5 py-10 text-center space-y-2">
                        <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/[0.08] flex items-center justify-center mx-auto text-slate-400 dark:text-[#94A3B8]">
                          <BellOff className="w-4 h-4" aria-hidden="true" />
                        </div>
                        <p className="text-xs font-semibold text-slate-900 dark:text-[#F8FAFC]">
                          {notificationTab === 'unread'
                            ? 'All caught up'
                            : notificationTab === 'budgets'
                            ? 'No budget alerts'
                            : notificationTab === 'activity'
                            ? 'No recent activity alerts'
                            : 'No notifications yet'}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] leading-relaxed max-w-[260px] mx-auto">
                          {notificationTab === 'unread'
                            ? 'You have reviewed all recent notifications.'
                            : 'Alerts for budget thresholds, goal milestones, transactions, and AI insights appear here.'}
                        </p>
                      </div>
                    ) : (
                      <ul className="divide-y divide-slate-200/80 dark:divide-white/[0.06] max-h-[380px] overflow-y-auto">
                        {visibleNotifications.map((item) => {
                          const isUnread = !item.read;
                          const Icon =
                            item.type === 'budget_exceeded'
                              ? AlertCircle
                              : item.type === 'budget_approaching'
                              ? AlertTriangle
                              : item.type === 'goal_deadline'
                              ? CalendarClock
                              : item.type === 'transaction_activity'
                              ? ArrowLeftRight
                              : Sparkles;
                          const iconClass =
                            item.type === 'budget_exceeded'
                              ? 'text-rose-600 dark:text-[#F87171]'
                              : item.type === 'budget_approaching'
                              ? 'text-amber-600 dark:text-[#F59E0B]'
                              : item.type === 'goal_deadline'
                              ? 'text-violet-600 dark:text-[#A78BFA]'
                              : item.type === 'transaction_activity'
                              ? 'text-emerald-600 dark:text-[#22C55E]'
                              : 'text-sky-600 dark:text-[#38BDF8]';

                          return (
                            <li
                              key={item.id}
                              className={`transition-colors ${
                                isUnread
                                  ? 'bg-violet-50/60 dark:bg-[#8B5CF6]/[0.08]'
                                  : 'bg-transparent opacity-85'
                              }`}
                            >
                              <div className="px-4 py-3 hover:bg-slate-50 dark:hover:bg-white/[0.03] flex items-start gap-3">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (isUnread) {
                                      onMarkNotificationRead(item.id, true);
                                    }
                                    onNavigate(item.targetRoute);
                                    setNotificationsOpen(false);
                                  }}
                                  className="flex-1 text-left flex items-start gap-3 min-w-0"
                                >
                                  <Icon
                                    className={`w-4 h-4 mt-0.5 shrink-0 ${iconClass}`}
                                    aria-hidden="true"
                                  />
                                  <div className="min-w-0 flex-1 space-y-1">
                                    <p
                                      className={`text-xs leading-snug truncate ${
                                        isUnread
                                          ? 'font-semibold text-slate-900 dark:text-[#F8FAFC]'
                                          : 'font-medium text-slate-700 dark:text-[#CBD5E1]'
                                      }`}
                                    >
                                      {item.title}
                                    </p>
                                    <p className="text-[11px] text-slate-600 dark:text-[#94A3B8] leading-relaxed">
                                      {item.message}
                                    </p>
                                    <div className="flex items-center gap-2 text-[10px] text-slate-400 dark:text-[#64748B] font-mono tabular-nums">
                                      <span>{formatNotificationTime(item.createdAt)}</span>
                                      <span aria-hidden="true">·</span>
                                      <span
                                        className={
                                          isUnread
                                            ? 'text-violet-700 dark:text-[#A78BFA] font-sans font-medium'
                                            : 'font-sans'
                                        }
                                      >
                                        {isUnread ? 'Unread' : 'Read'}
                                      </span>
                                    </div>
                                  </div>
                                </button>

                                <div className="flex items-center gap-0.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onMarkNotificationRead(item.id, isUnread);
                                    }}
                                    title={isUnread ? 'Mark as read' : 'Mark as unread'}
                                    aria-label={
                                      isUnread
                                        ? `Mark "${item.title}" as read`
                                        : `Mark "${item.title}" as unread`
                                    }
                                    className={`min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg transition-colors ${
                                      isUnread
                                        ? 'text-violet-700 dark:text-[#A78BFA] hover:text-violet-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/[0.08]'
                                        : 'text-slate-400 dark:text-[#64748B] hover:text-slate-700 dark:hover:text-[#CBD5E1] hover:bg-slate-100 dark:hover:bg-white/[0.06]'
                                    }`}
                                  >
                                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onClearNotification(item.id);
                                    }}
                                    title="Clear notification"
                                    aria-label={`Clear "${item.title}"`}
                                    className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-400 dark:text-[#64748B] hover:text-rose-600 dark:hover:text-[#F87171] hover:bg-rose-50 dark:hover:bg-[#F87171]/15 transition-colors"
                                  >
                                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                                  </button>
                                </div>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}

                    {/* Footer Storage Context */}
                    <div className="px-4 py-2.5 border-t border-slate-200/80 dark:border-white/[0.07] bg-slate-50 dark:bg-[#111827] text-[11px] text-slate-500 dark:text-[#94A3B8] flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setNotificationsOpen(false);
                          onNavigate('settings');
                        }}
                        className="text-violet-700 dark:text-[#A78BFA] hover:underline font-medium"
                      >
                        Notification preferences
                      </button>
                      <span className="font-mono tabular-nums">{notifications.length}/50</span>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Profile Trigger & Animated Popover */}
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((prev) => !prev);
                  setNotificationsOpen(false);
                }}
                aria-label="Account and workspace profile"
                aria-expanded={profileOpen}
                className="flex items-center justify-center gap-2 px-1.5 md:pr-2.5 py-1 rounded-xl hover:bg-slate-100 dark:hover:bg-white/[0.06] border border-transparent hover:border-slate-200/80 dark:hover:border-white/[0.09] transition-colors min-h-[40px] min-w-[40px]"
              >
                {user?.photoURL && /^https:\/\//i.test(user.photoURL) ? (
                  <img
                    src={user.photoURL}
                    alt={displayName}
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 rounded-full object-cover border border-slate-200 dark:border-white/[0.12]"
                  />
                ) : (
                  <span className="w-7 h-7 rounded-full bg-violet-100 dark:bg-[#8B5CF6]/20 border border-violet-200 dark:border-[#8B5CF6]/35 flex items-center justify-center text-[11px] font-semibold text-violet-700 dark:text-[#C4B5FD]">
                    {user ? (
                      userInitials
                    ) : (
                      <UserIcon className="w-3.5 h-3.5 text-slate-500 dark:text-[#94A3B8]" />
                    )}
                  </span>
                )}
                <span className="hidden md:inline text-xs font-medium text-slate-700 dark:text-[#E2E8F0] max-w-[125px] truncate">
                  {displayName}
                </span>
              </button>

              <AnimatePresence>
                {profileOpen && (
                  <motion.div
                    key="profile-popover"
                    initial={{ opacity: 0, y: -6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.98 }}
                    transition={{
                      duration: motionTokens.durationFast,
                      ease: motionTokens.easeOutExpo,
                    }}
                    role="dialog"
                    aria-label="Account menu"
                    className="fixed inset-x-3 top-16 sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-72 bg-white dark:bg-[#151C2E] border border-slate-200/90 dark:border-white/[0.11] rounded-2xl shadow-2xl dark:shadow-[0_28px_64px_-14px_rgba(0,0,0,0.82)] p-4 space-y-4 z-40"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-900 dark:text-[#F8FAFC] truncate">
                          {displayName}
                        </p>
                        <Badge tone={dataMode === 'live' ? 'green' : 'violet'}>
                          {dataMode === 'live' ? 'Cloud' : 'Sample'}
                        </Badge>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-[#94A3B8] truncate">
                        {user
                          ? user.email
                          : 'Sign in or create an account to save privately'}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-slate-200/80 dark:border-white/[0.075] space-y-1.5">
                      <div className="flex items-center justify-between gap-3">
                        <label
                          htmlFor="profile-currency-select"
                          className="text-xs text-slate-700 dark:text-[#CBD5E1]"
                        >
                          Display Currency
                        </label>
                        <select
                          id="profile-currency-select"
                          value={currency}
                          onChange={(e) =>
                            void changeCurrency(e.target.value as CurrencyCode)
                          }
                          className="bg-slate-50 dark:bg-[#0B1020] border border-slate-300 dark:border-white/[0.11] rounded-lg px-2.5 py-1 text-xs text-slate-900 dark:text-[#F8FAFC] font-mono focus:border-[#8B5CF6] focus:outline-none"
                        >
                          {CURRENCY_OPTIONS.map((opt) => (
                            <option key={opt.code} value={opt.code}>
                              {opt.code} ({opt.symbol})
                            </option>
                          ))}
                        </select>
                      </div>
                      <p className="text-[10px] text-slate-500 dark:text-[#64748B]">
                        Display symbol only; does not convert amounts.
                      </p>
                    </div>

                    <div className="pt-3 border-t border-slate-200/80 dark:border-white/[0.075] space-y-1">
                      <button
                        type="button"
                        onClick={() => {
                          setProfileOpen(false);
                          onNavigate('settings');
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-[#CBD5E1] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
                      >
                        <Settings
                          className="w-3.5 h-3.5 text-slate-500 dark:text-[#94A3B8]"
                          aria-hidden="true"
                        />
                        Profile &amp; Settings
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setProfileOpen(false);
                          onOpenLanding();
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-[#CBD5E1] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
                      >
                        <Globe
                          className="w-3.5 h-3.5 text-slate-500 dark:text-[#94A3B8]"
                          aria-hidden="true"
                        />
                        View Product Home
                      </button>

                      {user ? (
                        <button
                          type="button"
                          disabled={authBusy}
                          onClick={requestSignOut}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-rose-600 dark:text-[#FCA5A5] hover:bg-rose-50 dark:hover:bg-[#F87171]/12 transition-colors disabled:opacity-50"
                        >
                          <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                          {authBusy ? 'Signing out...' : 'Sign Out'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setProfileOpen(false);
                            onSignInClick();
                          }}
                          className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-medium text-white bg-gradient-to-b from-[#8B5CF6] to-[#7C3AED] hover:from-[#956AF8] hover:to-[#8445F2] transition-colors"
                        >
                          <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                          Sign In / Create Account
                        </button>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        {/* Main Scrollable Viewport with Smooth Framer Motion Route Transitions */}
        <main
          id="main-content"
          className="flex-1 w-full max-w-[1400px] 2xl:max-w-[1520px] mx-auto px-3.5 sm:px-6 lg:px-8 pt-5 sm:pt-7 pb-[calc(5.25rem+env(safe-area-inset-bottom))] lg:pb-12"
        >
          <AnimatePresence mode="wait">
            <PageTransition key={activeRoute}>{children}</PageTransition>
          </AnimatePresence>
        </main>
      </div>

      {/* Animated Mobile Slide-Over Navigation Drawer */}
      <AnimatePresence>
        {mobileDrawerOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            <motion.div
              key="mobile-drawer-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 bg-slate-950/60 dark:bg-[#050814]/82 backdrop-blur-sm"
              onClick={() => setMobileDrawerOpen(false)}
              aria-hidden="true"
            />
            <motion.aside
              key="mobile-drawer-panel"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{
                duration: 0.24,
                ease: motionTokens.easeOutExpo,
              }}
              aria-label="Mobile navigation drawer"
              className="relative z-10 w-72 max-w-[85vw] bg-white dark:bg-[#111827] border-r border-slate-200 dark:border-white/[0.08] h-full flex flex-col justify-between p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
            >
              <div className="space-y-4 overflow-y-auto pr-0.5">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200/80 dark:border-white/[0.07]">
                  <BrandLogo size="sm" />
                  <button
                    type="button"
                    onClick={() => setMobileDrawerOpen(false)}
                    aria-label="Close navigation menu"
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                <nav className="space-y-4" aria-label="All workspace sections">
                  {NAV_GROUPS.map((group) => {
                    const items = NAV_ITEMS.filter((item) => item.group === group.id);
                    return (
                      <div key={group.id} className="space-y-1">
                        <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.09em] text-slate-400 dark:text-[#64748B]">
                          {group.heading}
                        </p>
                        {items.map((item) => {
                          const Icon = item.icon;
                          const isActive = activeRoute === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                onNavigate(item.id);
                                setMobileDrawerOpen(false);
                              }}
                              aria-current={isActive ? 'page' : undefined}
                              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors min-h-[44px] ${
                                isActive
                                  ? 'bg-violet-50 text-violet-900 ring-1 ring-inset ring-violet-200/90 dark:bg-[#8B5CF6]/[0.16] dark:text-[#F8FAFC] dark:ring-[#8B5CF6]/30'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-[#94A3B8] dark:hover:text-white dark:hover:bg-white/[0.05]'
                              }`}
                            >
                              <Icon
                                className={`w-4 h-4 shrink-0 ${
                                  isActive
                                    ? 'text-violet-600 dark:text-[#A78BFA]'
                                    : 'text-slate-400 dark:text-[#64748B]'
                                }`}
                                aria-hidden="true"
                              />
                              <span>{item.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </nav>
              </div>

              <div className="pt-3 border-t border-slate-200/80 dark:border-white/[0.07] space-y-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setMobileDrawerOpen(false);
                    onOpenLanding();
                  }}
                  className="w-full min-h-[44px] flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium text-slate-700 dark:text-[#CBD5E1] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                >
                  <Globe className="w-4 h-4 text-slate-500 dark:text-[#94A3B8]" aria-hidden="true" />
                  Product Home
                </button>
                {user ? (
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={requestSignOut}
                    className="w-full min-h-[44px] flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium text-rose-600 dark:text-[#FCA5A5] hover:bg-rose-50 dark:hover:bg-[#F87171]/12 disabled:opacity-50"
                  >
                    <LogOut className="w-4 h-4" aria-hidden="true" />
                    {authBusy ? 'Signing out...' : 'Sign Out'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileDrawerOpen(false);
                      onSignInClick();
                    }}
                    className="w-full min-h-[44px] flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-medium text-white bg-gradient-to-b from-[#8B5CF6] to-[#7C3AED]"
                  >
                    <LogIn className="w-4 h-4" aria-hidden="true" />
                    Sign In
                  </button>
                )}
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Compact Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile bottom navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 min-h-14 pb-[env(safe-area-inset-bottom)] bg-white/92 dark:bg-[#111827]/94 backdrop-blur-xl border-t border-slate-200/80 dark:border-white/[0.075] px-1"
      >
        <div className="grid grid-cols-5 h-14 max-w-md mx-auto">
          {MOBILE_PRIMARY_ROUTES.map((routeId) => {
            const item = NAV_ITEMS.find((n) => n.id === routeId)!;
            const Icon = item.icon;
            const isActive = activeRoute === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center gap-1 min-h-[48px] min-w-0 px-0.5 transition-colors ${
                  isActive
                    ? 'text-violet-700 dark:text-[#A78BFA]'
                    : 'text-slate-500 hover:text-slate-900 dark:text-[#94A3B8] dark:hover:text-white'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="mobile-tab-indicator"
                    transition={motionTokens.springSnappy}
                    className="absolute top-0 left-1/2 -translate-x-1/2 w-6 h-[2.5px] rounded-full bg-violet-600 dark:bg-[#8B5CF6]"
                    aria-hidden="true"
                  />
                )}
                <Icon className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                <span className="text-[10px] font-medium tracking-tight leading-none truncate max-w-full">
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Sign Out Confirmation Modal */}
      <Modal
        open={signOutConfirmOpen}
        title="Sign out of SpendSense AI?"
        subtitle="You can sign back in anytime to access your saved Firestore workspace."
        onClose={() => setSignOutConfirmOpen(false)}
      >
        <div className="space-y-5">
          <p className="text-sm text-slate-600 dark:text-[#CBD5E1] leading-relaxed">
            Your recorded transactions, budgets, savings goals, notifications, and preferences stay safely stored under{' '}
            <span className="font-medium text-slate-900 dark:text-[#F8FAFC]">
              {user?.email || 'your account'}
            </span>
            .
          </p>
          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
            <Button
              variant="outline"
              onClick={() => setSignOutConfirmOpen(false)}
              disabled={authBusy}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              leftIcon={<LogOut className="w-4 h-4" />}
              onClick={() => void confirmSignOut()}
              disabled={authBusy}
            >
              {authBusy ? 'Signing out...' : 'Confirm Sign Out'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
