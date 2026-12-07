import { Router } from "express";
import { getEmailServiceRuntimeStatus } from "../services/gmailEmailService.ts";
import { getGeminiRuntimeStatus } from "../services/geminiService.ts";

export const healthRouter = Router();

healthRouter.get("/", (_req, res) => {
  res.json({
    status: "ok",
    service: "spendsense-ai-api",
    timestamp: new Date().toISOString(),
    ai: getGeminiRuntimeStatus(),
    email: getEmailServiceRuntimeStatus(),
  });
});
