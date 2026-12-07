import { Router } from "express";
import { apiGuardMiddleware } from "../middleware/apiGuard.ts";
import { createRateLimiter } from "../middleware/rateLimit.ts";
import { AIServiceError } from "../services/geminiService.ts";
import {
  analyzeReceiptImage,
  validateSmartSnapPayload,
} from "../services/smartSnapService.ts";

export const smartSnapRouter = Router();

// Sliding-window rate limiter: max 15 scans/10min for authenticated users, 4/10min for sample preview
const smartSnapRateLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  maxRequests: 15,
  unauthenticatedMaxRequests: 4,
  message:
    "SmartSnap scan rate limit reached. Please wait a few minutes before scanning more receipts.",
});

smartSnapRouter.post("/scan", apiGuardMiddleware, smartSnapRateLimiter, async (req, res) => {
  const validated = validateSmartSnapPayload(req.body);
  if (typeof validated === "string") {
    res.status(400).json({ error: validated, code: "INVALID_RECEIPT_IMAGE" });
    return;
  }

  try {
    const result = await analyzeReceiptImage(validated);
    res.json(result);
  } catch (err) {
    if (err instanceof AIServiceError) {
      console.error(`[/api/smartsnap/scan] ${err.code} (${err.statusCode})`);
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
    console.error("[/api/smartsnap/scan] unexpected server error");
    res.status(502).json({
      error: "SmartSnap AI could not scan this receipt right now. Please retry.",
      code: "UPSTREAM_ERROR",
    });
  }
});
