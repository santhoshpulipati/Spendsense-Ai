export type AppRoute =
  | 'overview'
  | 'transactions'
  | 'smartsnap'
  | 'budgets'
  | 'goals'
  | 'simulator'
  | 'reports'
  | 'insights'
  | 'assistant'
  | 'notifications'
  | 'settings';

export type DataMode = 'sample' | 'live';

export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP' | 'CAD' | 'AUD';

export type ThemePreference = 'dark' | 'light' | 'system';

export type DateFormatPreference =
  | 'DD/MM/YYYY'
  | 'MM/DD/YYYY'
  | 'YYYY-MM-DD'
  | 'DD MMM YYYY'
  | 'MMM DD, YYYY';

export type TransactionType = 'income' | 'expense';

export type IncomeCategory = 'Salary' | 'Freelance' | 'Investments' | 'Other';

export type ExpenseCategory =
  | 'Housing'
  | 'Dining & Groceries'
  | 'Transport'
  | 'Utilities'
  | 'Subscriptions'
  | 'Healthcare'
  | 'Lifestyle'
  | 'Other';

export type TransactionCategory = IncomeCategory | ExpenseCategory;

export type GoalStatus = 'active' | 'completed';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  currency: CurrencyCode;
  monthlyIncomeTarget: number;
  sampleSeeded: boolean;
}

export interface UserPreferences {
  id: string;
  userId: string;
  currency: CurrencyCode;
  monthlyIncomeTarget: number;
  defaultDatePreset: DateFilterPreset;
  budgetAlertThreshold: number;
  theme: ThemePreference;
  dateFormat: DateFormatPreference;
  notifyBudgetAlerts: boolean;
  notifyGoalDeadlines: boolean;
  notifyTransactionActivity: boolean;
  notifyReportReady: boolean;
  emailNotificationsEnabled: boolean;
  emailWelcome: boolean;
  emailMonthlySummary: boolean;
  emailBudgetWarnings: boolean;
  emailBudgetExceeded: boolean;
  emailSecurityUpdates: boolean;
  emailAccountActivity: boolean;
}

export type UserPreferencesPatch = Partial<
  Pick<
    UserPreferences,
    | 'currency'
    | 'monthlyIncomeTarget'
    | 'defaultDatePreset'
    | 'budgetAlertThreshold'
    | 'theme'
    | 'dateFormat'
    | 'notifyBudgetAlerts'
    | 'notifyGoalDeadlines'
    | 'notifyTransactionActivity'
    | 'notifyReportReady'
    | 'emailNotificationsEnabled'
    | 'emailWelcome'
    | 'emailMonthlySummary'
    | 'emailBudgetWarnings'
    | 'emailBudgetExceeded'
    | 'emailSecurityUpdates'
    | 'emailAccountActivity'
  >
>;

export type TransactionSource = 'Manual' | 'SmartSnap AI';

export interface Transaction {
  id: string;
  userId: string;
  type: TransactionType;
  title: string;
  category: TransactionCategory;
  amount: number;
  date: string; // YYYY-MM-DD
  note: string;
  source?: TransactionSource;
  createdAt?: string; // ISO timestamp hydrated from Firestore serverTimestamp
}

export type TransactionInput = Omit<Transaction, 'id' | 'userId' | 'createdAt'>;

export interface Budget {
  id: string;
  userId: string;
  category: ExpenseCategory;
  monthlyLimit: number;
  monthKey: string; // YYYY-MM
}

export type BudgetInput = Omit<Budget, 'id' | 'userId'>;

export interface SavingsGoal {
  id: string;
  userId: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  monthlyContribution: number;
  targetDate: string; // YYYY-MM-DD
  status: GoalStatus;
}

export type SavingsGoalInput = Omit<SavingsGoal, 'id' | 'userId'>;

export type DateFilterPreset = 'this_month' | 'last_month' | 'all_time' | 'custom';

export interface DashboardDateFilter {
  preset: DateFilterPreset;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
}

export interface MonthlyCashflowPoint {
  monthKey: string;
  label: string;
  income: number;
  expenses: number;
  net: number;
}

export interface SpendingTrendPoint {
  key: string;
  label: string;
  expenses: number;
  income: number;
  averageReference: number;
  isSelectedPeriod?: boolean;
}

export interface CategorySpendPoint {
  category: ExpenseCategory;
  spent: number;
  budgetLimit: number | null;
  utilizationPercent: number | null;
  sharePercent: number;
  color: string;
}

export interface FinancialSummary {
  activeMonthKey: string;
  activeMonthLabel: string;
  periodStartDate: string;
  periodEndDate: string;
  monthlyIncome: number;
  monthlyExpenses: number;
  netCashflow: number;
  savingsAmount: number;
  savingsRatePercent: number;
  totalBudgetLimit: number;
  totalBudgetUsed: number;
  totalGoalsSaved: number;
  totalGoalsTarget: number;
  incomeDeltaPercent: number | null;
  expenseDeltaPercent: number | null;
}

export type InsightFocusArea =
  | 'overview'
  | 'spending'
  | 'budgets'
  | 'savings'
  | 'unusual';

export interface InsightObservation {
  title: string;
  detail: string;
  sentiment: 'positive' | 'neutral' | 'attention';
}

export interface InsightActionStep {
  action: string;
  rationale: string;
  estimatedImpact: string;
}

export interface CategoryDriverInsight {
  category: string;
  sharePercent: number;
  observation: string;
}

export interface BudgetHighlightInsight {
  category: string;
  status: 'within' | 'approaching' | 'exceeded' | 'unbudgeted';
  observation: string;
}

export interface UnusualTransactionFlag {
  date: string;
  category: string;
  title: string;
  amount: number;
  reason: string;
  reviewNote: string;
}

export interface AIInsightReport {
  headline: string;
  executiveSummary: string;
  spendingSummary: {
    overview: string;
    cashflowContext: string;
  };
  categoryAnalysis: {
    summary: string;
    topDrivers: CategoryDriverInsight[];
  };
  spendingPatterns: InsightObservation[];
  budgetInsights: {
    summary: string;
    highlights: BudgetHighlightInsight[];
  };
  savingsSuggestions: InsightActionStep[];
  unusualTransactions: {
    summary: string;
    items: UnusualTransactionFlag[];
  };
  // Kept synchronized for compact Overview summary panel
  keyObservations: InsightObservation[];
  actionableSteps: InsightActionStep[];
  learningConcept: {
    topic: string;
    explanation: string;
  };
  disclaimer: string;
}

export interface AIInsightResponse {
  generatedAt: string;
  focusArea: InsightFocusArea;
  model: string;
  report: AIInsightReport;
}

export interface InsightDataBasis {
  periodLabel: string;
  startDate: string;
  endDate: string;
  dataMode: DataMode;
  transactionCount: number;
  incomeCount: number;
  expenseCount: number;
  categoryCount: number;
  goalCount: number;
  totalIncome: number;
  totalExpenses: number;
}

export interface AssistantHighlight {
  label: string;
  value: string;
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  highlights?: AssistantHighlight[];
  dataUsed?: string;
  followUpSuggestions?: string[];
  model?: string;
}

export interface AssistantApiResponse {
  generatedAt: string;
  model: string;
  answer: string;
  highlights: AssistantHighlight[];
  dataUsed: string;
  followUpSuggestions: string[];
}

export type NotificationType =
  | 'budget_approaching'
  | 'budget_exceeded'
  | 'goal_deadline'
  | 'transaction_activity'
  | 'report_ready'
  | 'security_update'
  | 'monthly_summary'
  | 'welcome';

export interface AppNotification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  read: boolean;
  targetRoute: AppRoute;
  eventKey: string;
  createdAt: string;
}

export interface AppNotificationInput {
  type: NotificationType;
  title: string;
  message: string;
  targetRoute: AppRoute;
  eventKey: string;
}

export type EmailEventType =
  | 'welcome'
  | 'account_verification'
  | 'password_reset_notice'
  | 'monthly_summary'
  | 'budget_warning'
  | 'budget_exceeded'
  | 'security_update'
  | 'account_activity'
  | 'financial_report'
  | 'test_email';

export type EmailCategory = 'account' | 'security' | 'budget' | 'summary' | 'activity';

export type EmailDeliveryStatus = 'sent' | 'failed' | 'skipped' | 'auth_required';

export interface EmailNotificationLog {
  id: string;
  userId: string;
  eventType: EmailEventType;
  category: EmailCategory;
  subject: string;
  recipient: string;
  status: EmailDeliveryStatus;
  read: boolean;
  eventKey: string;
  gmailMessageId?: string;
  errorSummary?: string;
  createdAt: string;
}

export interface EmailNotificationLogInput {
  eventType: EmailEventType;
  category: EmailCategory;
  subject: string;
  recipient: string;
  status: EmailDeliveryStatus;
  eventKey: string;
  gmailMessageId?: string;
  errorSummary?: string;
}

export interface EmailTemplatePayload {
  displayName?: string;
  currency?: CurrencyCode;
  appUrl?: string;
  monthLabel?: string;
  totalIncome?: number;
  totalExpenses?: number;
  netBalance?: number;
  savingsRate?: number;
  topCategories?: Array<{ category: string; amount: number; sharePct: number }>;
  transactionCount?: number;
  category?: string;
  spentAmount?: number;
  budgetLimit?: number;
  percentUsed?: number;
  thresholdPercent?: number;
  securityAction?: string;
  occurredAt?: string;
  activityKind?: 'income' | 'expense' | 'goal';
  activityTitle?: string;
  activityCategory?: string;
  activityAmount?: number;
  activityDate?: string;
  activitySource?: string;
  // Financial report email fields
  reportTypeLabel?: string;
  dateRangeLabel?: string;
  totalSavings?: number;
  budgetUsedPercent?: number;
  filterSummary?: string;
}

export interface EmailDispatchResult {
  ok: boolean;
  status: EmailDeliveryStatus;
  message: string;
  subject?: string;
  messageId?: string;
  duplicateSuppressed?: boolean;
  code?: string;
}

export type SmartSnapConfidence = 'high' | 'medium' | 'low';
export type SmartSnapImageCategory =
  | 'receipt'
  | 'upi_screenshot'
  | 'invoice'
  | 'bank_slip'
  | 'not_a_receipt';

export interface SmartSnapScanResult {
  scannedAt: string;
  model: string;
  isReadable: boolean;
  isBlurry: boolean;
  qualityIssue: string | null;
  imageCategory: SmartSnapImageCategory;
  confidence: SmartSnapConfidence;
  transactionType: TransactionType;
  typeUncertain: boolean;
  amount: number | null;
  amountReadable: boolean;
  currencyDetected: string;
  convertedToInrNote: string | null;
  date: string | null;
  dateReadable: boolean;
  merchantOrSender: string;
  category: TransactionCategory;
  description: string;
  noteSuggestion: string;
  warnings: string[];
}

export type ReportPeriodType = 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom';
export type ReportExportFormat = 'pdf' | 'xlsx' | 'csv' | 'email';
export type ReportTypeFilter = 'all' | 'income' | 'expense';
export type ReportExportStatus = 'completed' | 'emailed' | 'failed';

export interface ReportExportRecord {
  id: string;
  userId: string;
  reportType: ReportPeriodType;
  format: ReportExportFormat;
  periodLabel: string;
  startDate: string;
  endDate: string;
  typeFilter: ReportTypeFilter;
  categoryFilterSummary: string;
  transactionCount: number;
  totalIncome: number;
  totalExpenses: number;
  netBalance: number;
  fileName: string;
  status: ReportExportStatus;
  createdAt: string;
}

export type ReportExportRecordInput = Omit<ReportExportRecord, 'id' | 'userId' | 'createdAt'>;
