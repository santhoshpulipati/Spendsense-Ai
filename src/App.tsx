import { AnimatePresence, MotionConfig } from 'motion/react';
import { useCallback, useEffect, useState } from 'react';
import { EmailVerificationBanner } from './components/auth/EmailVerificationBanner';
import { AuthLoadingScreen, ProtectedRoute } from './components/auth/ProtectedRoute';
import { BudgetFormModal } from './components/budgets/BudgetFormModal';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { ErrorBanner, ToastNotice } from './components/common/StateFeedback';
import { GoalFormModal, type GoalDraftPrefill } from './components/goals/GoalFormModal';
import { AppShell } from './components/layout/AppShell';
import { TransactionFormModal } from './components/transactions/TransactionFormModal';
import { FinanceDataProvider, useFinanceDataContext } from './context/FinanceDataContext';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { useFinanceData } from './hooks/useFinanceData';
import { useInsights } from './hooks/useInsights';
import { useNotifications } from './hooks/useNotifications';
import {
  DASHBOARD_PATHS,
  isPrivatePath,
  resolveDashboardSection,
  useRouter,
} from './hooks/useRouter';
import { AssistantPage } from './pages/AssistantPage';
import { BudgetsPage } from './pages/BudgetsPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { GoalsPage } from './pages/GoalsPage';
import { InsightsPage } from './pages/InsightsPage';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { OverviewPage } from './pages/OverviewPage';
import { ReportsPage } from './pages/ReportsPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { SettingsPage } from './pages/SettingsPage';
import { SignUpPage } from './pages/SignUpPage';
import { SimulatorPage } from './pages/SimulatorPage';
import { SmartSnapPage } from './pages/SmartSnapPage';
import { TransactionsPage } from './pages/TransactionsPage';
import type {
  AppRoute,
  Budget,
  DateFilterPreset,
  InsightFocusArea,
  SavingsGoal,
  Transaction,
  TransactionInput,
  TransactionType,
} from './types/finance';

const ALLOWED_REDIRECT_PATHS = new Set<string>(Object.values(DASHBOARD_PATHS));

function resolveSafeRedirect(raw: string | null): string {
  if (!raw || raw.includes('\\') || raw.includes('//')) {
    return DASHBOARD_PATHS.overview;
  }
  const normalized = raw.replace(/\/+$/, '') || '/';
  if (ALLOWED_REDIRECT_PATHS.has(normalized)) {
    return normalized;
  }
  return DASHBOARD_PATHS.overview;
}

function DashboardWorkspaceContent({
  isPreview,
  activeRoute,
  onSelectSection,
  onOpenLanding,
  onNavigateLogin,
  onAfterSignOut,
}: {
  isPreview: boolean;
  activeRoute: AppRoute;
  onSelectSection: (route: AppRoute) => void;
  onOpenLanding: () => void;
  onNavigateLogin: () => void;
  onAfterSignOut: () => void;
}) {
  const { authError, clearAuthError, dateFormat } = useAuth();
  const finance = useFinanceDataContext();
  const insights = useInsights();
  const [settingsNotice, setSettingsNotice] = useState<string | null>(null);
  const notificationCenter = useNotifications({
    forceSamplePreview: isPreview,
    financeLoading: finance.loading,
    transactions: finance.transactions,
    budgets: finance.budgets,
    goals: finance.goals,
    currency: finance.currency,
  });

  // Automatically invalidate cached AI insights whenever Firestore transactions or budgets change
  useEffect(() => {
    insights.clear();
  }, [finance.dataSyncSignature, insights.clear]);

  useEffect(() => {
    if (!settingsNotice) return;
    const timer = window.setTimeout(() => setSettingsNotice(null), 3500);
    return () => window.clearTimeout(timer);
  }, [settingsNotice]);

  // Form modal states
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txDefaultType, setTxDefaultType] = useState<TransactionType>('expense');
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState<Budget | null>(null);
  const [budgetDefaultMonth, setBudgetDefaultMonth] = useState<string | undefined>(
    undefined
  );

  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null);
  const [goalPrefill, setGoalPrefill] = useState<GoalDraftPrefill | null>(null);

  const handleOpenAddTransaction = (defaultType: TransactionType = 'expense') => {
    setEditingTx(null);
    setTxDefaultType(defaultType);
    setTxModalOpen(true);
  };

  const handleOpenEditTransaction = (tx: Transaction) => {
    setEditingTx(tx);
    setTxDefaultType(tx.type);
    setTxModalOpen(true);
  };

  const handleTransactionSubmit = async (
    input: TransactionInput,
    editingId?: string
  ): Promise<void> => {
    if (editingId) {
      await finance.editTransaction(editingId, input);
      notificationCenter.notifyTransactionEvent('edited', {
        title: input.title,
        amount: input.amount,
        type: input.type,
        category: input.category,
      });
      insights.clear();
    } else {
      await finance.addTransaction(input);
      notificationCenter.notifyTransactionEvent('added', {
        title: input.title,
        amount: input.amount,
        type: input.type,
        category: input.category,
      });
      insights.clear();
    }
  };

  const handleTransactionDelete = async (id: string) => {
    const existing = finance.transactions.find((t) => t.id === id);
    await finance.removeTransaction(id);
    if (existing) {
      notificationCenter.notifyTransactionEvent('deleted', {
        title: existing.title,
        amount: existing.amount,
        type: existing.type,
        category: existing.category,
      });
    }
    insights.clear();
  };

  const handleOpenAddBudget = (preferredMonthKey?: string) => {
    setEditingBudget(null);
    setBudgetDefaultMonth(preferredMonthKey);
    setBudgetModalOpen(true);
  };

  const handleOpenEditBudget = (budget: Budget) => {
    setEditingBudget(budget);
    setBudgetDefaultMonth(budget.monthKey);
    setBudgetModalOpen(true);
  };

  const handleBudgetSubmit = async (
    input: Parameters<typeof finance.saveBudget>[0],
    existingId?: string
  ) => {
    await finance.saveBudget(input, existingId);
    insights.clear();
  };

  const handleBudgetDelete = async (budgetId: string) => {
    await finance.removeBudget(budgetId);
    insights.clear();
  };

  const handleOpenAddGoal = (prefill?: GoalDraftPrefill) => {
    setEditingGoal(null);
    setGoalPrefill(prefill ?? null);
    setGoalModalOpen(true);
  };

  const handleOpenEditGoal = (goal: SavingsGoal) => {
    setEditingGoal(goal);
    setGoalPrefill(null);
    setGoalModalOpen(true);
  };

  const handleGoalSubmit = async (
    input: Parameters<typeof finance.saveGoal>[0],
    existingId?: string
  ) => {
    await finance.saveGoal(input, existingId);
    insights.clear();
  };

  const handleGoalContribute = async (goal: SavingsGoal, amount: number) => {
    await finance.contributeToGoal(goal, amount);
    insights.clear();
  };

  const handleGoalDelete = async (goalId: string) => {
    await finance.removeGoal(goalId);
    insights.clear();
  };

  const handleSelectDatePreset = useCallback(
    (preset: DateFilterPreset) => {
      finance.setPresetFilter(preset);
      insights.clear();
    },
    [finance.setPresetFilter, insights.clear]
  );

  const handleChangeCustomDateRange = useCallback(
    (startDate: string, endDate: string) => {
      finance.setCustomDateRange(startDate, endDate);
      insights.clear();
    },
    [finance.setCustomDateRange, insights.clear]
  );

  const handleGenerateInsights = async (
    overrideFocus?: InsightFocusArea,
    forceRefresh = false
  ) => {
    const ok = await insights.generate(
      {
        summary: finance.summary,
        categoryBreakdown: finance.categoryBreakdown,
        goals: finance.goals,
        transactions: finance.filteredTransactions,
        currency: finance.currency,
        dataMode: finance.dataMode,
      },
      overrideFocus,
      { forceRefresh }
    );
    if (ok) {
      notificationCenter.notifyInsightReady(finance.summary.activeMonthLabel);
    }
  };

  return (
    <AppShell
      activeRoute={activeRoute}
      onNavigate={onSelectSection}
      onOpenLanding={onOpenLanding}
      onSignInClick={onNavigateLogin}
      onAfterSignOut={onAfterSignOut}
      dataMode={finance.dataMode}
      currency={finance.currency}
      activeMonthLabel={finance.summary.activeMonthLabel}
      notifications={notificationCenter.notifications}
      unreadCount={notificationCenter.unreadCount}
      notificationsBusy={notificationCenter.busy}
      onMarkNotificationRead={(id, read) => void notificationCenter.markAsRead(id, read)}
      onMarkAllNotificationsRead={() => void notificationCenter.markAllRead()}
      onClearNotification={(id) => void notificationCenter.clearNotification(id)}
      onClearAllNotifications={() => void notificationCenter.clearAllNotifications()}
      transactions={finance.transactions}
      budgets={finance.budgets}
      goals={finance.goals}
    >
      <div className="space-y-6">
        {!isPreview && <EmailVerificationBanner />}
        {authError && <ErrorBanner message={authError} onDismiss={clearAuthError} />}
        {finance.dataError && <ErrorBanner message={finance.dataError} />}
        {notificationCenter.notificationError && (
          <ErrorBanner
            message={notificationCenter.notificationError}
            onDismiss={notificationCenter.dismissNotificationError}
          />
        )}

        {activeRoute === 'overview' && (
          <OverviewPage
            loading={finance.loading}
            dataMode={finance.dataMode}
            isAccountEmpty={finance.isAccountEmpty}
            dateFilter={finance.dateFilter}
            comparisonLabel={finance.resolvedRange.comparisonLabel}
            currency={finance.currency}
            summary={finance.summary}
            cashflowSeries={finance.cashflowSeries}
            spendingTrendMonthly={finance.spendingTrendMonthly}
            spendingTrendPeriod={finance.spendingTrendPeriod}
            categoryBreakdown={finance.categoryBreakdown}
            filteredTransactions={finance.filteredTransactions}
            allTransactions={finance.transactions}
            budgets={finance.budgets}
            allTransactionsCount={finance.transactions.length}
            goals={finance.goals}
            insightResult={insights.result}
            insightLoading={insights.loading}
            insightError={insights.error}
            onSelectDatePreset={handleSelectDatePreset}
            onChangeCustomDateRange={handleChangeCustomDateRange}
            onGenerateInsight={() => handleGenerateInsights('overview')}
            onNavigate={onSelectSection}
            onAddTransaction={handleOpenAddTransaction}
            onAddBudget={handleOpenAddBudget}
            onAddGoal={() => handleOpenAddGoal()}
            onResetSamplePreview={finance.resetSyntheticPreview}
            onSignIn={onNavigateLogin}
          />
        )}

        {activeRoute === 'transactions' && (
          <TransactionsPage
            loading={finance.loading}
            transactions={finance.transactions}
            currency={finance.currency}
            mutating={finance.mutating}
            canLoadMore={finance.canLoadMoreTransactions}
            onLoadMore={finance.loadMoreTransactions}
            onAdd={handleOpenAddTransaction}
            onEdit={handleOpenEditTransaction}
            onDelete={handleTransactionDelete}
            onOpenSmartSnap={() => onSelectSection('smartsnap')}
          />
        )}

        {activeRoute === 'smartsnap' && (
          <SmartSnapPage
            dataMode={finance.dataMode}
            transactions={finance.transactions}
            mutating={finance.mutating}
            onSaveTransaction={(input) => handleTransactionSubmit(input)}
            onNavigate={onSelectSection}
          />
        )}

        {activeRoute === 'budgets' && (
          <BudgetsPage
            loading={finance.loading}
            budgets={finance.budgets}
            transactions={finance.transactions}
            currency={finance.currency}
            mutating={finance.mutating}
            onAddBudget={handleOpenAddBudget}
            onEditBudget={handleOpenEditBudget}
            onDeleteBudget={handleBudgetDelete}
          />
        )}

        {activeRoute === 'goals' && (
          <GoalsPage
            loading={finance.loading}
            goals={finance.goals}
            currency={finance.currency}
            mutating={finance.mutating}
            onAddGoal={handleOpenAddGoal}
            onEditGoal={handleOpenEditGoal}
            onContribute={handleGoalContribute}
            onDeleteGoal={handleGoalDelete}
          />
        )}

        {activeRoute === 'simulator' && (
          <SimulatorPage
            loading={finance.loading}
            summary={finance.summary}
            categoryBreakdown={finance.categoryBreakdown}
            goals={finance.goals}
            currency={finance.currency}
          />
        )}

        {activeRoute === 'reports' && (
          <ReportsPage
            loading={finance.loading}
            transactions={finance.transactions}
            budgets={finance.budgets}
            currency={finance.currency}
            dataMode={finance.dataMode}
            onAddTransaction={handleOpenAddTransaction}
            onReportExported={notificationCenter.notifyReportReady}
          />
        )}

        {activeRoute === 'insights' && (
          <InsightsPage
            dataMode={finance.dataMode}
            currency={finance.currency}
            dateFilter={finance.dateFilter}
            comparisonLabel={finance.resolvedRange.comparisonLabel}
            summary={finance.summary}
            categoryBreakdown={finance.categoryBreakdown}
            spendingTrendPeriod={finance.spendingTrendPeriod}
            spendingTrendMonthly={finance.spendingTrendMonthly}
            goals={finance.goals}
            transactions={finance.filteredTransactions}
            allTransactionsCount={finance.transactions.length}
            isAccountEmpty={finance.isAccountEmpty}
            dataLoading={finance.loading}
            focusArea={insights.focusArea}
            result={insights.result}
            dataBasis={insights.dataBasis}
            loading={insights.loading}
            error={insights.error}
            errorCode={insights.errorCode}
            retryCooldownSec={insights.retryCooldownSec}
            onSelectDatePreset={handleSelectDatePreset}
            onChangeCustomDateRange={handleChangeCustomDateRange}
            onGenerate={handleGenerateInsights}
            onAddTransaction={handleOpenAddTransaction}
            onNavigate={onSelectSection}
          />
        )}

        {activeRoute === 'assistant' && (
          <AssistantPage
            dataMode={finance.dataMode}
            currency={finance.currency}
            dataLoading={finance.loading}
            isAccountEmpty={finance.isAccountEmpty}
            transactions={finance.transactions}
            budgets={finance.budgets}
            goals={finance.goals}
            summary={finance.summary}
            categoryBreakdown={finance.categoryBreakdown}
            spendingTrendMonthly={finance.spendingTrendMonthly}
            onAddTransaction={handleOpenAddTransaction}
            onNavigate={onSelectSection}
          />
        )}

        {activeRoute === 'settings' && (
          <SettingsPage
            dataMode={finance.dataMode}
            transactionCount={finance.transactions.length}
            budgetCount={finance.budgets.length}
            goalCount={finance.goals.length}
            onSignInClick={onNavigateLogin}
            onAfterSignOut={onAfterSignOut}
            onAfterDeleteAccount={onOpenLanding}
            onPreferenceSaved={setSettingsNotice}
          />
        )}
      </div>

      {/* Hidden reactivity anchor so dateFormat changes trigger immediate view refresh */}
      <span className="sr-only" data-date-format={dateFormat} aria-hidden="true" />

      {/* Form Modals */}
      <TransactionFormModal
        open={txModalOpen}
        editingTransaction={editingTx}
        defaultType={txDefaultType}
        currency={finance.currency}
        submitting={finance.mutating}
        onClose={() => setTxModalOpen(false)}
        onSubmit={handleTransactionSubmit}
      />

      <BudgetFormModal
        open={budgetModalOpen}
        editingBudget={editingBudget}
        existingBudgets={finance.budgets}
        defaultMonthKey={budgetDefaultMonth || finance.summary.activeMonthKey}
        currency={finance.currency}
        submitting={finance.mutating}
        onClose={() => setBudgetModalOpen(false)}
        onSubmit={handleBudgetSubmit}
      />

      <GoalFormModal
        open={goalModalOpen}
        editingGoal={editingGoal}
        prefill={goalPrefill}
        currency={finance.currency}
        submitting={finance.mutating}
        onClose={() => setGoalModalOpen(false)}
        onSubmit={handleGoalSubmit}
      />

      {/* Feedback Toast */}
      <AnimatePresence>
        {finance.notice ? (
          <ToastNotice
            key="finance-toast"
            type={finance.notice.type}
            message={finance.notice.message}
            onDismiss={finance.dismissNotice}
          />
        ) : settingsNotice ? (
          <ToastNotice
            key="settings-toast"
            type="success"
            message={settingsNotice}
            onDismiss={() => setSettingsNotice(null)}
          />
        ) : null}
      </AnimatePresence>
    </AppShell>
  );
}

function DashboardWorkspace(props: {
  isPreview: boolean;
  activeRoute: AppRoute;
  onSelectSection: (route: AppRoute) => void;
  onOpenLanding: () => void;
  onNavigateLogin: () => void;
  onAfterSignOut: () => void;
}) {
  return (
    <FinanceDataProvider isPreview={props.isPreview}>
      <DashboardWorkspaceContent {...props} />
    </FinanceDataProvider>
  );
}

function SpendSenseApplication() {
  const { user, authReady, clearAuthError } = useAuth();
  const { pathname, searchParams, navigate } = useRouter();
  const [previewSection, setPreviewSection] = useState<AppRoute>('overview');

  // Preview sample summary for the landing page hero/dashboard showcase
  const landingSample = useFinanceData(true);

  const redirectTarget = resolveSafeRedirect(searchParams.get('redirect'));
  const hasRedirectQuery = Boolean(searchParams.get('redirect'));

  // Handle Firebase email action links landing on root (e.g., /?mode=resetPassword&oobCode=...)
  useEffect(() => {
    const mode = searchParams.get('mode');
    const oobCode = searchParams.get('oobCode');
    if (mode === 'resetPassword' && oobCode && pathname !== '/reset-password') {
      navigate(`/reset-password?oobCode=${encodeURIComponent(oobCode)}`, {
        replace: true,
      });
    }
  }, [pathname, searchParams, navigate]);

  const isSignedInUser = Boolean(user && !user.isAnonymous);

  // Redirect already-authenticated users away from /login and /signup into their dashboard
  useEffect(() => {
    if (!authReady || !isSignedInUser) return;
    if (pathname === '/login' || pathname === '/signup') {
      navigate(redirectTarget, { replace: true });
    }
  }, [authReady, isSignedInUser, pathname, redirectTarget, navigate]);

  // Redirect unknown paths cleanly to home
  useEffect(() => {
    const knownPublic =
      pathname === '/' ||
      pathname === '/login' ||
      pathname === '/signup' ||
      pathname === '/forgot-password' ||
      pathname === '/reset-password' ||
      pathname === '/preview';
    if (!knownPublic && !isPrivatePath(pathname)) {
      navigate('/', { replace: true });
    }
  }, [pathname, navigate]);

  const handleNavigateAuth = useCallback(
    (path: string) => {
      clearAuthError();
      navigate(path);
    },
    [clearAuthError, navigate]
  );

  // 1. Login Route
  if (pathname === '/login') {
    if (!authReady) {
      return <AuthLoadingScreen message="Checking your session..." />;
    }
    if (isSignedInUser) {
      return <AuthLoadingScreen message="Opening your dashboard..." />;
    }
    return (
      <LoginPage
        redirectNotice={
          hasRedirectQuery
            ? 'Please sign in to access your private SpendSense AI dashboard.'
            : null
        }
        onSuccessRedirect={() => navigate(redirectTarget, { replace: true })}
        onNavigateSignUp={() => handleNavigateAuth('/signup')}
        onNavigateForgotPassword={() => handleNavigateAuth('/forgot-password')}
        onNavigateHome={() => handleNavigateAuth('/')}
        onExplorePreview={() => handleNavigateAuth('/preview')}
      />
    );
  }

  // 2. Sign Up Route
  if (pathname === '/signup') {
    if (!authReady) {
      return <AuthLoadingScreen message="Checking your session..." />;
    }
    if (isSignedInUser) {
      return <AuthLoadingScreen message="Opening your dashboard..." />;
    }
    return (
      <SignUpPage
        onSuccessRedirect={() => navigate(DASHBOARD_PATHS.overview, { replace: true })}
        onNavigateLogin={() => handleNavigateAuth('/login')}
        onNavigateHome={() => handleNavigateAuth('/')}
        onExplorePreview={() => handleNavigateAuth('/preview')}
      />
    );
  }

  // 3. Forgot Password Route
  if (pathname === '/forgot-password') {
    return (
      <ForgotPasswordPage
        onNavigateLogin={() => handleNavigateAuth('/login')}
        onNavigateResetWithCode={() => handleNavigateAuth('/reset-password')}
        onNavigateHome={() => handleNavigateAuth('/')}
      />
    );
  }

  // 4. Reset Password Route (handles Firebase oobCode links)
  if (pathname === '/reset-password') {
    return (
      <ResetPasswordPage
        initialOobCode={searchParams.get('oobCode')}
        onNavigateLogin={() => handleNavigateAuth('/login')}
        onNavigateForgotPassword={() => handleNavigateAuth('/forgot-password')}
        onNavigateHome={() => handleNavigateAuth('/')}
      />
    );
  }

  // 5. Public Synthetic Sample Preview Route
  if (pathname === '/preview') {
    return (
      <DashboardWorkspace
        isPreview={true}
        activeRoute={previewSection}
        onSelectSection={setPreviewSection}
        onOpenLanding={() => navigate('/')}
        onNavigateLogin={() => handleNavigateAuth('/login')}
        onAfterSignOut={() => navigate('/login', { replace: true })}
      />
    );
  }

  // 6. Protected Private Dashboard Routes (/dashboard and /dashboard/*)
  if (isPrivatePath(pathname)) {
    const activeSection = resolveDashboardSection(pathname);
    return (
      <ProtectedRoute
        currentPath={pathname}
        onRedirectToLogin={(targetUrl) => navigate(targetUrl, { replace: true })}
      >
        <DashboardWorkspace
          key={user?.uid ?? 'guest'}
          isPreview={false}
          activeRoute={activeSection}
          onSelectSection={(route) => navigate(DASHBOARD_PATHS[route])}
          onOpenLanding={() => navigate('/')}
          onNavigateLogin={() => handleNavigateAuth('/login')}
          onAfterSignOut={() => navigate('/login', { replace: true })}
        />
      </ProtectedRoute>
    );
  }

  // 7. Public Landing Page (/)
  return (
    <LandingPage
      summary={landingSample.summary}
      cashflowSeries={landingSample.cashflowSeries}
      categoryBreakdown={landingSample.categoryBreakdown}
      goals={landingSample.goals}
      currency={landingSample.currency}
      isAuthenticated={isSignedInUser}
      onGetStarted={() =>
        navigate(isSignedInUser ? DASHBOARD_PATHS.overview : '/signup')
      }
      onSignIn={() => handleNavigateAuth('/login')}
      onExplorePreview={() => navigate('/preview')}
    />
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ErrorBoundary>
        <AuthProvider>
          <SpendSenseApplication />
        </AuthProvider>
      </ErrorBoundary>
    </MotionConfig>
  );
}
