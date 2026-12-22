import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import nodemailer from "nodemailer";

export type OtpPurpose =
  | "forgot_password"
  | "forgot_email"
  | "link_recovery_email"
  | "change_email"
  | "change_password";

export type EmailProviderName = "smtp" | "resend" | "sendgrid";

export type ThemeColorPref =
  | "indigo"
  | "cyan"
  | "cyberpunk"
  | "forest"
  | "teal"
  | "gold";

export type FontSizePref = "small" | "default" | "large";
export type LanguagePref = "en" | "hi" | "ta" | "es" | "fr";

export interface StoredUserPreferences {
  darkMode?: boolean;
  themeColor: ThemeColorPref;
  fontSize: FontSizePref;
  language: LanguagePref;
  notifications: {
    enabled: boolean;
    studyReminders: boolean;
    taskDueAlerts: boolean;
    dailyStudy: boolean;
    emailNotifications: boolean;
  };
  studyPreferences: {
    dailyStudyGoalMinutes: number;
    reminderTime: string;
    weeklyStudyTargetHours: number;
    defaultTaskFilter: "All" | "Pending" | "Completed";
    defaultTaskSort: "newest" | "dueDate" | "priority";
    showMotivationCard: boolean;
  };
}

export interface AccountSessionRecord {
  id: string;
  sessionKey: string;
  deviceLabel: string;
  browser: string;
  os: string;
  ipAddress: string;
  createdAt: string;
  lastActiveAt: string;
  revoked: boolean;
  revokedAtMs?: number;
}

export interface SupportTicketRecord {
  id: string;
  category: string;
  subject: string;
  message: string;
  createdAt: string;
}

export interface AccountSecurityRecord {
  id: string;
  firebaseUid?: string;
  email: string;
  fullName?: string;
  phone?: string;
  avatarUrl?: string;
  providerLabel?: string;
  emailVerified?: boolean;
  twoStepEnabled: boolean;
  recoveryEmail?: string;
  recoveryEmailVerified: boolean;
  passwordHash?: string; // scrypt salt:hash
  sessionVersion: number;
  revokedBeforeMs?: number;
  preferences: StoredUserPreferences;
  sessions: AccountSessionRecord[];
  supportTickets: SupportTicketRecord[];
  createdAt: string;
  updatedAt: string;
  passwordUpdatedAt?: string;
  emailUpdatedAt?: string;
  recoveryEmailUpdatedAt?: string;
}

interface OtpChallengeRecord {
  id: string;
  accountId: string;
  purpose: OtpPurpose;
  targetEmail: string;
  pendingEmail?: string;
  otpHash: string;
  attempts: number;
  maxAttempts: number;
  expiresAt: number;
  resendAvailableAt: number;
  createdAt: number;
  consumed: boolean;
}

interface ActionGrantRecord {
  id: string;
  accountId: string;
  purpose: "forgot_password" | "change_password";
  tokenHash: string;
  expiresAt: number;
  consumed: boolean;
  createdAt: number;
}

interface RateLimitBucket {
  timestamps: number[];
}

interface SecurityStore {
  accounts: AccountSecurityRecord[];
  challenges: OtpChallengeRecord[];
  grants: ActionGrantRecord[];
  emailRateLimits: Record<string, RateLimitBucket>;
  ipRateLimits: Record<string, RateLimitBucket>;
}

export interface VerifiedSession {
  source: "firebase" | "server";
  accountId: string;
  firebaseUid?: string;
  email: string;
  sessionVersion?: number;
  sessionId?: string;
}

export interface SessionRequestMeta {
  deviceId?: string;
  userAgent?: string;
  ipAddress?: string;
}

const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
const RESEND_COOLDOWN_MS = 45 * 1000; // 45 seconds
const ACTION_GRANT_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_OTP_ATTEMPTS = 5;
const MAX_EMAIL_SENDS_PER_HOUR = 6;
const MAX_IP_SENDS_PER_HOUR = 20;
const HOUR_MS = 60 * 60 * 1000;
const SESSION_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

// Ephemeral in-memory fallback secrets when env vars are absent (never hardcoded, never written to disk)
const EPHEMERAL_OTP_SECRET = crypto.randomBytes(32).toString("hex");
const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString("hex");

function getOtpSecret(): string {
  return process.env.OTP_SECRET?.trim() || EPHEMERAL_OTP_SECRET;
}

function getSessionSecret(): string {
  return process.env.SESSION_SECRET?.trim() || EPHEMERAL_SESSION_SECRET;
}

let cachedProjectId: string | null = null;
let cachedJwks: { keys: Record<string, JsonWebKey>; fetchedAt: number } | null = null;

async function getFirebaseProjectId(): Promise<string | null> {
  if (cachedProjectId) return cachedProjectId;
  if (process.env.FIREBASE_PROJECT_ID?.trim()) {
    cachedProjectId = process.env.FIREBASE_PROJECT_ID.trim();
    return cachedProjectId;
  }
  try {
    const configPath = path.resolve(process.cwd(), "firebase-applet-config.json");
    const raw = await fs.readFile(configPath, "utf-8");
    const parsed = JSON.parse(raw) as { projectId?: string };
    if (parsed.projectId && parsed.projectId !== "remixed-project-id") {
      cachedProjectId = parsed.projectId;
      return cachedProjectId;
    }
  } catch {
    // Ignore read error
  }
  return null;
}

async function fetchFirebaseJwks(): Promise<Record<string, JsonWebKey>> {
  const now = Date.now();
  if (cachedJwks && now - cachedJwks.fetchedAt < 3600_000) {
    return cachedJwks.keys;
  }
  const response = await fetch(
    "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"
  );
  if (!response.ok) {
    throw new Error("Could not fetch Firebase signing keys.");
  }
  const body = (await response.json()) as { keys?: Array<JsonWebKey & { kid?: string }> };
  const map: Record<string, JsonWebKey> = {};
  for (const key of body.keys ?? []) {
    if (key.kid) {
      map[key.kid] = key;
    }
  }
  cachedJwks = { keys: map, fetchedAt: now };
  return map;
}

function base64UrlDecode(input: string): Buffer {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const padding = normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + padding, "base64");
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function safeEqualHex(a: string, b: string): boolean {
  try {
    const bufA = Buffer.from(a, "hex");
    const bufB = Buffer.from(b, "hex");
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

export function normalizeEmail(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 160;
}

/**
 * Masks an email address safely for display, e.g. st***23@university.edu
 */
export function maskEmail(email?: string | null): string {
  if (!email) return "";
  const trimmed = email.trim();
  const atIndex = trimmed.indexOf("@");
  if (atIndex <= 0) return "";
  const local = trimmed.slice(0, atIndex);
  const domain = trimmed.slice(atIndex + 1);
  if (local.length === 1) {
    return `${local}***@${domain}`;
  }
  if (local.length === 2) {
    return `${local[0]}*@${domain}`;
  }
  if (local.length <= 4) {
    return `${local[0]}***${local.slice(-1)}@${domain}`;
  }
  const visibleStart = local.slice(0, 2);
  const visibleEnd = local.slice(-2);
  const stars = "*".repeat(Math.min(6, Math.max(3, local.length - 4)));
  return `${visibleStart}${stars}${visibleEnd}@${domain}`;
}

export function maskPhone(phone?: string | null): string {
  if (!phone) return "";
  const clean = phone.trim();
  if (clean.length <= 4) return clean;
  const last4 = clean.slice(-4);
  const prefix = clean.startsWith("+") ? `${clean.slice(0, 3)} ` : "";
  return `${prefix}••••••${last4}`;
}

export function defaultUserPreferences(): StoredUserPreferences {
  return {
    themeColor: "forest",
    fontSize: "default",
    language: "en",
    notifications: {
      enabled: true,
      studyReminders: true,
      taskDueAlerts: true,
      dailyStudy: true,
      emailNotifications: true,
    },
    studyPreferences: {
      dailyStudyGoalMinutes: 120,
      reminderTime: "18:00",
      weeklyStudyTargetHours: 15,
      defaultTaskFilter: "All",
      defaultTaskSort: "dueDate",
      showMotivationCard: true,
    },
  };
}

export function sanitizePreferences(
  raw: unknown,
  base: StoredUserPreferences = defaultUserPreferences()
): StoredUserPreferences {
  const input = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const validThemes = new Set<ThemeColorPref>([
    "indigo",
    "cyan",
    "cyberpunk",
    "forest",
    "teal",
    "gold",
  ]);
  const validFonts = new Set<FontSizePref>(["small", "default", "large"]);
  const validLangs = new Set<LanguagePref>(["en", "hi", "ta", "es", "fr"]);

  const rawNotif =
    input.notifications && typeof input.notifications === "object"
      ? (input.notifications as Record<string, unknown>)
      : {};
  const rawStudy =
    input.studyPreferences && typeof input.studyPreferences === "object"
      ? (input.studyPreferences as Record<string, unknown>)
      : {};

  const dailyGoal = Number(rawStudy.dailyStudyGoalMinutes);
  const weeklyTarget = Number(rawStudy.weeklyStudyTargetHours);
  const reminderTime =
    typeof rawStudy.reminderTime === "string" &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(rawStudy.reminderTime.trim())
      ? rawStudy.reminderTime.trim()
      : base.studyPreferences.reminderTime;

  const defaultFilter =
    rawStudy.defaultTaskFilter === "All" ||
    rawStudy.defaultTaskFilter === "Pending" ||
    rawStudy.defaultTaskFilter === "Completed"
      ? rawStudy.defaultTaskFilter
      : base.studyPreferences.defaultTaskFilter;

  const defaultSort =
    rawStudy.defaultTaskSort === "newest" ||
    rawStudy.defaultTaskSort === "dueDate" ||
    rawStudy.defaultTaskSort === "priority"
      ? rawStudy.defaultTaskSort
      : base.studyPreferences.defaultTaskSort;

  return {
    ...(typeof input.darkMode === "boolean"
      ? { darkMode: input.darkMode }
      : typeof base.darkMode === "boolean"
      ? { darkMode: base.darkMode }
      : {}),
    themeColor: validThemes.has(input.themeColor as ThemeColorPref)
      ? (input.themeColor as ThemeColorPref)
      : base.themeColor,
    fontSize: validFonts.has(input.fontSize as FontSizePref)
      ? (input.fontSize as FontSizePref)
      : base.fontSize,
    language: validLangs.has(input.language as LanguagePref)
      ? (input.language as LanguagePref)
      : base.language,
    notifications: {
      enabled:
        typeof rawNotif.enabled === "boolean"
          ? rawNotif.enabled
          : base.notifications.enabled,
      studyReminders:
        typeof rawNotif.studyReminders === "boolean"
          ? rawNotif.studyReminders
          : base.notifications.studyReminders,
      taskDueAlerts:
        typeof rawNotif.taskDueAlerts === "boolean"
          ? rawNotif.taskDueAlerts
          : base.notifications.taskDueAlerts,
      dailyStudy:
        typeof rawNotif.dailyStudy === "boolean"
          ? rawNotif.dailyStudy
          : base.notifications.dailyStudy,
      emailNotifications:
        typeof rawNotif.emailNotifications === "boolean"
          ? rawNotif.emailNotifications
          : base.notifications.emailNotifications,
    },
    studyPreferences: {
      dailyStudyGoalMinutes:
        Number.isFinite(dailyGoal) && dailyGoal >= 15 && dailyGoal <= 600
          ? Math.round(dailyGoal)
          : base.studyPreferences.dailyStudyGoalMinutes,
      reminderTime,
      weeklyStudyTargetHours:
        Number.isFinite(weeklyTarget) && weeklyTarget >= 1 && weeklyTarget <= 100
          ? Math.round(weeklyTarget)
          : base.studyPreferences.weeklyStudyTargetHours,
      defaultTaskFilter: defaultFilter,
      defaultTaskSort: defaultSort,
      showMotivationCard:
        typeof rawStudy.showMotivationCard === "boolean"
          ? rawStudy.showMotivationCard
          : base.studyPreferences.showMotivationCard,
    },
  };
}

function parseUserAgentInfo(ua?: string): {
  browser: string;
  os: string;
  deviceLabel: string;
} {
  const raw = (ua || "").trim();
  let browser = "Web Browser";
  if (/Edg\//i.test(raw)) browser = "Microsoft Edge";
  else if (/Firefox\//i.test(raw)) browser = "Mozilla Firefox";
  else if (/OPR\//i.test(raw) || /Opera/i.test(raw)) browser = "Opera";
  else if (/Chrome\//i.test(raw) && !/Chromium/i.test(raw)) browser = "Google Chrome";
  else if (/Safari\//i.test(raw) && !/Chrome/i.test(raw)) browser = "Apple Safari";

  let os = "Desktop";
  if (/iPhone/i.test(raw)) os = "iPhone (iOS)";
  else if (/iPad/i.test(raw)) os = "iPad (iPadOS)";
  else if (/Android/i.test(raw)) os = "Android";
  else if (/Windows/i.test(raw)) os = "Windows";
  else if (/Mac OS X|Macintosh/i.test(raw)) os = "macOS";
  else if (/Linux/i.test(raw)) os = "Linux";

  return {
    browser,
    os,
    deviceLabel: `${browser} on ${os}`,
  };
}

function computeSessionKey(accountId: string, meta?: SessionRequestMeta): string {
  const seed = meta?.deviceId?.trim()
    ? `dev:${meta.deviceId.trim().slice(0, 80)}`
    : `ua:${(meta?.userAgent || "unknown").slice(0, 140)}|ip:${(meta?.ipAddress || "unknown").slice(0, 48)}`;
  return crypto
    .createHmac("sha256", getSessionSecret())
    .update(`${accountId}:${seed}`)
    .digest("hex")
    .slice(0, 24);
}

export function hashOtp(challengeId: string, otp: string): string {
  return crypto
    .createHmac("sha256", getOtpSecret())
    .update(`${challengeId}:${otp}`)
    .digest("hex");
}

export function hashToken(rawToken: string): string {
  return crypto
    .createHmac("sha256", getOtpSecret())
    .update(`grant:${rawToken}`)
    .digest("hex");
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return `${salt}:${derived.toString("hex")}`;
}

export async function verifyPassword(password: string, storedHash?: string): Promise<boolean> {
  if (!storedHash || !storedHash.includes(":")) return false;
  const [salt, keyHex] = storedHash.split(":");
  if (!salt || !keyHex) return false;
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return safeEqualHex(derived.toString("hex"), keyHex);
}

export function generateSixDigitOtp(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function createServerSessionToken(account: AccountSecurityRecord): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "SF-JWT" }));
  const payload = base64UrlEncode(
    JSON.stringify({
      sub: account.id,
      email: account.email,
      uid: account.firebaseUid,
      sv: account.sessionVersion,
      iat: nowSec,
      exp: nowSec + SESSION_TOKEN_TTL_SECONDS,
    })
  );
  const signature = base64UrlEncode(
    crypto.createHmac("sha256", getSessionSecret()).update(`${header}.${payload}`).digest()
  );
  return `${header}.${payload}.${signature}`;
}

function verifyServerSessionToken(token: string): {
  sub: string;
  email: string;
  uid?: string;
  sv: number;
} | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [header, payload, signature] = parts;
  const expectedSig = base64UrlEncode(
    crypto.createHmac("sha256", getSessionSecret()).update(`${header}.${payload}`).digest()
  );
  try {
    const a = Buffer.from(signature);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }
  try {
    const parsedHeader = JSON.parse(base64UrlDecode(header).toString("utf-8")) as {
      alg?: string;
      typ?: string;
    };
    if (parsedHeader.alg !== "HS256" || parsedHeader.typ !== "SF-JWT") return null;
    const parsedPayload = JSON.parse(base64UrlDecode(payload).toString("utf-8")) as {
      sub?: string;
      email?: string;
      uid?: string;
      sv?: number;
      exp?: number;
    };
    const nowSec = Math.floor(Date.now() / 1000);
    if (
      !parsedPayload.sub ||
      !parsedPayload.email ||
      typeof parsedPayload.sv !== "number" ||
      typeof parsedPayload.exp !== "number" ||
      parsedPayload.exp < nowSec
    ) {
      return null;
    }
    return {
      sub: parsedPayload.sub,
      email: parsedPayload.email,
      uid: parsedPayload.uid,
      sv: parsedPayload.sv,
    };
  } catch {
    return null;
  }
}

async function verifyFirebaseIdToken(token: string): Promise<{
  uid: string;
  email: string;
  name?: string;
  picture?: string;
  emailVerified?: boolean;
  provider?: string;
  iat: number;
} | null> {
  const projectId = await getFirebaseProjectId();
  if (!projectId) return null;

  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;

  try {
    const header = JSON.parse(base64UrlDecode(headerB64).toString("utf-8")) as {
      alg?: string;
      kid?: string;
    };
    if (header.alg !== "RS256" || !header.kid) return null;

    const jwks = await fetchFirebaseJwks();
    const jwk = jwks[header.kid];
    if (!jwk) return null;

    const publicKey = crypto.createPublicKey({ key: jwk as crypto.JsonWebKey, format: "jwk" });
    const isValidSig = crypto.verify(
      "RSA-SHA256",
      Buffer.from(`${headerB64}.${payloadB64}`),
      publicKey,
      base64UrlDecode(sigB64)
    );
    if (!isValidSig) return null;

    const payload = JSON.parse(base64UrlDecode(payloadB64).toString("utf-8")) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
      firebase?: { sign_in_provider?: string };
    };
    const nowSec = Math.floor(Date.now() / 1000);
    if (
      payload.aud !== projectId ||
      payload.iss !== `https://securetoken.google.com/${projectId}` ||
      !payload.sub ||
      typeof payload.exp !== "number" ||
      payload.exp < nowSec ||
      typeof payload.iat !== "number" ||
      payload.iat > nowSec + 300
    ) {
      return null;
    }

    return {
      uid: payload.sub,
      email: normalizeEmail(payload.email || ""),
      name: payload.name,
      picture: payload.picture,
      emailVerified: Boolean(payload.email_verified),
      provider: payload.firebase?.sign_in_provider,
      iat: payload.iat,
    };
  } catch {
    return null;
  }
}

export function getEmailServiceConfig(): {
  configured: boolean;
  provider: EmailProviderName | null;
} {
  const preferred = process.env.EMAIL_PROVIDER?.trim().toLowerCase();

  const smtpUser = (process.env.SMTP_USER || process.env.EMAIL_USER)?.trim();
  const smtpPass = (process.env.SMTP_PASS || process.env.EMAIL_PASS)?.trim();
  const smtpHost =
    process.env.SMTP_HOST?.trim() ||
    (smtpUser && /@g(oogle)?mail\.com$/i.test(smtpUser) ? "smtp.gmail.com" : "");
  const hasSmtp = Boolean(smtpHost && smtpUser && smtpPass);

  const hasResend = Boolean(process.env.RESEND_API_KEY?.trim());
  const hasSendGrid = Boolean(
    process.env.SENDGRID_API_KEY?.trim() &&
      (process.env.EMAIL_FROM?.trim() || smtpUser)
  );

  if (preferred === "smtp" && hasSmtp) return { configured: true, provider: "smtp" };
  if (preferred === "resend" && hasResend) return { configured: true, provider: "resend" };
  if (preferred === "sendgrid" && hasSendGrid) return { configured: true, provider: "sendgrid" };

  if (hasSmtp) return { configured: true, provider: "smtp" };
  if (hasResend) return { configured: true, provider: "resend" };
  if (hasSendGrid) return { configured: true, provider: "sendgrid" };

  return { configured: false, provider: null };
}

function buildEmailOtpContent(otp: string, purpose: OtpPurpose): {
  subject: string;
  text: string;
  html: string;
} {
  const actionLabel: Record<OtpPurpose, string> = {
    forgot_password: "reset your Study Flow password",
    forgot_email: "recover your registered Study Flow account email",
    link_recovery_email: "verify your Study Flow recovery email address",
    change_email: "confirm updating your Study Flow account email",
    change_password: "confirm changing your Study Flow password",
  };

  const subjectMap: Record<OtpPurpose, string> = {
    forgot_password: "Study Flow Password Reset Verification Code",
    forgot_email: "Study Flow Account Email Recovery Code",
    link_recovery_email: "Verify Your Study Flow Recovery Email",
    change_email: "Study Flow Email Change Verification Code",
    change_password: "Study Flow Password Change Verification Code",
  };

  const subject = subjectMap[purpose];
  const action = actionLabel[purpose];

  const text = [
    "Study Flow Verification",
    "",
    `Your 6-digit verification code to ${action} is: ${otp}`,
    "",
    "This code expires in 5 minutes.",
    "If you did not request this code, you can safely ignore this email and do not share it with anyone.",
  ].join("\n");

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background:#f8f9fc; padding:32px 16px; color:#252a34;">
      <div style="max-width:480px; margin:0 auto; background:#ffffff; border:1px solid #dceeff; border-radius:18px; padding:28px;">
        <div style="font-size:13px; font-weight:700; color:#0369a1; letter-spacing:0.04em; text-transform:uppercase;">Study Flow</div>
        <h2 style="margin:8px 0 12px; font-size:20px; font-weight:700; color:#252a34;">Email Verification Code</h2>
        <p style="margin:0 0 20px; font-size:14px; line-height:1.55; color:#475569;">
          Use the 6-digit verification code below to ${action}:
        </p>
        <div style="background:#f8fafc; border:1px solid #dceeff; border-radius:14px; padding:18px; text-align:center; margin-bottom:20px;">
          <span style="font-family:ui-monospace, SFMono-Regular, Menlo, monospace; font-size:30px; font-weight:800; letter-spacing:0.28em; color:#1c222b;">${otp}</span>
        </div>
        <p style="margin:0 0 8px; font-size:13px; color:#475569;">
          This code will expire in <strong>5 minutes</strong>.
        </p>
        <p style="margin:0; font-size:12px; color:#64748b;">
          For your security, never share this code with anyone. If you did not request it, you can ignore this message.
        </p>
      </div>
    </div>
  `.trim();

  return { subject, text, html };
}

export async function sendEmailOtp(
  recipientEmail: string,
  otp: string,
  purpose: OtpPurpose
): Promise<void> {
  const { configured, provider } = getEmailServiceConfig();
  if (!configured || !provider) {
    const err = new Error(
      "Email verification is temporarily unavailable. Please try again later."
    ) as Error & { statusCode?: number };
    err.statusCode = 503;
    throw err;
  }

  const { subject, text, html } = buildEmailOtpContent(otp, purpose);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 14000);

  try {
    if (provider === "smtp") {
      const user = (process.env.SMTP_USER || process.env.EMAIL_USER)!.trim();
      const pass = (process.env.SMTP_PASS || process.env.EMAIL_PASS)!.trim();
      const host =
        process.env.SMTP_HOST?.trim() ||
        (/@g(oogle)?mail\.com$/i.test(user) ? "smtp.gmail.com" : "");
      const port = Number(process.env.SMTP_PORT || 587);
      const secure =
        process.env.SMTP_SECURE?.trim().toLowerCase() === "true" || port === 465;
      const from = (process.env.EMAIL_FROM || process.env.SMTP_FROM || user).trim();

      const transporter = nodemailer.createTransport({
        host,
        port,
        secure,
        auth: { user, pass },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 12000,
      });

      await transporter.sendMail({
        from,
        to: recipientEmail,
        subject,
        text,
        html,
      });
      return;
    }

    if (provider === "resend") {
      const apiKey = process.env.RESEND_API_KEY!.trim();
      const from = (
        process.env.EMAIL_FROM || "Study Flow <onboarding@resend.dev>"
      ).trim();
      const resp = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from,
          to: [recipientEmail],
          subject,
          text,
          html,
        }),
        signal: controller.signal,
      });
      if (!resp.ok) {
        const bodyText = await resp.text().catch(() => "");
        console.error("Resend email delivery error:", resp.status, bodyText.slice(0, 200));
        const err = new Error(
          "We could not send the verification email right now. Please try again shortly."
        ) as Error & { statusCode?: number };
        err.statusCode = 502;
        throw err;
      }
      return;
    }

    // SendGrid
    const sgKey = process.env.SENDGRID_API_KEY!.trim();
    const fromEmail = (
      process.env.EMAIL_FROM ||
      process.env.SMTP_USER ||
      process.env.EMAIL_USER ||
      ""
    ).trim();
    const resp = await fetch("https://api.sendgrid.com/v3/mail/send", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${sgKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        personalizations: [{ to: [{ email: recipientEmail }] }],
        from: { email: fromEmail, name: "Study Flow" },
        subject,
        content: [
          { type: "text/plain", value: text },
          { type: "text/html", value: html },
        ],
      }),
      signal: controller.signal,
    });
    if (!resp.ok) {
      const bodyText = await resp.text().catch(() => "");
      console.error("SendGrid email delivery error:", resp.status, bodyText.slice(0, 200));
      const err = new Error(
        "We could not send the verification email right now. Please try again shortly."
      ) as Error & { statusCode?: number };
      err.statusCode = 502;
      throw err;
    }
  } catch (error: unknown) {
    if (error instanceof Error && error.name === "AbortError") {
      const err = new Error("Email delivery timed out. Please try again.") as Error & {
        statusCode?: number;
      };
      err.statusCode = 504;
      throw err;
    }
    const statusErr = error as Error & { statusCode?: number };
    if (typeof statusErr.statusCode === "number") {
      throw statusErr;
    }
    console.error("SMTP email delivery error:", error instanceof Error ? error.message : error);
    const err = new Error(
      "We could not send the verification email right now. Please try again shortly."
    ) as Error & { statusCode?: number };
    err.statusCode = 502;
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

export class OtpSecurityStore {
  private filePath: string;
  private writeChain: Promise<void> = Promise.resolve();

  constructor(dataDir: string) {
    this.filePath = path.join(dataDir, "account_security.json");
  }

  private async readStore(): Promise<SecurityStore> {
    try {
      const raw = await fs.readFile(this.filePath, "utf-8");
      const parsed = JSON.parse(raw) as Partial<SecurityStore> & {
        accounts?: Array<Partial<AccountSecurityRecord>>;
      };
      const accounts: AccountSecurityRecord[] = Array.isArray(parsed.accounts)
        ? parsed.accounts.map((a) => ({
            id: String(a.id || `acct-${crypto.randomUUID()}`),
            firebaseUid: typeof a.firebaseUid === "string" ? a.firebaseUid : undefined,
            email: normalizeEmail(a.email || ""),
            fullName: typeof a.fullName === "string" ? a.fullName.trim().slice(0, 100) : undefined,
            phone: typeof a.phone === "string" ? a.phone.trim().slice(0, 24) : undefined,
            avatarUrl: typeof a.avatarUrl === "string" ? a.avatarUrl : undefined,
            providerLabel:
              typeof a.providerLabel === "string" ? a.providerLabel.slice(0, 60) : undefined,
            emailVerified:
              typeof a.emailVerified === "boolean" ? a.emailVerified : undefined,
            twoStepEnabled: Boolean(a.twoStepEnabled),
            recoveryEmail:
              typeof a.recoveryEmail === "string" && a.recoveryEmail.trim()
                ? normalizeEmail(a.recoveryEmail)
                : undefined,
            recoveryEmailVerified: Boolean(a.recoveryEmailVerified),
            passwordHash: typeof a.passwordHash === "string" ? a.passwordHash : undefined,
            sessionVersion: typeof a.sessionVersion === "number" ? a.sessionVersion : 1,
            revokedBeforeMs:
              typeof a.revokedBeforeMs === "number" ? a.revokedBeforeMs : undefined,
            preferences: sanitizePreferences(a.preferences, defaultUserPreferences()),
            sessions: Array.isArray(a.sessions)
              ? a.sessions.filter(
                  (s): s is AccountSessionRecord =>
                    Boolean(s) && typeof s === "object" && typeof s.id === "string"
                )
              : [],
            supportTickets: Array.isArray(a.supportTickets)
              ? a.supportTickets.filter(
                  (t): t is SupportTicketRecord =>
                    Boolean(t) && typeof t === "object" && typeof t.id === "string"
                )
              : [],
            createdAt: typeof a.createdAt === "string" ? a.createdAt : new Date().toISOString(),
            updatedAt: typeof a.updatedAt === "string" ? a.updatedAt : new Date().toISOString(),
            passwordUpdatedAt:
              typeof a.passwordUpdatedAt === "string" ? a.passwordUpdatedAt : undefined,
            emailUpdatedAt: typeof a.emailUpdatedAt === "string" ? a.emailUpdatedAt : undefined,
            recoveryEmailUpdatedAt:
              typeof a.recoveryEmailUpdatedAt === "string"
                ? a.recoveryEmailUpdatedAt
                : undefined,
          }))
        : [];
      return {
        accounts,
        challenges: Array.isArray(parsed.challenges) ? parsed.challenges : [],
        grants: Array.isArray(parsed.grants) ? parsed.grants : [],
        emailRateLimits:
          parsed.emailRateLimits && typeof parsed.emailRateLimits === "object"
            ? parsed.emailRateLimits
            : {},
        ipRateLimits:
          parsed.ipRateLimits && typeof parsed.ipRateLimits === "object"
            ? parsed.ipRateLimits
            : {},
      };
    } catch {
      return {
        accounts: [],
        challenges: [],
        grants: [],
        emailRateLimits: {},
        ipRateLimits: {},
      };
    }
  }

  private async saveStore(store: SecurityStore): Promise<void> {
    const dir = path.dirname(this.filePath);
    await fs.mkdir(dir, { recursive: true });
    // Prune expired challenges and grants to keep storage compact
    const now = Date.now();
    store.challenges = store.challenges.filter((c) => !c.consumed && c.expiresAt > now - 60_000);
    store.grants = store.grants.filter((g) => !g.consumed && g.expiresAt > now - 60_000);
    await fs.writeFile(this.filePath, JSON.stringify(store, null, 2), {
      encoding: "utf-8",
      mode: 0o600,
    });
  }

  private withLock<T>(fn: (store: SecurityStore) => Promise<T>): Promise<T> {
    const run = this.writeChain.then(async () => {
      const store = await this.readStore();
      const result = await fn(store);
      await this.saveStore(store);
      return result;
    });
    this.writeChain = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }

  private touchAccountSession(
    account: AccountSecurityRecord,
    meta?: SessionRequestMeta,
    tokenIssuedAtMs?: number
  ): string | undefined {
    if (!meta) return undefined;
    const sessionKey = computeSessionKey(account.id, meta);
    const nowIso = new Date().toISOString();
    const uaInfo = parseUserAgentInfo(meta.userAgent);
    const cleanIp = (meta.ipAddress || "Private session").slice(0, 64);

    const existing = account.sessions.find((s) => s.sessionKey === sessionKey);
    if (existing) {
      if (existing.revoked) {
        // If user just signed in with a freshly issued token after revocation, reinstate session cleanly
        if (
          tokenIssuedAtMs &&
          existing.revokedAtMs &&
          tokenIssuedAtMs > existing.revokedAtMs
        ) {
          existing.revoked = false;
          existing.revokedAtMs = undefined;
          existing.createdAt = nowIso;
          existing.lastActiveAt = nowIso;
          existing.deviceLabel = uaInfo.deviceLabel;
          existing.browser = uaInfo.browser;
          existing.os = uaInfo.os;
          existing.ipAddress = cleanIp;
          return existing.id;
        }
        return undefined;
      }
      existing.lastActiveAt = nowIso;
      existing.deviceLabel = uaInfo.deviceLabel;
      existing.browser = uaInfo.browser;
      existing.os = uaInfo.os;
      existing.ipAddress = cleanIp;
      return existing.id;
    }

    const created: AccountSessionRecord = {
      id: `sess-${crypto.randomUUID().slice(0, 12)}`,
      sessionKey,
      deviceLabel: uaInfo.deviceLabel,
      browser: uaInfo.browser,
      os: uaInfo.os,
      ipAddress: cleanIp,
      createdAt: nowIso,
      lastActiveAt: nowIso,
      revoked: false,
    };
    account.sessions = [created, ...account.sessions.filter((s) => !s.revoked)].slice(0, 15);
    return created.id;
  }

  async resolveSession(
    authHeader?: string,
    meta?: SessionRequestMeta
  ): Promise<VerifiedSession | null> {
    if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
    const token = authHeader.slice(7).trim();
    if (!token) return null;

    // 1. Try Study Flow server-signed HS256 token
    const serverClaims = verifyServerSessionToken(token);
    if (serverClaims) {
      return this.withLock(async (store) => {
        const account = store.accounts.find((a) => a.id === serverClaims.sub);
        if (!account) return null;
        if (account.sessionVersion !== serverClaims.sv) return null;
        if (meta?.deviceId) {
          const key = computeSessionKey(account.id, meta);
          const matched = account.sessions.find((s) => s.sessionKey === key);
          if (matched?.revoked) return null;
        }
        const sessionId = this.touchAccountSession(account, meta);
        return {
          source: "server",
          accountId: account.id,
          firebaseUid: account.firebaseUid,
          email: account.email,
          sessionVersion: account.sessionVersion,
          sessionId,
        };
      });
    }

    // 2. Try Firebase ID token (RS256 verified against Google's public JWKS; no IAM required)
    const fbClaims = await verifyFirebaseIdToken(token);
    if (!fbClaims) return null;

    return this.withLock(async (store) => {
      let account = store.accounts.find(
        (a) =>
          (fbClaims.uid && a.firebaseUid === fbClaims.uid) ||
          (fbClaims.email && a.email === fbClaims.email)
      );
      const nowIso = new Date().toISOString();
      const tokenIatMs = fbClaims.iat * 1000;

      if (!account) {
        account = {
          id: `acct-${crypto.randomUUID()}`,
          firebaseUid: fbClaims.uid,
          email: fbClaims.email,
          fullName: fbClaims.name?.trim().slice(0, 100),
          avatarUrl: fbClaims.picture?.trim().slice(0, 500),
          providerLabel: fbClaims.provider || "google",
          emailVerified: fbClaims.emailVerified,
          twoStepEnabled: false,
          recoveryEmailVerified: false,
          sessionVersion: 1,
          preferences: defaultUserPreferences(),
          sessions: [],
          supportTickets: [],
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        store.accounts.push(account);
      } else {
        if (account.revokedBeforeMs && tokenIatMs + 1000 < account.revokedBeforeMs) {
          return null;
        }
        if (meta?.deviceId) {
          const key = computeSessionKey(account.id, meta);
          const matched = account.sessions.find((s) => s.sessionKey === key);
          if (
            matched?.revoked &&
            matched.revokedAtMs &&
            tokenIatMs + 1000 < matched.revokedAtMs
          ) {
            return null;
          }
        }
        if (!account.firebaseUid) {
          account.firebaseUid = fbClaims.uid;
        }
        if (!account.fullName && fbClaims.name) {
          account.fullName = fbClaims.name.trim().slice(0, 100);
        }
        if (!account.avatarUrl && fbClaims.picture) {
          account.avatarUrl = fbClaims.picture.trim().slice(0, 500);
        }
        if (fbClaims.provider) {
          account.providerLabel = fbClaims.provider;
        }
        if (typeof fbClaims.emailVerified === "boolean") {
          account.emailVerified = fbClaims.emailVerified;
        }
      }

      const sessionId = this.touchAccountSession(account, meta, tokenIatMs);
      return {
        source: "firebase",
        accountId: account.id,
        firebaseUid: fbClaims.uid,
        email: account.email,
        sessionVersion: account.sessionVersion,
        sessionId,
      };
    });
  }

  async syncAccount(
    session: VerifiedSession,
    options?: {
      email?: string | null;
      fullName?: string | null;
      recoveryEmail?: string | null;
      password?: string | null;
    }
  ): Promise<AccountSecurityRecord> {
    return this.withLock(async (store) => {
      const account = store.accounts.find((a) => a.id === session.accountId);
      if (!account) {
        throw new Error("Account not found.");
      }
      const nowIso = new Date().toISOString();
      if (options?.email && isValidEmail(options.email) && !account.email) {
        account.email = normalizeEmail(options.email);
      }
      if (options?.fullName && options.fullName.trim() && !account.fullName) {
        account.fullName = options.fullName.trim().slice(0, 100);
      }
      if (options?.recoveryEmail) {
        const cleanRecovery = normalizeEmail(options.recoveryEmail);
        if (!isValidEmail(cleanRecovery)) {
          const err = new Error("Please enter a valid recovery email address.") as Error & {
            statusCode?: number;
          };
          err.statusCode = 400;
          throw err;
        }
        if (cleanRecovery === account.email) {
          const err = new Error(
            "Recovery email must be different from your primary account email."
          ) as Error & { statusCode?: number };
          err.statusCode = 400;
          throw err;
        }
        if (!account.recoveryEmail) {
          account.recoveryEmail = cleanRecovery;
          account.recoveryEmailVerified = false;
          account.recoveryEmailUpdatedAt = nowIso;
        }
      }
      if (options?.password && options.password.length >= 6 && !account.passwordHash) {
        account.passwordHash = await hashPassword(options.password);
        account.passwordUpdatedAt = nowIso;
      }
      account.updatedAt = nowIso;
      return account;
    });
  }

  async getAccountById(accountId: string): Promise<AccountSecurityRecord | null> {
    const store = await this.readStore();
    return store.accounts.find((a) => a.id === accountId) ?? null;
  }

  async updateProfileDetails(
    accountId: string,
    updates: {
      fullName?: unknown;
      phone?: unknown;
      avatarUrl?: unknown;
    }
  ): Promise<AccountSecurityRecord> {
    return this.withLock(async (store) => {
      const account = store.accounts.find((a) => a.id === accountId);
      if (!account) {
        const err = new Error("Account not found.") as Error & { statusCode?: number };
        err.statusCode = 404;
        throw err;
      }

      const nowIso = new Date().toISOString();

      if (updates.fullName !== undefined) {
        const cleanName = typeof updates.fullName === "string" ? updates.fullName.trim() : "";
        if (cleanName.length < 2 || cleanName.length > 100) {
          const err = new Error(
            "Full name must be between 2 and 100 characters."
          ) as Error & { statusCode?: number };
          err.statusCode = 400;
          throw err;
        }
        account.fullName = cleanName;
      }

      if (updates.phone !== undefined) {
        const rawPhone = typeof updates.phone === "string" ? updates.phone.trim() : "";
        if (!rawPhone) {
          account.phone = undefined;
        } else {
          const compact = rawPhone.replace(/[\s()-]/g, "");
          if (!/^\+?[0-9]{7,15}$/.test(compact)) {
            const err = new Error(
              "Please enter a valid phone number (7 to 15 digits, optional + country code)."
            ) as Error & { statusCode?: number };
            err.statusCode = 400;
            throw err;
          }
          account.phone = compact;
        }
      }

      if (updates.avatarUrl !== undefined) {
        const rawAvatar = typeof updates.avatarUrl === "string" ? updates.avatarUrl.trim() : "";
        if (!rawAvatar) {
          account.avatarUrl = undefined;
        } else {
          const isHttpsUrl =
            /^https:\/\/[^\s]+$/i.test(rawAvatar) && rawAvatar.length <= 500;
          const isSafeDataImage =
            /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(rawAvatar) &&
            rawAvatar.length <= 180_000;
          if (!isHttpsUrl && !isSafeDataImage) {
            const err = new Error(
              "Profile picture must be a valid HTTPS image URL or a PNG/JPEG/WebP upload under 150 KB."
            ) as Error & { statusCode?: number };
            err.statusCode = 400;
            throw err;
          }
          account.avatarUrl = rawAvatar;
        }
      }

      account.updatedAt = nowIso;
      return account;
    });
  }

  async updatePreferences(
    accountId: string,
    rawPreferences: unknown
  ): Promise<StoredUserPreferences> {
    return this.withLock(async (store) => {
      const account = store.accounts.find((a) => a.id === accountId);
      if (!account) {
        const err = new Error("Account not found.") as Error & { statusCode?: number };
        err.statusCode = 404;
        throw err;
      }
      account.preferences = sanitizePreferences(rawPreferences, account.preferences);
      account.updatedAt = new Date().toISOString();
      return account.preferences;
    });
  }

  async setTwoStepEnabled(accountId: string, enabled: boolean): Promise<AccountSecurityRecord> {
    return this.withLock(async (store) => {
      const account = store.accounts.find((a) => a.id === accountId);
      if (!account) {
        const err = new Error("Account not found.") as Error & { statusCode?: number };
        err.statusCode = 404;
        throw err;
      }
      account.twoStepEnabled = Boolean(enabled);
      account.updatedAt = new Date().toISOString();
      return account;
    });
  }

  async revokeSession(accountId: string, sessionId: string): Promise<AccountSessionRecord[]> {
    return this.withLock(async (store) => {
      const account = store.accounts.find((a) => a.id === accountId);
      if (!account) {
        const err = new Error("Account not found.") as Error & { statusCode?: number };
        err.statusCode = 404;
        throw err;
      }
      const target = account.sessions.find((s) => s.id === sessionId);
      if (!target) {
        const err = new Error("Login session not found.") as Error & { statusCode?: number };
        err.statusCode = 404;
        throw err;
      }
      target.revoked = true;
      target.revokedAtMs = Date.now();
      account.updatedAt = new Date().toISOString();
      return account.sessions.filter((s) => !s.revoked);
    });
  }

  async logoutAllDevices(accountId: string): Promise<{ sessionVersion: number }> {
    return this.withLock(async (store) => {
      const account = store.accounts.find((a) => a.id === accountId);
      if (!account) {
        const err = new Error("Account not found.") as Error & { statusCode?: number };
        err.statusCode = 404;
        throw err;
      }
      const now = Date.now();
      account.sessionVersion += 1;
      account.revokedBeforeMs = now;
      for (const s of account.sessions) {
        s.revoked = true;
        s.revokedAtMs = now;
      }
      account.updatedAt = new Date().toISOString();
      return { sessionVersion: account.sessionVersion };
    });
  }

  async submitSupportTicket(
    accountId: string,
    payload: { category?: unknown; subject?: unknown; message?: unknown }
  ): Promise<SupportTicketRecord> {
    const category =
      typeof payload.category === "string" && payload.category.trim()
        ? payload.category.trim().slice(0, 40)
        : "General";
    const subject = typeof payload.subject === "string" ? payload.subject.trim() : "";
    const message = typeof payload.message === "string" ? payload.message.trim() : "";

    if (subject.length < 3 || subject.length > 120) {
      const err = new Error("Subject must be between 3 and 120 characters.") as Error & {
        statusCode?: number;
      };
      err.statusCode = 400;
      throw err;
    }
    if (message.length < 10 || message.length > 2000) {
      const err = new Error(
        "Please describe your question or issue in at least 10 characters."
      ) as Error & { statusCode?: number };
      err.statusCode = 400;
      throw err;
    }

    return this.withLock(async (store) => {
      const account = store.accounts.find((a) => a.id === accountId);
      if (!account) {
        const err = new Error("Account not found.") as Error & { statusCode?: number };
        err.statusCode = 404;
        throw err;
      }
      const ticket: SupportTicketRecord = {
        id: `SF-${Date.now().toString(36).toUpperCase()}`,
        category,
        subject,
        message,
        createdAt: new Date().toISOString(),
      };
      account.supportTickets = [ticket, ...account.supportTickets].slice(0, 20);
      account.updatedAt = new Date().toISOString();
      return ticket;
    });
  }

  async authenticateWithPassword(
    email: string,
    password: string,
    meta?: SessionRequestMeta
  ): Promise<{ account: AccountSecurityRecord; token: string } | null> {
    const normalized = normalizeEmail(email);
    const store = await this.readStore();
    const account = store.accounts.find((a) => a.email === normalized);
    if (!account || !account.passwordHash) return null;
    const valid = await verifyPassword(password, account.passwordHash);
    if (!valid) return null;

    const updatedAccount = await this.withLock(async (locked) => {
      const record = locked.accounts.find((a) => a.id === account.id);
      if (!record) return account;
      this.touchAccountSession(record, meta, Date.now());
      return record;
    });

    return {
      account: updatedAccount,
      token: createServerSessionToken(updatedAccount),
    };
  }

  private assertRateLimits(
    store: SecurityStore,
    targetEmail: string,
    purpose: OtpPurpose,
    ipKey: string
  ): void {
    const now = Date.now();

    // Active cooldown check for same email & purpose
    const recentChallenge = store.challenges
      .filter((c) => c.targetEmail === targetEmail && c.purpose === purpose && !c.consumed)
      .sort((a, b) => b.createdAt - a.createdAt)[0];
    if (recentChallenge && recentChallenge.resendAvailableAt > now) {
      const waitSec = Math.ceil((recentChallenge.resendAvailableAt - now) / 1000);
      const err = new Error(
        `Please wait ${waitSec} seconds before requesting another verification code.`
      ) as Error & { statusCode?: number; retryAfterSeconds?: number };
      err.statusCode = 429;
      err.retryAfterSeconds = waitSec;
      throw err;
    }

    // Hourly email rate limit
    const emailBucket = store.emailRateLimits[targetEmail]?.timestamps ?? [];
    const recentEmail = emailBucket.filter((t) => now - t < HOUR_MS);
    if (recentEmail.length >= MAX_EMAIL_SENDS_PER_HOUR) {
      const err = new Error(
        "Too many verification codes requested for this email address. Please try again later."
      ) as Error & { statusCode?: number };
      err.statusCode = 429;
      throw err;
    }

    // Hourly IP rate limit
    const ipBucket = store.ipRateLimits[ipKey]?.timestamps ?? [];
    const recentIp = ipBucket.filter((t) => now - t < HOUR_MS);
    if (recentIp.length >= MAX_IP_SENDS_PER_HOUR) {
      const err = new Error(
        "Too many verification requests from this network. Please try again later."
      ) as Error & { statusCode?: number };
      err.statusCode = 429;
      throw err;
    }

    store.emailRateLimits[targetEmail] = { timestamps: [...recentEmail, now] };
    store.ipRateLimits[ipKey] = { timestamps: [...recentIp, now] };
  }

  async createChallengeAndSend(params: {
    accountId?: string;
    email?: string;
    recoveryEmail?: string;
    pendingEmail?: string;
    deliveryChannel?: "primary" | "recovery";
    purpose: OtpPurpose;
    ipKey: string;
  }): Promise<{
    challengeId: string;
    maskedEmail: string;
    expiresAt: number;
    resendAvailableAt: number;
  }> {
    // Check Email delivery availability BEFORE mutating rate limits or creating challenges
    const emailConfig = getEmailServiceConfig();
    if (!emailConfig.configured) {
      const err = new Error(
        "Email verification is temporarily unavailable. Please try again later."
      ) as Error & { statusCode?: number };
      err.statusCode = 503;
      throw err;
    }

    const otp = generateSixDigitOtp();
    const prepared = await this.withLock(async (store) => {
      let account: AccountSecurityRecord | undefined;
      let targetEmail: string | undefined;

      if (params.purpose === "forgot_password") {
        const cleanEmail = normalizeEmail(params.email);
        if (!isValidEmail(cleanEmail)) {
          const err = new Error("Please enter a valid registered email address.") as Error & {
            statusCode?: number;
          };
          err.statusCode = 400;
          throw err;
        }
        account = store.accounts.find((a) => a.email === cleanEmail);
        if (!account) {
          const err = new Error(
            "No Study Flow account is registered with this email address."
          ) as Error & { statusCode?: number };
          err.statusCode = 404;
          throw err;
        }
        targetEmail = account.email;
      } else if (params.purpose === "forgot_email") {
        const cleanRecovery = normalizeEmail(params.recoveryEmail);
        if (!isValidEmail(cleanRecovery)) {
          const err = new Error("Please enter a valid recovery email address.") as Error & {
            statusCode?: number;
          };
          err.statusCode = 400;
          throw err;
        }
        account = store.accounts.find((a) => a.recoveryEmail === cleanRecovery);
        if (!account || !account.recoveryEmail) {
          const err = new Error(
            "No Study Flow account is linked to this recovery email address."
          ) as Error & { statusCode?: number };
          err.statusCode = 404;
          throw err;
        }
        targetEmail = account.recoveryEmail;
      } else {
        account = store.accounts.find((a) => a.id === params.accountId);
        if (!account) {
          const err = new Error("Account not found. Please sign in again.") as Error & {
            statusCode?: number;
          };
          err.statusCode = 401;
          throw err;
        }

        if (params.purpose === "link_recovery_email") {
          const cleanRecovery = normalizeEmail(params.pendingEmail);
          if (!isValidEmail(cleanRecovery)) {
            const err = new Error("Please enter a valid recovery email address.") as Error & {
              statusCode?: number;
            };
            err.statusCode = 400;
            throw err;
          }
          if (cleanRecovery === account.email) {
            const err = new Error(
              "Your recovery email must be different from your primary account email."
            ) as Error & { statusCode?: number };
            err.statusCode = 400;
            throw err;
          }
          targetEmail = cleanRecovery;
        } else if (params.purpose === "change_email") {
          const cleanNew = normalizeEmail(params.pendingEmail);
          if (!isValidEmail(cleanNew)) {
            const err = new Error("Please enter a valid new email address.") as Error & {
              statusCode?: number;
            };
            err.statusCode = 400;
            throw err;
          }
          if (cleanNew === account.email) {
            const err = new Error(
              "The new email address must be different from your current email."
            ) as Error & { statusCode?: number };
            err.statusCode = 400;
            throw err;
          }
          const dupEmail = store.accounts.find(
            (a) => a.id !== account!.id && a.email === cleanNew
          );
          if (dupEmail) {
            const err = new Error(
              "An account with this email address already exists."
            ) as Error & { statusCode?: number };
            err.statusCode = 409;
            throw err;
          }
          if (params.deliveryChannel === "recovery") {
            if (!account.recoveryEmail) {
              const err = new Error(
                "No recovery email is linked to this account yet."
              ) as Error & { statusCode?: number };
              err.statusCode = 400;
              throw err;
            }
            targetEmail = account.recoveryEmail;
          } else {
            targetEmail = account.email;
          }
        } else {
          // change_password
          if (params.deliveryChannel === "recovery") {
            if (!account.recoveryEmail) {
              const err = new Error(
                "No recovery email is linked to this account yet."
              ) as Error & { statusCode?: number };
              err.statusCode = 400;
              throw err;
            }
            targetEmail = account.recoveryEmail;
          } else {
            targetEmail = account.email;
          }
        }
      }

      if (!targetEmail || !isValidEmail(targetEmail)) {
        const err = new Error("No valid email address is available for OTP delivery.") as Error & {
          statusCode?: number;
        };
        err.statusCode = 400;
        throw err;
      }

      this.assertRateLimits(store, targetEmail, params.purpose, params.ipKey);

      // Invalidate any previous unconsumed challenge for the same account + purpose
      for (const existing of store.challenges) {
        if (existing.accountId === account.id && existing.purpose === params.purpose) {
          existing.consumed = true;
        }
      }

      const now = Date.now();
      const challengeId = `otp-${crypto.randomUUID()}`;
      const challenge: OtpChallengeRecord = {
        id: challengeId,
        accountId: account.id,
        purpose: params.purpose,
        targetEmail,
        pendingEmail: params.pendingEmail ? normalizeEmail(params.pendingEmail) : undefined,
        otpHash: hashOtp(challengeId, otp),
        attempts: 0,
        maxAttempts: MAX_OTP_ATTEMPTS,
        expiresAt: now + OTP_TTL_MS,
        resendAvailableAt: now + RESEND_COOLDOWN_MS,
        createdAt: now,
        consumed: false,
      };
      store.challenges.push(challenge);

      return {
        challengeId,
        targetEmail,
        expiresAt: challenge.expiresAt,
        resendAvailableAt: challenge.resendAvailableAt,
      };
    });

    // Send real verification email — rollback challenge & rate-limit entry if delivery fails
    try {
      await sendEmailOtp(prepared.targetEmail, otp, params.purpose);
    } catch (emailErr) {
      await this.withLock(async (store) => {
        store.challenges = store.challenges.filter((c) => c.id !== prepared.challengeId);
        const eList = store.emailRateLimits[prepared.targetEmail]?.timestamps ?? [];
        if (eList.length > 0) {
          store.emailRateLimits[prepared.targetEmail] = { timestamps: eList.slice(0, -1) };
        }
        const ipList = store.ipRateLimits[params.ipKey]?.timestamps ?? [];
        if (ipList.length > 0) {
          store.ipRateLimits[params.ipKey] = { timestamps: ipList.slice(0, -1) };
        }
      });
      throw emailErr;
    }

    return {
      challengeId: prepared.challengeId,
      maskedEmail: maskEmail(prepared.targetEmail),
      expiresAt: prepared.expiresAt,
      resendAvailableAt: prepared.resendAvailableAt,
    };
  }

  async verifyChallenge(params: {
    challengeId: string;
    otp: string;
    expectedPurpose: OtpPurpose;
    expectedAccountId?: string;
  }): Promise<{
    account: AccountSecurityRecord;
    grantToken?: string;
    updatedEmail?: string;
    updatedRecoveryEmail?: string;
    recoveredEmail?: string;
  }> {
    const cleanOtp = String(params.otp || "").replace(/\D/g, "");
    if (!/^\d{6}$/.test(cleanOtp)) {
      const err = new Error("Please enter the complete 6-digit verification code.") as Error & {
        statusCode?: number;
      };
      err.statusCode = 400;
      throw err;
    }

    return this.withLock(async (store) => {
      const challenge = store.challenges.find((c) => c.id === params.challengeId);
      if (!challenge || challenge.purpose !== params.expectedPurpose || challenge.consumed) {
        const err = new Error(
          "This verification code is invalid or has already been used. Please request a new code."
        ) as Error & { statusCode?: number };
        err.statusCode = 400;
        throw err;
      }

      if (params.expectedAccountId && challenge.accountId !== params.expectedAccountId) {
        const err = new Error("Verification session does not belong to this account.") as Error & {
          statusCode?: number;
        };
        err.statusCode = 403;
        throw err;
      }

      const now = Date.now();
      if (challenge.expiresAt < now) {
        challenge.consumed = true;
        const err = new Error(
          "This verification code has expired. Please request a new code."
        ) as Error & { statusCode?: number };
        err.statusCode = 410;
        throw err;
      }

      if (challenge.attempts >= challenge.maxAttempts) {
        challenge.consumed = true;
        const err = new Error(
          "Too many incorrect attempts. Please request a new verification code."
        ) as Error & { statusCode?: number };
        err.statusCode = 429;
        throw err;
      }

      const expectedHash = hashOtp(challenge.id, cleanOtp);
      if (!safeEqualHex(expectedHash, challenge.otpHash)) {
        challenge.attempts += 1;
        const remaining = challenge.maxAttempts - challenge.attempts;
        if (remaining <= 0) {
          challenge.consumed = true;
          const err = new Error(
            "Maximum incorrect attempts reached. Please request a new verification code."
          ) as Error & { statusCode?: number };
          err.statusCode = 429;
          throw err;
        }
        const err = new Error(
          `Incorrect verification code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`
        ) as Error & { statusCode?: number; attemptsRemaining?: number };
        err.statusCode = 400;
        err.attemptsRemaining = remaining;
        throw err;
      }

      const account = store.accounts.find((a) => a.id === challenge.accountId);
      if (!account) {
        challenge.consumed = true;
        const err = new Error("Account not found.") as Error & { statusCode?: number };
        err.statusCode = 404;
        throw err;
      }

      // Mark consumed immediately (single-use)
      challenge.consumed = true;
      const nowIso = new Date().toISOString();

      if (challenge.purpose === "forgot_email") {
        return {
          account,
          recoveredEmail: account.email,
        };
      }

      if (challenge.purpose === "link_recovery_email") {
        if (!challenge.pendingEmail || !isValidEmail(challenge.pendingEmail)) {
          const err = new Error("Recovery email address is invalid.") as Error & {
            statusCode?: number;
          };
          err.statusCode = 400;
          throw err;
        }
        if (challenge.pendingEmail === account.email) {
          const err = new Error(
            "Your recovery email must be different from your primary account email."
          ) as Error & { statusCode?: number };
          err.statusCode = 400;
          throw err;
        }
        account.recoveryEmail = challenge.pendingEmail;
        account.recoveryEmailVerified = true;
        account.recoveryEmailUpdatedAt = nowIso;
        account.updatedAt = nowIso;
        return { account, updatedRecoveryEmail: account.recoveryEmail };
      }

      if (challenge.purpose === "change_email") {
        if (!challenge.pendingEmail || !isValidEmail(challenge.pendingEmail)) {
          const err = new Error("Pending email address is invalid.") as Error & {
            statusCode?: number;
          };
          err.statusCode = 400;
          throw err;
        }
        const dup = store.accounts.find(
          (a) => a.id !== account.id && a.email === challenge.pendingEmail
        );
        if (dup) {
          const err = new Error(
            "This email address is already linked to another account."
          ) as Error & { statusCode?: number };
          err.statusCode = 409;
          throw err;
        }
        account.email = challenge.pendingEmail;
        account.emailUpdatedAt = nowIso;
        account.updatedAt = nowIso;
        return { account, updatedEmail: account.email };
      }

      // forgot_password or change_password -> issue single-use cryptographic action grant
      const rawGrant = crypto.randomBytes(32).toString("hex");
      const grant: ActionGrantRecord = {
        id: `grant-${crypto.randomUUID()}`,
        accountId: account.id,
        purpose: challenge.purpose,
        tokenHash: hashToken(rawGrant),
        expiresAt: now + ACTION_GRANT_TTL_MS,
        consumed: false,
        createdAt: now,
      };
      store.grants.push(grant);

      return { account, grantToken: rawGrant };
    });
  }

  async consumePasswordGrantAndUpdate(params: {
    grantToken: string;
    expectedPurpose: "forgot_password" | "change_password";
    newPassword: string;
    confirmPassword: string;
    expectedAccountId?: string;
  }): Promise<AccountSecurityRecord> {
    if (!params.grantToken || typeof params.grantToken !== "string") {
      const err = new Error(
        "Verification token is missing. Please verify your email code first."
      ) as Error & { statusCode?: number };
      err.statusCode = 400;
      throw err;
    }
    if (typeof params.newPassword !== "string" || params.newPassword.length < 6) {
      const err = new Error("Password must be at least 6 characters long.") as Error & {
        statusCode?: number;
      };
      err.statusCode = 400;
      throw err;
    }
    if (params.newPassword !== params.confirmPassword) {
      const err = new Error("Passwords do not match.") as Error & { statusCode?: number };
      err.statusCode = 400;
      throw err;
    }

    const expectedHash = hashToken(params.grantToken.trim());
    const hashedPassword = await hashPassword(params.newPassword);

    return this.withLock(async (store) => {
      const grant = store.grants.find(
        (g) =>
          g.purpose === params.expectedPurpose &&
          !g.consumed &&
          safeEqualHex(g.tokenHash, expectedHash)
      );
      if (!grant) {
        const err = new Error(
          "Your verification session is invalid or already used. Please request a new code."
        ) as Error & { statusCode?: number };
        err.statusCode = 400;
        throw err;
      }
      if (params.expectedAccountId && grant.accountId !== params.expectedAccountId) {
        const err = new Error("Verification token does not belong to this account.") as Error & {
          statusCode?: number;
        };
        err.statusCode = 403;
        throw err;
      }
      if (grant.expiresAt < Date.now()) {
        grant.consumed = true;
        const err = new Error(
          "Your verification window has expired. Please request a new verification code."
        ) as Error & { statusCode?: number };
        err.statusCode = 410;
        throw err;
      }

      const account = store.accounts.find((a) => a.id === grant.accountId);
      if (!account) {
        grant.consumed = true;
        const err = new Error("Account not found.") as Error & { statusCode?: number };
        err.statusCode = 404;
        throw err;
      }

      const nowIso = new Date().toISOString();
      account.passwordHash = hashedPassword;
      account.passwordUpdatedAt = nowIso;
      account.updatedAt = nowIso;
      // Bump session version to immediately invalidate all existing server sessions
      account.sessionVersion += 1;
      grant.consumed = true;

      return account;
    });
  }
}
