import type { Budget, SavingsGoal, Transaction } from '../types/finance';
import { getRecentMonthKeys } from '../utils/financeAnalytics';
import { getCurrentMonthKey } from '../utils/formatters';

/**
 * Clearly labelled Synthetic Sample Dataset for SpendSense AI initial preview.
 * All figures are generated fictional placeholders—never real user financial data.
 */
export function createSyntheticSampleData(): {
  transactions: Transaction[];
  budgets: Budget[];
  goals: SavingsGoal[];
} {
  const currentMonth = getCurrentMonthKey();
  const months = getRecentMonthKeys(6, currentMonth); // oldest -> newest
  const [m0, m1, m2, m3, m4, m5] = months;

  const sampleUserId = 'synthetic-preview-user';

  const transactions: Transaction[] = [
    // Current month (m5) — detailed ledger in INR scale
    {
      id: 'sample-tx-01',
      userId: sampleUserId,
      type: 'income',
      title: 'Monthly Salary Credit',
      category: 'Salary',
      amount: 85000,
      date: `${m5}-01`,
      note: 'Synthetic monthly payroll illustration',
    },
    {
      id: 'sample-tx-02',
      userId: sampleUserId,
      type: 'income',
      title: 'Product Advisory Retainer',
      category: 'Freelance',
      amount: 18500,
      date: `${m5}-03`,
      note: 'Synthetic consulting invoice',
    },
    {
      id: 'sample-tx-03',
      userId: sampleUserId,
      type: 'expense',
      title: 'Apartment Monthly Rent',
      category: 'Housing',
      amount: 24000,
      date: `${m5}-01`,
      note: 'Monthly housing rent',
    },
    {
      id: 'sample-tx-04',
      userId: sampleUserId,
      type: 'expense',
      title: 'Fresh Market Groceries',
      category: 'Dining & Groceries',
      amount: 6450,
      date: `${m5}-02`,
      note: 'Household produce and staples',
    },
    {
      id: 'sample-tx-05',
      userId: sampleUserId,
      type: 'expense',
      title: 'Electricity & Fiber Broadband',
      category: 'Utilities',
      amount: 3450,
      date: `${m5}-03`,
      note: 'Power bill and gigabit internet',
    },
    {
      id: 'sample-tx-06',
      userId: sampleUserId,
      type: 'expense',
      title: 'Metro Pass & Cab Commute',
      category: 'Transport',
      amount: 3800,
      date: `${m5}-04`,
      note: 'Monthly transit and rideshares',
    },
    {
      id: 'sample-tx-07',
      userId: sampleUserId,
      type: 'expense',
      title: 'Cloud Storage & Media Suite',
      category: 'Subscriptions',
      amount: 1699,
      date: `${m5}-04`,
      note: 'Recurring digital memberships',
    },
    {
      id: 'sample-tx-08',
      userId: sampleUserId,
      type: 'expense',
      title: 'Weekend Family Dinner',
      category: 'Dining & Groceries',
      amount: 2850,
      date: `${m5}-05`,
      note: 'Dining out',
    },
    {
      id: 'sample-tx-09',
      userId: sampleUserId,
      type: 'expense',
      title: 'Preventive Health Checkup',
      category: 'Healthcare',
      amount: 2400,
      date: `${m5}-05`,
      note: 'Routine wellness labs',
    },
    {
      id: 'sample-tx-10',
      userId: sampleUserId,
      type: 'expense',
      title: 'Fitness Club & Running Shoes',
      category: 'Lifestyle',
      amount: 4200,
      date: `${m5}-05`,
      note: 'Monthly gym and essentials',
    },

    // Prior 5 months (m0..m4) for clean 6-month trend visualization
    {
      id: 'sample-tx-m4-in',
      userId: sampleUserId,
      type: 'income',
      title: 'Monthly Salary & Advisory',
      category: 'Salary',
      amount: 98000,
      date: `${m4}-01`,
      note: 'Synthetic prior-month income',
    },
    {
      id: 'sample-tx-m4-ex1',
      userId: sampleUserId,
      type: 'expense',
      title: 'Housing & Utilities',
      category: 'Housing',
      amount: 27400,
      date: `${m4}-03`,
      note: 'Synthetic prior-month fixed expenses',
    },
    {
      id: 'sample-tx-m4-ex2',
      userId: sampleUserId,
      type: 'expense',
      title: 'Dining, Transport & Lifestyle',
      category: 'Dining & Groceries',
      amount: 24900,
      date: `${m4}-16`,
      note: 'Synthetic prior-month variable expenses',
    },

    {
      id: 'sample-tx-m3-in',
      userId: sampleUserId,
      type: 'income',
      title: 'Monthly Salary & Dividends',
      category: 'Salary',
      amount: 92500,
      date: `${m3}-01`,
      note: 'Synthetic historical income',
    },
    {
      id: 'sample-tx-m3-ex1',
      userId: sampleUserId,
      type: 'expense',
      title: 'Housing & Essential Bills',
      category: 'Housing',
      amount: 27100,
      date: `${m3}-04`,
      note: 'Synthetic fixed costs',
    },
    {
      id: 'sample-tx-m3-ex2',
      userId: sampleUserId,
      type: 'expense',
      title: 'Variable Monthly Spending',
      category: 'Lifestyle',
      amount: 28600,
      date: `${m3}-18`,
      note: 'Synthetic variable spending',
    },

    {
      id: 'sample-tx-m2-in',
      userId: sampleUserId,
      type: 'income',
      title: 'Monthly Salary & Freelance',
      category: 'Salary',
      amount: 101000,
      date: `${m2}-01`,
      note: 'Synthetic historical income',
    },
    {
      id: 'sample-tx-m2-ex1',
      userId: sampleUserId,
      type: 'expense',
      title: 'Housing & Essential Bills',
      category: 'Housing',
      amount: 27350,
      date: `${m2}-03`,
      note: 'Synthetic fixed costs',
    },
    {
      id: 'sample-tx-m2-ex2',
      userId: sampleUserId,
      type: 'expense',
      title: 'Dining & Travel Expenses',
      category: 'Transport',
      amount: 25400,
      date: `${m2}-19`,
      note: 'Synthetic variable spending',
    },

    {
      id: 'sample-tx-m1-in',
      userId: sampleUserId,
      type: 'income',
      title: 'Monthly Salary Credit',
      category: 'Salary',
      amount: 88000,
      date: `${m1}-01`,
      note: 'Synthetic historical income',
    },
    {
      id: 'sample-tx-m1-ex1',
      userId: sampleUserId,
      type: 'expense',
      title: 'Housing & Utilities',
      category: 'Housing',
      amount: 26900,
      date: `${m1}-04`,
      note: 'Synthetic fixed costs',
    },
    {
      id: 'sample-tx-m1-ex2',
      userId: sampleUserId,
      type: 'expense',
      title: 'Everyday Living Costs',
      category: 'Dining & Groceries',
      amount: 26100,
      date: `${m1}-20`,
      note: 'Synthetic variable spending',
    },

    {
      id: 'sample-tx-m0-in',
      userId: sampleUserId,
      type: 'income',
      title: 'Monthly Salary Credit',
      category: 'Salary',
      amount: 86500,
      date: `${m0}-01`,
      note: 'Synthetic historical income',
    },
    {
      id: 'sample-tx-m0-ex1',
      userId: sampleUserId,
      type: 'expense',
      title: 'Housing & Utilities',
      category: 'Housing',
      amount: 26800,
      date: `${m0}-04`,
      note: 'Synthetic fixed costs',
    },
    {
      id: 'sample-tx-m0-ex2',
      userId: sampleUserId,
      type: 'expense',
      title: 'Groceries & Commuting',
      category: 'Dining & Groceries',
      amount: 24500,
      date: `${m0}-15`,
      note: 'Synthetic variable spending',
    },
  ];

  const budgets: Budget[] = [
    {
      id: 'sample-bud-housing',
      userId: sampleUserId,
      category: 'Housing',
      monthlyLimit: 25000,
      monthKey: m5,
    },
    {
      id: 'sample-bud-dining',
      userId: sampleUserId,
      category: 'Dining & Groceries',
      monthlyLimit: 12000,
      monthKey: m5,
    },
    {
      id: 'sample-bud-transport',
      userId: sampleUserId,
      category: 'Transport',
      monthlyLimit: 5000,
      monthKey: m5,
    },
    {
      id: 'sample-bud-utilities',
      userId: sampleUserId,
      category: 'Utilities',
      monthlyLimit: 4000,
      monthKey: m5,
    },
    {
      id: 'sample-bud-subscriptions',
      userId: sampleUserId,
      category: 'Subscriptions',
      monthlyLimit: 2000,
      monthKey: m5,
    },
    {
      id: 'sample-bud-lifestyle',
      userId: sampleUserId,
      category: 'Lifestyle',
      monthlyLimit: 6000,
      monthKey: m5,
    },
  ];

  const goals: SavingsGoal[] = [
    {
      id: 'sample-goal-emergency',
      userId: sampleUserId,
      name: '6-Month Emergency Reserve',
      targetAmount: 350000,
      currentAmount: 255000,
      monthlyContribution: 15000,
      targetDate: '2027-06-30',
      status: 'active',
    },
    {
      id: 'sample-goal-travel',
      userId: sampleUserId,
      name: 'Himalayan & Coastal Travel Fund',
      targetAmount: 85000,
      currentAmount: 54000,
      monthlyContribution: 6500,
      targetDate: '2027-04-15',
      status: 'active',
    },
    {
      id: 'sample-goal-home',
      userId: sampleUserId,
      name: 'Home Office Workstation',
      targetAmount: 60000,
      currentAmount: 60000,
      monthlyContribution: 0,
      targetDate: `${m5}-01`,
      status: 'completed',
    },
  ];

  return { transactions, budgets, goals };
}

