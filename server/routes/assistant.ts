import { Router } from "express";
import { apiGuardMiddleware } from "../middleware/apiGuard.ts";
import { createRateLimiter } from "../middleware/rateLimit.ts";
import {
  askFinancialAssistant,
  validateAssistantPayload,
} from "../services/aiAssistantService.ts";
import { AIServiceError } from "../services/geminiService.ts";

export const assistantRouter = Router();

// Sliding-window rate limiter: max 25/10min for authenticated users, 6/10min for sample preview
const assistantRateLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  maxRequests: 25,
  unauthenticatedMaxRequests: 6,
  message:
    "Rate limit reached for SpendSense Assistant. Please wait a moment before asking another question.",
});

assistantRouter.post("/ask", apiGuardMiddleware, assistantRateLimiter, async (req, res) => {
  const validated = validateAssistantPayload(req.body);
  if (typeof validated === "string") {
    res.status(400).json({ error: validated, code: "INVALID_REQUEST" });
    return;
  }

  const callerScope = res.locals.authUid
    ? `uid:${String(res.locals.authUid)}`
    : `preview:${req.ip || "local"}`;

  try {
    const reply = await askFinancialAssistant(validated, { callerScope });
    res.json(reply);
  } catch (err) {
    if (err instanceof AIServiceError) {
      console.error(`[/api/assistant/ask] ${err.code} (${err.statusCode})`);
      if (err.retryAfterSeconds) {
        res.setHeader("Retry-After", String(err.retryAfterSeconds));
      }
      res.status(err.statusCode).json({
        error: err.message,
        code: err.code,
        ...(err.retryAfterSeconds ? { retryAfterSeconds: err.retryAfterSeconds } : {}),
      });
      return;
    }
    console.error("[/api/assistant/ask] unexpected server error");
    res.status(502).json({
      error: "SpendSense Assistant could not process your question right now. Please try again.",
      code: "UPSTREAM_ERROR",
    });
  }
});
