import {
  AlertCircle,
  ArrowRight,
  Check,
  Copy,
  Database,
  History,
  Lock,
  MessageSquarePlus,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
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
import { Button } from '../components/ui/Button';
import { motionTokens } from '../design/tokens';
import { useAuth } from '../hooks/useAuth';
import {
  AIApiError,
  askSpendSenseAssistant,
  buildLocalAssistantSnapshot,
} from '../services/assistantService';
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
  TransactionType,
} from '../types/finance';
import { formatCurrency, formatPercent } from '../utils/formatters';

interface AssistantPageProps {
  dataMode: DataMode;
  currency: CurrencyCode;
  dataLoading: boolean;
  isAccountEmpty: boolean;
  transactions: Transaction[];
  budgets: Budget[];
  goals: SavingsGoal[];
  summary: FinancialSummary;
  categoryBreakdown: CategorySpendPoint[];
  spendingTrendMonthly: SpendingTrendPoint[];
  onAddTransaction: (defaultType?: TransactionType) => void;
  onNavigate: (route: AppRoute) => void;
}

interface ConversationThread {
  id: string;
  title: string;
  updatedAt: string;
  messages: AssistantMessage[];
}

const MAX_QUESTION_CHARS = 500;
const MAX_SAVED_THREADS = 12;

const STARTER_PROMPTS = [
  'How much did I spend this month?',
  'Which category has the highest expenses?',
  'How much budget is remaining?',
  'Compare this month with last month.',
  'Show my spending trends.',
] as const;

function getHistoryStorageKey(uid: string | undefined, dataMode: DataMode): string {
  if (dataMode === 'sample') return 'spendsense_chat_threads_sample';
  return `spendsense_chat_threads_${uid || 'anon'}`;
}

function loadSavedThreads(storageKey: string): ConversationThread[] {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is ConversationThread =>
          item &&
          typeof item.id === 'string' &&
          typeof item.title === 'string' &&
          Array.isArray(item.messages)
      )
      .slice(0, MAX_SAVED_THREADS);
  } catch {
    return [];
  }
}

function persistThreads(storageKey: string, threads: ConversationThread[]) {
  try {
    window.localStorage.setItem(
      storageKey,
      JSON.stringify(threads.slice(0, MAX_SAVED_THREADS))
    );
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function formatMessageTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatThreadTime(iso: string): string {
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

function renderAnswerLines(text: string) {
  const blocks = text
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);

  return (
    <div className="space-y-2.5 text-sm text-slate-800 dark:text-[#E2E8F0] leading-relaxed">
      {blocks.map((block, idx) => {
        if (block.startsWith('- ') || block.startsWith('• ')) {
          return (
            <div key={idx} className="flex items-start gap-2.5 pl-0.5">
              <span
                className="w-1.5 h-1.5 rounded-full bg-violet-500 dark:bg-[#A78BFA] shrink-0 mt-2"
                aria-hidden="true"
              />
              <span className="flex-1">{block.slice(2).trim()}</span>
            </div>
          );
        }
        return <p key={idx}>{block}</p>;
      })}
    </div>
  );
}

export function AssistantPage({
  dataMode,
  currency,
  dataLoading,
  isAccountEmpty,
  transactions,
  budgets,
  goals,
  summary,
  categoryBreakdown,
  spendingTrendMonthly,
  onAddTransaction,
  onNavigate,
}: AssistantPageProps) {
  const { user } = useAuth();
  const storageKey = getHistoryStorageKey(user?.uid, dataMode);

  const [threads, setThreads] = useState<ConversationThread[]>(() =>
    loadSavedThreads(storageKey)
  );
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [apiErrorCode, setApiErrorCode] = useState<string | null>(null);
  const [retryCooldownSec, setRetryCooldownSec] = useState(0);
  const [failedQuestion, setFailedQuestion] = useState<string | null>(null);
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);

  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const sendingLockRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const lastSubmittedRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });

  // Reload saved threads whenever authenticated user or dataMode switches
  useEffect(() => {
    const loaded = loadSavedThreads(storageKey);
    setThreads(loaded);
    setActiveThreadId(null);
    setMessages([]);
    setApiError(null);
    setFailedQuestion(null);
  }, [storageKey]);

  // Auto-resize composer textarea cleanly
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [draft]);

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
      transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages, sending]);

  const upsertThread = (threadId: string, updatedMessages: AssistantMessage[]) => {
    const firstUserMsg = updatedMessages.find((m) => m.role === 'user')?.content ?? 'New conversation';
    const title = firstUserMsg.length > 52 ? `${firstUserMsg.slice(0, 52)}…` : firstUserMsg;
    const updatedAt = new Date().toISOString();

    setThreads((prev) => {
      const nextThread: ConversationThread = {
        id: threadId,
        title,
        updatedAt,
        messages: updatedMessages,
      };
      const filtered = prev.filter((t) => t.id !== threadId);
      const nextList = [nextThread, ...filtered].slice(0, MAX_SAVED_THREADS);
      persistThreads(storageKey, nextList);
      return nextList;
    });
  };

  const sendQuestion = async (rawQuestion: string, isRetry = false) => {
    const cleaned = rawQuestion.trim();
    if (cleaned.length < 2) {
      setValidationError('Please enter a question with at least 2 characters.');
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
    setApiErrorCode(null);
    setFailedQuestion(null);

    const threadId = activeThreadId ?? `thread-${Date.now()}`;
    if (!activeThreadId) {
      setActiveThreadId(threadId);
    }

    const historySnapshot = messages;
    let workingMessages = messages;
    if (!isRetry) {
      const userMessage: AssistantMessage = {
        id: `user-${Date.now()}`,
        role: 'user',
        content: cleaned,
        timestamp: new Date().toISOString(),
      };
      workingMessages = [...messages, userMessage];
      setMessages(workingMessages);
      upsertThread(threadId, workingMessages);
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

      if (controller.signal.aborted) {
        return;
      }

      const assistantMessage: AssistantMessage = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        content: reply.answer,
        timestamp: reply.generatedAt,
        highlights: reply.highlights,
        dataUsed: reply.dataUsed,
        followUpSuggestions: reply.followUpSuggestions,
        model: reply.model,
      };
      const finalMessages = [...workingMessages, assistantMessage];
      setMessages(finalMessages);
      upsertThread(threadId, finalMessages);
      setRetryCooldownSec(0);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      if (err instanceof AIApiError) {
        setApiError(err.message);
        setApiErrorCode(err.code ?? null);
        if (err.retryAfterSeconds && err.retryAfterSeconds > 0) {
          setRetryCooldownSec(Math.min(err.retryAfterSeconds, 60));
        }
      } else {
        setApiError(
          err instanceof Error
            ? err.message
            : 'Unable to reach SpendSense AI right now. Please try again.'
        );
        setApiErrorCode('NETWORK_ERROR');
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

  const handleCopyResponse = async (message: AssistantMessage) => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopiedMessageId(message.id);
      window.setTimeout(() => {
        setCopiedMessageId((prev) => (prev === message.id ? null : prev));
      }, 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleFormSubmit = (event: FormEvent) => {
    event.preventDefault();
    void sendQuestion(draft);
  };

  const handleTextareaKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (!sending && retryCooldownSec === 0 && draft.trim().length >= 2) {
        void sendQuestion(draft);
      }
    }
  };

  const handleNewChat = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    sendingLockRef.current = false;
    setSending(false);
    setActiveThreadId(null);
    setMessages([]);
    setApiError(null);
    setApiErrorCode(null);
    setRetryCooldownSec(0);
    setFailedQuestion(null);
    setValidationError(null);
    textareaRef.current?.focus();
  };

  const handleSelectThread = (thread: ConversationThread) => {
    if (sending) return;
    setActiveThreadId(thread.id);
    setMessages(thread.messages);
    setApiError(null);
    setApiErrorCode(null);
    setFailedQuestion(null);
    setValidationError(null);
  };

  const handleDeleteThread = (threadId: string) => {
    setThreads((prev) => {
      const next = prev.filter((t) => t.id !== threadId);
      persistThreads(storageKey, next);
      return next;
    });
    if (activeThreadId === threadId) {
      handleNewChat();
    }
  };

  const errorHeading =
    apiErrorCode === 'DAILY_QUOTA_EXHAUSTED'
      ? 'Daily Gemini free-tier quota reached'
      : apiErrorCode === 'RATE_LIMITED'
      ? 'Temporary Gemini burst limit reached'
      : apiErrorCode === 'SERVICE_UNAVAILABLE'
      ? 'Gemini service is temporarily busy'
      : apiErrorCode === 'AI_SERVICE_UNCONFIGURED' || apiErrorCode === 'AI_SERVICE_AUTH_ERROR'
      ? 'Gemini API configuration required'
      : 'Could not complete your request';

  const remainingChars = MAX_QUESTION_CHARS - draft.length;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
      {/* Main Conversational Workspace */}
      <section
        aria-label="SpendSense AI conversation"
        className="lg:col-span-8 min-w-0 bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.045),0_1px_2px_rgba(0,0,0,0.28)] rounded-2xl flex flex-col min-h-[500px] sm:min-h-[600px] lg:h-[calc(100dvh-10rem)] lg:max-h-[840px] overflow-hidden relative"
      >
        {/* Subtle violet accent hairline */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#8B5CF6]/65 to-transparent"
          aria-hidden="true"
        />

        {/* Top Bar */}
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200/80 dark:border-white/[0.075] flex flex-wrap items-center justify-between gap-3 shrink-0 bg-slate-50/70 dark:bg-[#111827]/90">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-violet-50 dark:bg-[#8B5CF6]/16 ring-1 ring-inset ring-violet-200/80 dark:ring-[#8B5CF6]/30 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-violet-600 dark:text-[#A78BFA]" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-slate-900 dark:text-[#F8FAFC] truncate">
                SpendSense AI
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8] truncate">
                Grounded strictly in your recorded SpendSense ledger · Educational only
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={sending}
            onClick={handleNewChat}
            className="inline-flex items-center gap-1.5 px-3 min-h-[38px] sm:min-h-[34px] rounded-xl text-xs font-medium text-slate-700 dark:text-[#E2E8F0] hover:text-slate-900 dark:hover:text-white bg-white dark:bg-white/[0.05] hover:bg-slate-100 dark:hover:bg-white/[0.09] border border-slate-200/85 dark:border-white/[0.09] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <MessageSquarePlus className="w-3.5 h-3.5 text-violet-600 dark:text-[#A78BFA]" aria-hidden="true" />
            New Chat
          </button>
        </div>

        {/* Scrollable Transcript Region */}
        <div
          className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 sm:py-6 space-y-5"
          aria-live="polite"
          aria-relevant="additions"
        >
          {dataLoading ? (
            <div className="space-y-4 py-8" role="status" aria-busy="true" aria-label="Loading financial summary">
              <div className="h-5 w-60 rounded ss-skeleton" />
              <div className="h-4 w-full max-w-lg rounded ss-skeleton" />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4">
                {[0, 1, 2, 3].map((item) => (
                  <div key={item} className="h-12 rounded-xl ss-skeleton" />
                ))}
              </div>
            </div>
          ) : messages.length === 0 ? (
            <div className="max-w-2xl mx-auto py-4 sm:py-8 space-y-7">
              <div className="space-y-2.5">
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-violet-600 dark:text-[#A78BFA]">
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Grounded in your {snapshot.thisMonthLabel} records</span>
                </div>
                <h3 className="text-xl sm:text-2xl font-bold tracking-[-0.025em] text-slate-900 dark:text-[#F8FAFC] text-balance">
                  Ask anything about your spending, budgets, or trends
                </h3>
                <p className="text-sm text-slate-500 dark:text-[#94A3B8] leading-relaxed">
                  {transactions.length === 0
                    ? 'Add transactions to receive personalized AI insights. Until you record income or expenses, SpendSense AI will never invent history—you can still ask general budgeting math questions or add your first entry.'
                    : `Synced with your ${transactions.length} recorded transaction${
                        transactions.length === 1 ? '' : 's'
                      }, ${snapshot.budgetCount} monthly budget${
                        snapshot.budgetCount === 1 ? '' : 's'
                      }, and 6-month trend history. Select a starter prompt below or type your own question.`}
                </p>
              </div>

              {/* Suggested Starter Prompt Chips */}
              <div className="space-y-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400 dark:text-[#64748B]">
                  Suggested questions
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {STARTER_PROMPTS.map((question) => (
                    <button
                      key={question}
                      type="button"
                      disabled={sending}
                      onClick={() => void sendQuestion(question)}
                      className="group text-left px-4 py-3 rounded-xl bg-slate-50/90 hover:bg-slate-100/90 dark:bg-[#0B1020]/80 dark:hover:bg-[#1B243B] border border-slate-200/85 dark:border-white/[0.08] hover:border-violet-300 dark:hover:border-[#8B5CF6]/45 text-xs sm:text-[13px] font-medium text-slate-800 dark:text-[#E2E8F0] hover:text-slate-900 dark:hover:text-[#F8FAFC] transition-[background-color,border-color,color] duration-150 flex items-center justify-between gap-3 min-h-[48px] disabled:opacity-50"
                    >
                      <span className="leading-snug">{question}</span>
                      <ArrowRight
                        className="w-3.5 h-3.5 text-slate-400 dark:text-[#64748B] group-hover:text-violet-600 dark:group-hover:text-[#A78BFA] group-hover:translate-x-0.5 transition-transform shrink-0"
                        aria-hidden="true"
                      />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {messages.map((msg) => {
                if (msg.role === 'user') {
                  return (
                    <motion.div
                      key={msg.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: motionTokens.durationFast,
                        ease: motionTokens.easeOutExpo,
                      }}
                      className="flex justify-end"
                    >
                      <div className="max-w-[90%] sm:max-w-[78%] min-w-0 space-y-1.5">
                        <div className="px-4 py-3 rounded-2xl rounded-br-md bg-gradient-to-b from-[#8B5CF6] to-[#7C3AED] text-sm text-white shadow-[0_4px_14px_-2px_rgba(124,58,237,0.38)] leading-relaxed break-words">
                          {msg.content}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-[#64748B] text-right font-mono tabular-nums pr-1">
                          You · {formatMessageTime(msg.timestamp)}
                        </p>
                      </div>
                    </motion.div>
                  );
                }

                const isCopied = copiedMessageId === msg.id;

                return (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: motionTokens.durationBase,
                      ease: motionTokens.easeOutExpo,
                    }}
                    className="flex justify-start"
                  >
                    <article className="w-full max-w-full sm:max-w-[92%] min-w-0 rounded-2xl rounded-bl-md bg-slate-50/90 dark:bg-[#0B1020]/85 border border-slate-200/85 dark:border-white/[0.085] p-4 sm:p-5 space-y-4 break-words">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-2 font-semibold text-violet-700 dark:text-[#C4B5FD]">
                          <span className="w-5 h-5 rounded-md bg-violet-100 dark:bg-[#8B5CF6]/20 flex items-center justify-center shrink-0">
                            <Sparkles className="w-3 h-3 text-violet-600 dark:text-[#A78BFA]" aria-hidden="true" />
                          </span>
                          SpendSense AI
                        </span>

                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-slate-500 dark:text-[#64748B] font-mono tabular-nums">
                            {formatMessageTime(msg.timestamp)}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleCopyResponse(msg)}
                            aria-label="Copy response"
                            title={isCopied ? 'Copied' : 'Copy response'}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-slate-500 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/[0.07] transition-colors"
                          >
                            {isCopied ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-600 dark:text-[#22C55E]" aria-hidden="true" />
                                <span className="text-emerald-600 dark:text-[#22C55E]">Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" aria-hidden="true" />
                                <span className="hidden sm:inline">Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      {renderAnswerLines(msg.content)}

                      {msg.highlights && msg.highlights.length > 0 && (
                        <div className="grid grid-cols-1 min-[430px]:grid-cols-3 gap-2.5 pt-3 border-t border-slate-200/80 dark:border-white/[0.075]">
                          {msg.highlights.map((h, idx) => (
                            <div
                              key={`${h.label}-${idx}`}
                              className="rounded-xl bg-white dark:bg-[#151C2E] border border-slate-200/75 dark:border-white/[0.07] px-3 py-2.5 space-y-0.5 min-w-0"
                            >
                              <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] truncate">
                                {h.label}
                              </p>
                              <p className="text-sm font-mono tabular-nums font-semibold text-slate-900 dark:text-[#F8FAFC] truncate">
                                {h.value}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}

                      {msg.dataUsed && (
                        <div className="pt-3 border-t border-slate-200/80 dark:border-white/[0.075] flex items-start gap-2 text-[11px] text-slate-500 dark:text-[#94A3B8]">
                          <Database
                            className="w-3.5 h-3.5 text-[#38BDF8] shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <span>{msg.dataUsed}</span>
                        </div>
                      )}

                      {msg.followUpSuggestions && msg.followUpSuggestions.length > 0 && (
                        <div className="pt-3 border-t border-slate-200/80 dark:border-white/[0.075] space-y-2">
                          <p className="text-[11px] font-medium text-slate-500 dark:text-[#64748B]">
                            Follow-up questions
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {msg.followUpSuggestions.map((followUp) => (
                              <button
                                key={followUp}
                                type="button"
                                disabled={sending}
                                onClick={() => void sendQuestion(followUp)}
                                className="px-3 py-1.5 min-h-[34px] rounded-xl bg-white hover:bg-slate-100 dark:bg-white/[0.045] dark:hover:bg-white/[0.09] border border-slate-200/85 dark:border-white/[0.085] hover:border-violet-300 dark:hover:border-[#8B5CF6]/45 text-xs text-slate-700 dark:text-[#CBD5E1] hover:text-slate-900 dark:hover:text-white transition-colors text-left disabled:opacity-50"
                              >
                                {followUp}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </article>
                  </motion.div>
                );
              })}

              {/* Smooth Animated Typing Indicator */}
              {sending && (
                <div
                  role="status"
                  aria-busy="true"
                  aria-label="SpendSense AI is composing a reply"
                  className="ss-page-enter flex justify-start"
                >
                  <div className="inline-flex items-center gap-3 rounded-2xl rounded-bl-md bg-slate-50 dark:bg-[#0B1020] border border-violet-200/90 dark:border-[#8B5CF6]/35 px-4 py-3.5">
                    <span className="w-5 h-5 rounded-md bg-violet-100 dark:bg-[#8B5CF6]/20 flex items-center justify-center shrink-0">
                      <Sparkles className="w-3 h-3 text-violet-600 dark:text-[#A78BFA]" aria-hidden="true" />
                    </span>
                    <span className="text-xs font-medium text-slate-600 dark:text-[#CBD5E1]">
                      Analyzing your financial records
                    </span>
                    <span className="inline-flex items-center gap-1" aria-hidden="true">
                      <span className="ss-typing-dot w-1.5 h-1.5 rounded-full bg-violet-500 dark:bg-[#A78BFA]" />
                      <span className="ss-typing-dot ss-typing-dot-2 w-1.5 h-1.5 rounded-full bg-violet-500 dark:bg-[#A78BFA]" />
                      <span className="ss-typing-dot ss-typing-dot-3 w-1.5 h-1.5 rounded-full bg-violet-500 dark:bg-[#A78BFA]" />
                    </span>
                  </div>
                </div>
              )}

              {/* Honest Error State with Retry Button */}
              {apiError && !sending && (
                <div
                  role="alert"
                  className="rounded-2xl bg-rose-50 dark:bg-[#F87171]/10 border border-rose-200 dark:border-[#F87171]/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5 text-xs text-rose-800 dark:text-[#FECACA] leading-relaxed">
                    <AlertCircle className="w-4 h-4 text-rose-600 dark:text-[#F87171] shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="space-y-0.5">
                      <p className="font-semibold text-rose-900 dark:text-rose-100">{errorHeading}</p>
                      <p>{apiError}</p>
                    </div>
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

              <div ref={transcriptEndRef} />
            </div>
          )}
        </div>

        {/* Modern Chat Composer Bar */}
        <div className="border-t border-slate-200/80 dark:border-white/[0.075] bg-slate-50/85 dark:bg-[#111827]/90 px-3 sm:px-5 py-3 sm:py-3.5 space-y-2.5 shrink-0">
          {messages.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {STARTER_PROMPTS.slice(0, 4).map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={sending}
                  onClick={() => void sendQuestion(q)}
                  className="px-2.5 py-1.5 min-h-[34px] sm:min-h-[30px] rounded-xl bg-white hover:bg-slate-100 dark:bg-[#151C2E] dark:hover:bg-[#1B243B] border border-slate-200/85 dark:border-white/[0.085] text-[11px] text-slate-700 dark:text-[#CBD5E1] hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>
          )}

          <form onSubmit={handleFormSubmit} className="space-y-2">
            <label htmlFor="assistant-question-input" className="sr-only">
              Ask SpendSense AI a question about your recorded finances
            </label>
            <div
              className={`flex items-end gap-2 p-1.5 rounded-2xl bg-white dark:bg-[#0B1020] border transition-[border-color,box-shadow] ${
                validationError
                  ? 'border-rose-500 ring-2 ring-rose-500/20'
                  : 'border-slate-300/90 dark:border-white/[0.11] focus-within:border-[#8B5CF6] focus-within:ring-2 focus-within:ring-[#8B5CF6]/20'
              }`}
            >
              <textarea
                ref={textareaRef}
                id="assistant-question-input"
                rows={1}
                value={draft}
                maxLength={MAX_QUESTION_CHARS}
                disabled={sending || dataLoading}
                aria-invalid={Boolean(validationError) || undefined}
                onChange={(e) => {
                  setDraft(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                onKeyDown={handleTextareaKeyDown}
                placeholder="Ask about your spending, remaining budgets, or trends..."
                className="flex-1 min-w-0 resize-none bg-transparent px-3 py-2 text-sm text-slate-900 dark:text-[#F8FAFC] placeholder:text-slate-400 dark:placeholder:text-[#64748B] min-h-[40px] max-h-32 leading-relaxed focus:outline-none disabled:opacity-60"
              />
              <Button
                type="submit"
                variant="primary"
                size="sm"
                aria-label="Send message"
                className="min-h-[38px] px-3.5 shrink-0"
                disabled={sending || dataLoading || retryCooldownSec > 0 || draft.trim().length < 2}
                leftIcon={
                  sending ? (
                    <RefreshCw className="w-3.5 h-3.5 motion-safe:animate-spin" aria-hidden="true" />
                  ) : (
                    <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  )
                }
              >
                <span className="hidden min-[375px]:inline">
                  {retryCooldownSec > 0 ? `Wait ${retryCooldownSec}s` : 'Send'}
                </span>
              </Button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] px-1">
              <span
                role={validationError ? 'alert' : undefined}
                className={
                  validationError
                    ? 'text-rose-600 dark:text-[#FCA5A5] font-medium'
                    : 'text-slate-500 dark:text-[#64748B]'
                }
              >
                {validationError ||
                  'Enter to send · Shift+Enter for new line · Educational responses only'}
              </span>
              {draft.length > 360 && (
                <span
                  className={`font-mono tabular-nums ${
                    remainingChars < 40
                      ? 'text-amber-600 dark:text-[#F59E0B]'
                      : 'text-slate-500 dark:text-[#64748B]'
                  }`}
                >
                  {remainingChars} left
                </span>
              )}
            </div>
          </form>
        </div>
      </section>

      {/* Right Rail: Conversation History + Live Financial Context */}
      <div className="lg:col-span-4 space-y-5 sm:space-y-6 min-w-0">
        {/* Conversation History Panel */}
        <section
          aria-label="Conversation history"
          className="bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.045),0_1px_2px_rgba(0,0,0,0.28)] rounded-2xl p-4 sm:p-5 space-y-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-violet-600 dark:text-[#A78BFA]" aria-hidden="true" />
              <h3 className="text-sm font-semibold tracking-[-0.015em] text-slate-900 dark:text-[#F8FAFC]">
                Conversation History
              </h3>
            </div>
            <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-[#94A3B8]">
              {threads.length} saved
            </span>
          </div>

          {threads.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-[#94A3B8] leading-relaxed">
              Your conversations appear here automatically so you can revisit previous questions
              anytime.
            </p>
          ) : (
            <ul className="space-y-1.5 max-h-52 overflow-y-auto pr-0.5">
              {threads.map((thread) => {
                const isSelected = activeThreadId === thread.id;
                return (
                  <li
                    key={thread.id}
                    className={`group flex items-center justify-between gap-2 rounded-xl px-3 py-2 transition-colors ${
                      isSelected
                        ? 'bg-violet-50 dark:bg-[#8B5CF6]/15 ring-1 ring-inset ring-violet-200/90 dark:ring-[#8B5CF6]/30'
                        : 'hover:bg-slate-50 dark:hover:bg-white/[0.04]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectThread(thread)}
                      className="flex-1 text-left min-w-0"
                    >
                      <p
                        className={`text-xs truncate ${
                          isSelected
                            ? 'font-semibold text-violet-900 dark:text-[#F8FAFC]'
                            : 'font-medium text-slate-700 dark:text-[#CBD5E1]'
                        }`}
                      >
                        {thread.title}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-[#64748B] font-mono tabular-nums mt-0.5">
                        {formatThreadTime(thread.updatedAt)} · {thread.messages.length} msg
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteThread(thread.id)}
                      aria-label={`Delete conversation "${thread.title}"`}
                      className="p-1.5 rounded-lg text-slate-400 dark:text-[#64748B] hover:text-rose-600 dark:hover:text-[#F87171] hover:bg-rose-50 dark:hover:bg-[#F87171]/12 transition-colors shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Grounded Live Financial Context */}
        <aside
          aria-label="Financial data available to SpendSense AI"
          className="bg-white dark:bg-[#151C2E] border border-slate-200/85 dark:border-white/[0.075] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.045),0_1px_2px_rgba(0,0,0,0.28)] rounded-2xl p-4 sm:p-5 space-y-5"
        >
          <div className="space-y-1">
            <h3 className="text-sm font-semibold tracking-[-0.015em] text-slate-900 dark:text-[#F8FAFC]">
              Live Financial Context
            </h3>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
              {dataMode === 'live'
                ? 'Synced from your private Firestore ledger'
                : 'Synthetic sample preview data'}
            </p>
          </div>

          {isAccountEmpty && dataMode === 'live' ? (
            <div className="py-4 border-y border-slate-200/80 dark:border-white/[0.075] space-y-3">
              <p className="text-xs font-semibold text-slate-900 dark:text-[#F8FAFC]">
                Add transactions to receive personalized AI insights.
              </p>
              <p className="text-xs text-slate-600 dark:text-[#94A3B8] leading-relaxed">
                Your account currently has ₹0.00 recorded income and ₹0.00 expenses. Add your first
                entry so SpendSense AI can answer using your actual Firestore records.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onAddTransaction('income')}
                  leftIcon={<Plus className="w-3.5 h-3.5 text-[#22C55E]" aria-hidden="true" />}
                >
                  Add Income
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => onAddTransaction('expense')}
                  leftIcon={<Plus className="w-3.5 h-3.5" aria-hidden="true" />}
                >
                  Add Expense
                </Button>
              </div>
            </div>
          ) : (
            <dl className="divide-y divide-slate-200/80 dark:divide-white/[0.065] text-xs">
              <div className="py-3 first:pt-0 flex items-baseline justify-between gap-3">
                <dt className="text-slate-500 dark:text-[#94A3B8]">
                  This Month ({snapshot.thisMonthLabel})
                </dt>
                <dd className="font-mono tabular-nums font-semibold text-slate-900 dark:text-[#F8FAFC] text-right">
                  {formatCurrency(snapshot.thisMonthExpenses, currency)}
                  <span className="block text-[11px] font-normal text-slate-500 dark:text-[#94A3B8]">
                    {snapshot.thisMonthCount} record{snapshot.thisMonthCount === 1 ? '' : 's'}
                  </span>
                </dd>
              </div>

              <div className="py-3 flex items-baseline justify-between gap-3">
                <dt className="text-slate-500 dark:text-[#94A3B8]">Top Category</dt>
                <dd className="font-mono tabular-nums font-medium text-slate-900 dark:text-[#F8FAFC] text-right">
                  {snapshot.topCategory ? (
                    <>
                      <span className="font-sans">{snapshot.topCategory.name}</span>
                      <span className="block text-[11px] text-slate-500 dark:text-[#94A3B8]">
                        {formatCurrency(snapshot.topCategory.spent, currency)} (
                        {formatPercent(snapshot.topCategory.sharePercent, 0)})
                      </span>
                    </>
                  ) : (
                    <span className="font-sans text-slate-500 dark:text-[#64748B]">No expenses yet</span>
                  )}
                </dd>
              </div>

              <div className="py-3 flex items-baseline justify-between gap-3">
                <dt className="text-slate-500 dark:text-[#94A3B8]">Remaining Budget</dt>
                <dd className="font-mono tabular-nums font-medium text-right">
                  {snapshot.budgetCount > 0 ? (
                    <>
                      <span
                        className={
                          snapshot.totalBudgetExceeded > 0
                            ? 'text-amber-600 dark:text-[#F59E0B]'
                            : 'text-emerald-600 dark:text-[#22C55E]'
                        }
                      >
                        {formatCurrency(snapshot.totalBudgetRemaining, currency)}
                      </span>
                      <span className="block text-[11px] text-slate-500 dark:text-[#94A3B8]">
                        across {snapshot.budgetCount} cap{snapshot.budgetCount === 1 ? '' : 's'}
                      </span>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onNavigate('budgets')}
                      className="font-sans text-violet-600 dark:text-[#A78BFA] hover:text-slate-900 dark:hover:text-white transition-colors"
                    >
                      Set budgets
                    </button>
                  )}
                </dd>
              </div>

              <div className="py-3 flex items-baseline justify-between gap-3">
                <dt className="text-slate-500 dark:text-[#94A3B8]">
                  Last Month ({snapshot.lastMonthLabel})
                </dt>
                <dd className="font-mono tabular-nums font-medium text-slate-900 dark:text-[#F8FAFC] text-right">
                  {snapshot.lastMonthCount > 0 ? (
                    <>
                      {formatCurrency(snapshot.lastMonthExpenses, currency)}
                      <span className="block text-[11px] font-normal text-slate-500 dark:text-[#94A3B8]">
                        {snapshot.lastMonthCount} record{snapshot.lastMonthCount === 1 ? '' : 's'}
                      </span>
                    </>
                  ) : (
                    <span className="font-sans text-slate-500 dark:text-[#64748B]">No data recorded</span>
                  )}
                </dd>
              </div>

              <div className="py-3 last:pb-0 flex items-baseline justify-between gap-3">
                <dt className="text-slate-500 dark:text-[#94A3B8]">Savings Goals</dt>
                <dd className="font-mono tabular-nums font-medium text-slate-900 dark:text-[#F8FAFC]">
                  {goals.length} active
                </dd>
              </div>
            </dl>
          )}

          {/* Scope & Privacy Guardrails */}
          <div className="pt-4 border-t border-slate-200/80 dark:border-white/[0.075] space-y-2.5 text-[11px] text-slate-500 dark:text-[#94A3B8] leading-relaxed">
            <p className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-[#CBD5E1]">
              <Lock className="w-3.5 h-3.5 text-violet-600 dark:text-[#A78BFA] shrink-0" aria-hidden="true" />
              Data Scope &amp; Guardrails
            </p>
            <ul className="space-y-1.5">
              <li>– Reads only your recorded SpendSense summaries; never accesses bank accounts.</li>
              <li>– Never invents missing transactions, budgets, or balances.</li>
              <li>– Educational budgeting guidance only; no investment or credit product advice.</li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
