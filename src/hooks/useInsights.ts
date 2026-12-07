import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AIApiError,
  requestEducationalInsights,
  type RequestInsightsParams,
} from '../services/insightsService';
import type {
  AIInsightResponse,
  InsightDataBasis,
  InsightFocusArea,
} from '../types/finance';

interface CachedInsightEntry {
  response: AIInsightResponse;
  basis: InsightDataBasis;
  cachedAt: number;
}

const CLIENT_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes per unchanged data snapshot

function buildInsightCacheKey(
  params: Omit<RequestInsightsParams, 'focusArea' | 'forceRefresh' | 'signal'>,
  focusArea: InsightFocusArea
): string {
  const topTxId = params.transactions[0]?.id ?? 'none';
  return [
    params.dataMode,
    params.currency,
    params.summary.periodStartDate,
    params.summary.periodEndDate,
    focusArea,
    params.transactions.length,
    Math.round(params.summary.monthlyIncome * 100),
    Math.round(params.summary.monthlyExpenses * 100),
    Math.round(params.summary.totalBudgetLimit * 100),
    params.goals.length,
    topTxId,
  ].join('|');
}

export function useInsights() {
  const [focusArea, setFocusArea] = useState<InsightFocusArea>('overview');
  const [result, setResult] = useState<AIInsightResponse | null>(null);
  const [dataBasis, setDataBasis] = useState<InsightDataBasis | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [retryCooldownSec, setRetryCooldownSec] = useState(0);

  const inFlightRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const cacheRef = useRef<Map<string, CachedInsightEntry>>(new Map());

  // Tick down any rate-limit retry countdown cleanly
  useEffect(() => {
    if (retryCooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setRetryCooldownSec((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [retryCooldownSec]);

  // Abort in-flight request if hook unmounts
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
      inFlightRef.current = false;
    };
  }, []);

  const generate = useCallback(
    async (
      params: Omit<RequestInsightsParams, 'focusArea' | 'forceRefresh' | 'signal'>,
      overrideFocus?: InsightFocusArea,
      options?: { forceRefresh?: boolean }
    ) => {
      const targetFocus = overrideFocus ?? focusArea;
      const forceRefresh = Boolean(options?.forceRefresh);

      if (overrideFocus && overrideFocus !== focusArea) {
        setFocusArea(overrideFocus);
      }

      // Block duplicate concurrent requests (double-clicks, StrictMode, rapid lens taps)
      if (inFlightRef.current) {
        return false;
      }

      const cacheKey = buildInsightCacheKey(params, targetFocus);
      if (!forceRefresh) {
        const cached = cacheRef.current.get(cacheKey);
        if (cached && Date.now() - cached.cachedAt < CLIENT_CACHE_TTL_MS) {
          setResult(cached.response);
          setDataBasis(cached.basis);
          setError(null);
          setErrorCode(null);
          return false;
        }
      }

      const incomeCount = params.transactions.filter((t) => t.type === 'income').length;
      const expenseCount = params.transactions.filter((t) => t.type === 'expense').length;
      const snapshotBasis: InsightDataBasis = {
        periodLabel: params.summary.activeMonthLabel,
        startDate: params.summary.periodStartDate,
        endDate: params.summary.periodEndDate,
        dataMode: params.dataMode,
        transactionCount: params.transactions.length,
        incomeCount,
        expenseCount,
        categoryCount: params.categoryBreakdown.filter((c) => c.spent > 0).length,
        goalCount: params.goals.length,
        totalIncome: params.summary.monthlyIncome,
        totalExpenses: params.summary.monthlyExpenses,
      };

      const controller = new AbortController();
      abortRef.current?.abort();
      abortRef.current = controller;
      inFlightRef.current = true;

      setLoading(true);
      setError(null);
      setErrorCode(null);

      try {
        const response = await requestEducationalInsights({
          ...params,
          focusArea: targetFocus,
          forceRefresh,
          signal: controller.signal,
        });

        if (controller.signal.aborted) {
          return false;
        }

        cacheRef.current.set(cacheKey, {
          response,
          basis: snapshotBasis,
          cachedAt: Date.now(),
        });

        setResult(response);
        setDataBasis(snapshotBasis);
        setRetryCooldownSec(0);
        return true;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return false;
        }
        if (err instanceof AIApiError) {
          setError(err.message);
          setErrorCode(err.code ?? null);
          if (err.retryAfterSeconds && err.retryAfterSeconds > 0) {
            setRetryCooldownSec(Math.min(err.retryAfterSeconds, 60));
          }
        } else {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to generate educational insights right now.'
          );
          setErrorCode('NETWORK_ERROR');
        }
        return false;
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        inFlightRef.current = false;
        setLoading(false);
      }
    },
    [focusArea]
  );

  const clear = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    inFlightRef.current = false;
    cacheRef.current.clear();
    setResult(null);
    setDataBasis(null);
    setError(null);
    setErrorCode(null);
    setRetryCooldownSec(0);
  }, []);

  return {
    focusArea,
    setFocusArea,
    result,
    dataBasis,
    loading,
    error,
    errorCode,
    retryCooldownSec,
    generate,
    clear,
  };
}
