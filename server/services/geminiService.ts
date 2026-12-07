import crypto from "node:crypto";
import {
  ThinkingLevel,
  type ContentListUnion,
  type GenerateContentResponse,
  type Schema,
} from "@google/genai";
import { getGeminiClient } from "../lib/geminiClient.ts";

/**
 * Active, non-deprecated Gemini models supported on the Free Tier and Paid Tier.
 * Primary defaults to `gemini-3.1-flash-lite` (fast, structured-JSON + vision capable,
 * high Free Tier daily quota) with automatic failover to `gemini-4-hydrogen`.
 */
export const PRIMARY_GEMINI_MODEL = "gemini-3.1-flash-lite";
export const FALLBACK_GEMINI_MODEL = "gemini-4-hydrogen";

const ALLOWED_MODELS = new Set<string>([
  "gemini-3.1-flash-lite",
  "gemini-4-hydrogen",
]);

export class AIServiceError extends Error {
  statusCode: number;
  code: string;
  retryAfterSeconds?: number;

  constructor(
    message: string,
    statusCode: number,
    code: string,
    retryAfterSeconds?: number
  ) {
    super(message);
    this.name = "AIServiceError";
    this.statusCode = statusCode;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export interface GenerateStructuredJsonOptions {
  feature: "insights" | "assistant" | "smartsnap";
  contents: ContentListUnion;
  systemInstruction: string;
  responseSchema: Schema;
  /** Optional caller-scoped key (e.g. `uid:...`) to deduplicate concurrent bursts safely. */
  dedupeKey?: string;
  /** Optional short-lived cache TTL in ms for identical requests from the same caller. */
  cacheTtlMs?: number;
  /** Preferred reasoning depth; automatically mapped to valid model capabilities. */
  thinkingPreference?: "minimal" | "low";
  /** Per-attempt timeout in ms (default 30_000). */
  timeoutMs?: number;
}

export interface GenerateStructuredJsonResult<T = unknown> {
  data: T;
  model: string;
  cached: boolean;
  attempts: number;
}

interface ParsedUpstreamError {
  httpStatus: number | null;
  rpcStatus: string;
  quotaId: string;
  quotaMetric: string;
  retryDelaySeconds: number | null;
  isDailyQuota: boolean;
  isPerMinuteRateLimit: boolean;
  isTransientUnavailable: boolean;
  isAuthError: boolean;
  isMissingKey: boolean;
  isModelNotFound: boolean;
  summary: string;
}

interface CacheEntry {
  data: unknown;
  model: string;
  expiresAt: number;
}

// Per-model cooldown map when Gemini reports daily/long-window quota exhaustion
const modelCooldownUntil = new Map<string, { until: number; reason: string; retryAfterSeconds: number }>();

// In-flight request coalescing map so duplicate concurrent clicks trigger only 1 Gemini call
const inFlightRequests = new Map<string, Promise<GenerateStructuredJsonResult<unknown>>>();

// Short-TTL per-caller response cache (strictly scoped by caller identity + payload hash)
const responseCache = new Map<string, CacheEntry>();
const MAX_CACHE_ENTRIES = 200;

function getModelChain(): string[] {
  const envOverride = process.env.GEMINI_MODEL?.trim();
  const chain: string[] = [];
  if (envOverride && ALLOWED_MODELS.has(envOverride)) {
    chain.push(envOverride);
  }
  if (!chain.includes(PRIMARY_GEMINI_MODEL)) {
    chain.push(PRIMARY_GEMINI_MODEL);
  }
  if (!chain.includes(FALLBACK_GEMINI_MODEL)) {
    chain.push(FALLBACK_GEMINI_MODEL);
  }
  return chain;
}

function resolveThinkingLevel(model: string, preference: "minimal" | "low"): ThinkingLevel {
  // Per Gemini API rules: ThinkingLevel.MINIMAL is supported on gemini-3.1-flash-lite,
  // while gemini-4-hydrogen requires at least ThinkingLevel.LOW.
  if (model === "gemini-3.1-flash-lite") {
    return preference === "minimal" ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW;
  }
  return ThinkingLevel.LOW;
}

function parseDurationSeconds(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
    return Math.ceil(raw);
  }
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();

  // Matches protobuf duration like "20330s" or "12.4s"
  const secMatch = /^(\d+(?:\.\d+)?)s$/i.exec(trimmed);
  if (secMatch) {
    const val = Number(secMatch[1]);
    return Number.isFinite(val) && val > 0 ? Math.ceil(val) : null;
  }

  // Matches human text like "5h38m50s" or "42s"
  let total = 0;
  let matched = false;
  const hMatch = /(\d+(?:\.\d+)?)h/i.exec(trimmed);
  const mMatch = /(\d+(?:\.\d+)?)m(?!s)/i.exec(trimmed);
  const sMatch = /(\d+(?:\.\d+)?)s/i.exec(trimmed);
  if (hMatch) {
    total += Number(hMatch[1]) * 3600;
    matched = true;
  }
  if (mMatch) {
    total += Number(mMatch[1]) * 60;
    matched = true;
  }
  if (sMatch) {
    total += Number(sMatch[1]);
    matched = true;
  }
  return matched && Number.isFinite(total) && total > 0 ? Math.ceil(total) : null;
}

function parseUpstreamGeminiError(err: unknown): ParsedUpstreamError {
  const rawMessage = err instanceof Error ? err.message : String(err ?? "");
  const statusProp =
    err && typeof err === "object" && "status" in err && typeof (err as { status?: unknown }).status === "number"
      ? (err as { status: number }).status
      : null;

  let httpStatus: number | null = statusProp;
  let rpcStatus = "";
  let quotaId = "";
  let quotaMetric = "";
  let retryDelaySeconds: number | null = null;
  let detailMessage = rawMessage;

  // `@google/genai` ApiError often embeds the full JSON payload inside `err.message`
  const jsonStart = rawMessage.indexOf("{");
  if (jsonStart >= 0) {
    try {
      const parsed = JSON.parse(rawMessage.slice(jsonStart)) as {
        error?: {
          code?: number;
          status?: string;
          message?: string;
          details?: Array<Record<string, unknown>>;
        };
      };
      const inner = parsed?.error;
      if (inner) {
        if (typeof inner.code === "number") httpStatus = inner.code;
        if (typeof inner.status === "string") rpcStatus = inner.status;
        if (typeof inner.message === "string") detailMessage = inner.message;
        if (Array.isArray(inner.details)) {
          for (const detail of inner.details) {
            if (Array.isArray(detail.violations)) {
              for (const v of detail.violations) {
                if (v && typeof v === "object") {
                  const vRec = v as Record<string, unknown>;
                  if (typeof vRec.quotaId === "string" && !quotaId) quotaId = vRec.quotaId;
                  if (typeof vRec.quotaMetric === "string" && !quotaMetric) quotaMetric = vRec.quotaMetric;
                }
              }
            }
            if (typeof detail.retryDelay === "string" && retryDelaySeconds === null) {
              retryDelaySeconds = parseDurationSeconds(detail.retryDelay);
            }
          }
        }
      }
    } catch {
      // Fall back to string inspection below
    }
  }

  // Fallback regex for "Please retry in 5h38m50s." or "retry in 18s"
  if (retryDelaySeconds === null) {
    const inlineRetry = /retry in ([0-9hms.]+)/i.exec(detailMessage);
    if (inlineRetry) {
      retryDelaySeconds = parseDurationSeconds(inlineRetry[1]);
    }
  }

  const lower = `${detailMessage} ${rpcStatus} ${quotaId}`.toLowerCase();

  const isMissingKey = lower.includes("gemini_api_key");
  const isAuthError =
    httpStatus === 401 ||
    httpStatus === 403 ||
    lower.includes("api_key_invalid") ||
    lower.includes("permission_denied");
  const isModelNotFound =
    httpStatus === 404 || lower.includes("not_found") || lower.includes("model is not found");

  const isQuotaOr429 =
    httpStatus === 429 ||
    rpcStatus === "RESOURCE_EXHAUSTED" ||
    lower.includes("resource_exhausted") ||
    lower.includes("quota exceeded") ||
    lower.includes("too many requests");

  const isDailyQuota =
    isQuotaOr429 &&
    (quotaId.toLowerCase().includes("perday") ||
      lower.includes("requests per day") ||
      lower.includes("daily") ||
      (retryDelaySeconds !== null && retryDelaySeconds > 60));

  const isPerMinuteRateLimit = isQuotaOr429 && !isDailyQuota;

  const isTransientUnavailable =
    httpStatus === 500 ||
    httpStatus === 502 ||
    httpStatus === 503 ||
    httpStatus === 504 ||
    rpcStatus === "UNAVAILABLE" ||
    rpcStatus === "DEADLINE_EXCEEDED" ||
    lower.includes("503") ||
    lower.includes("unavailable") ||
    lower.includes("overloaded") ||
    lower.includes("timeout") ||
    lower.includes("aborted") ||
    lower.includes("econnreset") ||
    lower.includes("fetch failed");

  return {
    httpStatus,
    rpcStatus,
    quotaId,
    quotaMetric,
    retryDelaySeconds,
    isDailyQuota,
    isPerMinuteRateLimit,
    isTransientUnavailable,
    isAuthError,
    isMissingKey,
    isModelNotFound,
    summary: detailMessage.slice(0, 220),
  };
}

function formatWaitHint(seconds: number | null): string {
  if (!seconds || seconds <= 0) return "a few moments";
  if (seconds < 60) return `about ${seconds} second${seconds === 1 ? "" : "s"}`;
  const mins = Math.ceil(seconds / 60);
  if (mins < 60) return `about ${mins} minute${mins === 1 ? "" : "s"}`;
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `about ${hours}h ${remMins}m` : `about ${hours} hour${hours === 1 ? "" : "s"}`;
}

function buildUserFacingError(
  parsed: ParsedUpstreamError,
  feature: GenerateStructuredJsonOptions["feature"]
): AIServiceError {
  const featureLabel =
    feature === "assistant"
      ? "SpendSense Assistant"
      : feature === "smartsnap"
      ? "SmartSnap AI"
      : "AI Insights";

  if (parsed.isMissingKey) {
    return new AIServiceError(
      `${featureLabel} is unavailable because the server Gemini API key is not configured. Add a Gemini API key in Settings > Secrets.`,
      503,
      "AI_SERVICE_UNCONFIGURED"
    );
  }

  if (parsed.isAuthError) {
    return new AIServiceError(
      `${featureLabel} could not authenticate with Gemini. Please check your Gemini API key in Settings > Secrets.`,
      503,
      "AI_SERVICE_AUTH_ERROR"
    );
  }

  if (parsed.isDailyQuota) {
    const retrySec = parsed.retryDelaySeconds ?? 300;
    return new AIServiceError(
      `Your Gemini project's daily free-tier request quota has been reached (resets in ${formatWaitHint(
        parsed.retryDelaySeconds
      )}). You can wait for quota reset or attach a billing-enabled Gemini API key in Settings > Secrets for higher limits.`,
      429,
      "DAILY_QUOTA_EXHAUSTED",
      Math.min(retrySec, 3600)
    );
  }

  if (parsed.isPerMinuteRateLimit) {
    const retrySec = Math.min(Math.max(parsed.retryDelaySeconds ?? 15, 5), 60);
    return new AIServiceError(
      `Gemini is temporarily throttling burst requests. Please wait ${formatWaitHint(
        retrySec
      )} and try again.`,
      429,
      "RATE_LIMITED",
      retrySec
    );
  }

  if (parsed.isModelNotFound) {
    return new AIServiceError(
      `The configured Gemini model could not be reached. Please retry in a moment.`,
      502,
      "MODEL_NOT_FOUND"
    );
  }

  if (parsed.isTransientUnavailable) {
    return new AIServiceError(
      `${featureLabel} is experiencing temporary high demand from Gemini. Please retry in a few seconds.`,
      503,
      "SERVICE_UNAVAILABLE",
      10
    );
  }

  return new AIServiceError(
    `${featureLabel} could not complete this request right now. Please try again shortly.`,
    502,
    "UPSTREAM_ERROR"
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function computeBackoffDelayMs(attemptIndex: number, serverRetryDelaySec: number | null): number {
  // Exponential backoff: 800ms -> 1800ms -> 3600ms, plus ±20% jitter
  const baseMs = Math.min(800 * Math.pow(2.15, attemptIndex), 4500);
  const jitter = baseMs * (0.85 + Math.random() * 0.3);
  if (serverRetryDelaySec !== null && serverRetryDelaySec > 0 && serverRetryDelaySec <= 8) {
    return Math.max(Math.round(jitter), serverRetryDelaySec * 1000);
  }
  return Math.round(jitter);
}

async function callModelWithTimeout(
  model: string,
  options: GenerateStructuredJsonOptions
): Promise<GenerateContentResponse> {
  const ai = getGeminiClient();
  const timeoutMs = options.timeoutMs ?? 30_000;
  const thinkingLevel = resolveThinkingLevel(model, options.thinkingPreference ?? "minimal");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await ai.models.generateContent({
      model,
      contents: options.contents,
      config: {
        systemInstruction: options.systemInstruction,
        thinkingConfig: { thinkingLevel },
        responseMimeType: "application/json",
        responseSchema: options.responseSchema,
        abortSignal: controller.signal,
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

function extractJsonPayload(rawText: string): unknown {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new AIServiceError(
      "Empty response received from Gemini API. Please retry.",
      502,
      "EMPTY_RESPONSE"
    );
  }

  try {
    return JSON.parse(trimmed);
  } catch {
    // Strip accidental markdown fences if a model wraps JSON output
    const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
    if (fenced) {
      try {
        return JSON.parse(fenced[1]);
      } catch {
        // fall through
      }
    }
    throw new AIServiceError(
      "Gemini returned malformed structured output. Please retry.",
      502,
      "MALFORMED_JSON"
    );
  }
}

function pruneCacheIfNeeded(now: number) {
  if (responseCache.size < MAX_CACHE_ENTRIES) return;
  for (const [k, v] of responseCache.entries()) {
    if (v.expiresAt <= now) {
      responseCache.delete(k);
    }
  }
  if (responseCache.size >= MAX_CACHE_ENTRIES) {
    let toRemove = Math.max(1, Math.floor(MAX_CACHE_ENTRIES * 0.2));
    for (const k of responseCache.keys()) {
      responseCache.delete(k);
      toRemove -= 1;
      if (toRemove <= 0) break;
    }
  }
}

export function buildCallerScopedHash(scope: string, payload: unknown): string {
  const hash = crypto
    .createHash("sha256")
    .update(JSON.stringify(payload))
    .digest("hex")
    .slice(0, 24);
  return `${scope}:${hash}`;
}

/**
 * Shared server-side Gemini execution engine used by AI Insights, SpendSense Assistant,
 * and SmartSnap AI. Features:
 * - Bounded exponential backoff with jitter for temporary 429 & 503 errors
 * - Per-model daily-quota circuit breaker with automatic fallback across active models
 * - Concurrent in-flight request coalescing & optional caller-scoped short TTL cache
 * - Structured, accurate error classification without leaking API keys or raw internals
 */
export async function generateStructuredJson<T = unknown>(
  options: GenerateStructuredJsonOptions
): Promise<GenerateStructuredJsonResult<T>> {
  const now = Date.now();

  if (options.dedupeKey && options.cacheTtlMs && options.cacheTtlMs > 0) {
    const cached = responseCache.get(options.dedupeKey);
    if (cached && cached.expiresAt > now) {
      return {
        data: cached.data as T,
        model: cached.model,
        cached: true,
        attempts: 0,
      };
    }
  }

  if (options.dedupeKey) {
    const existingFlight = inFlightRequests.get(options.dedupeKey);
    if (existingFlight) {
      return (await existingFlight) as GenerateStructuredJsonResult<T>;
    }
  }

  const runPromise = executeWithResilience<T>(options);

  if (options.dedupeKey) {
    inFlightRequests.set(options.dedupeKey, runPromise as Promise<GenerateStructuredJsonResult<unknown>>);
  }

  try {
    const result = await runPromise;
    if (options.dedupeKey && options.cacheTtlMs && options.cacheTtlMs > 0) {
      const saveNow = Date.now();
      pruneCacheIfNeeded(saveNow);
      responseCache.set(options.dedupeKey, {
        data: result.data,
        model: result.model,
        expiresAt: saveNow + options.cacheTtlMs,
      });
    }
    return result;
  } finally {
    if (options.dedupeKey) {
      inFlightRequests.delete(options.dedupeKey);
    }
  }
}

async function executeWithResilience<T>(
  options: GenerateStructuredJsonOptions
): Promise<GenerateStructuredJsonResult<T>> {
  const models = getModelChain();
  const MAX_RETRIES_PER_MODEL = 3; // up to 4 total attempts on temporary 429/503
  let totalAttempts = 0;
  let lastParsedError: ParsedUpstreamError | null = null;
  let lastThrownError: unknown = null;

  const now = Date.now();
  // Prefer models NOT currently in daily-quota cooldown; keep cooled-down models as last resort
  const activeModels = models.filter((m) => {
    const cd = modelCooldownUntil.get(m);
    return !cd || cd.until <= now;
  });
  const orderedModels = activeModels.length > 0 ? activeModels : models;

  for (const model of orderedModels) {
    for (let attempt = 0; attempt <= MAX_RETRIES_PER_MODEL; attempt += 1) {
      totalAttempts += 1;
      try {
        const response = await callModelWithTimeout(model, options);
        const parsedJson = extractJsonPayload(response.text ?? "");
        // Clear any previous cooldown on success
        modelCooldownUntil.delete(model);
        return {
          data: parsedJson as T,
          model,
          cached: false,
          attempts: totalAttempts,
        };
      } catch (err) {
        if (err instanceof AIServiceError) {
          // Malformed/empty model output: retry once on transient generation glitch
          lastThrownError = err;
          if (attempt < 1) {
            await sleep(450);
            continue;
          }
          throw err;
        }

        const parsed = parseUpstreamGeminiError(err);
        lastParsedError = parsed;
        lastThrownError = err;

        console.warn(
          `[geminiService:${options.feature}] model=${model} attempt=${attempt + 1} status=${
            parsed.httpStatus ?? "net"
          } rpc=${parsed.rpcStatus || "none"} quotaId=${parsed.quotaId || "none"} retryDelaySec=${
            parsed.retryDelaySeconds ?? "none"
          }`
        );

        // Fatal key/credential errors: never retry or fail over
        if (parsed.isMissingKey || parsed.isAuthError) {
          throw buildUserFacingError(parsed, options.feature);
        }

        // Daily quota exhausted on this specific model: cool down & fail over immediately to next model
        if (parsed.isDailyQuota) {
          const cooldownMs = Math.min(
            (parsed.retryDelaySeconds ?? 600) * 1000,
            15 * 60 * 1000
          );
          modelCooldownUntil.set(model, {
            until: Date.now() + cooldownMs,
            reason: parsed.quotaId || "daily_quota",
            retryAfterSeconds: parsed.retryDelaySeconds ?? 600,
          });
          break; // try next model in orderedModels immediately
        }

        // Model 404: fail over to next model immediately
        if (parsed.isModelNotFound) {
          break;
        }

        // Temporary 429 burst or 503/network transient: bounded exponential backoff + jitter
        const canRetry = parsed.isPerMinuteRateLimit || parsed.isTransientUnavailable;
        if (canRetry && attempt < MAX_RETRIES_PER_MODEL) {
          const delayMs = computeBackoffDelayMs(attempt, parsed.retryDelaySeconds);
          await sleep(delayMs);
          continue;
        }

        // Retries exhausted on this model; try next model in chain if available
        if (canRetry) {
          break;
        }

        throw buildUserFacingError(parsed, options.feature);
      }
    }
  }

  if (lastParsedError) {
    throw buildUserFacingError(lastParsedError, options.feature);
  }
  if (lastThrownError instanceof AIServiceError) {
    throw lastThrownError;
  }
  throw new AIServiceError(
    "The AI service could not complete your request right now. Please retry shortly.",
    502,
    "UPSTREAM_ERROR"
  );
}

/**
 * Exposes safe, non-sensitive model diagnostics for /api/health without revealing any secrets.
 */
export function getGeminiRuntimeStatus() {
  const keyConfigured = Boolean(
    process.env.GEMINI_API_KEY?.trim() &&
      process.env.GEMINI_API_KEY.trim() !== "MY_GEMINI_API_KEY"
  );
  const now = Date.now();
  const models = getModelChain().map((model) => {
    const cd = modelCooldownUntil.get(model);
    const inCooldown = Boolean(cd && cd.until > now);
    return {
      model,
      status: inCooldown ? "cooldown" : "ready",
      cooldownRemainingSeconds: inCooldown && cd ? Math.ceil((cd.until - now) / 1000) : 0,
    };
  });

  return {
    configured: keyConfigured,
    primaryModel: models[0]?.model ?? PRIMARY_GEMINI_MODEL,
    models,
  };
}
