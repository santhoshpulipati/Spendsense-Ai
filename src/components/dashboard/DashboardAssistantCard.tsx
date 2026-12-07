import {
  AlertCircle,
  ArrowRight,
  Check,
  Copy,
  Database,
  MessageSquarePlus,
  RefreshCw,
  Send,
  Sparkles,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { motionTokens } from '../../design/tokens';
import {
  AIApiError,
  askSpendSenseAssistant,
  buildLocalAssistantSnapshot,
} from '../../services/assistantService';
import type {
  AppRoute,
  AssistantMessage,
  Budget,
  CategorySpendPoint,
  CurrencyCode,
  DataMode,
  FinancialSummary,
  SavingsGoal,
  SpendingTrendPoint,
  Transaction,
} from '../../types/finance';
import { formatCurrency } from '../../utils/formatters';
import { Button } from '../ui/Button';

interface DashboardAssistantCardProps {
  dataMode: DataMode;
  currency: CurrencyCode;
  isAccountEmpty: boolean;
  transactions: Transaction[];
  budgets: Budget[];
  goals: SavingsGoal[];
  summary: FinancialSummary;
  categoryBreakdown: CategorySpendPoint[];
  spendingTrendMonthly: SpendingTrendPoint[];
  onNavigate: (route: AppRoute) => void;
}

const MAX_QUESTION_CHARS = 500;

const QUICK_PROMPTS = [
  'How much did I spend this month?',
  'Which category has the highest expenses?',
  'How much budget is remaining?',
  'Compare this month with last month.',
] as const;

function renderFormattedReply(text: string) {
  const lines = text
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);

  return (
    <div className="space-y-2 text-[13px] sm:text-sm text-slate-800 dark:text-[#E2E8F0] leading-relaxed">
      {lines.map((line, index) => {
        if (line.startsWith('- ') || line.startsWith('• ')) {
          return (
            <div key={index} className="flex items-start gap-2.5 pl-0.5">
              <span
                className="w-1.5 h-1.5 rounded-full bg-gradient-to-r from-[#38BDF8] to-[#8B5CF6] shrink-0 mt-2"
                aria-hidden="true"
              />
              <span className="flex-1">{line.slice(2).trim()}</span>
            </div>
          );
        }
        return <p key={index}>{line}</p>;
      })}
    </div>
  );
}

export function DashboardAssistantCard({
  dataMode,
  currency,
  isAccountEmpty,
  transactions,
  budgets,
  goals,
  summary,
  categoryBreakdown,
  spendingTrendMonthly,
  onNavigate,
}: DashboardAssistantCardProps) {
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [retryCooldownSec, setRetryCooldownSec] = useState(0);
  const [failedQuestion, setFailedQuestion] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const sendingLockRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const lastSubmittedRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });
  const endRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const snapshot = useMemo(
    () => buildLocalAssistantSnapshot(transactions, budgets, goals),
    [transactions, budgets, goals]
  );

  useEffect(() => {
    if (retryCooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setRetryCooldownSec((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [retryCooldownSec]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
      sendingLockRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (messages.length > 0 || sending) {
      endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [messages, sending]);

  const sendQuestion = async (raw: string, isRetry = false) => {
    const cleaned = raw.trim();
    if (cleaned.length < 2) {
      setValidationError('Enter at least 2 characters to ask SpendSense AI.');
      return;
    }
    if (cleaned.length > MAX_QUESTION_CHARS) {
      setValidationError(`Questions must be ${MAX_QUESTION_CHARS} characters or fewer.`);
      return;
    }
    if (sending || sendingLockRef.current || retryCooldownSec > 0) return;

    const now = Date.now();
    if (
      !isRetry &&
      lastSubmittedRef.current.text.toLowerCase() === cleaned.toLowerCase() &&
      now - lastSubmittedRef.current.at < 1500
    ) {
      return;
    }

    lastSubmittedRef.current = { text: cleaned, at: now };
    sendingLockRef.current = true;

    const controller = new AbortController();
    abortRef.current?.abort();
    abortRef.current = controller;

    setValidationError(null);
    setApiError(null);
    setFailedQuestion(null);

    const historySnapshot = messages;
    let workingMessages = messages;
    if (!isRetry) {
      const userMessage: AssistantMessage = {
        id: `dash-user-${Date.now()}`,
        role: 'user',
        content: cleaned,
        timestamp: new Date().toISOString(),
      };
      workingMessages = [...messages, userMessage];
      setMessages(workingMessages);
      setDraft('');
    }

    setSending(true);
    try {
      const reply = await askSpendSenseAssistant({
        question: cleaned,
        history: historySnapshot,
        transactions,
        budgets,
        goals,
        selectedSummary: summary,
        selectedCategoryBreakdown: categoryBreakdown,
        spendingTrendMonthly,
        currency,
        dataMode,
        signal: controller.signal,
      });

      if (controller.signal.aborted) return;

      const assistantMsg: AssistantMessage = {
        id: `dash-ai-${Date.now()}`,
        role: 'assistant',
        content: reply.answer,
        timestamp: reply.generatedAt,
        highlights: reply.highlights,
        dataUsed: reply.dataUsed,
        followUpSuggestions: reply.followUpSuggestions,
        model: reply.model,
      };
      setMessages([...workingMessages, assistantMsg]);
      setRetryCooldownSec(0);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (err instanceof AIApiError) {
        setApiError(err.message);
        if (err.retryAfterSeconds && err.retryAfterSeconds > 0) {
          setRetryCooldownSec(Math.min(err.retryAfterSeconds, 60));
        }
      } else {
        setApiError(
          err instanceof Error
            ? err.message
            : 'Unable to reach SpendSense AI right now. Please try again.'
        );
      }
      setFailedQuestion(cleaned);
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      sendingLockRef.current = false;
      setSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendQuestion(draft);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!sending && retryCooldownSec === 0 && draft.trim().length >= 2) {
        void sendQuestion(draft);
      }
    }
  };

  const handleReset = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    sendingLockRef.current = false;
    setSending(false);
    setMessages([]);
    setApiError(null);
    setFailedQuestion(null);
    setValidationError(null);
    inputRef.current?.focus();
  };

  const handleCopy = async (msg: AssistantMessage) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedId(msg.id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === msg.id ? null : prev));
      }, 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <section
      id="dashboard-ai-assistant"
      aria-label="SpendSense AI Financial Assistant"
      className="relative overflow-hidden rounded-2xl bg-white/95 dark:bg-[#151C2F]/85 dark:backdrop-blur-2xl border border-slate-200/90 dark:border-white/[0.1] shadow-[0_8px_30px_-14px_rgba(37,99,235,0.12)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08),0_24px_60px_-22px_rgba(2,6,23,0.92)]"
    >
      {/* Subtle Copilot-style top gradient hairline */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-[#38BDF8]/80 via-[#8B5CF6]/90 to-[#38BDF8]/50"
        aria-hidden="true"
      />
      {/* Ambient soft radial aura */}
      <div
        className="pointer-events-none absolute -top-28 left-1/2 -translate-x-1/2 w-[540px] h-[220px] rounded-full bg-gradient-to-r from-[#3B82F6]/12 via-[#8B5CF6]/16 to-[#38BDF8]/10 blur-3xl dark:opacity-100 opacity-55"
        aria-hidden="true"
      />

      <div className="relative z-10 p-5 sm:p-6 lg:p-7 space-y-5">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#3B82F6] via-[#6366F1] to-[#8B5CF6] text-white shadow-[0_8px_20px_-6px_rgba(99,102,241,0.65)] flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <h2 className="text-base sm:text-[17px] font-semibold tracking-[-0.02em] text-slate-900 dark:text-white">
                  SpendSense AI Financial Assistant
                </h2>
                <span className="text-xs text-slate-400 dark:text-white/25 hidden sm:inline" aria-hidden="true">
                  ·
                </span>
                <span className="text-xs font-medium text-blue-600 dark:text-[#60A5FA]">
                  {summary.activeMonthLabel}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5 truncate">
                {isAccountEmpty
                  ? 'Ready to guide your budget setup — add transactions anytime for personalized analysis.'
                  : `Synced with ${transactions.length} recorded ${
                      transactions.length === 1 ? 'entry' : 'entries'
                    } · ${budgets.length} ${budgets.length === 1 ? 'budget' : 'budgets'} · ${formatCurrency(
                      summary.monthlyExpenses,
                      currency
                    )} spent this period`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {messages.length > 0 && (
              <button
                type="button"
                disabled={sending}
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-xl text-xs font-medium text-slate-600 dark:text-[#CBD5E1] hover:text-slate-900 dark:hover:text-white bg-slate-100/80 dark:bg-white/[0.05] hover:bg-slate-200/70 dark:hover:bg-white/[0.09] border border-slate-200/80 dark:border-white/[0.09] transition-colors whitespace-nowrap disabled:opacity-50"
              >
                <MessageSquarePlus className="w-3.5 h-3.5 text-violet-600 dark:text-[#A78BFA]" aria-hidden="true" />
                New chat
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('assistant')}
              className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[34px] rounded-xl text-xs font-medium text-blue-700 dark:text-[#93C5FD] hover:text-blue-900 dark:hover:text-white bg-blue-50/80 dark:bg-[#3B82F6]/12 hover:bg-blue-100/80 dark:hover:bg-[#3B82F6]/20 border border-blue-200/80 dark:border-[#3B82F6]/25 transition-colors whitespace-nowrap"
            >
              Full workspace
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Conversation Area or Centered Starter Suggestions */}
        {messages.length === 0 ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={sending}
                  onClick={() => void sendQuestion(prompt)}
                  className="group text-left px-3.5 py-3 rounded-xl bg-slate-50/90 hover:bg-white dark:bg-[#0A1022]/75 dark:hover:bg-[#17213D] border border-slate-200/85 dark:border-white/[0.08] hover:border-blue-300 dark:hover:border-[#6366F1]/50 transition-[background-color,border-color,transform] duration-150 hover:-translate-y-[1px] flex items-center justify-between gap-2.5 min-h-[48px] disabled:opacity-50"
                >
                  <span className="text-xs font-medium text-slate-700 dark:text-[#E2E8F0] group-hover:text-slate-900 dark:group-hover:text-white leading-snug">
                    {prompt}
                  </span>
                  <ArrowRight
                    className="w-3.5 h-3.5 text-slate-400 dark:text-[#64748B] group-hover:text-blue-600 dark:group-hover:text-[#38BDF8] group-hover:translate-x-0.5 transition-transform shrink-0"
                    aria-hidden="true"
                  />
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div
            className="max-h-[340px] overflow-y-auto space-y-3.5 pr-1 py-1"
            aria-live="polite"
          >
            {messages.map((msg) => {
              if (msg.role === 'user') {
                return (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: motionTokens.durationFast,
                      ease: motionTokens.easeOutExpo,
                    }}
                    className="flex justify-end"
                  >
                    <div className="max-w-[85%] sm:max-w-[72%] px-4 py-2.5 rounded-2xl rounded-br-md bg-gradient-to-r from-[#2563EB] via-[#6366F1] to-[#7C3AED] text-sm text-white shadow-[0_6px_18px_-4px_rgba(99,102,241,0.45)] leading-relaxed">
                      {msg.content}
                    </div>
                  </motion.div>
                );
              }

              const isCopied = copiedId === msg.id;

              return (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: motionTokens.durationBase,
                    ease: motionTokens.easeOutExpo,
                  }}
                  className="flex justify-start"
                >
                  <article className="w-full sm:max-w-[90%] rounded-2xl rounded-bl-md bg-slate-50/90 dark:bg-[#0A1022]/85 border border-slate-200/85 dark:border-white/[0.085] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-blue-700 dark:text-[#93C5FD]">
                        <Sparkles className="w-3.5 h-3.5 text-violet-600 dark:text-[#A78BFA]" aria-hidden="true" />
                        SpendSense AI
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopy(msg)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-slate-500 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/[0.08] transition-colors"
                      >
                        {isCopied ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-600 dark:text-[#4ADE80]" aria-hidden="true" />
                            <span className="text-emerald-600 dark:text-[#4ADE80]">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" aria-hidden="true" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>

                    {renderFormattedReply(msg.content)}

                    {msg.highlights && msg.highlights.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2.5 border-t border-slate-200/80 dark:border-white/[0.07]">
                        {msg.highlights.map((h, idx) => (
                          <div
                            key={`${h.label}-${idx}`}
                            className="rounded-xl bg-white dark:bg-[#131C34] border border-slate-200/80 dark:border-white/[0.07] px-3 py-2 min-w-0"
                          >
                            <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] truncate">
                              {h.label}
                            </p>
                            <p className="text-sm font-mono tabular-nums font-semibold text-slate-900 dark:text-white truncate mt-0.5">
                              {h.value}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    {msg.dataUsed && (
                      <div className="flex items-start gap-2 pt-2 border-t border-slate-200/80 dark:border-white/[0.07] text-[11px] text-slate-500 dark:text-[#94A3B8]">
                        <Database className="w-3.5 h-3.5 text-[#38BDF8] shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{msg.dataUsed}</span>
                      </div>
                    )}

                    {msg.followUpSuggestions && msg.followUpSuggestions.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {msg.followUpSuggestions.slice(0, 3).map((suggestion) => (
                          <button
                            key={suggestion}
                            type="button"
                            disabled={sending}
                            onClick={() => void sendQuestion(suggestion)}
                            className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 dark:bg-white/[0.05] dark:hover:bg-white/[0.1] border border-slate-200/85 dark:border-white/[0.09] text-[11px] font-medium text-slate-700 dark:text-[#CBD5E1] transition-colors disabled:opacity-50"
                          >
                            {suggestion}
                          </button>
                        ))}
                      </div>
                    )}
                  </article>
                </motion.div>
              );
            })}

            {sending && (
              <div
                role="status"
                aria-busy="true"
                className="flex justify-start"
              >
                <div className="inline-flex items-center gap-2.5 rounded-2xl rounded-bl-md bg-slate-50 dark:bg-[#0A1022] border border-blue-200/90 dark:border-[#6366F1]/40 px-4 py-3">
                  <Sparkles className="w-3.5 h-3.5 text-violet-600 dark:text-[#A78BFA]" aria-hidden="true" />
                  <span className="text-xs font-medium text-slate-600 dark:text-[#CBD5E1]">
                    Analyzing your financial records
                  </span>
                  <span className="inline-flex items-center gap-1" aria-hidden="true">
                    <span className="ss-typing-dot w-1.5 h-1.5 rounded-full bg-[#38BDF8]" />
                    <span className="ss-typing-dot ss-typing-dot-2 w-1.5 h-1.5 rounded-full bg-[#6366F1]" />
                    <span className="ss-typing-dot ss-typing-dot-3 w-1.5 h-1.5 rounded-full bg-[#8B5CF6]" />
                  </span>
                </div>
              </div>
            )}

            {apiError && !sending && (
              <div
                role="alert"
                className="rounded-xl bg-rose-50 dark:bg-[#F87171]/10 border border-rose-200 dark:border-[#F87171]/30 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-2.5 text-xs text-rose-800 dark:text-[#FECACA]">
                  <AlertCircle className="w-4 h-4 text-rose-600 dark:text-[#F87171] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{apiError}</span>
                </div>
                {failedQuestion && (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={retryCooldownSec > 0}
                    onClick={() => void sendQuestion(failedQuestion, true)}
                    leftIcon={<RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />}
                  >
                    {retryCooldownSec > 0 ? `Retry in ${retryCooldownSec}s` : 'Retry'}
                  </Button>
                )}
              </div>
            )}

            <div ref={endRef} />
          </div>
        )}

        {/* Copilot-style Prompt Composer */}
        <form onSubmit={handleSubmit} className="space-y-1.5">
          <label htmlFor="dashboard-ai-prompt" className="sr-only">
            Ask SpendSense AI a financial question
          </label>
          <div
            className={`flex items-center gap-2 p-1.5 pl-4 rounded-2xl bg-slate-50/90 dark:bg-[#080E1E]/90 border transition-[border-color,box-shadow] ${
              validationError
                ? 'border-rose-500 ring-2 ring-rose-500/20'
                : 'border-slate-300/90 dark:border-white/[0.12] focus-within:border-[#6366F1] focus-within:ring-2 focus-within:ring-[#6366F1]/25'
            }`}
          >
            <Sparkles
              className="w-4 h-4 text-blue-600 dark:text-[#38BDF8] shrink-0"
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              id="dashboard-ai-prompt"
              type="text"
              value={draft}
              maxLength={MAX_QUESTION_CHARS}
              disabled={sending}
              onChange={(e) => {
                setDraft(e.target.value);
                if (validationError) setValidationError(null);
              }}
              onKeyDown={handleKeyDown}
              placeholder={`Ask SpendSense AI about your ${snapshot.thisMonthLabel} spending, remaining budgets, or savings...`}
              className="flex-1 min-w-0 bg-transparent py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-[#64748B] focus:outline-none disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={sending || retryCooldownSec > 0 || draft.trim().length < 2}
              className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[40px] rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-[#2563EB] via-[#6366F1] to-[#7C3AED] hover:from-[#3B82F6] hover:via-[#7C3AED] hover:to-[#8B5CF6] shadow-[0_6px_18px_-4px_rgba(99,102,241,0.5)] transition-[opacity,transform,box-shadow] duration-150 active:scale-[0.98] disabled:opacity-45 disabled:pointer-events-none whitespace-nowrap shrink-0"
            >
              {sending ? (
                <RefreshCw className="w-3.5 h-3.5 motion-safe:animate-spin" aria-hidden="true" />
              ) : (
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{retryCooldownSec > 0 ? `Wait ${retryCooldownSec}s` : 'Ask AI'}</span>
            </button>
          </div>
          {validationError && (
            <p role="alert" className="text-[11px] font-medium text-rose-600 dark:text-[#FCA5A5] pl-1">
              {validationError}
            </p>
          )}
        </form>
      </div>
    </section>
  );
}
