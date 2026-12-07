import crypto from "node:crypto";
import { SUPPORTED_EMAIL_EVENTS } from "./emailTemplates.ts";

const GMAIL_SEND_ENDPOINT = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send";
export const GMAIL_REQUIRED_SCOPE = "https://www.googleapis.com/auth/gmail.send";

const MAX_RETRIES = 2;
const REQUEST_TIMEOUT_MS = 12_000;
const DEDUP_TTL_MS = 15 * 60 * 1000; // 15 minutes
const DEDUP_MAX_ENTRIES = 5000;

export type GmailDeliveryErrorCode =
  | "GMAIL_TOKEN_MISSING"
  | "GMAIL_TOKEN_EXPIRED"
  | "GMAIL_SCOPE_MISSING"
  | "GMAIL_RATE_LIMITED"
  | "INVALID_RECIPIENT"
  | "DELIVERY_FAILED";

export class GmailDeliveryError extends Error {
  public readonly statusCode: number;
  public readonly code: GmailDeliveryErrorCode;
  public readonly retryAfterSeconds?: number;

  constructor(
    message: string,
    statusCode: number,
    code: GmailDeliveryErrorCode,
    retryAfterSeconds?: number
  ) {
    super(message);
    this.name = "GmailDeliveryError";
    this.statusCode = statusCode;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

interface DedupRecord {
  messageId: string;
  threadId: string;
  sentAt: string;
  expiresAt: number;
}

const dedupCache = new Map<string, DedupRecord>();

export function isValidEmailAddress(email: unknown): email is string {
  if (typeof email !== "string") return false;
  const trimmed = email.trim();
  if (trimmed.length < 3 || trimmed.length > 160) return false;
  if (/[\r\n\x00-\x1F\x7F]/.test(trimmed)) return false;
  return /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/.test(trimmed);
}

export function stripHeaderCrlf(value: string, maxLength: number): string {
  return value
    .replace(/[\r\n\x00-\x1F\x7F]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

function encodeRfc2047Utf8(subject: string): string {
  const safe = stripHeaderCrlf(subject, 160);
  // Pure printable ASCII needs no Q/B encoding
  if (/^[\x20-\x7E]+$/.test(safe)) {
    return safe;
  }
  const b64 = Buffer.from(safe, "utf8").toString("base64");
  return `=?UTF-8?B?${b64}?=`;
}

function toBase64Url(input: string): string {
  return Buffer.from(input, "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

export function buildMimeMessage(params: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): string {
  const safeTo = stripHeaderCrlf(params.to, 160);
  const safeSubject = encodeRfc2047Utf8(params.subject);
  const boundary = `spendsense_${crypto.randomBytes(12).toString("hex")}`;
  const textB64 = Buffer.from(params.text, "utf8").toString("base64");
  const htmlB64 = Buffer.from(params.html, "utf8").toString("base64");

  const mimeLines = [
    `To: ${safeTo}`,
    `Subject: ${safeSubject}`,
    "MIME-Version: 1.0",
    "Auto-Submitted: auto-generated",
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    textB64,
    "",
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    htmlB64,
    "",
    `--${boundary}--`,
  ];

  return mimeLines.join("\r\n");
}

function pruneDedupCache(now: number): void {
  if (dedupCache.size < DEDUP_MAX_ENTRIES) return;
  for (const [key, entry] of dedupCache.entries()) {
    if (entry.expiresAt <= now) {
      dedupCache.delete(key);
    }
  }
  if (dedupCache.size >= DEDUP_MAX_ENTRIES) {
    let evict = Math.max(1, Math.floor(DEDUP_MAX_ENTRIES * 0.1));
    for (const key of dedupCache.keys()) {
      dedupCache.delete(key);
      evict -= 1;
      if (evict <= 0) break;
    }
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseRetryAfterMs(headerVal: string | null): number | null {
  if (!headerVal) return null;
  const seconds = Number(headerVal);
  if (Number.isFinite(seconds) && seconds > 0) {
    return Math.min(seconds * 1000, 15_000);
  }
  return null;
}

export interface SendGmailMessageParams {
  uid: string;
  gmailAccessToken: string;
  to: string;
  subject: string;
  text: string;
  html: string;
  eventKey?: string;
}

export interface SendGmailMessageResult {
  messageId: string;
  threadId: string;
  sentAt: string;
  duplicateSuppressed: boolean;
}

/**
 * Sends a MIME email via the authenticated user's Gmail API access token.
 * Never logs tokens, headers, or private email body contents.
 */
export async function sendGmailMessage(
  params: SendGmailMessageParams
): Promise<SendGmailMessageResult> {
  if (!isValidEmailAddress(params.to)) {
    throw new GmailDeliveryError(
      "Recipient email address is invalid.",
      400,
      "INVALID_RECIPIENT"
    );
  }

  const trimmedToken = params.gmailAccessToken.trim();
  if (!trimmedToken || trimmedToken.length > 4096 || /\s/.test(trimmedToken)) {
    throw new GmailDeliveryError(
      "Gmail OAuth access token is missing or invalid. Please connect Gmail to send email notifications.",
      401,
      "GMAIL_TOKEN_MISSING"
    );
  }

  const now = Date.now();
  const dedupKey = params.eventKey ? `${params.uid}:${params.eventKey}` : null;
  if (dedupKey) {
    const existing = dedupCache.get(dedupKey);
    if (existing && existing.expiresAt > now) {
      return {
        messageId: existing.messageId,
        threadId: existing.threadId,
        sentAt: existing.sentAt,
        duplicateSuppressed: true,
      };
    }
  }

  const rawMime = buildMimeMessage({
    to: params.to,
    subject: params.subject,
    text: params.text,
    html: params.html,
  });
  const encodedRaw = toBase64Url(rawMime);

  let lastError: GmailDeliveryError | null = null;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(GMAIL_SEND_ENDPOINT, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${trimmedToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ raw: encodedRaw }),
        signal: controller.signal,
      });

      if (response.ok) {
        const data = (await response.json().catch(() => ({}))) as {
          id?: unknown;
          threadId?: unknown;
        };
        const messageId =
          typeof data.id === "string" && data.id.trim().length > 0
            ? data.id.trim().slice(0, 128)
            : `gmail_${crypto.randomBytes(8).toString("hex")}`;
        const threadId =
          typeof data.threadId === "string" && data.threadId.trim().length > 0
            ? data.threadId.trim().slice(0, 128)
            : "";
        const sentAt = new Date().toISOString();

        if (dedupKey) {
          pruneDedupCache(Date.now());
          dedupCache.set(dedupKey, {
            messageId,
            threadId,
            sentAt,
            expiresAt: Date.now() + DEDUP_TTL_MS,
          });
        }

        return {
          messageId,
          threadId,
          sentAt,
          duplicateSuppressed: false,
        };
      }

      const status = response.status;
      const errBody = (await response.json().catch(() => null)) as {
        error?: { message?: string; status?: string; errors?: Array<{ reason?: string }> };
      } | null;
      const reason = errBody?.error?.errors?.[0]?.reason ?? errBody?.error?.status ?? "";

      if (status === 401) {
        throw new GmailDeliveryError(
          "Your Gmail session token has expired. Please reconnect Gmail to resume sending email notifications.",
          401,
          "GMAIL_TOKEN_EXPIRED"
        );
      }

      if (status === 403) {
        if (reason === "rateLimitExceeded" || reason === "userRateLimitExceeded") {
          const retryMs = parseRetryAfterMs(response.headers.get("retry-after"));
          lastError = new GmailDeliveryError(
            "Gmail sending rate limit reached temporarily. Please try again shortly.",
            429,
            "GMAIL_RATE_LIMITED",
            retryMs ? Math.ceil(retryMs / 1000) : 30
          );
          if (attempt < MAX_RETRIES) {
            await sleep(retryMs ?? 700 * 2 ** attempt + Math.floor(Math.random() * 250));
            continue;
          }
          throw lastError;
        }
        throw new GmailDeliveryError(
          "Gmail send permission was not granted or the Gmail API is not enabled. Reconnect Gmail and approve send permission.",
          403,
          "GMAIL_SCOPE_MISSING"
        );
      }

      if (status === 429 || status >= 500) {
        const retryMs = parseRetryAfterMs(response.headers.get("retry-after"));
        lastError = new GmailDeliveryError(
          status === 429
            ? "Gmail delivery is temporarily rate-limited. Please wait a moment and try again."
            : "Gmail delivery service is temporarily unavailable. Please retry shortly.",
          status === 429 ? 429 : 502,
          status === 429 ? "GMAIL_RATE_LIMITED" : "DELIVERY_FAILED",
          retryMs ? Math.ceil(retryMs / 1000) : undefined
        );
        if (attempt < MAX_RETRIES) {
          await sleep(retryMs ?? 600 * 2 ** attempt + Math.floor(Math.random() * 250));
          continue;
        }
        throw lastError;
      }

      throw new GmailDeliveryError(
        "Gmail could not send this email notification. Please verify your Gmail connection and try again.",
        502,
        "DELIVERY_FAILED"
      );
    } catch (error) {
      if (error instanceof GmailDeliveryError) {
        throw error;
      }
      lastError = new GmailDeliveryError(
        "Network timeout while contacting Gmail delivery service. Please retry shortly.",
        504,
        "DELIVERY_FAILED"
      );
      if (attempt < MAX_RETRIES) {
        await sleep(600 * 2 ** attempt + Math.floor(Math.random() * 250));
        continue;
      }
      throw lastError;
    } finally {
      clearTimeout(timeout);
    }
  }

  throw (
    lastError ??
    new GmailDeliveryError("Email delivery could not be completed.", 502, "DELIVERY_FAILED")
  );
}

export function getEmailServiceRuntimeStatus() {
  return {
    provider: "gmail-api-oauth2",
    requiredScope: GMAIL_REQUIRED_SCOPE,
    supportedEvents: [...SUPPORTED_EMAIL_EVENTS],
    maxRetries: MAX_RETRIES,
    deduplicationWindowMinutes: Math.round(DEDUP_TTL_MS / 60_000),
  };
}
