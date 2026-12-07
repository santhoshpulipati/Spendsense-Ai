import { Router } from "express";
import { apiGuardMiddleware } from "../middleware/apiGuard.ts";
import { createRateLimiter } from "../middleware/rateLimit.ts";
import { AIServiceError } from "../services/geminiService.ts";
import {
  generateFinancialInsights,
  validateInsightsPayload,
} from "../services/aiInsightsService.ts";

export const insightsRouter = Router();

const insightsRateLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000, // 10 minutes
  maxRequests: 15,
  unauthenticatedMaxRequests: 5,
  message: "You have reached the temporary limit for AI insight requests. Please wait before trying again.",
});

insightsRouter.post("/analyze", apiGuardMiddleware, insightsRateLimiter, async (req, res) => {
  const validated = validateInsightsPayload(req.body);
  if (typeof validated === "string") {
    res.status(400).json({ error: validated, code: "INVALID_REQUEST" });
    return;
  }

  const callerScope = res.locals.authUid
    ? `uid:${String(res.locals.authUid)}`
    : `preview:${req.ip || "local"}`;
  const bypassCache = Boolean(
    req.body && typeof req.body === "object" && (req.body as { forceRefresh?: unknown }).forceRefresh === true
  );

  try {
    const result = await generateFinancialInsights(validated, {
      callerScope,
      bypassCache,
    });
    res.json(result);
  } catch (err: unknown) {
    if (err instanceof AIServiceError) {
      console.error(`[/api/insights/analyze] ${err.code} (${err.statusCode})`);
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

    console.error("[/api/insights/analyze] unexpected server error");
    res.status(500).json({
      error: "Unexpected server error while generating insights. Please retry.",
      code: "INTERNAL_ERROR",
    });
  }
});
