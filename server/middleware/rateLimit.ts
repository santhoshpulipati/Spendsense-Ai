import type { NextFunction, Request, Response } from "express";

interface RateLimitOptions {
  windowMs: number;
  maxRequests: number;
  unauthenticatedMaxRequests?: number;
  unauthenticatedGlobalMaxRequests?: number;
  message?: string;
}

interface Bucket {
  timestamps: number[];
  lastSeen: number;
}

export function createRateLimiter(options: RateLimitOptions) {
  const {
    windowMs,
    maxRequests,
    unauthenticatedMaxRequests,
    unauthenticatedGlobalMaxRequests = 30,
    message,
  } = options;
  const buckets = new Map<string, Bucket>();
  const globalUnauthBucket: Bucket = { timestamps: [], lastSeen: 0 };
  const MAX_TRACKED_KEYS = 2000;

  return function rateLimitMiddleware(req: Request, res: Response, next: NextFunction) {
    const now = Date.now();
    const cutoff = now - windowMs;

    const authUid =
      typeof res.locals.authUid === "string" && res.locals.authUid.length > 0
        ? res.locals.authUid
        : null;

    // Rely on Express req.ip (only trusts proxy when running behind Cloud Run / prod proxy)
    const clientIp = req.ip || req.socket.remoteAddress || "unknown";
    const bucketKey = authUid ? `uid:${authUid}` : `ip:${clientIp}`;
    const effectiveLimit = authUid
      ? maxRequests
      : Math.min(maxRequests, unauthenticatedMaxRequests ?? Math.max(3, Math.floor(maxRequests / 3)));

    // Global cap for unauthenticated preview traffic to protect Gemini quota from distributed floods
    if (!authUid) {
      globalUnauthBucket.timestamps = globalUnauthBucket.timestamps.filter((t) => t > cutoff);
      if (globalUnauthBucket.timestamps.length >= unauthenticatedGlobalMaxRequests) {
        const oldestGlobal = globalUnauthBucket.timestamps[0] ?? now;
        const retryAfterSec = Math.max(1, Math.ceil((oldestGlobal + windowMs - now) / 1000));
        res.setHeader("Retry-After", String(retryAfterSec));
        res.status(429).json({
          error:
            "Demo preview AI quota is temporarily busy. Sign in to your SpendSense account or try again shortly.",
          retryAfterSeconds: retryAfterSec,
        });
        return;
      }
    }

    // Prune stale buckets and enforce strict memory cap
    if (buckets.size >= MAX_TRACKED_KEYS) {
      for (const [key, bucket] of buckets.entries()) {
        const active = bucket.timestamps.filter((t) => t > cutoff);
        if (active.length === 0) {
          buckets.delete(key);
        } else {
          bucket.timestamps = active;
        }
      }
      // If still at capacity under distributed load, evict oldest entries
      if (buckets.size >= MAX_TRACKED_KEYS) {
        let evictCount = Math.max(1, Math.floor(MAX_TRACKED_KEYS * 0.1));
        for (const key of buckets.keys()) {
          buckets.delete(key);
          evictCount -= 1;
          if (evictCount <= 0) break;
        }
      }
    }

    const existing = buckets.get(bucketKey) ?? { timestamps: [], lastSeen: now };
    existing.timestamps = existing.timestamps.filter((t) => t > cutoff);
    existing.lastSeen = now;

    if (existing.timestamps.length >= effectiveLimit) {
      const oldest = existing.timestamps[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
      res.setHeader("Retry-After", String(retryAfterSec));
      res.setHeader("X-RateLimit-Limit", String(effectiveLimit));
      res.setHeader("X-RateLimit-Remaining", "0");
      res.status(429).json({
        error:
          message ||
          `Too many AI requests. Please wait ${retryAfterSec} seconds before retrying.`,
        retryAfterSeconds: retryAfterSec,
      });
      return;
    }

    existing.timestamps.push(now);
    // Refresh insertion order for LRU eviction
    buckets.delete(bucketKey);
    buckets.set(bucketKey, existing);
    if (!authUid) {
      globalUnauthBucket.timestamps.push(now);
      globalUnauthBucket.lastSeen = now;
    }

    res.setHeader("X-RateLimit-Limit", String(effectiveLimit));
    res.setHeader(
      "X-RateLimit-Remaining",
      String(Math.max(0, effectiveLimit - existing.timestamps.length))
    );
    next();
  };
}
