import { Router } from "express";
import { apiGuardMiddleware } from "../middleware/apiGuard.ts";
import { createRateLimiter } from "../middleware/rateLimit.ts";
import {
  isValidEmailEventType,
  renderSpendSenseEmail,
  sanitizeSingleLine,
  type EmailTemplatePayload,
} from "../services/emailTemplates.ts";
import {
  getEmailServiceRuntimeStatus,
  GmailDeliveryError,
  isValidEmailAddress,
  sendGmailMessage,
} from "../services/gmailEmailService.ts";

export const emailRouter = Router();

const emailSendRateLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000, // 10 minutes
  maxRequests: 15,
  unauthenticatedMaxRequests: 1,
  message: "Too many email notifications sent in a short period. Please wait a few minutes.",
});

const emailPreviewRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 30,
  unauthenticatedMaxRequests: 5,
  message: "Too many preview requests. Please slow down briefly.",
});

function sanitizeEventKey(input: unknown): string | undefined {
  if (typeof input !== "string") return undefined;
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > 96) return undefined;
  if (!/^[a-zA-Z0-9_:\-]+$/.test(trimmed)) return undefined;
  return trimmed;
}

function getRequestOriginUrl(req: import("express").Request): string | undefined {
  const origin = req.headers.origin;
  if (typeof origin === "string" && /^https?:\/\/[a-zA-Z0-9.\-:]+$/.test(origin.trim())) {
    return origin.trim();
  }
  return undefined;
}

function extractTemplatePayload(raw: unknown, fallbackOrigin?: string): EmailTemplatePayload {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return fallbackOrigin ? { appUrl: fallbackOrigin } : {};
  }
  const obj = raw as Record<string, unknown>;
  return {
    displayName: typeof obj.displayName === "string" ? obj.displayName : undefined,
    currency: typeof obj.currency === "string" ? obj.currency : undefined,
    appUrl: typeof obj.appUrl === "string" ? obj.appUrl : fallbackOrigin,
    monthLabel: typeof obj.monthLabel === "string" ? obj.monthLabel : undefined,
    totalIncome: typeof obj.totalIncome === "number" ? obj.totalIncome : undefined,
    totalExpenses: typeof obj.totalExpenses === "number" ? obj.totalExpenses : undefined,
    netBalance: typeof obj.netBalance === "number" ? obj.netBalance : undefined,
    savingsRate: typeof obj.savingsRate === "number" ? obj.savingsRate : undefined,
    topCategories: Array.isArray(obj.topCategories)
      ? obj.topCategories
          .slice(0, 5)
          .filter((item): item is { category: string; amount: number; sharePct: number } => {
            if (!item || typeof item !== "object") return false;
            const rec = item as Record<string, unknown>;
            return (
              typeof rec.category === "string" &&
              typeof rec.amount === "number" &&
              typeof rec.sharePct === "number"
            );
          })
      : undefined,
    transactionCount: typeof obj.transactionCount === "number" ? obj.transactionCount : undefined,
    category: typeof obj.category === "string" ? obj.category : undefined,
    spentAmount: typeof obj.spentAmount === "number" ? obj.spentAmount : undefined,
    budgetLimit: typeof obj.budgetLimit === "number" ? obj.budgetLimit : undefined,
    percentUsed: typeof obj.percentUsed === "number" ? obj.percentUsed : undefined,
    thresholdPercent: typeof obj.thresholdPercent === "number" ? obj.thresholdPercent : undefined,
    securityAction: typeof obj.securityAction === "string" ? obj.securityAction : undefined,
    occurredAt: typeof obj.occurredAt === "string" ? obj.occurredAt : undefined,
    activityKind:
      obj.activityKind === "income" || obj.activityKind === "expense" || obj.activityKind === "goal"
        ? obj.activityKind
        : undefined,
    activityTitle: typeof obj.activityTitle === "string" ? obj.activityTitle : undefined,
    activityCategory: typeof obj.activityCategory === "string" ? obj.activityCategory : undefined,
    activityAmount: typeof obj.activityAmount === "number" ? obj.activityAmount : undefined,
    activityDate: typeof obj.activityDate === "string" ? obj.activityDate : undefined,
    activitySource: typeof obj.activitySource === "string" ? obj.activitySource : undefined,
    reportTypeLabel: typeof obj.reportTypeLabel === "string" ? obj.reportTypeLabel : undefined,
    dateRangeLabel: typeof obj.dateRangeLabel === "string" ? obj.dateRangeLabel : undefined,
    totalSavings: typeof obj.totalSavings === "number" ? obj.totalSavings : undefined,
    budgetUsedPercent: typeof obj.budgetUsedPercent === "number" ? obj.budgetUsedPercent : undefined,
    filterSummary: typeof obj.filterSummary === "string" ? obj.filterSummary : undefined,
  };
}

/**
 * Non-sensitive runtime status for Gmail integration metadata.
 */
emailRouter.get("/status", (_req, res) => {
  res.json({
    ok: true,
    ...getEmailServiceRuntimeStatus(),
  });
});

/**
 * Authenticated, server-side Gmail email delivery endpoint.
 * Strictly sends only to the cryptographically verified Firebase Auth user's own email address.
 */
emailRouter.post("/send", apiGuardMiddleware, emailSendRateLimiter, async (req, res) => {
  const authUid = typeof res.locals.authUid === "string" ? res.locals.authUid : null;
  const authEmail = typeof res.locals.authEmail === "string" ? res.locals.authEmail : null;
  const authVerified = res.locals.authVerified === true;

  if (!authVerified || !authUid || !authEmail || !isValidEmailAddress(authEmail)) {
    res.status(401).json({
      error: "Please sign in with a valid SpendSense AI account to send email notifications.",
      code: "UNAUTHENTICATED",
    });
    return;
  }

  const body = req.body as {
    eventType?: unknown;
    recipient?: unknown;
    eventKey?: unknown;
    payload?: unknown;
  };

  if (!isValidEmailEventType(body?.eventType)) {
    res.status(400).json({
      error: "Unsupported email notification event type.",
      code: "INVALID_EVENT_TYPE",
    });
    return;
  }

  // Prevent open-relay abuse: emails can only be sent to the signed-in user's own verified Firebase email
  if (typeof body.recipient === "string" && body.recipient.trim().length > 0) {
    const requestedRecipient = body.recipient.trim().toLowerCase();
    if (requestedRecipient !== authEmail.toLowerCase()) {
      res.status(403).json({
        error: "Email notifications can only be delivered to your own signed-in account email address.",
        code: "RECIPIENT_MISMATCH",
      });
      return;
    }
  }

  const rawGmailHeader = req.headers["x-gmail-access-token"];
  const gmailAccessToken =
    typeof rawGmailHeader === "string" ? rawGmailHeader.trim() : "";

  if (!gmailAccessToken) {
    res.status(401).json({
      error: "Connect your Gmail account first to send email notifications.",
      code: "GMAIL_TOKEN_MISSING",
    });
    return;
  }

  const eventKey = sanitizeEventKey(body.eventKey);
  const templatePayload = extractTemplatePayload(body.payload, getRequestOriginUrl(req));
  const rendered = renderSpendSenseEmail(body.eventType, templatePayload);

  try {
    const delivery = await sendGmailMessage({
      uid: authUid,
      gmailAccessToken,
      to: authEmail,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
      eventKey,
    });

    res.status(200).json({
      ok: true,
      status: "sent",
      eventType: rendered.eventType,
      category: rendered.category,
      subject: rendered.subject,
      recipient: authEmail,
      messageId: delivery.messageId,
      threadId: delivery.threadId,
      sentAt: delivery.sentAt,
      duplicateSuppressed: delivery.duplicateSuppressed,
    });
  } catch (error) {
    if (error instanceof GmailDeliveryError) {
      res.status(error.statusCode).json({
        error: error.message,
        code: error.code,
        retryAfterSeconds: error.retryAfterSeconds,
      });
      return;
    }
    res.status(502).json({
      error: "Email delivery could not be completed. Please try again shortly.",
      code: "DELIVERY_FAILED",
    });
  }
});

/**
 * Safe non-sending preview metadata endpoint (returns subject, preheader, plain text).
 */
emailRouter.post("/preview", apiGuardMiddleware, emailPreviewRateLimiter, (req, res) => {
  const authVerified = res.locals.authVerified === true;
  if (!authVerified) {
    res.status(401).json({
      error: "Please sign in to preview personalized email templates.",
      code: "UNAUTHENTICATED",
    });
    return;
  }

  const body = req.body as {
    eventType?: unknown;
    payload?: unknown;
  };

  if (!isValidEmailEventType(body?.eventType)) {
    res.status(400).json({
      error: "Unsupported email notification event type.",
      code: "INVALID_EVENT_TYPE",
    });
    return;
  }

  const templatePayload = extractTemplatePayload(body.payload, getRequestOriginUrl(req));
  const rendered = renderSpendSenseEmail(body.eventType, templatePayload);

  res.status(200).json({
    ok: true,
    eventType: rendered.eventType,
    category: rendered.category,
    subject: sanitizeSingleLine(rendered.subject, 160),
    preheader: rendered.preheader,
    text: rendered.text,
  });
});
