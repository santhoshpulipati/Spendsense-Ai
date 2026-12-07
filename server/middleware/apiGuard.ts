import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { NextFunction, Request, Response } from "express";

const GOOGLE_SECURETOKEN_CERTS_URL =
  "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";

interface CachedCerts {
  certs: Record<string, string>;
  expiresAt: number;
}

interface VerifiedFirebaseClaims {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  signInProvider: string;
}

let cachedProjectId: string | null = null;
let certCache: CachedCerts | null = null;

function getFirebaseProjectId(): string | null {
  if (cachedProjectId) return cachedProjectId;
  try {
    const configPath = path.resolve(process.cwd(), "firebase-applet-config.json");
    const raw = fs.readFileSync(configPath, "utf8");
    const parsed = JSON.parse(raw) as { projectId?: unknown };
    if (typeof parsed.projectId === "string" && parsed.projectId.trim().length > 0) {
      cachedProjectId = parsed.projectId.trim();
      return cachedProjectId;
    }
  } catch {
    // Config missing or unreadable
  }
  return null;
}

function parseMaxAgeSeconds(cacheControl: string | null): number {
  if (!cacheControl) return 3600;
  const match = /max-age=(\d+)/i.exec(cacheControl);
  if (!match) return 3600;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed > 60 ? Math.min(parsed, 86400) : 3600;
}

async function fetchGooglePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && certCache && certCache.expiresAt > now) {
    return certCache.certs;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(GOOGLE_SECURETOKEN_CERTS_URL, {
      method: "GET",
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`Certificate fetch failed (${response.status})`);
    }
    const certs = (await response.json()) as Record<string, string>;
    const maxAgeSec = parseMaxAgeSeconds(response.headers.get("cache-control"));
    certCache = {
      certs,
      expiresAt: now + maxAgeSec * 1000,
    };
    return certs;
  } finally {
    clearTimeout(timeout);
  }
}

function decodeBase64UrlJson<T>(segment: string): T | null {
  try {
    const padded = segment.replace(/-/g, "+").replace(/_/g, "/");
    const json = Buffer.from(padded, "base64").toString("utf8");
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}

async function verifyFirebaseIdToken(token: string): Promise<VerifiedFirebaseClaims | null> {
  const projectId = getFirebaseProjectId();
  if (!projectId) return null;

  const parts = token.split(".");
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
  const payload = decodeBase64UrlJson<{
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    auth_time?: number;
    email?: string;
    email_verified?: boolean;
    firebase?: { sign_in_provider?: string };
  }>(payloadB64);

  if (!header || !payload) return null;
  if (header.alg !== "RS256" || typeof header.kid !== "string" || !header.kid) {
    return null;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;

  if (payload.aud !== projectId || payload.iss !== expectedIssuer) {
    return null;
  }
  if (typeof payload.sub !== "string" || payload.sub.length === 0 || payload.sub.length > 128) {
    return null;
  }
  if (typeof payload.exp !== "number" || payload.exp <= nowSec - 30) {
    return null;
  }
  if (typeof payload.iat !== "number" || payload.iat > nowSec + 300) {
    return null;
  }

  const signInProvider = payload.firebase?.sign_in_provider ?? "";
  if (signInProvider === "anonymous") {
    return null;
  }

  let certs: Record<string, string>;
  try {
    certs = await fetchGooglePublicCerts(false);
    if (!certs[header.kid]) {
      certs = await fetchGooglePublicCerts(true);
    }
  } catch {
    return null;
  }

  const certPem = certs[header.kid];
  if (!certPem) return null;

  try {
    const verifier = crypto.createVerify("RSA-SHA256");
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const signatureBuffer = Buffer.from(
      signatureB64.replace(/-/g, "+").replace(/_/g, "/"),
      "base64"
    );
    const isValid = verifier.verify(certPem, signatureBuffer);
    if (!isValid) return null;

    const normalizedEmail =
      typeof payload.email === "string" &&
      payload.email.trim().length >= 3 &&
      payload.email.trim().length <= 160
        ? payload.email.trim().toLowerCase()
        : null;

    return {
      uid: payload.sub,
      email: normalizedEmail,
      emailVerified: Boolean(payload.email_verified),
      signInProvider,
    };
  } catch {
    return null;
  }
}

function getExpectedHosts(req: Request): Set<string> {
  const hosts = new Set<string>();
  const directHost = req.headers.host;
  if (typeof directHost === "string" && directHost.trim()) {
    hosts.add(directHost.trim().toLowerCase());
  }
  const forwardedHost = req.headers["x-forwarded-host"];
  if (typeof forwardedHost === "string" && forwardedHost.trim()) {
    const first = forwardedHost.split(",")[0]?.trim().toLowerCase();
    if (first) hosts.add(first);
  }
  return hosts;
}

function isSameOriginRequest(req: Request): boolean {
  const secFetchSite = req.headers["sec-fetch-site"];
  if (typeof secFetchSite === "string" && secFetchSite.toLowerCase() === "cross-site") {
    return false;
  }

  const expectedHosts = getExpectedHosts(req);
  const origin = req.headers.origin;
  if (typeof origin === "string" && origin.trim()) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      return expectedHosts.has(originHost);
    } catch {
      return false;
    }
  }

  const referer = req.headers.referer;
  if (typeof referer === "string" && referer.trim()) {
    try {
      const refererHost = new URL(referer).host.toLowerCase();
      return expectedHosts.has(refererHost);
    } catch {
      return false;
    }
  }

  return true;
}

function requestsLiveDataMode(body: unknown): boolean {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return false;
  }
  const rec = body as Record<string, unknown>;
  if (rec.dataMode === "live") return true;
  if (rec.context && typeof rec.context === "object" && !Array.isArray(rec.context)) {
    return (rec.context as Record<string, unknown>).dataMode === "live";
  }
  return false;
}

/**
 * Protects AI endpoints with:
 * 1. Content-Type: application/json verification
 * 2. Same-Origin / CSRF header enforcement
 * 3. Cryptographic Firebase ID token verification (required for all live-account requests;
 *    optional for clearly-labelled synthetic preview requests, which receive stricter rate limits).
 */
export async function apiGuardMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const contentType = req.headers["content-type"] ?? "";
  if (typeof contentType !== "string" || !contentType.toLowerCase().includes("application/json")) {
    res.status(415).json({
      error: "Requests to this endpoint must use Content-Type: application/json.",
      code: "UNSUPPORTED_MEDIA_TYPE",
    });
    return;
  }

  if (!isSameOriginRequest(req)) {
    res.status(403).json({
      error: "Cross-origin requests to this endpoint are not permitted.",
      code: "FORBIDDEN_ORIGIN",
    });
    return;
  }

  const authHeader = req.headers.authorization;
  let verifiedClaims: VerifiedFirebaseClaims | null = null;

  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    const rawToken = authHeader.slice(7).trim();
    if (rawToken.length > 0 && rawToken.length <= 4096) {
      verifiedClaims = await verifyFirebaseIdToken(rawToken);
    }
  }

  if (verifiedClaims) {
    res.locals.authUid = verifiedClaims.uid;
    res.locals.authEmail = verifiedClaims.email;
    res.locals.authEmailVerified = verifiedClaims.emailVerified;
    res.locals.authVerified = true;
    next();
    return;
  }

  if (requestsLiveDataMode(req.body)) {
    res.status(401).json({
      error: "Please sign in with a valid SpendSense AI account to request live AI analysis.",
      code: "UNAUTHENTICATED",
    });
    return;
  }

  // Allow synthetic sample preview requests from same-origin browsers (stricter rate limit applied next)
  res.locals.authUid = null;
  res.locals.authEmail = null;
  res.locals.authEmailVerified = false;
  res.locals.authVerified = false;
  next();
}
