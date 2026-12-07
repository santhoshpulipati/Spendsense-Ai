export type EmailEventType =
  | "welcome"
  | "account_verification"
  | "password_reset_notice"
  | "monthly_summary"
  | "budget_warning"
  | "budget_exceeded"
  | "security_update"
  | "account_activity"
  | "financial_report"
  | "test_email";

export type EmailCategory = "account" | "security" | "budget" | "summary" | "activity";

export interface EmailTemplatePayload {
  displayName?: string;
  currency?: string;
  appUrl?: string;
  // Monthly summary fields
  monthLabel?: string;
  totalIncome?: number;
  totalExpenses?: number;
  netBalance?: number;
  savingsRate?: number;
  topCategories?: Array<{ category: string; amount: number; sharePct: number }>;
  transactionCount?: number;
  // Budget alert fields
  category?: string;
  spentAmount?: number;
  budgetLimit?: number;
  percentUsed?: number;
  thresholdPercent?: number;
  // Security update fields
  securityAction?: string;
  occurredAt?: string;
  // Activity fields
  activityKind?: "income" | "expense" | "goal";
  activityTitle?: string;
  activityCategory?: string;
  activityAmount?: number;
  activityDate?: string;
  activitySource?: string;
  // Financial report email fields
  reportTypeLabel?: string;
  dateRangeLabel?: string;
  totalSavings?: number;
  budgetUsedPercent?: number;
  filterSummary?: string;
}

export interface RenderedEmailTemplate {
  eventType: EmailEventType;
  category: EmailCategory;
  subject: string;
  preheader: string;
  html: string;
  text: string;
}

const VALID_CURRENCIES = new Set(["USD", "EUR", "GBP", "CAD", "AUD", "INR"]);

const CURRENCY_LOCALE_MAP: Record<string, string> = {
  INR: "en-IN",
  USD: "en-US",
  EUR: "de-DE",
  GBP: "en-GB",
  CAD: "en-CA",
  AUD: "en-AU",
};

export const SUPPORTED_EMAIL_EVENTS: readonly EmailEventType[] = [
  "welcome",
  "account_verification",
  "password_reset_notice",
  "monthly_summary",
  "budget_warning",
  "budget_exceeded",
  "security_update",
  "account_activity",
  "financial_report",
  "test_email",
];

export function isValidEmailEventType(value: unknown): value is EmailEventType {
  return typeof value === "string" && (SUPPORTED_EMAIL_EVENTS as readonly string[]).includes(value);
}

export function getEmailCategoryForEvent(eventType: EmailEventType): EmailCategory {
  switch (eventType) {
    case "welcome":
    case "account_verification":
    case "test_email":
      return "account";
    case "password_reset_notice":
    case "security_update":
      return "security";
    case "budget_warning":
    case "budget_exceeded":
      return "budget";
    case "monthly_summary":
    case "financial_report":
      return "summary";
    case "account_activity":
      return "activity";
  }
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/\//g, "&#x2F;");
}

export function sanitizeSingleLine(input: unknown, maxLength: number, fallback = ""): string {
  if (typeof input !== "string") return fallback;
  const cleaned = input
    .replace(/[\r\n\t\x00-\x1F\x7F]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return fallback;
  return cleaned.slice(0, maxLength);
}

function sanitizeNumber(input: unknown, fallback = 0): number {
  const num = typeof input === "number" ? input : Number(input);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(-100_000_000, Math.min(100_000_000, num));
}

function sanitizeCurrency(input: unknown): string {
  if (typeof input === "string") {
    const upper = input.trim().toUpperCase();
    if (VALID_CURRENCIES.has(upper)) return upper;
  }
  return "INR";
}

function sanitizeAppUrl(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > 260) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function formatMoney(amount: number, currency: string): string {
  const safeCurrency = sanitizeCurrency(currency);
  const locale = CURRENCY_LOCALE_MAP[safeCurrency] ?? "en-IN";
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: safeCurrency,
      maximumFractionDigits: 2,
      minimumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${safeCurrency} ${amount.toFixed(2)}`;
  }
}

interface StatRow {
  label: string;
  value: string;
  accent?: "neutral" | "positive" | "warning" | "danger" | "violet";
}

interface LayoutOptions {
  preheader: string;
  badgeText: string;
  badgeTone: "violet" | "emerald" | "amber" | "rose" | "slate";
  headline: string;
  greetingName: string;
  introText: string;
  bodyParagraphs?: string[];
  stats?: StatRow[];
  breakdownRows?: Array<{ label: string; value: string; sub?: string }>;
  ctaLabel?: string;
  ctaUrl?: string | null;
  footnote?: string;
}

function getToneColors(tone: LayoutOptions["badgeTone"]): { bg: string; text: string; border: string } {
  switch (tone) {
    case "emerald":
      return { bg: "#0E2922", text: "#34D399", border: "#1B4D3E" };
    case "amber":
      return { bg: "#2B2110", text: "#FBBF24", border: "#5A4115" };
    case "rose":
      return { bg: "#2D141C", text: "#FB7185", border: "#5E2334" };
    case "slate":
      return { bg: "#171F30", text: "#CBD5E1", border: "#2B364E" };
    case "violet":
    default:
      return { bg: "#1E1838", text: "#A78BFA", border: "#3B2D6D" };
  }
}

function getStatValueColor(accent: StatRow["accent"]): string {
  switch (accent) {
    case "positive":
      return "#34D399";
    case "warning":
      return "#FBBF24";
    case "danger":
      return "#FB7185";
    case "violet":
      return "#A78BFA";
    default:
      return "#F8FAFC";
  }
}

function buildResponsiveHtml(opts: LayoutOptions): string {
  const tone = getToneColors(opts.badgeTone);
  const safePreheader = escapeHtml(opts.preheader);
  const safeBadge = escapeHtml(opts.badgeText);
  const safeHeadline = escapeHtml(opts.headline);
  const safeGreeting = escapeHtml(opts.greetingName);
  const safeIntro = escapeHtml(opts.introText);

  const statsHtml =
    opts.stats && opts.stats.length > 0
      ? `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0;background-color:#0D1322;border:1px solid #1E293B;border-radius:12px;">
        <tr>
          <td style="padding:16px 20px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
              ${opts.stats
                .map((row, idx) => {
                  const borderBottom =
                    idx < (opts.stats?.length ?? 0) - 1
                      ? "border-bottom:1px solid #1B253A;"
                      : "";
                  return `
                  <tr>
                    <td style="padding:10px 0;${borderBottom}font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:13px;line-height:18px;color:#94A3B8;">
                      ${escapeHtml(row.label)}
                    </td>
                    <td align="right" style="padding:10px 0;${borderBottom}font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:14px;line-height:18px;font-weight:600;color:${getStatValueColor(row.accent)};">
                      ${escapeHtml(row.value)}
                    </td>
                  </tr>`;
                })
                .join("")}
            </table>
          </td>
        </tr>
      </table>`
      : "";

  const breakdownHtml =
    opts.breakdownRows && opts.breakdownRows.length > 0
      ? `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0 24px 0;background-color:#0D1322;border:1px solid #1E293B;border-radius:12px;">
        <tr>
          <td style="padding:16px 20px 8px 20px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:11px;letter-spacing:0.08em;text-transform:uppercase;font-weight:600;color:#64748B;">
            Top Spending Categories
          </td>
        </tr>
        <tr>
          <td style="padding:4px 20px 14px 20px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
              ${opts.breakdownRows
                .map((row, idx) => {
                  const borderBottom =
                    idx < (opts.breakdownRows?.length ?? 0) - 1
                      ? "border-bottom:1px solid #1B253A;"
                      : "";
                  return `
                  <tr>
                    <td style="padding:9px 0;${borderBottom}font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:13px;color:#E2E8F0;font-weight:500;">
                      ${escapeHtml(row.label)}
                      ${
                        row.sub
                          ? `<span style="color:#64748B;font-weight:400;"> &middot; ${escapeHtml(row.sub)}</span>`
                          : ""
                      }
                    </td>
                    <td align="right" style="padding:9px 0;${borderBottom}font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:13px;color:#F8FAFC;font-weight:600;">
                      ${escapeHtml(row.value)}
                    </td>
                  </tr>`;
                })
                .join("")}
            </table>
          </td>
        </tr>
      </table>`
      : "";

  const paragraphsHtml = (opts.bodyParagraphs ?? [])
    .map(
      (paragraph) =>
        `<p style="margin:0 0 14px 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;line-height:22px;color:#CBD5E1;">${escapeHtml(paragraph)}</p>`
    )
    .join("");

  const ctaHtml =
    opts.ctaLabel && opts.ctaUrl
      ? `
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 8px 0;">
        <tr>
          <td align="center" bgcolor="#7C3AED" style="border-radius:10px;">
            <a href="${escapeHtml(opts.ctaUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 24px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:10px;background-color:#7C3AED;">
              ${escapeHtml(opts.ctaLabel)}
            </a>
          </td>
        </tr>
      </table>`
      : "";

  const safeFootnote = escapeHtml(
    opts.footnote ||
      "You are receiving this notification based on your SpendSense AI email preferences. Sensitive notes, credentials, and private account details are never included in emails."
  );

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="dark light" />
  <title>${safeHeadline}</title>
</head>
<body style="margin:0;padding:0;background-color:#070B14;color:#F8FAFC;-webkit-font-smoothing:antialiased;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:#070B14;">
    ${safePreheader}
  </div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#070B14;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background-color:#101726;border:1px solid #1E293B;border-radius:16px;overflow:hidden;">
          <!-- Header -->
          <tr>
            <td style="padding:24px 28px 20px 28px;border-bottom:1px solid #1C263B;background-color:#0D1322;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td align="left" valign="middle">
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td width="32" height="32" align="center" valign="middle" bgcolor="#7C3AED" style="border-radius:8px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;font-weight:700;color:#FFFFFF;">
                          S
                        </td>
                        <td style="padding-left:10px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:16px;font-weight:700;letter-spacing:-0.02em;color:#F8FAFC;">
                          SpendSense <span style="color:#A78BFA;font-weight:600;">AI</span>
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td align="right" valign="middle">
                    <span style="display:inline-block;padding:4px 10px;border-radius:6px;background-color:${tone.bg};border:1px solid ${tone.border};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:11px;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;color:${tone.text};">
                      ${safeBadge}
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td style="padding:28px 28px 24px 28px;">
              <h1 style="margin:0 0 14px 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:22px;line-height:30px;font-weight:700;letter-spacing:-0.02em;color:#F8FAFC;">
                ${safeHeadline}
              </h1>
              <p style="margin:0 0 14px 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;line-height:22px;color:#E2E8F0;">
                Hi ${safeGreeting},
              </p>
              <p style="margin:0 0 16px 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;line-height:22px;color:#CBD5E1;">
                ${safeIntro}
              </p>
              ${statsHtml}
              ${breakdownHtml}
              ${paragraphsHtml}
              ${ctaHtml}
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:20px 28px 24px 28px;border-top:1px solid #1C263B;background-color:#0B101D;">
              <p style="margin:0 0 8px 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12px;line-height:18px;color:#64748B;">
                ${safeFootnote}
              </p>
              <p style="margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:11px;line-height:16px;color:#475569;">
                SpendSense AI &middot; Smart Personal Finance &amp; Budget Intelligence
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function buildPlainText(opts: LayoutOptions): string {
  const lines: string[] = [
    `SPENDSENSE AI — ${opts.badgeText.toUpperCase()}`,
    `${opts.headline}`,
    "",
    `Hi ${opts.greetingName},`,
    "",
    opts.introText,
  ];

  if (opts.stats && opts.stats.length > 0) {
    lines.push("");
    for (const stat of opts.stats) {
      lines.push(`- ${stat.label}: ${stat.value}`);
    }
  }

  if (opts.breakdownRows && opts.breakdownRows.length > 0) {
    lines.push("", "Top Spending Categories:");
    for (const row of opts.breakdownRows) {
      lines.push(`- ${row.label}${row.sub ? ` (${row.sub})` : ""}: ${row.value}`);
    }
  }

  if (opts.bodyParagraphs && opts.bodyParagraphs.length > 0) {
    lines.push("");
    for (const p of opts.bodyParagraphs) {
      lines.push(p, "");
    }
  }

  if (opts.ctaLabel && opts.ctaUrl) {
    lines.push(`${opts.ctaLabel}: ${opts.ctaUrl}`, "");
  }

  lines.push(
    "---",
    opts.footnote ||
      "You are receiving this email based on your SpendSense AI notification preferences. Sensitive notes and credentials are never included."
  );

  return lines.join("\n").trim();
}

export function renderSpendSenseEmail(
  eventType: EmailEventType,
  payload: EmailTemplatePayload = {}
): RenderedEmailTemplate {
  const displayName = sanitizeSingleLine(payload.displayName, 64, "there");
  const currency = sanitizeCurrency(payload.currency);
  const appUrl = sanitizeAppUrl(payload.appUrl);
  const category = getEmailCategoryForEvent(eventType);

  switch (eventType) {
    case "welcome": {
      const subject = "Welcome to SpendSense AI — Your financial workspace is ready";
      const opts: LayoutOptions = {
        preheader: "Your SpendSense AI account is active with zero-noise tracking and real-time budget alerts.",
        badgeText: "Welcome",
        badgeTone: "violet",
        headline: "Welcome to SpendSense AI",
        greetingName: displayName,
        introText:
          "Your personal SpendSense AI workspace has been initialized with a clean slate so every figure reflects your real financial activity.",
        stats: [
          { label: "Preferred Currency", value: currency, accent: "violet" },
          { label: "Data Isolation", value: "Private Cloud Firestore", accent: "positive" },
          { label: "Email Alerts", value: "Configurable Anytime", accent: "neutral" },
        ],
        bodyParagraphs: [
          "Add your first income or expense entry, scan receipts with SmartSnap AI, or set monthly category caps to unlock real-time budget health tracking.",
          "You can manage email alerts, notification thresholds, and Gmail delivery anytime inside Notification Center.",
        ],
        ctaLabel: "Open SpendSense Dashboard",
        ctaUrl: appUrl ? `${appUrl.replace(/\/+$/, "")}/dashboard` : null,
      };
      return {
        eventType,
        category,
        subject,
        preheader: opts.preheader,
        html: buildResponsiveHtml(opts),
        text: buildPlainText(opts),
      };
    }

    case "account_verification": {
      const subject = "SpendSense AI — Account verification confirmation";
      const occurredAt = sanitizeSingleLine(payload.occurredAt, 48, new Date().toUTCString());
      const opts: LayoutOptions = {
        preheader: "Account verification status and security guidance for your SpendSense AI account.",
        badgeText: "Verification",
        badgeTone: "emerald",
        headline: "Verify Your SpendSense Account",
        greetingName: displayName,
        introText:
          "A Firebase Authentication verification link has been requested for your SpendSense AI account. Please open the official Firebase verification email in your inbox to complete verification.",
        stats: [
          { label: "Verification Channel", value: "Firebase Authentication", accent: "positive" },
          { label: "Requested At", value: occurredAt, accent: "neutral" },
        ],
        bodyParagraphs: [
          "For your protection, verification links are generated and cryptographically signed directly by Firebase Authentication.",
          "If you did not request account verification, you can safely ignore this message and review your security settings inside SpendSense AI.",
        ],
        ctaLabel: "Review Account Security",
        ctaUrl: appUrl ? `${appUrl.replace(/\/+$/, "")}/dashboard/settings` : null,
      };
      return {
        eventType,
        category,
        subject,
        preheader: opts.preheader,
        html: buildResponsiveHtml(opts),
        text: buildPlainText(opts),
      };
    }

    case "password_reset_notice": {
      const subject = "SpendSense AI Security Notice — Password reset requested";
      const occurredAt = sanitizeSingleLine(payload.occurredAt, 48, new Date().toUTCString());
      const opts: LayoutOptions = {
        preheader: "A password reset request was initiated for your SpendSense AI account.",
        badgeText: "Security Alert",
        badgeTone: "amber",
        headline: "Password Reset Requested",
        greetingName: displayName,
        introText:
          "A password reset email was triggered for your SpendSense AI account through Firebase Authentication.",
        stats: [
          { label: "Security Event", value: "Password Reset Link Sent", accent: "warning" },
          { label: "Timestamp", value: occurredAt, accent: "neutral" },
        ],
        bodyParagraphs: [
          "Use the secure reset link sent by Firebase Authentication to choose a new password. SpendSense AI never asks for your password over email.",
          "If you did not initiate this request, keep your current password secure and check your connected sign-in methods.",
        ],
        ctaLabel: "Open Security Settings",
        ctaUrl: appUrl ? `${appUrl.replace(/\/+$/, "")}/dashboard/settings` : null,
      };
      return {
        eventType,
        category,
        subject,
        preheader: opts.preheader,
        html: buildResponsiveHtml(opts),
        text: buildPlainText(opts),
      };
    }

    case "monthly_summary": {
      const monthLabel = sanitizeSingleLine(
        payload.monthLabel,
        40,
        new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" }).format(new Date())
      );
      const totalIncome = Math.max(0, sanitizeNumber(payload.totalIncome, 0));
      const totalExpenses = Math.max(0, sanitizeNumber(payload.totalExpenses, 0));
      const netBalance = sanitizeNumber(payload.netBalance, totalIncome - totalExpenses);
      const savingsRate = Math.max(-100, Math.min(100, Math.round(sanitizeNumber(payload.savingsRate, 0))));
      const txCount = Math.max(0, Math.round(sanitizeNumber(payload.transactionCount, 0)));
      const topCategories = Array.isArray(payload.topCategories)
        ? payload.topCategories.slice(0, 4).map((item) => ({
            label: sanitizeSingleLine(item.category, 40, "Other"),
            value: formatMoney(Math.max(0, sanitizeNumber(item.amount, 0)), currency),
            sub: `${Math.max(0, Math.min(100, Math.round(sanitizeNumber(item.sharePct, 0))))}% of spend`,
          }))
        : [];

      const subject = `SpendSense AI Monthly Summary — ${monthLabel}`;
      const opts: LayoutOptions = {
        preheader: `Your ${monthLabel} income, expenses, and savings snapshot from SpendSense AI.`,
        badgeText: "Monthly Summary",
        badgeTone: "violet",
        headline: `${monthLabel} Financial Summary`,
        greetingName: displayName,
        introText: `Here is your verified ${monthLabel} cashflow overview generated directly from your recorded SpendSense AI transactions.`,
        stats: [
          { label: "Total Income", value: formatMoney(totalIncome, currency), accent: "positive" },
          { label: "Total Expenses", value: formatMoney(totalExpenses, currency), accent: "neutral" },
          {
            label: "Net Cashflow",
            value: `${netBalance >= 0 ? "+" : ""}${formatMoney(netBalance, currency)}`,
            accent: netBalance >= 0 ? "positive" : "danger",
          },
          {
            label: "Savings Rate",
            value: `${savingsRate}%`,
            accent: savingsRate >= 20 ? "positive" : savingsRate > 0 ? "violet" : "warning",
          },
          { label: "Recorded Entries", value: String(txCount), accent: "neutral" },
        ],
        breakdownRows: topCategories,
        bodyParagraphs: [
          txCount === 0
            ? "No transactions were recorded in this reporting period yet. Add entries anytime to track your monthly trends."
            : "Review your category breakdown, budget pace, and AI insights inside the Reports workspace.",
        ],
        ctaLabel: "View Full Monthly Report",
        ctaUrl: appUrl ? `${appUrl.replace(/\/+$/, "")}/dashboard/reports` : null,
      };
      return {
        eventType,
        category,
        subject,
        preheader: opts.preheader,
        html: buildResponsiveHtml(opts),
        text: buildPlainText(opts),
      };
    }

    case "budget_warning": {
      const budgetCategory = sanitizeSingleLine(payload.category, 40, "Category");
      const spent = Math.max(0, sanitizeNumber(payload.spentAmount, 0));
      const limit = Math.max(1, sanitizeNumber(payload.budgetLimit, 1));
      const pct = Math.max(1, Math.round(sanitizeNumber(payload.percentUsed, (spent / limit) * 100)));
      const threshold = Math.max(50, Math.min(100, Math.round(sanitizeNumber(payload.thresholdPercent, 80))));
      const remaining = Math.max(0, limit - spent);

      const subject = `Budget Warning: ${budgetCategory} reached ${pct}% of monthly limit`;
      const opts: LayoutOptions = {
        preheader: `${budgetCategory} spending has crossed your ${threshold}% alert threshold.`,
        badgeText: "Budget Warning",
        badgeTone: "amber",
        headline: `${budgetCategory} Budget Approaching Limit`,
        greetingName: displayName,
        introText: `Your monthly spending in ${budgetCategory} has reached ${pct}% of your configured cap, crossing your ${threshold}% warning threshold.`,
        stats: [
          { label: "Category", value: budgetCategory, accent: "neutral" },
          { label: "Spent So Far", value: formatMoney(spent, currency), accent: "warning" },
          { label: "Monthly Budget Cap", value: formatMoney(limit, currency), accent: "neutral" },
          { label: "Remaining Headroom", value: formatMoney(remaining, currency), accent: "positive" },
          { label: "Utilization", value: `${pct}%`, accent: "warning" },
        ],
        bodyParagraphs: [
          "Review recent entries in this category or adjust your monthly allocation before exceeding your target budget.",
        ],
        ctaLabel: "Review Monthly Budgets",
        ctaUrl: appUrl ? `${appUrl.replace(/\/+$/, "")}/dashboard/budgets` : null,
      };
      return {
        eventType,
        category,
        subject,
        preheader: opts.preheader,
        html: buildResponsiveHtml(opts),
        text: buildPlainText(opts),
      };
    }

    case "budget_exceeded": {
      const budgetCategory = sanitizeSingleLine(payload.category, 40, "Category");
      const spent = Math.max(0, sanitizeNumber(payload.spentAmount, 0));
      const limit = Math.max(1, sanitizeNumber(payload.budgetLimit, 1));
      const overBy = Math.max(0, spent - limit);
      const pct = Math.max(100, Math.round(sanitizeNumber(payload.percentUsed, (spent / limit) * 100)));

      const subject = `Budget Exceeded: ${budgetCategory} is over limit by ${formatMoney(overBy, currency)}`;
      const opts: LayoutOptions = {
        preheader: `${budgetCategory} spending has exceeded your monthly budget cap (${pct}%).`,
        badgeText: "Budget Exceeded",
        badgeTone: "rose",
        headline: `${budgetCategory} Monthly Cap Exceeded`,
        greetingName: displayName,
        introText: `Your ${budgetCategory} spending has crossed 100% of its monthly cap and is currently ${formatMoney(overBy, currency)} over budget.`,
        stats: [
          { label: "Category", value: budgetCategory, accent: "neutral" },
          { label: "Total Spent", value: formatMoney(spent, currency), accent: "danger" },
          { label: "Monthly Budget Cap", value: formatMoney(limit, currency), accent: "neutral" },
          { label: "Over Budget By", value: formatMoney(overBy, currency), accent: "danger" },
          { label: "Utilization", value: `${pct}%`, accent: "danger" },
        ],
        bodyParagraphs: [
          "Open your Budgets workspace to inspect category activity or rebalance remaining allocations for the rest of the month.",
        ],
        ctaLabel: "Inspect Category Budget",
        ctaUrl: appUrl ? `${appUrl.replace(/\/+$/, "")}/dashboard/budgets` : null,
      };
      return {
        eventType,
        category,
        subject,
        preheader: opts.preheader,
        html: buildResponsiveHtml(opts),
        text: buildPlainText(opts),
      };
    }

    case "security_update": {
      const action = sanitizeSingleLine(
        payload.securityAction,
        100,
        "Account security settings updated"
      );
      const occurredAt = sanitizeSingleLine(payload.occurredAt, 48, new Date().toUTCString());
      const subject = `SpendSense AI Security Update — ${action}`;
      const opts: LayoutOptions = {
        preheader: `Security change recorded on your SpendSense AI account: ${action}.`,
        badgeText: "Security Update",
        badgeTone: "amber",
        headline: "Important Account Security Update",
        greetingName: displayName,
        introText:
          "We are notifying you of a recent security or account preference change made on your SpendSense AI profile.",
        stats: [
          { label: "Security Event", value: action, accent: "warning" },
          { label: "Recorded At", value: occurredAt, accent: "neutral" },
        ],
        bodyParagraphs: [
          "If you made this change, no further action is needed.",
          "If you do not recognize this update, change your account password immediately and review your connected Gmail permissions.",
        ],
        ctaLabel: "Open Account Settings",
        ctaUrl: appUrl ? `${appUrl.replace(/\/+$/, "")}/dashboard/settings` : null,
      };
      return {
        eventType,
        category,
        subject,
        preheader: opts.preheader,
        html: buildResponsiveHtml(opts),
        text: buildPlainText(opts),
      };
    }

    case "account_activity": {
      const kind =
        payload.activityKind === "income" || payload.activityKind === "goal"
          ? payload.activityKind
          : "expense";
      const title = sanitizeSingleLine(payload.activityTitle, 80, "New Ledger Entry");
      const activityCategory = sanitizeSingleLine(payload.activityCategory, 40, "General");
      const amount = Math.max(0, sanitizeNumber(payload.activityAmount, 0));
      const date = sanitizeSingleLine(payload.activityDate, 20, new Date().toISOString().slice(0, 10));
      const source = sanitizeSingleLine(payload.activitySource, 32, "Manual");

      const kindLabel =
        kind === "income"
          ? "Income Recorded"
          : kind === "goal"
            ? "Savings Goal Contribution"
            : "Expense Recorded";

      const subject = `SpendSense AI Activity — ${kindLabel}: ${formatMoney(amount, currency)}`;
      const opts: LayoutOptions = {
        preheader: `${kindLabel} (${title}) for ${formatMoney(amount, currency)} on ${date}.`,
        badgeText: "Account Activity",
        badgeTone: kind === "income" || kind === "goal" ? "emerald" : "slate",
        headline: kindLabel,
        greetingName: displayName,
        introText: `A new ${kind === "goal" ? "savings contribution" : kind} entry was saved to your SpendSense AI ledger.`,
        stats: [
          { label: "Entry", value: title, accent: "neutral" },
          { label: "Category", value: activityCategory, accent: "neutral" },
          {
            label: "Amount",
            value: `${kind === "income" ? "+" : ""}${formatMoney(amount, currency)}`,
            accent: kind === "income" || kind === "goal" ? "positive" : "neutral",
          },
          { label: "Date", value: date, accent: "neutral" },
          { label: "Source", value: source, accent: "violet" },
        ],
        bodyParagraphs: [
          "Private transaction notes are intentionally omitted from email alerts to protect your financial privacy.",
        ],
        ctaLabel: "View Ledger Activity",
        ctaUrl: appUrl ? `${appUrl.replace(/\/+$/, "")}/dashboard/transactions` : null,
      };
      return {
        eventType,
        category,
        subject,
        preheader: opts.preheader,
        html: buildResponsiveHtml(opts),
        text: buildPlainText(opts),
      };
    }

    case "financial_report": {
      const reportTypeLabel = sanitizeSingleLine(
        payload.reportTypeLabel,
        64,
        "Financial Report"
      );
      const dateRangeLabel = sanitizeSingleLine(
        payload.dateRangeLabel || payload.monthLabel,
        80,
        "Selected Period"
      );
      const totalIncome = Math.max(0, sanitizeNumber(payload.totalIncome, 0));
      const totalExpenses = Math.max(0, sanitizeNumber(payload.totalExpenses, 0));
      const netBalance = sanitizeNumber(
        payload.netBalance,
        Math.round((totalIncome - totalExpenses) * 100) / 100
      );
      const totalSavings = Math.max(0, sanitizeNumber(payload.totalSavings, Math.max(0, netBalance)));
      const savingsRate = sanitizeNumber(
        payload.savingsRate,
        totalIncome > 0 ? (netBalance / totalIncome) * 100 : 0
      );
      const txCount = Math.max(0, Math.min(100_000, Math.floor(sanitizeNumber(payload.transactionCount, 0))));
      const budgetUsedPercent =
        typeof payload.budgetUsedPercent === "number" && Number.isFinite(payload.budgetUsedPercent)
          ? Math.max(0, Math.min(999, payload.budgetUsedPercent))
          : null;
      const filterSummary = sanitizeSingleLine(payload.filterSummary, 140, "All transactions · All categories");

      const topCategories = Array.isArray(payload.topCategories)
        ? payload.topCategories.slice(0, 5).map((item) => {
            const cat = sanitizeSingleLine(item.category, 40, "Other");
            const amt = Math.max(0, sanitizeNumber(item.amount, 0));
            const share = Math.max(0, Math.min(100, sanitizeNumber(item.sharePct, 0)));
            return {
              label: cat,
              value: formatMoney(amt, currency),
              sub: `${share.toFixed(1)}% of expenses`,
            };
          })
        : [];

      const stats: StatRow[] = [
        { label: "Report Period", value: dateRangeLabel, accent: "violet" },
        { label: "Total Income", value: formatMoney(totalIncome, currency), accent: "positive" },
        { label: "Total Expenses", value: formatMoney(totalExpenses, currency), accent: "neutral" },
        {
          label: "Net Balance",
          value: `${netBalance >= 0 ? "+" : ""}${formatMoney(netBalance, currency)}`,
          accent: netBalance >= 0 ? "positive" : "danger",
        },
        {
          label: "Total Savings",
          value: `${formatMoney(totalSavings, currency)} (${Math.max(0, savingsRate).toFixed(1)}%)`,
          accent: totalSavings > 0 ? "positive" : "neutral",
        },
        { label: "Transactions Included", value: String(txCount), accent: "neutral" },
      ];

      if (budgetUsedPercent !== null) {
        stats.push({
          label: "Budget Utilization",
          value: `${budgetUsedPercent.toFixed(1)}%`,
          accent:
            budgetUsedPercent > 100
              ? "danger"
              : budgetUsedPercent >= 80
                ? "warning"
                : "positive",
        });
      }

      const subject = `SpendSense AI — ${reportTypeLabel} (${dateRangeLabel})`;
      const opts: LayoutOptions = {
        preheader: `${reportTypeLabel} for ${dateRangeLabel}: Income ${formatMoney(
          totalIncome,
          currency
        )}, Expenses ${formatMoney(totalExpenses, currency)}, Net ${formatMoney(
          netBalance,
          currency
        )}.`,
        badgeText: reportTypeLabel,
        badgeTone: "violet",
        headline: `${reportTypeLabel} Ready`,
        greetingName: displayName,
        introText: `Here is your requested SpendSense AI financial statement for ${dateRangeLabel}, calculated directly from your saved ledger records.`,
        stats,
        breakdownRows: topCategories.length > 0 ? topCategories : undefined,
        bodyParagraphs: [
          `Applied Filters: ${filterSummary}.`,
          "For full transaction tables and printable charts, download the PDF, Excel (XLSX), or CSV file directly from your SpendSense Reports & Export Center.",
        ],
        ctaLabel: "Open Reports & Export Center",
        ctaUrl: appUrl ? `${appUrl.replace(/\/+$/, "")}/dashboard/reports` : null,
        footnote:
          "Generated exclusively from your authenticated SpendSense AI account records. Net Balance = Total Income - Total Expenses.",
      };

      return {
        eventType,
        category,
        subject,
        preheader: opts.preheader,
        html: buildResponsiveHtml(opts),
        text: buildPlainText(opts),
      };
    }

    case "test_email":
    default: {
      const occurredAt = sanitizeSingleLine(payload.occurredAt, 48, new Date().toUTCString());
      const subject = "SpendSense AI — Gmail notification delivery verified";
      const opts: LayoutOptions = {
        preheader: "Your Gmail OAuth integration with SpendSense AI is active and sending securely.",
        badgeText: "Test Delivery",
        badgeTone: "emerald",
        headline: "Gmail Delivery Connected",
        greetingName: displayName,
        introText:
          "This test email confirms that SpendSense AI can securely deliver personalized notifications to your inbox via the Gmail API.",
        stats: [
          { label: "Delivery Provider", value: "Gmail API (OAuth 2.0)", accent: "positive" },
          { label: "Granted Scope", value: "gmail.send (Least Privilege)", accent: "violet" },
          { label: "Verified At", value: occurredAt, accent: "neutral" },
        ],
        bodyParagraphs: [
          "SpendSense AI only requests permission to send notifications on your behalf—it never reads your inbox, deletes messages, or stores your Google password.",
        ],
        ctaLabel: "Manage Notification Preferences",
        ctaUrl: appUrl ? `${appUrl.replace(/\/+$/, "")}/dashboard/notifications` : null,
      };
      return {
        eventType: "test_email",
        category: "account",
        subject,
        preheader: opts.preheader,
        html: buildResponsiveHtml(opts),
        text: buildPlainText(opts),
      };
    }
  }
}
