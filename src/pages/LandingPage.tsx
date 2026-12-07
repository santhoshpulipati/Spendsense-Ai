import {
  ArrowRight,
  BarChart3,
  Check,
  ChevronDown,
  FileBarChart2,
  Menu,
  PiggyBank,
  Play,
  ScanLine,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Target,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import aiInsightsArtwork from '../assets/images/fintech_ai_insights_1796630778083.jpg';
import budgetPlanningArtwork from '../assets/images/fintech_budget_planning_1796630779933.jpg';
import heroBackdropArtwork from '../assets/images/fintech_hero_backdrop_1796630779167.jpg';
import savingsGoalsArtwork from '../assets/images/fintech_savings_goals_1796630780663.jpg';
import { BrandLogo } from '../components/ui/BrandLogo';
import { Button } from '../components/ui/Button';
import { motionTokens } from '../design/tokens';
import { useAuth } from '../hooks/useAuth';
import type {
  CategorySpendPoint,
  CurrencyCode,
  FinancialSummary,
  MonthlyCashflowPoint,
  SavingsGoal,
} from '../types/finance';
import { getChartTheme } from '../utils/chartTheme';
import {
  formatCompactCurrency,
  formatCurrency,
  formatPercent,
} from '../utils/formatters';

interface LandingPageProps {
  summary: FinancialSummary;
  cashflowSeries: MonthlyCashflowPoint[];
  categoryBreakdown: CategorySpendPoint[];
  goals: SavingsGoal[];
  currency: CurrencyCode;
  isAuthenticated: boolean;
  onGetStarted: () => void;
  onSignIn: () => void;
  onExplorePreview: () => void;
}

type PreviewTab = 'cashflow' | 'budgets' | 'insights';
type DemoStepId = 'dashboard' | 'smartsnap' | 'budgets' | 'reports';

const DEMO_STEPS: {
  id: DemoStepId;
  index: string;
  title: string;
  headline: string;
  description: string;
  highlights: string[];
}[] = [
  {
    id: 'dashboard',
    index: '01',
    title: 'Unified Dashboard',
    headline: 'Real-time cashflow, net balance, and savings rate in one workspace',
    description:
      'Every transaction saved in Firestore updates your Overview, Budgets, Reports, and AI Insights simultaneously—with zero spreadsheets to reconcile.',
    highlights: [
      'Instant INR income, expense, surplus, and savings rate tracking',
      '6-month income vs. expense trajectory with interactive tooltips',
      'Clean zero-balance initialization for every new private account',
    ],
  },
  {
    id: 'smartsnap',
    index: '02',
    title: 'SmartSnap AI Scanner',
    headline: 'Photograph or upload a receipt and confirm extracted details in seconds',
    description:
      'Server-side Gemini Vision reads merchant names, Indian Rupee totals, dates, and categories from JPG, PNG, or WEBP receipts—giving you full edit control before saving.',
    highlights: [
      'Supports mobile camera capture and desktop file upload',
      'Editable confirmation form before writing once to Firestore',
      'Automatically syncs across Ledger, Dashboard, Budgets, and Reports',
    ],
  },
  {
    id: 'budgets',
    index: '03',
    title: 'Budget Alerts & AI Insights',
    headline: 'Catch category drift early and model savings scenarios safely',
    description:
      'Set monthly limits per category with automatic 80% warning and 100% exceeded notifications, then run What-If simulations or ask SpendSense AI about your own numbers.',
    highlights: [
      'In-app Notification Center plus optional Gmail OAuth email alerts',
      'Grounded Gemini AI Insights that never invent balances',
      'Interactive What-If Simulator to forecast annual savings impact',
    ],
  },
  {
    id: 'reports',
    index: '04',
    title: 'Financial Report Exports',
    headline: 'Export Daily, Weekly, Monthly, Yearly, or Custom statements anytime',
    description:
      'Filter by date window, transaction type, or specific categories and export branded PDFs with charts, 4-sheet Excel (.xlsx) workbooks, UTF-8 CSVs, or email summaries.',
    highlights: [
      'Printable A4 PDF reports with KPI cards, charts, and full ledger',
      'Formatted Excel workbooks with INR currency cells and budget audits',
      'Persistent Firestore Download History tied to your user account',
    ],
  },
];

const TESTIMONIALS: {
  quote: string;
  name: string;
  role: string;
  organization: string;
  outcome: string;
  initials: string;
}[] = [
  {
    quote:
      'Before SpendSense AI, our household receipts sat in three messaging apps until month-end. Scanning bills with SmartSnap AI and checking category pacing cut our unplanned dining and subscription spend within two billing cycles.',
    name: 'Ananya Deshmukh',
    role: 'Principal Product Manager',
    organization: 'Kestrel Mobility, Bengaluru',
    outcome: '₹14,200/month recovered in discretionary leakage across 90 days',
    initials: 'AD',
  },
  {
    quote:
      'As an independent consultant with uneven invoice dates, I needed clear separation between business expenses and personal savings without handing over bank passwords. Exporting monthly PDF and Excel reports for my CA now takes thirty seconds.',
    name: 'Rohan Kulkarni',
    role: 'Founder & Systems Consultant',
    organization: 'Northstar Advisory, Pune',
    outcome: '4.5 hours saved every month on ledger reconciliation and tax prep',
    initials: 'RK',
  },
  {
    quote:
      'The What-If Simulator and 80% budget alerts turned vague saving intentions into concrete weekly guardrails. Seeing exact months shaved off our home down-payment goal kept both of us consistent all year.',
    name: 'Meera Nair',
    role: 'Staff Frontend Architect',
    organization: 'Veridian Cloud, Hyderabad',
    outcome: 'Emergency reserve funded 4 months ahead of initial target date',
    initials: 'MN',
  },
];

const FAQ_ITEMS: { question: string; answer: string }[] = [
  {
    question: 'Does SpendSense AI require my bank login or account passwords?',
    answer:
      'No. SpendSense AI never asks for bank credentials, net-banking passwords, or OTPs. You record transactions manually or scan receipts via SmartSnap AI, keeping complete ownership of what enters your ledger.',
  },
  {
    question: 'How does SmartSnap AI receipt scanning work?',
    answer:
      'Upload a receipt image or capture one with your mobile camera. Our server-side Gemini Vision route extracts the merchant name, INR amount, transaction date, type, and category, then displays an editable confirmation screen before saving once to your Firestore ledger.',
  },
  {
    question: 'How is my personal financial data secured?',
    answer:
      'Every signed-in user gets a strictly isolated Cloud Firestore path governed by hardened owner-only security rules verified against your Firebase Authentication UID. All Gemini API keys and email delivery routes remain exclusively on the server.',
  },
  {
    question: 'What report formats can I export from SpendSense AI?',
    answer:
      'The Reports & Export Center generates Daily, Weekly, Monthly, Yearly, and Custom date-range statements in branded PDF (with charts and full ledger), multi-sheet Excel (.xlsx) with INR currency formatting, UTF-8 CSV, and optional Gmail delivery.',
  },
  {
    question: 'Do new accounts start with sample data mixed into real balances?',
    answer:
      'Never. Every newly registered account initializes cleanly at ₹0.00 income, ₹0.00 expenses, ₹0.00 balance, and an empty ledger. The synthetic preview workspace stays strictly separate so your personal analytics remain 100% accurate.',
  },
  {
    question: 'Are the AI insights considered licensed financial advice?',
    answer:
      'No. SpendSense AI Insights and SpendSense Assistant provide clear, educational explanations grounded strictly in your tracked income, expenses, budgets, and goals—helping you spot patterns and test scenarios without fabricating numbers.',
  },
];

function ShowcaseArtwork({
  src,
  alt,
  caption,
  fallbackIcon: FallbackIcon,
}: {
  src: string;
  alt: string;
  caption: string;
  fallbackIcon: typeof Sparkles;
}) {
  const [failed, setFailed] = useState(false);

  return (
    <div className="relative h-full min-h-[300px] sm:min-h-[380px] rounded-2xl overflow-hidden bg-[#0B1020] border border-slate-200/80 dark:border-white/[0.08] flex flex-col justify-end">
      {!failed ? (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="absolute inset-0 w-full h-full object-cover"
        />
      ) : (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-br from-[#0F172A] via-[#1E1B4B] to-[#0B1020] flex items-center justify-center"
        >
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#3B82F6]/25 to-[#8B5CF6]/25 border border-white/15 flex items-center justify-center text-[#A78BFA]">
            <FallbackIcon className="w-8 h-8" />
          </div>
        </div>
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B1020]/90 via-[#0B1020]/20 to-transparent"
      />
      <div className="relative z-10 p-5 sm:p-6">
        <p className="text-xs font-medium text-[#CBD5E1] leading-relaxed">{caption}</p>
      </div>
    </div>
  );
}

export function LandingPage({
  summary,
  cashflowSeries,
  categoryBreakdown,
  goals,
  currency,
  isAuthenticated,
  onGetStarted,
  onSignIn,
  onExplorePreview,
}: LandingPageProps) {
  const { resolvedTheme } = useAuth();
  const chartTheme = getChartTheme(resolvedTheme);

  const [previewTab, setPreviewTab] = useState<PreviewTab>('cashflow');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [demoModalOpen, setDemoModalOpen] = useState(false);
  const [activeDemoStep, setActiveDemoStep] = useState<DemoStepId>('dashboard');
  const [heroBgFailed, setHeroBgFailed] = useState(false);

  // Interactive controls inside Budget Planning & Savings Goals showcases
  const [budgetThreshold, setBudgetThreshold] = useState<80 | 90>(80);
  const [extraMonthlyContribution, setExtraMonthlyContribution] = useState<number>(5000);

  const scrollToSection = (id: string) => {
    setMobileNavOpen(false);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const budgetedItems = useMemo(
    () => categoryBreakdown.filter((item) => item.budgetLimit !== null).slice(0, 4),
    [categoryBreakdown]
  );

  const topCategories = useMemo(
    () => categoryBreakdown.filter((item) => item.spent > 0).slice(0, 4),
    [categoryBreakdown]
  );

  const primaryGoal = goals[0] ?? {
    id: 'preview-goal',
    userId: 'preview',
    name: 'Emergency Reserve Fund',
    targetAmount: 300000,
    currentAmount: 195000,
    monthlyContribution: 15000,
    targetDate: '2026-12-31',
    status: 'active' as const,
  };

  const secondaryGoal = goals[1] ?? {
    id: 'preview-goal-2',
    userId: 'preview',
    name: 'Annual Travel Corpus',
    targetAmount: 120000,
    currentAmount: 78000,
    monthlyContribution: 8000,
    targetDate: '2026-10-15',
    status: 'active' as const,
  };

  const goalProjection = useMemo(() => {
    const remaining = Math.max(0, primaryGoal.targetAmount - primaryGoal.currentAmount);
    const baseMonthly = Math.max(2500, primaryGoal.monthlyContribution || 10000);
    const boostedMonthly = baseMonthly + extraMonthlyContribution;
    const baseMonths = remaining > 0 ? Math.ceil(remaining / baseMonthly) : 0;
    const boostedMonths = remaining > 0 ? Math.ceil(remaining / boostedMonthly) : 0;
    return {
      remaining,
      baseMonthly,
      boostedMonthly,
      baseMonths,
      boostedMonths,
      monthsSaved: Math.max(0, baseMonths - boostedMonths),
      progressPct:
        primaryGoal.targetAmount > 0
          ? Math.min(100, (primaryGoal.currentAmount / primaryGoal.targetAmount) * 100)
          : 0,
    };
  }, [primaryGoal, extraMonthlyContribution]);

  const currentDemo =
    DEMO_STEPS.find((step) => step.id === activeDemoStep) ?? DEMO_STEPS[0];

  return (
    <div className="min-h-screen bg-[#F6F8FC] dark:bg-[#0B1020] text-slate-900 dark:text-[#F8FAFC] flex flex-col relative selection:bg-[#8B5CF6]/25">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[#6366F1] focus:text-white focus:text-sm focus:font-medium"
      >
        Skip to main content
      </a>

      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-[#F6F8FC]/85 dark:bg-[#0B1020]/80 backdrop-blur-xl border-b border-slate-200/80 dark:border-white/[0.07]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="#main-content"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] rounded-md shrink-0 whitespace-nowrap"
          >
            <BrandLogo />
          </a>

          {/* Zone 2: 5 Concise Single-Line Text Navigation Links */}
          <nav
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-[#94A3B8]"
            aria-label="Primary landing navigation"
          >
            {[
              { id: 'features', label: 'Features' },
              { id: 'ai-insights', label: 'AI Insights' },
              { id: 'budgets', label: 'Budgets' },
              { id: 'savings', label: 'Savings' },
              { id: 'faq', label: 'FAQ' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollToSection(item.id)}
                className="relative py-1 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 after:content-[''] after:absolute after:inset-x-0 after:bottom-0 after:h-px after:bg-gradient-to-r after:from-[#3B82F6] after:to-[#8B5CF6] after:scale-x-0 hover:after:scale-x-100 after:transition-transform after:origin-left"
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Single Primary Action + Mobile Menu Trigger */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onGetStarted}
              className="hidden sm:inline-flex items-center justify-center px-4 py-2 min-h-[40px] rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-[#2563EB] via-[#4F46E5] to-[#7C3AED] hover:brightness-110 transition-all shadow-[0_8px_24px_-8px_rgba(99,102,241,0.65)] whitespace-nowrap shrink-0"
            >
              {isAuthenticated ? 'Open Dashboard' : 'Get Started'}
            </button>
            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-label={mobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileNavOpen}
              className="md:hidden p-2 rounded-lg text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/[0.06] min-h-[44px] min-w-[44px] flex items-center justify-center"
            >
              {mobileNavOpen ? (
                <X className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Menu className="w-5 h-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        <AnimatePresence>
          {mobileNavOpen && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: motionTokens.easeOutExpo }}
              className="md:hidden border-t border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#111827] px-4 py-4 space-y-1.5 shadow-xl"
            >
              {[
                { id: 'features', label: 'Features' },
                { id: 'ai-insights', label: 'AI Insights' },
                { id: 'budgets', label: 'Budget Planning' },
                { id: 'savings', label: 'Savings Goals' },
                { id: 'testimonials', label: 'Testimonials' },
                { id: 'faq', label: 'FAQ' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => scrollToSection(item.id)}
                  className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 dark:text-[#CBD5E1] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.05] min-h-[44px]"
                >
                  {item.label}
                </button>
              ))}
              <div className="pt-3 mt-2 border-t border-slate-200 dark:border-white/[0.07] space-y-2">
                <Button
                  variant="primary"
                  size="md"
                  fullWidth
                  onClick={() => {
                    setMobileNavOpen(false);
                    onGetStarted();
                  }}
                >
                  {isAuthenticated ? 'Open Dashboard' : 'Get Started'}
                </Button>
                <Button
                  variant="secondary"
                  size="md"
                  fullWidth
                  onClick={() => {
                    setMobileNavOpen(false);
                    setDemoModalOpen(true);
                  }}
                >
                  Watch Demo
                </Button>
                {!isAuthenticated && (
                  <Button
                    variant="ghost"
                    size="md"
                    fullWidth
                    onClick={() => {
                      setMobileNavOpen(false);
                      onSignIn();
                    }}
                  >
                    Sign In
                  </Button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      <main id="main-content" className="flex-1">
        {/* HERO SECTION */}
        <section className="relative overflow-hidden border-b border-slate-200/80 dark:border-white/[0.07]">
          {/* Subtle Architectural 4K Glass Ribbon Backdrop */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            {!heroBgFailed && (
              <img
                src={heroBackdropArtwork}
                alt=""
                referrerPolicy="no-referrer"
                onError={() => setHeroBgFailed(true)}
                className="w-full h-full object-cover object-center opacity-[0.14] dark:opacity-[0.38] scale-105"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-b from-[#F6F8FC]/80 via-[#F6F8FC]/88 to-[#F6F8FC] dark:from-[#0B1020]/55 dark:via-[#0B1020]/80 dark:to-[#0B1020]" />
            <div className="absolute inset-x-0 top-0 h-[560px] bg-[radial-gradient(ellipse_68%_50%_at_50%_-8%,rgba(59,130,246,0.16),transparent_65%),radial-gradient(ellipse_55%_45%_at_72%_10%,rgba(139,92,246,0.16),transparent_65%)] dark:bg-[radial-gradient(ellipse_68%_50%_at_50%_-8%,rgba(59,130,246,0.22),transparent_65%),radial-gradient(ellipse_55%_45%_at_72%_10%,rgba(139,92,246,0.24),transparent_65%)]" />
          </div>

          <div className="relative max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-14 sm:pt-20 lg:pt-24 pb-16 sm:pb-24">
            {/* Hero Copy Block */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: motionTokens.easeOutExpo }}
              className="max-w-3xl mx-auto text-center space-y-6"
            >
              <p className="text-xs sm:text-sm font-medium text-indigo-600 dark:text-[#A5B4FC] tracking-tight">
                SpendSense AI · Personal Finance Intelligence · Built for Modern Households
              </p>

              <h1
                className="font-semibold tracking-tight text-slate-900 dark:text-white text-balance leading-[1.08]"
                style={{ fontSize: 'clamp(2.25rem, 4.8vw, 3.75rem)' }}
              >
                Take Control of Your Money{' '}
                <span className="bg-gradient-to-r from-[#2563EB] via-[#6366F1] to-[#8B5CF6] dark:from-[#60A5FA] dark:via-[#818CF8] dark:to-[#C084FC] bg-clip-text text-transparent">
                  with AI
                </span>
              </h1>

              <p className="text-base sm:text-lg lg:text-xl text-slate-600 dark:text-[#94A3B8] max-w-2xl mx-auto leading-relaxed text-balance">
                Track expenses, manage budgets and gain smart financial insights.
              </p>

              {/* Hero CTAs */}
              <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3.5">
                <button
                  type="button"
                  onClick={onGetStarted}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 min-h-[48px] rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-[#2563EB] via-[#4F46E5] to-[#7C3AED] hover:brightness-110 active:scale-[0.99] transition-all shadow-[0_14px_34px_-10px_rgba(79,70,229,0.7)] whitespace-nowrap shrink-0"
                >
                  <span>{isAuthenticated ? 'Open Dashboard' : 'Get Started'}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => setDemoModalOpen(true)}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 min-h-[48px] rounded-xl text-sm font-semibold text-slate-800 dark:text-white bg-white/90 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/[0.11] border border-slate-200 dark:border-white/[0.12] backdrop-blur-md transition-all whitespace-nowrap shrink-0"
                >
                  <Play className="w-4 h-4 text-[#4F46E5] dark:text-[#818CF8]" aria-hidden="true" />
                  <span>Watch Demo</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-[#94A3B8]">
                <span>No bank logins required</span>
                <span aria-hidden="true">·</span>
                <span>Private Cloud Firestore ledger</span>
                {!isAuthenticated && (
                  <>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={onSignIn}
                      className="font-medium text-indigo-600 dark:text-[#A5B4FC] hover:text-indigo-800 dark:hover:text-white transition-colors underline underline-offset-4"
                    >
                      Sign in to existing account
                    </button>
                  </>
                )}
              </div>
            </motion.div>

            {/* FLOATING DASHBOARD PREVIEW */}
            <motion.div
              id="preview"
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.1, ease: motionTokens.easeOutExpo }}
              className="mt-14 sm:mt-16 relative scroll-mt-24"
            >
              {/* Soft Ambient Blue-to-Purple Halo Behind Floating Dashboard */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-x-6 -top-8 -bottom-6 rounded-[32px] bg-gradient-to-r from-[#3B82F6]/20 via-[#6366F1]/22 to-[#8B5CF6]/20 dark:from-[#3B82F6]/25 dark:via-[#6366F1]/25 dark:to-[#8B5CF6]/28 blur-3xl opacity-75"
              />

              {/* Elevated Floating Workspace Window */}
              <div className="relative rounded-2xl p-[1px] bg-gradient-to-b from-blue-400/40 via-indigo-400/25 to-purple-500/35 dark:from-[#60A5FA]/35 dark:via-[#818CF8]/20 dark:to-[#A78BFA]/30 shadow-[0_32px_80px_-24px_rgba(15,23,42,0.28)] dark:shadow-[0_36px_96px_-20px_rgba(0,0,0,0.85)]">
                <div className="rounded-[15px] bg-white/95 dark:bg-[#0F1629]/95 backdrop-blur-xl overflow-hidden">
                  {/* Window Top Bar */}
                  <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200/80 dark:border-white/[0.07] bg-slate-50/90 dark:bg-[#0B1020]/90 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <BrandLogo size="sm" />
                      <span className="text-slate-300 dark:text-[#334155]" aria-hidden="true">
                        /
                      </span>
                      <span className="text-xs font-medium text-slate-700 dark:text-[#CBD5E1] truncate">
                        Interactive Preview · {summary.activeMonthLabel}
                      </span>
                    </div>

                    <div className="flex items-center gap-2.5 w-full sm:w-auto justify-between sm:justify-end">
                      <div
                        role="tablist"
                        aria-label="Floating dashboard preview tabs"
                        className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-200/75 dark:bg-[#151C2E] border border-slate-200 dark:border-white/[0.07]"
                      >
                        {(
                          [
                            { id: 'cashflow', label: 'Cashflow' },
                            { id: 'budgets', label: 'Budgets' },
                            { id: 'insights', label: 'AI Insights' },
                          ] as const
                        ).map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            role="tab"
                            aria-selected={previewTab === tab.id}
                            onClick={() => setPreviewTab(tab.id)}
                            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all whitespace-nowrap shrink-0 ${
                              previewTab === tab.id
                                ? 'bg-white dark:bg-gradient-to-r dark:from-[#2563EB] dark:to-[#7C3AED] text-slate-900 dark:text-white shadow-xs'
                                : 'text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={onExplorePreview}
                        className="hidden md:inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-[#A5B4FC] hover:text-indigo-800 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
                      >
                        Open live sandbox
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {/* Preview Body */}
                  <div className="p-4 sm:p-6 lg:p-8 space-y-6">
                    {/* 4-Column Tabular KPI Strip */}
                    <div className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
                      <div className="rounded-xl bg-slate-50/90 dark:bg-[#151C2E] border border-slate-200/80 dark:border-white/[0.07] p-4">
                        <p className="text-xs text-slate-500 dark:text-[#94A3B8]">Monthly Income</p>
                        <p className="mt-1.5 text-lg sm:text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white truncate">
                          {formatCurrency(summary.monthlyIncome, currency)}
                        </p>
                        <p className="mt-1 text-[11px] font-medium text-emerald-600 dark:text-[#4ADE80]">
                          Verified inflows
                        </p>
                      </div>

                      <div className="rounded-xl bg-slate-50/90 dark:bg-[#151C2E] border border-slate-200/80 dark:border-white/[0.07] p-4">
                        <p className="text-xs text-slate-500 dark:text-[#94A3B8]">Total Expenses</p>
                        <p className="mt-1.5 text-lg sm:text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white truncate">
                          {formatCurrency(summary.monthlyExpenses, currency)}
                        </p>
                        <p className="mt-1 text-[11px] font-medium text-blue-600 dark:text-[#60A5FA]">
                          Across tracked categories
                        </p>
                      </div>

                      <div className="rounded-xl bg-slate-50/90 dark:bg-[#151C2E] border border-slate-200/80 dark:border-white/[0.07] p-4">
                        <p className="text-xs text-slate-500 dark:text-[#94A3B8]">Net Balance</p>
                        <p className="mt-1.5 text-lg sm:text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white truncate">
                          {summary.netCashflow >= 0 ? '+' : ''}
                          {formatCurrency(summary.netCashflow, currency)}
                        </p>
                        <p className="mt-1 text-[11px] text-slate-500 dark:text-[#CBD5E1]">
                          Income minus expenses
                        </p>
                      </div>

                      <div className="rounded-xl bg-slate-50/90 dark:bg-[#151C2E] border border-slate-200/80 dark:border-white/[0.07] p-4">
                        <p className="text-xs text-slate-500 dark:text-[#94A3B8]">Savings Rate</p>
                        <p className="mt-1.5 text-lg sm:text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white truncate">
                          {formatPercent(Math.max(0, summary.savingsRatePercent), 1)}
                        </p>
                        <p className="mt-1 text-[11px] font-medium text-violet-600 dark:text-[#C084FC] truncate">
                          {formatCurrency(summary.totalGoalsSaved, currency)} allocated to goals
                        </p>
                      </div>
                    </div>

                    {/* Interactive Tab Views */}
                    {previewTab === 'cashflow' && (
                      <div className="rounded-xl bg-slate-50/80 dark:bg-[#151C2E]/80 border border-slate-200/80 dark:border-white/[0.07] p-4 sm:p-5">
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                          <div>
                            <p className="text-sm font-semibold text-slate-900 dark:text-white">
                              6-Month Cashflow Trajectory
                            </p>
                            <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                              Hover any month to inspect income, expenses, and surplus balance
                            </p>
                          </div>
                          <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-[#94A3B8]">
                            <span className="inline-flex items-center gap-1.5">
                              <span className="w-3 h-0.5 bg-[#3B82F6]" aria-hidden="true" />
                              Income
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <span className="w-3 h-0.5 bg-[#8B5CF6]" aria-hidden="true" />
                              Expenses
                            </span>
                          </div>
                        </div>

                        <div className="h-[240px] w-full">
                          <ResponsiveContainer width="100%" height="100%">
                            <AreaChart
                              data={cashflowSeries}
                              margin={{ top: 8, right: 8, left: -6, bottom: 0 }}
                            >
                              <defs>
                                <linearGradient id="ssHeroIncome" x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.3} />
                                  <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                                </linearGradient>
                                <linearGradient id="ssHeroExpense" x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="5%" stopColor="#8B5CF6" stopOpacity={0.28} />
                                  <stop offset="95%" stopColor="#8B5CF6" stopOpacity={0} />
                                </linearGradient>
                              </defs>
                              <CartesianGrid
                                stroke={chartTheme.gridStroke}
                                strokeDasharray="3 3"
                                vertical={false}
                              />
                              <XAxis
                                dataKey="label"
                                stroke={chartTheme.axisTickFill}
                                fontSize={11}
                                tickLine={false}
                                axisLine={false}
                              />
                              <YAxis
                                width={52}
                                stroke={chartTheme.axisTickFill}
                                fontSize={10.5}
                                tickLine={false}
                                axisLine={false}
                                tickFormatter={(v: number) => formatCompactCurrency(v, currency)}
                              />
                              <Tooltip
                                formatter={(value: unknown) =>
                                  formatCurrency(Number(value ?? 0), currency)
                                }
                                contentStyle={chartTheme.tooltipStyle}
                                labelStyle={chartTheme.tooltipLabelStyle}
                                itemStyle={chartTheme.tooltipItemStyle}
                              />
                              <Area
                                type="monotone"
                                dataKey="income"
                                name="Income"
                                stroke="#3B82F6"
                                strokeWidth={2.2}
                                fill="url(#ssHeroIncome)"
                              />
                              <Area
                                type="monotone"
                                dataKey="expenses"
                                name="Expenses"
                                stroke="#8B5CF6"
                                strokeWidth={2.2}
                                fill="url(#ssHeroExpense)"
                              />
                            </AreaChart>
                          </ResponsiveContainer>
                        </div>
                      </div>
                    )}

                    {previewTab === 'budgets' && (
                      <div className="rounded-xl bg-slate-50/80 dark:bg-[#151C2E]/80 border border-slate-200/80 dark:border-white/[0.07] p-5 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">
                            Active Category Limits · {summary.activeMonthLabel}
                          </p>
                          <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-[#CBD5E1]">
                            {formatCurrency(summary.totalBudgetUsed, currency)} of{' '}
                            {formatCurrency(summary.totalBudgetLimit, currency)}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          {budgetedItems.map((item) => {
                            const pct = Math.min(100, item.utilizationPercent ?? 0);
                            return (
                              <div key={item.category} className="space-y-1.5">
                                <div className="flex items-center justify-between text-xs gap-2">
                                  <span className="font-medium text-slate-800 dark:text-[#E2E8F0] truncate">
                                    {item.category}
                                  </span>
                                  <span className="font-mono tabular-nums text-slate-600 dark:text-[#94A3B8] shrink-0">
                                    {formatCurrency(item.spent, currency)} /{' '}
                                    {formatCurrency(item.budgetLimit ?? 0, currency)}
                                  </span>
                                </div>
                                <div className="h-2 rounded-full bg-slate-200 dark:bg-[#0B1020] overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-gradient-to-r from-[#3B82F6] to-[#8B5CF6]"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {previewTab === 'insights' && (
                      <div className="rounded-xl bg-slate-50/80 dark:bg-[#151C2E]/80 border border-slate-200/80 dark:border-white/[0.07] p-5 space-y-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <p className="text-xs font-medium text-indigo-600 dark:text-[#A5B4FC]">
                            SpendSense AI Briefing · Sample Preview Analysis
                          </p>
                          <Button variant="secondary" size="sm" onClick={onExplorePreview}>
                            Try Live AI Insights
                          </Button>
                        </div>
                        <p className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                          Essential housing and utilities stay below 30% of inflow, preserving steady monthly surplus.
                        </p>
                        <p className="text-xs sm:text-sm text-slate-600 dark:text-[#94A3B8] leading-relaxed">
                          SpendSense AI evaluates your recorded transactions server-side via Gemini to highlight category drift, recurring subscription spikes, and realistic reallocation ideas—grounded strictly in your actual numbers.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* SECTION 1: FEATURES (Asymmetric Bento Grid) */}
        <section
          id="features"
          className="py-20 sm:py-28 scroll-mt-16"
        >
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-semibold text-indigo-600 dark:text-[#818CF8]">
                Features
              </p>
              <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight text-slate-900 dark:text-white text-balance leading-[1.15]">
                Every financial workflow connected to one private ledger.
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-[#94A3B8] leading-relaxed">
                Replace fragmented spreadsheets and manual expense notes with four integrated modules built for accuracy and speed.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* 01. Expense Ledger */}
              <article className="lg:col-span-7 bg-white dark:bg-[#131A2D] border border-slate-200/85 dark:border-white/[0.08] rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-xs font-semibold text-blue-600 dark:text-[#60A5FA]">
                      01. Expense Tracking
                    </span>
                    <BarChart3 className="w-4 h-4 text-blue-600 dark:text-[#60A5FA]" aria-hidden="true" />
                  </div>
                  <h3 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-white">
                    Structured ledger with instant category analytics
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-[#94A3B8] leading-relaxed max-w-xl">
                    Log income and expenses in seconds across Housing, Dining &amp; Groceries, Transport, Utilities, Subscriptions, and Healthcare—with real-time charts updated across every page.
                  </p>
                </div>

                <div className="pt-5 border-t border-slate-200/80 dark:border-white/[0.07] space-y-3">
                  {topCategories.map((cat) => (
                    <div
                      key={cat.category}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-4 text-xs"
                    >
                      <span className="text-slate-700 dark:text-[#CBD5E1] font-medium sm:w-36 truncate">
                        {cat.category}
                      </span>
                      <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-[#0B1020] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#3B82F6] to-[#8B5CF6]"
                          style={{ width: `${Math.max(8, cat.sharePercent)}%` }}
                        />
                      </div>
                      <span className="font-mono tabular-nums text-slate-900 dark:text-white sm:w-24 sm:text-right">
                        {formatCurrency(cat.spent, currency)}
                      </span>
                    </div>
                  ))}
                </div>
              </article>

              {/* 02. SmartSnap AI Receipt Scanner */}
              <article className="lg:col-span-5 bg-white dark:bg-[#131A2D] border border-slate-200/85 dark:border-white/[0.08] rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-xs font-semibold text-violet-600 dark:text-[#A78BFA]">
                      02. SmartSnap AI
                    </span>
                    <ScanLine className="w-4 h-4 text-violet-600 dark:text-[#A78BFA]" aria-hidden="true" />
                  </div>
                  <h3 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-white">
                    Receipt &amp; transaction scanning powered by Gemini
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-[#94A3B8] leading-relaxed">
                    Capture a photo or upload a JPG, PNG, or WEBP receipt. SpendSense extracts merchant, INR amount, date, and category into an editable review sheet before saving to Firestore.
                  </p>
                </div>

                <div className="pt-5 border-t border-slate-200/80 dark:border-white/[0.07] space-y-2 text-xs text-slate-600 dark:text-[#CBD5E1]">
                  <div className="flex items-center justify-between font-mono tabular-nums">
                    <span className="text-slate-500 dark:text-[#94A3B8]">Detected Merchant</span>
                    <span className="text-slate-900 dark:text-white font-medium">FreshMart Superstore</span>
                  </div>
                  <div className="flex items-center justify-between font-mono tabular-nums">
                    <span className="text-slate-500 dark:text-[#94A3B8]">Extracted Total</span>
                    <span className="text-indigo-600 dark:text-[#A5B4FC] font-semibold">₹2,485.00</span>
                  </div>
                  <div className="flex items-center justify-between font-mono tabular-nums">
                    <span className="text-slate-500 dark:text-[#94A3B8]">Suggested Category</span>
                    <span className="text-slate-900 dark:text-white">Dining &amp; Groceries</span>
                  </div>
                </div>
              </article>

              {/* 03. Financial Report Export Center */}
              <article className="lg:col-span-5 bg-white dark:bg-[#131A2D] border border-slate-200/85 dark:border-white/[0.08] rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-xs font-semibold text-indigo-600 dark:text-[#818CF8]">
                      03. Report Export Center
                    </span>
                    <FileBarChart2 className="w-4 h-4 text-indigo-600 dark:text-[#818CF8]" aria-hidden="true" />
                  </div>
                  <h3 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-white">
                    PDF, Excel, and CSV financial statements on demand
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-[#94A3B8] leading-relaxed">
                    Build Daily, Weekly, Monthly, Yearly, or Custom reports filtered by category or direction—complete with vector charts, budget utilization, and direct Gmail delivery.
                  </p>
                </div>

                <div className="pt-5 border-t border-slate-200/80 dark:border-white/[0.07] flex items-center justify-between text-xs text-slate-500 dark:text-[#94A3B8]">
                  <span className="font-mono">PDF · XLSX · CSV · Gmail</span>
                  <button
                    type="button"
                    onClick={onExplorePreview}
                    className="inline-flex items-center gap-1 font-medium text-indigo-600 dark:text-[#A5B4FC] hover:text-indigo-800 dark:hover:text-white transition-colors"
                  >
                    Preview exports
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </article>

              {/* 04. Private Architecture */}
              <article className="lg:col-span-7 bg-white dark:bg-[#131A2D] border border-slate-200/85 dark:border-white/[0.08] rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-xs font-semibold text-emerald-600 dark:text-[#4ADE80]">
                      04. Security &amp; Privacy
                    </span>
                    <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-[#4ADE80]" aria-hidden="true" />
                  </div>
                  <h3 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-white">
                    Owner-isolated Cloud Firestore with zero bank credential sharing
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-[#94A3B8] leading-relaxed max-w-2xl">
                    Your transactions, budgets, goals, and report history live strictly under your verified Firebase Auth UID. All AI requests and Gmail notifications run through authenticated server endpoints so secrets never reach the browser.
                  </p>
                </div>

                <div className="pt-5 border-t border-slate-200/80 dark:border-white/[0.07] grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">UID-Scoped Rules</p>
                    <p className="mt-0.5 text-slate-500 dark:text-[#94A3B8]">Strict per-user Firestore isolation</p>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">Server-Side AI</p>
                    <p className="mt-0.5 text-slate-500 dark:text-[#94A3B8]">Zero client-exposed API keys</p>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">Clean Slate Start</p>
                    <p className="mt-0.5 text-slate-500 dark:text-[#94A3B8]">Real accounts initialize at ₹0.00</p>
                  </div>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* SECTION 2: AI INSIGHTS */}
        <section
          id="ai-insights"
          className="border-t border-slate-200/80 dark:border-white/[0.07] bg-slate-100/60 dark:bg-[#0E1528]/80 py-20 sm:py-28 scroll-mt-16"
        >
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-between gap-8">
                <div className="space-y-4">
                  <p className="text-xs font-semibold text-indigo-600 dark:text-[#818CF8]">
                    AI Insights
                  </p>
                  <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight text-slate-900 dark:text-white text-balance leading-[1.15]">
                    Ask plain questions. Receive answers grounded in your actual ledger.
                  </h2>
                  <p className="text-sm sm:text-base text-slate-600 dark:text-[#94A3B8] leading-relaxed">
                    SpendSense AI pairs structured period briefings with an interactive financial assistant. Spot recurring expense creep, inspect category ratios, and review unusual outlays without digging through raw rows.
                  </p>
                </div>

                <div className="space-y-4 pt-6 border-t border-slate-200 dark:border-white/[0.08]">
                  {[
                    {
                      title: 'Structured Period Briefings',
                      detail:
                        'Summarizes top spending drivers, savings momentum, and budget pressure points for any reporting window.',
                    },
                    {
                      title: 'Conversational SpendSense Assistant',
                      detail:
                        'Ask how much went to Dining this month or where you can trim ₹5,000 safely—calculated directly from Firestore records.',
                    },
                    {
                      title: 'Zero Hallucinated Balances',
                      detail:
                        'Every AI prompt carries verified numerical aggregates from your signed-in account, with transparent educational framing.',
                    },
                  ].map((item) => (
                    <div key={item.title} className="flex items-start gap-3">
                      <Check
                        className="w-4 h-4 text-[#4F46E5] dark:text-[#818CF8] shrink-0 mt-1"
                        aria-hidden="true"
                      />
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                          {item.title}
                        </h3>
                        <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-[#94A3B8] leading-relaxed">
                          {item.detail}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                <div>
                  <Button
                    variant="primary"
                    size="md"
                    onClick={onGetStarted}
                    rightIcon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
                  >
                    {isAuthenticated ? 'Open AI Insights' : 'Explore AI Insights'}
                  </Button>
                </div>
              </div>

              <div className="lg:col-span-6">
                <ShowcaseArtwork
                  src={aiInsightsArtwork}
                  alt="Isometric glass prism refracting luminous blue and violet financial cashflow waveforms"
                  caption="SpendSense AI Intelligence Engine · Server-side Gemini analysis grounded strictly in your tracked ledger."
                  fallbackIcon={Sparkles}
                />
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 3: BUDGET PLANNING */}
        <section
          id="budgets"
          className="border-t border-slate-200/80 dark:border-white/[0.07] py-20 sm:py-28 scroll-mt-16"
        >
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
              <div className="lg:col-span-6 order-2 lg:order-1">
                <ShowcaseArtwork
                  src={budgetPlanningArtwork}
                  alt="Layered frosted glass budget allocation plates with cobalt blue, violet, and emerald calibration bars"
                  caption="Precision Category Guardrails · Real-time utilization bars with proactive 80% warning and 100% cap alerts."
                  fallbackIcon={PiggyBank}
                />
              </div>

              <div className="lg:col-span-6 order-1 lg:order-2 flex flex-col justify-between gap-7">
                <div className="space-y-4">
                  <p className="text-xs font-semibold text-blue-600 dark:text-[#60A5FA]">
                    Budget Planning
                  </p>
                  <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight text-slate-900 dark:text-white text-balance leading-[1.15]">
                    Set realistic monthly caps and know before a category drifts.
                  </h2>
                  <p className="text-sm sm:text-base text-slate-600 dark:text-[#94A3B8] leading-relaxed">
                    Compare planned limits against real spending across every expense category. SpendSense automatically surfaces in-app warnings and optional Gmail notifications the moment utilization crosses your chosen threshold.
                  </p>
                </div>

                {/* Interactive Threshold Preview */}
                <div className="rounded-2xl bg-white dark:bg-[#131A2D] border border-slate-200/85 dark:border-white/[0.08] p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">
                      Interactive Alert Threshold Preview
                    </span>
                    <div
                      role="group"
                      aria-label="Preview budget warning threshold"
                      className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0B1020] border border-slate-200 dark:border-white/[0.07]"
                    >
                      {([80, 90] as const).map((level) => (
                        <button
                          key={level}
                          type="button"
                          onClick={() => setBudgetThreshold(level)}
                          className={`px-2.5 py-1 rounded-md text-xs font-mono font-medium transition-colors ${
                            budgetThreshold === level
                              ? 'bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white shadow-xs'
                              : 'text-slate-500 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          Alert at {level}%
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-3.5">
                    {budgetedItems.slice(0, 3).map((item) => {
                      const pct = Math.round(item.utilizationPercent ?? 0);
                      const statusLabel =
                        pct > 100
                          ? 'Exceeded'
                          : pct >= budgetThreshold
                            ? 'Approaching'
                            : 'On Track';
                      const barColor =
                        pct > 100
                          ? 'bg-rose-500'
                          : pct >= budgetThreshold
                            ? 'bg-amber-500'
                            : 'bg-gradient-to-r from-[#3B82F6] to-[#8B5CF6]';
                      const statusTextColor =
                        pct > 100
                          ? 'text-rose-600 dark:text-rose-400'
                          : pct >= budgetThreshold
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-[#4ADE80]';

                      return (
                        <div key={item.category} className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-medium text-slate-800 dark:text-[#E2E8F0] truncate">
                              {item.category}
                            </span>
                            <div className="flex items-center gap-2 font-mono tabular-nums shrink-0">
                              <span className={`font-medium ${statusTextColor}`}>
                                {statusLabel} · {pct}%
                              </span>
                              <span className="text-slate-500 dark:text-[#94A3B8]">
                                {formatCurrency(item.spent, currency)} /{' '}
                                {formatCurrency(item.budgetLimit ?? 0, currency)}
                              </span>
                            </div>
                          </div>
                          <div className="h-2 rounded-full bg-slate-200 dark:bg-[#0B1020] overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                              style={{ width: `${Math.min(100, pct)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 4: SAVINGS GOALS */}
        <section
          id="savings"
          className="border-t border-slate-200/80 dark:border-white/[0.07] bg-slate-100/60 dark:bg-[#0E1528]/80 py-20 sm:py-28 scroll-mt-16"
        >
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-between gap-7">
                <div className="space-y-4">
                  <p className="text-xs font-semibold text-violet-600 dark:text-[#A78BFA]">
                    Savings Goals
                  </p>
                  <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight text-slate-900 dark:text-white text-balance leading-[1.15]">
                    Turn monthly surplus into funded milestones ahead of schedule.
                  </h2>
                  <p className="text-sm sm:text-base text-slate-600 dark:text-[#94A3B8] leading-relaxed">
                    Track emergency funds, travel reserves, or long-term down payments with clear target dates. Adjust your monthly contribution below to preview how small shifts accelerate completion.
                  </p>
                </div>

                {/* Interactive Savings Goal Accelerator */}
                <div className="rounded-2xl bg-white dark:bg-[#131A2D] border border-slate-200/85 dark:border-white/[0.08] p-5 space-y-5">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900 dark:text-white truncate">
                        {primaryGoal.name}
                      </span>
                      <span className="font-mono tabular-nums text-emerald-600 dark:text-[#4ADE80] font-semibold">
                        {formatPercent(goalProjection.progressPct, 0)} funded
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-slate-200 dark:bg-[#0B1020] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#3B82F6] via-[#8B5CF6] to-[#22C55E]"
                        style={{ width: `${goalProjection.progressPct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-[#94A3B8]">
                      <span>Saved: {formatCurrency(primaryGoal.currentAmount, currency)}</span>
                      <span>Target: {formatCurrency(primaryGoal.targetAmount, currency)}</span>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-200 dark:border-white/[0.07] space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <label
                        htmlFor="savings-boost-slider"
                        className="font-medium text-slate-700 dark:text-[#CBD5E1] inline-flex items-center gap-1.5"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5 text-[#8B5CF6]" aria-hidden="true" />
                        <span>Extra monthly allocation</span>
                      </label>
                      <span className="font-mono tabular-nums font-semibold text-indigo-600 dark:text-[#A5B4FC]">
                        +{formatCurrency(extraMonthlyContribution, currency)}/mo
                      </span>
                    </div>
                    <input
                      id="savings-boost-slider"
                      type="range"
                      min={0}
                      max={15000}
                      step={2500}
                      value={extraMonthlyContribution}
                      onChange={(e) => setExtraMonthlyContribution(Number(e.target.value))}
                      className="w-full accent-[#6366F1] cursor-pointer"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums text-slate-600 dark:text-[#94A3B8]">
                      <span>
                        Projected pace:{' '}
                        <strong className="text-slate-900 dark:text-white">
                          {goalProjection.boostedMonths} month
                          {goalProjection.boostedMonths === 1 ? '' : 's'}
                        </strong>{' '}
                        remaining
                      </span>
                      <span className="text-emerald-600 dark:text-[#4ADE80] font-semibold">
                        {goalProjection.monthsSaved > 0
                          ? `${goalProjection.monthsSaved} month${goalProjection.monthsSaved === 1 ? '' : 's'} faster`
                          : 'Baseline pace'}
                      </span>
                    </div>
                  </div>

                  {/* Second Milestone Compact Row */}
                  <div className="pt-3 border-t border-slate-200 dark:border-white/[0.07] flex items-center justify-between gap-3 text-xs">
                    <span className="text-slate-700 dark:text-[#CBD5E1] font-medium truncate">
                      {secondaryGoal.name}
                    </span>
                    <span className="font-mono tabular-nums text-slate-500 dark:text-[#94A3B8] shrink-0">
                      {formatCurrency(secondaryGoal.currentAmount, currency)} /{' '}
                      {formatCurrency(secondaryGoal.targetAmount, currency)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6">
                <ShowcaseArtwork
                  src={savingsGoalsArtwork}
                  alt="Ascending obsidian and frosted glass milestone steps connected by a glowing blue-to-violet growth arc"
                  caption="Milestone Forecasting & What-If Simulator · Preview savings timelines before committing changes."
                  fallbackIcon={Target}
                />
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 5: TESTIMONIALS */}
        <section
          id="testimonials"
          className="border-t border-slate-200/80 dark:border-white/[0.07] py-20 sm:py-28 scroll-mt-16"
        >
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-semibold text-indigo-600 dark:text-[#818CF8]">
                Testimonials
              </p>
              <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight text-slate-900 dark:text-white text-balance leading-[1.15]">
                Built for people who prefer real clarity over noisy financial apps.
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {TESTIMONIALS.map((item) => (
                <figure
                  key={item.name}
                  className="bg-white dark:bg-[#131A2D] border border-slate-200/85 dark:border-white/[0.08] rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-6"
                >
                  <div className="space-y-4">
                    <p className="text-xs font-mono font-medium text-indigo-600 dark:text-[#A5B4FC]">
                      {item.outcome}
                    </p>
                    <blockquote className="text-sm text-slate-700 dark:text-[#CBD5E1] leading-relaxed">
                      “{item.quote}”
                    </blockquote>
                  </div>

                  <figcaption className="pt-4 border-t border-slate-200/80 dark:border-white/[0.07] flex items-center gap-3">
                    <div
                      aria-hidden="true"
                      className="w-10 h-10 rounded-full bg-gradient-to-br from-[#2563EB] to-[#7C3AED] text-white text-xs font-semibold flex items-center justify-center shrink-0"
                    >
                      {item.initials}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {item.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-[#94A3B8] truncate">
                        {item.role} · {item.organization}
                      </p>
                    </div>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 6: FAQ */}
        <section
          id="faq"
          className="border-t border-slate-200/80 dark:border-white/[0.07] bg-slate-100/60 dark:bg-[#0E1528]/80 py-20 sm:py-28 scroll-mt-16"
        >
          <div className="max-w-[900px] mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="text-center space-y-3 max-w-2xl mx-auto">
              <p className="text-xs font-semibold text-indigo-600 dark:text-[#818CF8]">
                FAQ
              </p>
              <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight text-slate-900 dark:text-white text-balance">
                Common questions, answered directly.
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-[#94A3B8]">
                Everything you need to know about privacy, SmartSnap AI, report exports, and getting started.
              </p>
            </div>

            <div className="bg-white dark:bg-[#131A2D] border border-slate-200/85 dark:border-white/[0.08] rounded-2xl divide-y divide-slate-200/80 dark:divide-white/[0.07] overflow-hidden">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div key={item.question}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={`landing-faq-panel-${idx}`}
                      onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                      className="w-full px-5 sm:px-7 py-5 text-left flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-white/[0.02] transition-colors"
                    >
                      <span className="text-sm sm:text-base font-medium text-slate-900 dark:text-white">
                        {item.question}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-400 dark:text-[#94A3B8] shrink-0 transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-indigo-600 dark:text-[#A5B4FC]' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          id={`landing-faq-panel-${idx}`}
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.2, ease: motionTokens.easeOutExpo }}
                          className="overflow-hidden"
                        >
                          <div className="px-5 sm:px-7 pb-5 text-sm text-slate-600 dark:text-[#94A3B8] leading-relaxed">
                            {item.answer}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* CLOSING CONVERSION BAND */}
        <section className="border-t border-slate-200/80 dark:border-white/[0.07] py-20 sm:py-24">
          <div className="max-w-[1100px] mx-auto px-4 sm:px-6 lg:px-8">
            <div className="relative rounded-3xl p-[1px] bg-gradient-to-r from-[#3B82F6]/45 via-[#6366F1]/45 to-[#8B5CF6]/45 overflow-hidden">
              <div className="rounded-[23px] bg-white dark:bg-[#11182C] px-6 sm:px-12 py-12 sm:py-16 text-center space-y-6 relative overflow-hidden">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_70%_60%_at_50%_0%,rgba(99,102,241,0.14),transparent_70%)]"
                />
                <div className="relative space-y-3 max-w-2xl mx-auto">
                  <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight text-slate-900 dark:text-white text-balance">
                    Start building a calmer, sharper monthly cashflow today.
                  </h2>
                  <p className="text-sm sm:text-base text-slate-600 dark:text-[#94A3B8]">
                    Create your private SpendSense AI ledger in seconds or walk through the interactive workspace preview first.
                  </p>
                </div>
                <div className="relative flex flex-col sm:flex-row items-center justify-center gap-3.5">
                  <button
                    type="button"
                    onClick={onGetStarted}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 min-h-[48px] rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-[#2563EB] via-[#4F46E5] to-[#7C3AED] hover:brightness-110 transition-all shadow-[0_14px_34px_-10px_rgba(79,70,229,0.7)] whitespace-nowrap shrink-0"
                  >
                    <span>{isAuthenticated ? 'Open Dashboard' : 'Get Started'}</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={onExplorePreview}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 min-h-[48px] rounded-xl text-sm font-semibold text-slate-800 dark:text-white bg-slate-100 dark:bg-white/[0.06] hover:bg-slate-200/80 dark:hover:bg-white/[0.11] border border-slate-200 dark:border-white/[0.12] transition-colors whitespace-nowrap shrink-0"
                  >
                    Explore Live Preview
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* SECTION 7: QUIET STRUCTURED FOOTER */}
      <footer className="border-t border-slate-200/80 dark:border-white/[0.07] bg-white dark:bg-[#090D1A]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-10 border-b border-slate-200/80 dark:border-white/[0.07]">
            <div className="md:col-span-5 space-y-3">
              <BrandLogo />
              <p className="text-xs sm:text-sm text-slate-600 dark:text-[#94A3B8] max-w-sm leading-relaxed">
                Personal expense tracking, monthly category budgets, savings milestones, SmartSnap receipt scanning, and educational Gemini AI insights in one private workspace.
              </p>
            </div>

            <div className="md:col-span-2 space-y-3">
              <p className="text-xs font-semibold text-slate-900 dark:text-white">Product</p>
              <ul className="space-y-2 text-xs text-slate-600 dark:text-[#94A3B8]">
                <li>
                  <button
                    type="button"
                    onClick={() => scrollToSection('features')}
                    className="hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    Features
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => scrollToSection('ai-insights')}
                    className="hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    AI Insights
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => scrollToSection('budgets')}
                    className="hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    Budget Planning
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => scrollToSection('savings')}
                    className="hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    Savings Goals
                  </button>
                </li>
              </ul>
            </div>

            <div className="md:col-span-2 space-y-3">
              <p className="text-xs font-semibold text-slate-900 dark:text-white">Resources</p>
              <ul className="space-y-2 text-xs text-slate-600 dark:text-[#94A3B8]">
                <li>
                  <button
                    type="button"
                    onClick={() => setDemoModalOpen(true)}
                    className="hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    Watch Demo
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={onExplorePreview}
                    className="hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    Interactive Sandbox
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => scrollToSection('testimonials')}
                    className="hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    Testimonials
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => scrollToSection('faq')}
                    className="hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    FAQ
                  </button>
                </li>
              </ul>
            </div>

            <div className="md:col-span-3 space-y-3">
              <p className="text-xs font-semibold text-slate-900 dark:text-white">Account</p>
              <ul className="space-y-2 text-xs text-slate-600 dark:text-[#94A3B8]">
                <li>
                  <button
                    type="button"
                    onClick={onGetStarted}
                    className="hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    {isAuthenticated ? 'Open Dashboard' : 'Create Private Account'}
                  </button>
                </li>
                {!isAuthenticated && (
                  <li>
                    <button
                      type="button"
                      onClick={onSignIn}
                      className="hover:text-slate-900 dark:hover:text-white transition-colors"
                    >
                      Sign In
                    </button>
                  </li>
                )}
              </ul>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 dark:text-[#64748B]">
            <p>© {new Date().getFullYear()} SpendSense AI. All rights reserved.</p>
            <p>Educational personal finance insights · Private Cloud Firestore storage</p>
          </div>
        </div>
      </footer>

      {/* INTERACTIVE WATCH DEMO MODAL */}
      <AnimatePresence>
        {demoModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="demo-modal-title"
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-md"
            onClick={(e) => {
              if (e.target === e.currentTarget) setDemoModalOpen(false);
            }}
          >
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.22, ease: motionTokens.easeOutExpo }}
              className="w-full max-w-3xl rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-white/[0.1] shadow-2xl overflow-hidden"
            >
              <div className="px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-white/[0.08] flex items-center justify-between gap-4">
                <div>
                  <h3
                    id="demo-modal-title"
                    className="text-base font-semibold text-slate-900 dark:text-white"
                  >
                    SpendSense AI · Interactive Walkthrough
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                    Inspect each module or launch the live interactive sandbox workspace
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDemoModalOpen(false)}
                  aria-label="Close demo modal"
                  className="p-2 rounded-lg text-slate-500 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 sm:p-6 space-y-6">
                {/* Step Selector */}
                <div
                  role="tablist"
                  aria-label="Product walkthrough chapters"
                  className="grid grid-cols-2 sm:grid-cols-4 gap-2"
                >
                  {DEMO_STEPS.map((step) => {
                    const active = step.id === activeDemoStep;
                    return (
                      <button
                        key={step.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setActiveDemoStep(step.id)}
                        className={`text-left px-3 py-2.5 rounded-xl border text-xs transition-all ${
                          active
                            ? 'bg-gradient-to-r from-[#2563EB]/12 to-[#7C3AED]/15 dark:from-[#2563EB]/20 dark:to-[#7C3AED]/25 border-[#6366F1] text-slate-900 dark:text-white'
                            : 'bg-slate-50 dark:bg-[#0B1020] border-slate-200 dark:border-white/[0.07] text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <span className="font-mono text-[11px] text-indigo-600 dark:text-[#818CF8] block">
                          {step.index}.
                        </span>
                        <span className="font-semibold block mt-0.5 truncate">{step.title}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Active Chapter Content */}
                <div className="rounded-xl bg-slate-50 dark:bg-[#0B1020] border border-slate-200 dark:border-white/[0.08] p-5 space-y-4">
                  <div className="space-y-1.5">
                    <p className="text-xs font-mono text-indigo-600 dark:text-[#A5B4FC]">
                      Chapter {currentDemo.index} · {currentDemo.title}
                    </p>
                    <h4 className="text-lg font-semibold text-slate-900 dark:text-white">
                      {currentDemo.headline}
                    </h4>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-[#94A3B8] leading-relaxed">
                      {currentDemo.description}
                    </p>
                  </div>

                  <ul className="space-y-2 pt-3 border-t border-slate-200 dark:border-white/[0.07]">
                    {currentDemo.highlights.map((point) => (
                      <li
                        key={point}
                        className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-700 dark:text-[#CBD5E1]"
                      >
                        <Check
                          className="w-4 h-4 text-emerald-600 dark:text-[#4ADE80] shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Modal Actions */}
                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() => {
                      setDemoModalOpen(false);
                      onExplorePreview();
                    }}
                    className="w-full sm:w-auto"
                  >
                    Launch Interactive Sandbox
                  </Button>
                  <button
                    type="button"
                    onClick={() => {
                      setDemoModalOpen(false);
                      onGetStarted();
                    }}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 min-h-[42px] rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-[#2563EB] via-[#4F46E5] to-[#7C3AED] hover:brightness-110 transition-all whitespace-nowrap shrink-0"
                  >
                    <span>{isAuthenticated ? 'Open Dashboard' : 'Get Started Free'}</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
