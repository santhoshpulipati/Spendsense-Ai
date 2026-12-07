import express, { type NextFunction, type Request, type Response } from "express";
import fs from "node:fs";
import path from "node:path";
import { assistantRouter } from "./server/routes/assistant.ts";
import { emailRouter } from "./server/routes/email.ts";
import { healthRouter } from "./server/routes/health.ts";
import { insightsRouter } from "./server/routes/insights.ts";
import { smartSnapRouter } from "./server/routes/smartsnap.ts";

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === "production";

async function startServer() {
  const app = express();

  // Security hardening: hide framework header and trust single reverse-proxy hop only when behind Cloud Run / prod proxy
  app.disable("x-powered-by");
  if (isProd || Boolean(process.env.K_SERVICE)) {
    app.set("trust proxy", 1);
  }

  // Baseline security response headers (preserving iframe compatibility for preview environments)
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(self), microphone=(), geolocation=()");
    if (req.path.startsWith("/api/")) {
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
      res.setHeader("Pragma", "no-cache");
    }
    next();
  });

  // Route-scoped 8MB JSON body parser strictly for SmartSnap receipt image uploads
  app.use("/api/smartsnap", express.json({ limit: "8mb", strict: true }));

  // Strict 64KB JSON payload size limit for all other API endpoints
  app.use((req, res, next) => {
    if (req.path.startsWith("/api/smartsnap")) {
      next();
      return;
    }
    express.json({ limit: "64kb", strict: true })(req, res, next);
  });

  // Safe JSON parse / payload size error handler (prevents leaking Express HTML/stack traces)
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (!err) {
      next();
      return;
    }
    const status =
      typeof (err as { status?: unknown }).status === "number"
        ? (err as { status: number }).status
        : 400;
    const type = (err as { type?: unknown }).type;

    if (req.path.startsWith("/api/")) {
      if (type === "entity.too.large" || status === 413) {
        const isSmartSnap = req.path.startsWith("/api/smartsnap");
        res.status(413).json({
          error: isSmartSnap
            ? "Receipt image exceeds the 5 MB upload limit. Please choose a smaller photo."
            : "Request payload exceeds the 64KB maximum limit.",
          code: "PAYLOAD_TOO_LARGE",
        });
        return;
      }
      res.status(400).json({
        error: "Malformed JSON request body.",
        code: "INVALID_JSON",
      });
      return;
    }
    res.status(status >= 400 && status < 600 ? status : 500).send("Request could not be processed.");
  });

  // Server-side API routes (Gemini API key remains strictly server-side)
  app.use("/api/health", healthRouter);
  app.use("/api/insights", insightsRouter);
  app.use("/api/assistant", assistantRouter);
  app.use("/api/smartsnap", smartSnapRouter);
  app.use("/api/email", emailRouter);

  // Explicit 404 JSON fallback for unknown API routes
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "API route not found.", code: "NOT_FOUND" });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    const assetsDir = path.join(distDir, "assets");
    if (fs.existsSync(assetsDir)) {
      app.use(
        "/assets",
        express.static(assetsDir, {
          maxAge: "1y",
          immutable: true,
        })
      );
    }
    app.use(
      express.static(distDir, {
        index: false,
        maxAge: "1h",
      })
    );
    app.get("*", (_req, res) => {
      const indexPath = path.join(distDir, "index.html");
      if (fs.existsSync(indexPath)) {
        res.setHeader("Cache-Control", "no-cache");
        res.sendFile(indexPath);
      } else {
        res.status(503).send("Application build not found. Run npm run build first.");
      }
    });
  }

  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(`SpendSense AI server listening on http://0.0.0.0:${PORT}`);
  });

  const shutdown = () => {
    server.close(() => {
      process.exit(0);
    });
  };
  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
}

startServer().catch((err) => {
  console.error("Failed to start SpendSense AI server:", err instanceof Error ? err.message : "Unknown error");
  process.exit(1);
});
