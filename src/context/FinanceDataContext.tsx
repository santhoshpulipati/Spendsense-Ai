import { createContext, useContext, type ReactNode } from 'react';
import { useFinanceData } from '../hooks/useFinanceData';

export type FinanceDataContextValue = ReturnType<typeof useFinanceData>;

const FinanceDataContext = createContext<FinanceDataContextValue | null>(null);

interface FinanceDataProviderProps {
  isPreview?: boolean;
  children: ReactNode;
}

/**
 * Single real-time financial data provider backed by Cloud Firestore onSnapshot listeners.
 * Ensures Dashboard, Transactions/Ledger, SmartSnap AI, Budgets, Reports, Goals,
 * AI Insights, AI Assistant, and Simulator all read from the exact same live state.
 */
export function FinanceDataProvider({
  isPreview = false,
  children,
}: FinanceDataProviderProps) {
  const value = useFinanceData(isPreview);
  return (
    <FinanceDataContext.Provider value={value}>
      {children}
    </FinanceDataContext.Provider>
  );
}

export function useFinanceDataContext(): FinanceDataContextValue {
  const ctx = useContext(FinanceDataContext);
  if (!ctx) {
    throw new Error('useFinanceDataContext must be used within a FinanceDataProvider.');
  }
  return ctx;
}
