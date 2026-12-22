import "dotenv/config";
import express from "express";
import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
import {
  OtpSecurityStore,
  defaultUserPreferences,
  getEmailServiceConfig,
  isValidEmail,
  maskEmail,
  maskPhone,
  normalizeEmail,
} from "./server/otpService.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(__dirname, "data");
const TASKS_FILE = path.join(DATA_DIR, "tasks.json");
const FOCUS_FILE = path.join(DATA_DIR, "focus.json");
const NOTES_FILE = path.join(DATA_DIR, "notes.json");
const COURSES_FILE = path.join(DATA_DIR, "courses.json");
const TUTOR_FILE = path.join(DATA_DIR, "tutor.json");

type Priority = "High" | "Medium" | "Low";

interface SubtaskRecord {
  id: string;
  text: string;
  done: boolean;
}

interface TaskRecord {
  id: string;
  title: string;
  course: string;
  dueDate: string;
  priority: Priority;
  completed: boolean;
  createdAt: string;
  subtasks?: SubtaskRecord[];
}

interface FocusRecord {
  totalSessions: number;
  totalMinutes: number;
  todayDate: string;
  todayMinutes: number;
  todaySessions: number;
}

interface NoteRecord {
  id: string;
  title: string;
  course: string;
  content: string;
  updatedAt: string;
}

interface CourseGradeRecord {
  id: string;
  code: string;
  name: string;
  credits: number;
  score: number;
}

interface TutorThreadRecord {
  id: string;
  mode: "doubt" | "summary";
  course: string;
  prompt: string;
  answer: string;
  createdAt: string;
}

function offsetDate(daysFromToday: number): string {
  const date = new Date();
  date.setDate(date.getDate() + daysFromToday);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function buildInitialTasks(): TaskRecord[] {
  const now = new Date().toISOString();
  return [
    {
      id: "task-1",
      title: "Submit Data Structures Lab Report",
      course: "CS 201 · Algorithms",
      dueDate: offsetDate(2),
      priority: "High",
      completed: false,
      createdAt: now,
    },
    {
      id: "task-2",
      title: "Revise Calculus Integration Problem Set",
      course: "MATH 104 · Calculus II",
      dueDate: offsetDate(3),
      priority: "Medium",
      completed: false,
      createdAt: now,
    },
    {
      id: "task-3",
      title: "Annotate Research Paper on Neural Attention",
      course: "AI 310 · Machine Learning",
      dueDate: offsetDate(5),
      priority: "Medium",
      completed: false,
      createdAt: now,
    },
    {
      id: "task-4",
      title: "Complete Thermodynamics Quiz Prep",
      course: "PHY 112 · Applied Physics",
      dueDate: offsetDate(1),
      priority: "High",
      completed: true,
      createdAt: now,
    },
    {
      id: "task-5",
      title: "Draft Literature Review Outline",
      course: "ENG 205 · Academic Writing",
      dueDate: offsetDate(6),
      priority: "Low",
      completed: true,
      createdAt: now,
    },
  ];
}

async function ensureTasksFile(): Promise<TaskRecord[]> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(TASKS_FILE, "utf-8");
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed as TaskRecord[];
    }
  } catch {
    // File does not exist yet or cannot be read; initialize below
  }
  const initial = buildInitialTasks();
  await fs.writeFile(TASKS_FILE, JSON.stringify(initial, null, 2), "utf-8");
  return initial;
}

async function readTasks(): Promise<TaskRecord[]> {
  return ensureTasksFile();
}

async function writeTasks(tasks: TaskRecord[]): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(TASKS_FILE, JSON.stringify(tasks, null, 2), "utf-8");
}

async function readFocusStats(): Promise<FocusRecord> {
  const today = offsetDate(0);
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(FOCUS_FILE, "utf-8");
    const parsed = JSON.parse(raw) as Partial<FocusRecord>;
    const isSameDay = parsed.todayDate === today;
    return {
      totalSessions: typeof parsed.totalSessions === "number" ? parsed.totalSessions : 0,
      totalMinutes: typeof parsed.totalMinutes === "number" ? parsed.totalMinutes : 0,
      todayDate: today,
      todayMinutes: isSameDay && typeof parsed.todayMinutes === "number" ? parsed.todayMinutes : 0,
      todaySessions: isSameDay && typeof parsed.todaySessions === "number" ? parsed.todaySessions : 0,
    };
  } catch {
    return {
      totalSessions: 0,
      totalMinutes: 0,
      todayDate: today,
      todayMinutes: 0,
      todaySessions: 0,
    };
  }
}

async function writeFocusStats(record: FocusRecord): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(FOCUS_FILE, JSON.stringify(record, null, 2), "utf-8");
}

function buildInitialNotes(): NoteRecord[] {
  const now = new Date().toISOString();
  return [
    {
      id: "note-1",
      title: "Graph Traversal & Shortest Paths",
      course: "CS 201 · Algorithms",
      content:
        "BFS uses a queue and finds shortest paths in unweighted graphs in O(V + E). DFS uses a stack/recursion for topological sort and cycle detection. Dijkstra uses a min-priority queue for non-negative edge weights in O((V + E) log V).",
      updatedAt: now,
    },
    {
      id: "note-2",
      title: "Integration Techniques Cheat Sheet",
      course: "MATH 104 · Calculus II",
      content:
        "Integration by parts follows LIATE (Logarithmic, Inverse trig, Algebraic, Trigonometric, Exponential): ∫u dv = uv - ∫v du. Use trig substitution for sqrt(a^2 - x^2), sqrt(a^2 + x^2), and sqrt(x^2 - a^2).",
      updatedAt: now,
    },
  ];
}

async function readNotes(): Promise<NoteRecord[]> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(NOTES_FILE, "utf-8");
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed as NoteRecord[];
    }
  } catch {
    // Initialize below
  }
  const initial = buildInitialNotes();
  await fs.writeFile(NOTES_FILE, JSON.stringify(initial, null, 2), "utf-8");
  return initial;
}

async function writeNotes(notes: NoteRecord[]): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(NOTES_FILE, JSON.stringify(notes, null, 2), "utf-8");
}

function buildInitialCourses(): CourseGradeRecord[] {
  return [
    {
      id: "course-1",
      code: "CS 201",
      name: "Data Structures & Algorithms",
      credits: 4,
      score: 91,
    },
    {
      id: "course-2",
      code: "MATH 104",
      name: "Calculus II",
      credits: 4,
      score: 86,
    },
    {
      id: "course-3",
      code: "AI 310",
      name: "Machine Learning Foundations",
      credits: 3,
      score: 94,
    },
    {
      id: "course-4",
      code: "PHY 112",
      name: "Applied Physics",
      credits: 3,
      score: 83,
    },
  ];
}

async function readCourses(): Promise<CourseGradeRecord[]> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(COURSES_FILE, "utf-8");
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed as CourseGradeRecord[];
    }
  } catch {
    // Initialize below
  }
  const initial = buildInitialCourses();
  await fs.writeFile(COURSES_FILE, JSON.stringify(initial, null, 2), "utf-8");
  return initial;
}

async function writeCourses(courses: CourseGradeRecord[]): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(COURSES_FILE, JSON.stringify(courses, null, 2), "utf-8");
}

async function readTutorThreads(): Promise<TutorThreadRecord[]> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(TUTOR_FILE, "utf-8");
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed as TutorThreadRecord[];
    }
  } catch {
    // Empty initial history
  }
  return [];
}

async function writeTutorThreads(threads: TutorThreadRecord[]): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(TUTOR_FILE, JSON.stringify(threads, null, 2), "utf-8");
}

function normalizePriority(value: unknown): Priority {
  if (value === "High" || value === "Medium" || value === "Low") {
    return value;
  }
  return "Medium";
}

function normalizeSubtasks(value: unknown): SubtaskRecord[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (item): item is { id?: unknown; text?: unknown; done?: unknown } =>
        Boolean(item) && typeof item === "object"
    )
    .map((item, idx) => ({
      id:
        typeof item.id === "string" && item.id.trim()
          ? item.id.trim()
          : `sub-${Date.now()}-${idx}`,
      text: typeof item.text === "string" ? item.text.trim() : "",
      done: Boolean(item.done),
    }))
    .filter((item) => item.text.length > 0);
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

async function startServer() {
  const app = express();
  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    next();
  });
  app.use(express.json({ limit: "1mb" }));

  function resolvePublicOrigin(req: express.Request): string {
    const envUrl = process.env.APP_URL?.trim();
    if (envUrl) {
      return envUrl.replace(/\/+$/, "");
    }
    const host = (req.get("x-forwarded-host") || req.get("host") || "").split(",")[0].trim();
    if (!host) {
      return "https://ais-pre-3zndtlq4yblfd3lgd4gicz-667026227730.asia-east1.run.app";
    }
    const isLocal = host.startsWith("localhost") || host.startsWith("127.0.0.1");
    const proto = isLocal
      ? req.protocol || "http"
      : (req.get("x-forwarded-proto") || "https").split(",")[0].trim();
    return `${proto}://${host}`;
  }

  app.get("/robots.txt", (req, res) => {
    const origin = resolvePublicOrigin(req);
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.send(
      `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${origin}/sitemap.xml\n`
    );
  });

  app.get("/sitemap.xml", (req, res) => {
    const origin = resolvePublicOrigin(req);
    const today = new Date().toISOString().slice(0, 10);
    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.send(
      `<?xml version="1.0" encoding="UTF-8"?>\n` +
        `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
        `  <url>\n` +
        `    <loc>${origin}/</loc>\n` +
        `    <lastmod>${today}</lastmod>\n` +
        `    <changefreq>weekly</changefreq>\n` +
        `    <priority>1.0</priority>\n` +
        `  </url>\n` +
        `</urlset>\n`
    );
  });

  const otpStore = new OtpSecurityStore(DATA_DIR);

  function getClientIp(req: express.Request): string {
    const fwd = req.headers["x-forwarded-for"];
    if (typeof fwd === "string" && fwd.trim()) {
      return fwd.split(",")[0].trim().slice(0, 64);
    }
    return (req.ip || req.socket.remoteAddress || "unknown").slice(0, 64);
  }

  function getSessionMeta(req: express.Request) {
    const rawDev = req.headers["x-studyflow-device-id"];
    return {
      deviceId: typeof rawDev === "string" ? rawDev.trim().slice(0, 80) : undefined,
      userAgent: typeof req.headers["user-agent"] === "string" ? req.headers["user-agent"] : "",
      ipAddress: getClientIp(req),
    };
  }

  function handleOtpError(res: express.Response, error: unknown, fallback: string) {
    const err = error as Error & {
      statusCode?: number;
      retryAfterSeconds?: number;
      attemptsRemaining?: number;
    };
    const status = typeof err?.statusCode === "number" ? err.statusCode : 500;
    const message = err?.message || fallback;
    if (status === 500) {
      console.error("OTP API error:", error);
    }
    res.status(status).json({
      error: status === 500 ? fallback : message,
      ...(typeof err?.retryAfterSeconds === "number"
        ? { retryAfterSeconds: err.retryAfterSeconds }
        : {}),
      ...(typeof err?.attemptsRemaining === "number"
        ? { attemptsRemaining: err.attemptsRemaining }
        : {}),
    });
  }

  // Health check
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  // Public safe check for whether Email OTP verification is available (no secrets/provider internals exposed)
  app.get("/api/otp/config-status", (_req, res) => {
    const config = getEmailServiceConfig();
    res.json({
      emailConfigured: config.configured,
      otpExpirySeconds: 300,
      resendCooldownSeconds: 45,
      maxAttempts: 5,
    });
  });

  // Server-side password login (supports accounts updated via Email OTP password resets)
  app.post("/api/auth/login", async (req, res) => {
    try {
      const email = normalizeEmail(req.body?.email);
      const password = typeof req.body?.password === "string" ? req.body.password : "";
      if (!isValidEmail(email) || !password) {
        res.status(400).json({ error: "Please enter a valid email and password." });
        return;
      }
      const result = await otpStore.authenticateWithPassword(
        email,
        password,
        getSessionMeta(req)
      );
      if (!result) {
        res.status(401).json({ error: "Invalid email or password." });
        return;
      }
      res.json({
        token: result.token,
        account: {
          id: result.account.id,
          email: result.account.email,
          maskedRecoveryEmail: maskEmail(result.account.recoveryEmail),
          hasRecoveryEmail: Boolean(result.account.recoveryEmail),
          recoveryEmailVerified: result.account.recoveryEmailVerified,
          sessionVersion: result.account.sessionVersion,
        },
      });
    } catch (error) {
      handleOtpError(res, error, "Could not sign in right now.");
    }
  });

  // Sync authenticated Firebase user profile with server account security record
  app.post("/api/auth/sync-profile", async (req, res) => {
    try {
      const session = await otpStore.resolveSession(
        req.headers.authorization,
        getSessionMeta(req)
      );
      if (!session) {
        res.status(401).json({ error: "Authentication required." });
        return;
      }
      const rawRecovery =
        typeof req.body?.recoveryEmail === "string" ? req.body.recoveryEmail.trim() : "";
      const cleanRecovery = rawRecovery ? normalizeEmail(rawRecovery) : null;
      if (rawRecovery && (!cleanRecovery || !isValidEmail(cleanRecovery))) {
        res.status(400).json({
          error: "Please enter a valid recovery email address.",
        });
        return;
      }
      const initialPassword =
        typeof req.body?.password === "string" && req.body.password.length >= 6
          ? req.body.password
          : null;

      const account = await otpStore.syncAccount(session, {
        email: normalizeEmail(req.body?.email) || null,
        fullName: typeof req.body?.fullName === "string" ? req.body.fullName : null,
        recoveryEmail: cleanRecovery,
        password: initialPassword,
      });

      const emailConfig = getEmailServiceConfig();
      res.json({
        accountId: account.id,
        email: account.email,
        fullName: account.fullName || "",
        avatarUrl: account.avatarUrl || "",
        maskedRecoveryEmail: maskEmail(account.recoveryEmail),
        hasRecoveryEmail: Boolean(account.recoveryEmail),
        recoveryEmailVerified: account.recoveryEmailVerified,
        sessionVersion: account.sessionVersion,
        passwordUpdatedAt: account.passwordUpdatedAt ?? null,
        emailUpdatedAt: account.emailUpdatedAt ?? null,
        emailConfigured: emailConfig.configured,
      });
    } catch (error) {
      handleOtpError(res, error, "Could not sync account security profile.");
    }
  });

  // Authenticated: fetch account security details (never exposes password hashes or raw recovery email)
  app.get("/api/account/security", async (req, res) => {
    try {
      const session = await otpStore.resolveSession(
        req.headers.authorization,
        getSessionMeta(req)
      );
      if (!session) {
        res.status(401).json({ error: "Authentication required." });
        return;
      }
      const account = await otpStore.getAccountById(session.accountId);
      if (!account) {
        res.status(404).json({ error: "Account not found." });
        return;
      }
      const emailConfig = getEmailServiceConfig();
      res.json({
        accountId: account.id,
        email: account.email,
        maskedRecoveryEmail: maskEmail(account.recoveryEmail),
        hasRecoveryEmail: Boolean(account.recoveryEmail),
        recoveryEmailVerified: account.recoveryEmailVerified,
        sessionVersion: account.sessionVersion,
        passwordUpdatedAt: account.passwordUpdatedAt ?? null,
        emailUpdatedAt: account.emailUpdatedAt ?? null,
        emailConfigured: emailConfig.configured,
      });
    } catch (error) {
      handleOtpError(res, error, "Could not load account security settings.");
    }
  });

  // Authenticated: full Settings profile snapshot (account details, preferences, active sessions)
  app.get("/api/account/profile", async (req, res) => {
    try {
      const session = await otpStore.resolveSession(
        req.headers.authorization,
        getSessionMeta(req)
      );
      if (!session) {
        res.status(401).json({ error: "Authentication required." });
        return;
      }
      const account = await otpStore.getAccountById(session.accountId);
      if (!account) {
        res.status(404).json({ error: "Account not found." });
        return;
      }
      const emailConfig = getEmailServiceConfig();
      const activeSessions = (account.sessions || [])
        .filter((s) => !s.revoked)
        .map((s) => ({
          id: s.id,
          deviceLabel: s.deviceLabel,
          browser: s.browser,
          os: s.os,
          ipAddress: s.ipAddress,
          createdAt: s.createdAt,
          lastActiveAt: s.lastActiveAt,
          isCurrent: s.id === session.sessionId,
        }));

      res.json({
        accountId: account.id,
        firebaseUid: account.firebaseUid || session.firebaseUid,
        fullName: account.fullName || "",
        email: account.email,
        maskedRecoveryEmail: maskEmail(account.recoveryEmail),
        hasRecoveryEmail: Boolean(account.recoveryEmail),
        recoveryEmailVerified: account.recoveryEmailVerified,
        phone: account.phone || "",
        maskedPhone: maskPhone(account.phone),
        avatarUrl: account.avatarUrl || "",
        twoStepEnabled: Boolean(account.twoStepEnabled),
        providerLabel: account.providerLabel || "Email & Password",
        emailVerified: Boolean(account.emailVerified),
        createdAt: account.createdAt,
        updatedAt: account.updatedAt,
        emailConfigured: emailConfig.configured,
        preferences: account.preferences || defaultUserPreferences(),
        sessions: activeSessions,
      });
    } catch (error) {
      handleOtpError(res, error, "Could not load account profile.");
    }
  });

  // Authenticated: update Full Name, Phone Number, or Profile Picture
  app.patch("/api/account/profile", async (req, res) => {
    try {
      const session = await otpStore.resolveSession(
        req.headers.authorization,
        getSessionMeta(req)
      );
      if (!session) {
        res.status(401).json({ error: "Authentication required." });
        return;
      }
      const { fullName, phone, avatarUrl } = req.body ?? {};
      const updated = await otpStore.updateProfileDetails(session.accountId, {
        fullName,
        phone,
        avatarUrl,
      });
      res.json({
        updated: true,
        fullName: updated.fullName || "",
        phone: updated.phone || "",
        maskedPhone: maskPhone(updated.phone),
        avatarUrl: updated.avatarUrl || "",
        updatedAt: updated.updatedAt,
      });
    } catch (error) {
      handleOtpError(res, error, "Could not update profile details.");
    }
  });

  // Authenticated: read / save Personalization, Notification, and Study preferences
  app.get("/api/account/preferences", async (req, res) => {
    try {
      const session = await otpStore.resolveSession(
        req.headers.authorization,
        getSessionMeta(req)
      );
      if (!session) {
        res.status(401).json({ error: "Authentication required." });
        return;
      }
      const account = await otpStore.getAccountById(session.accountId);
      if (!account) {
        res.status(404).json({ error: "Account not found." });
        return;
      }
      res.json(account.preferences || defaultUserPreferences());
    } catch (error) {
      handleOtpError(res, error, "Could not load preferences.");
    }
  });

  app.put("/api/account/preferences", async (req, res) => {
    try {
      const session = await otpStore.resolveSession(
        req.headers.authorization,
        getSessionMeta(req)
      );
      if (!session) {
        res.status(401).json({ error: "Authentication required." });
        return;
      }
      const saved = await otpStore.updatePreferences(session.accountId, req.body);
      res.json({ updated: true, preferences: saved });
    } catch (error) {
      handleOtpError(res, error, "Could not save preferences.");
    }
  });

  // Authenticated: enable / disable Two-Step Verification
  app.post("/api/account/two-step", async (req, res) => {
    try {
      const session = await otpStore.resolveSession(
        req.headers.authorization,
        getSessionMeta(req)
      );
      if (!session) {
        res.status(401).json({ error: "Authentication required." });
        return;
      }
      const enabled = Boolean(req.body?.enabled);
      const updated = await otpStore.setTwoStepEnabled(session.accountId, enabled);
      res.json({
        updated: true,
        twoStepEnabled: Boolean(updated.twoStepEnabled),
        message: updated.twoStepEnabled
          ? "Two-step verification is now enabled on your account."
          : "Two-step verification has been turned off.",
      });
    } catch (error) {
      handleOtpError(res, error, "Could not update two-step verification.");
    }
  });

  // Authenticated: list active login sessions
  app.get("/api/account/sessions", async (req, res) => {
    try {
      const session = await otpStore.resolveSession(
        req.headers.authorization,
        getSessionMeta(req)
      );
      if (!session) {
        res.status(401).json({ error: "Authentication required." });
        return;
      }
      const account = await otpStore.getAccountById(session.accountId);
      if (!account) {
        res.status(404).json({ error: "Account not found." });
        return;
      }
      const activeSessions = (account.sessions || [])
        .filter((s) => !s.revoked)
        .map((s) => ({
          id: s.id,
          deviceLabel: s.deviceLabel,
          browser: s.browser,
          os: s.os,
          ipAddress: s.ipAddress,
          createdAt: s.createdAt,
          lastActiveAt: s.lastActiveAt,
          isCurrent: s.id === session.sessionId,
        }));
      res.json({ sessions: activeSessions });
    } catch (error) {
      handleOtpError(res, error, "Could not load active login sessions.");
    }
  });

  // Authenticated: revoke a specific login session
  app.delete("/api/account/sessions/:id", async (req, res) => {
    try {
      const session = await otpStore.resolveSession(
        req.headers.authorization,
        getSessionMeta(req)
      );
      if (!session) {
        res.status(401).json({ error: "Authentication required." });
        return;
      }
      const remaining = await otpStore.revokeSession(session.accountId, req.params.id);
      res.json({
        revoked: true,
        revokedCurrent: req.params.id === session.sessionId,
        sessions: remaining.map((s) => ({
          id: s.id,
          deviceLabel: s.deviceLabel,
          browser: s.browser,
          os: s.os,
          ipAddress: s.ipAddress,
          createdAt: s.createdAt,
          lastActiveAt: s.lastActiveAt,
          isCurrent: s.id === session.sessionId,
        })),
      });
    } catch (error) {
      handleOtpError(res, error, "Could not revoke session.");
    }
  });

  // Authenticated: logout from all devices (invalidates all active sessions & server/Firebase tokens)
  app.post("/api/account/sessions/logout-all", async (req, res) => {
    try {
      const session = await otpStore.resolveSession(
        req.headers.authorization,
        getSessionMeta(req)
      );
      if (!session) {
        res.status(401).json({ error: "Authentication required." });
        return;
      }
      const result = await otpStore.logoutAllDevices(session.accountId);
      res.json({
        loggedOutAll: true,
        sessionVersion: result.sessionVersion,
        message: "All active sessions across all devices have been signed out.",
      });
    } catch (error) {
      handleOtpError(res, error, "Could not sign out from all devices.");
    }
  });

  // Authenticated: submit Help & Support request
  app.post("/api/support", async (req, res) => {
    try {
      const session = await otpStore.resolveSession(
        req.headers.authorization,
        getSessionMeta(req)
      );
      if (!session) {
        res.status(401).json({ error: "Please sign in to submit a support request." });
        return;
      }
      const ticket = await otpStore.submitSupportTicket(session.accountId, req.body ?? {});
      res.status(201).json({
        submitted: true,
        ticketId: ticket.id,
        createdAt: ticket.createdAt,
        message: `Support request ${ticket.id} submitted. Our team will follow up at ${session.email}.`,
      });
    } catch (error) {
      handleOtpError(res, error, "Could not submit your support request.");
    }
  });

  // 1. FORGOT PASSWORD (Email OTP to registered account email)
  app.post("/api/otp/forgot-password/request", async (req, res) => {
    try {
      const email = normalizeEmail(req.body?.email);
      if (!isValidEmail(email)) {
        res.status(400).json({
          error: "Please enter a valid registered email address.",
        });
        return;
      }
      const result = await otpStore.createChallengeAndSend({
        email,
        purpose: "forgot_password",
        ipKey: getClientIp(req),
      });
      res.json(result);
    } catch (error) {
      handleOtpError(res, error, "Could not send password reset verification code.");
    }
  });

  app.post("/api/otp/forgot-password/verify", async (req, res) => {
    try {
      const challengeId = typeof req.body?.challengeId === "string" ? req.body.challengeId.trim() : "";
      const otp = typeof req.body?.otp === "string" ? req.body.otp.trim() : "";
      if (!challengeId) {
        res.status(400).json({ error: "Verification session expired. Please request a new code." });
        return;
      }
      const result = await otpStore.verifyChallenge({
        challengeId,
        otp,
        expectedPurpose: "forgot_password",
      });
      res.json({
        verified: true,
        resetToken: result.grantToken,
        maskedEmail: maskEmail(result.account.email),
      });
    } catch (error) {
      handleOtpError(res, error, "Could not verify the code.");
    }
  });

  app.post("/api/otp/forgot-password/reset", async (req, res) => {
    try {
      const resetToken = typeof req.body?.resetToken === "string" ? req.body.resetToken : "";
      const newPassword = typeof req.body?.newPassword === "string" ? req.body.newPassword : "";
      const confirmPassword =
        typeof req.body?.confirmPassword === "string" ? req.body.confirmPassword : "";
      const account = await otpStore.consumePasswordGrantAndUpdate({
        grantToken: resetToken,
        expectedPurpose: "forgot_password",
        newPassword,
        confirmPassword,
      });
      res.json({
        updated: true,
        email: account.email,
        sessionVersion: account.sessionVersion,
        message: "Password updated successfully. You can now sign in with your new password.",
      });
    } catch (error) {
      handleOtpError(res, error, "Could not update password.");
    }
  });

  // 2. FORGOT EMAIL (Email OTP to registered recovery email address)
  app.post("/api/otp/forgot-email/request", async (req, res) => {
    try {
      const recoveryEmail = normalizeEmail(req.body?.recoveryEmail);
      if (!isValidEmail(recoveryEmail)) {
        res.status(400).json({
          error: "Please enter a valid recovery email address.",
        });
        return;
      }
      const result = await otpStore.createChallengeAndSend({
        recoveryEmail,
        purpose: "forgot_email",
        ipKey: getClientIp(req),
      });
      res.json(result);
    } catch (error) {
      handleOtpError(res, error, "Could not send recovery verification code.");
    }
  });

  app.post("/api/otp/forgot-email/verify", async (req, res) => {
    try {
      const challengeId = typeof req.body?.challengeId === "string" ? req.body.challengeId.trim() : "";
      const otp = typeof req.body?.otp === "string" ? req.body.otp.trim() : "";
      if (!challengeId) {
        res.status(400).json({ error: "Verification session expired. Please request a new code." });
        return;
      }
      const result = await otpStore.verifyChallenge({
        challengeId,
        otp,
        expectedPurpose: "forgot_email",
      });
      res.json({
        verified: true,
        accountEmail: result.recoveredEmail,
        maskedRecoveryEmail: maskEmail(result.account.recoveryEmail),
        message: "Recovery email verified. Your registered Study Flow email is shown below.",
      });
    } catch (error) {
      handleOtpError(res, error, "Could not verify the code.");
    }
  });

  // 3. LINK / UPDATE RECOVERY EMAIL ADDRESS (Authenticated + Email OTP to new recovery email)
  app.post("/api/otp/recovery-email/request", async (req, res) => {
    try {
      const session = await otpStore.resolveSession(req.headers.authorization);
      if (!session) {
        res.status(401).json({ error: "Please sign in to set a recovery email." });
        return;
      }
      const recoveryEmail = normalizeEmail(req.body?.recoveryEmail);
      if (!isValidEmail(recoveryEmail)) {
        res.status(400).json({
          error: "Please enter a valid recovery email address.",
        });
        return;
      }
      const result = await otpStore.createChallengeAndSend({
        accountId: session.accountId,
        pendingEmail: recoveryEmail,
        purpose: "link_recovery_email",
        ipKey: getClientIp(req),
      });
      res.json(result);
    } catch (error) {
      handleOtpError(res, error, "Could not send verification code.");
    }
  });

  app.post("/api/otp/recovery-email/verify", async (req, res) => {
    try {
      const session = await otpStore.resolveSession(req.headers.authorization);
      if (!session) {
        res.status(401).json({ error: "Authentication required." });
        return;
      }
      const challengeId = typeof req.body?.challengeId === "string" ? req.body.challengeId.trim() : "";
      const otp = typeof req.body?.otp === "string" ? req.body.otp.trim() : "";
      const result = await otpStore.verifyChallenge({
        challengeId,
        otp,
        expectedPurpose: "link_recovery_email",
        expectedAccountId: session.accountId,
      });
      res.json({
        verified: true,
        maskedRecoveryEmail: maskEmail(result.account.recoveryEmail),
        recoveryEmailVerified: result.account.recoveryEmailVerified,
        message: "Recovery email verified and linked to your Study Flow account.",
      });
    } catch (error) {
      handleOtpError(res, error, "Could not verify recovery email code.");
    }
  });

  // 4. CHANGE EMAIL ADDRESS (Authenticated + Email OTP)
  app.post("/api/otp/change-email/request", async (req, res) => {
    try {
      const session = await otpStore.resolveSession(req.headers.authorization);
      if (!session) {
        res.status(401).json({ error: "Authentication required." });
        return;
      }
      const newEmail = normalizeEmail(req.body?.newEmail);
      const deliveryChannel = req.body?.deliveryChannel === "recovery" ? "recovery" : "primary";
      const result = await otpStore.createChallengeAndSend({
        accountId: session.accountId,
        purpose: "change_email",
        pendingEmail: newEmail,
        deliveryChannel,
        ipKey: getClientIp(req),
      });
      res.json(result);
    } catch (error) {
      handleOtpError(res, error, "Could not send verification code for email update.");
    }
  });

  app.post("/api/otp/change-email/verify", async (req, res) => {
    try {
      const session = await otpStore.resolveSession(req.headers.authorization);
      if (!session) {
        res.status(401).json({ error: "Authentication required." });
        return;
      }
      const challengeId = typeof req.body?.challengeId === "string" ? req.body.challengeId.trim() : "";
      const otp = typeof req.body?.otp === "string" ? req.body.otp.trim() : "";
      const result = await otpStore.verifyChallenge({
        challengeId,
        otp,
        expectedPurpose: "change_email",
        expectedAccountId: session.accountId,
      });
      res.json({
        updated: true,
        email: result.updatedEmail,
        message: `Your account email address has been updated to ${result.updatedEmail}.`,
      });
    } catch (error) {
      handleOtpError(res, error, "Could not verify code to update email.");
    }
  });

  // 5. CHANGE PASSWORD (Authenticated + Email OTP)
  app.post("/api/otp/change-password/request", async (req, res) => {
    try {
      const session = await otpStore.resolveSession(req.headers.authorization);
      if (!session) {
        res.status(401).json({ error: "Authentication required." });
        return;
      }
      const deliveryChannel = req.body?.deliveryChannel === "recovery" ? "recovery" : "primary";
      const result = await otpStore.createChallengeAndSend({
        accountId: session.accountId,
        purpose: "change_password",
        deliveryChannel,
        ipKey: getClientIp(req),
      });
      res.json(result);
    } catch (error) {
      handleOtpError(res, error, "Could not send verification code for password change.");
    }
  });

  app.post("/api/otp/change-password/verify", async (req, res) => {
    try {
      const session = await otpStore.resolveSession(req.headers.authorization);
      if (!session) {
        res.status(401).json({ error: "Authentication required." });
        return;
      }
      const challengeId = typeof req.body?.challengeId === "string" ? req.body.challengeId.trim() : "";
      const otp = typeof req.body?.otp === "string" ? req.body.otp.trim() : "";
      const result = await otpStore.verifyChallenge({
        challengeId,
        otp,
        expectedPurpose: "change_password",
        expectedAccountId: session.accountId,
      });
      res.json({
        verified: true,
        actionToken: result.grantToken,
      });
    } catch (error) {
      handleOtpError(res, error, "Could not verify the code.");
    }
  });

  app.post("/api/otp/change-password/confirm", async (req, res) => {
    try {
      const session = await otpStore.resolveSession(req.headers.authorization);
      if (!session) {
        res.status(401).json({ error: "Authentication required." });
        return;
      }
      const actionToken = typeof req.body?.actionToken === "string" ? req.body.actionToken : "";
      const newPassword = typeof req.body?.newPassword === "string" ? req.body.newPassword : "";
      const confirmPassword =
        typeof req.body?.confirmPassword === "string" ? req.body.confirmPassword : "";
      const account = await otpStore.consumePasswordGrantAndUpdate({
        grantToken: actionToken,
        expectedPurpose: "change_password",
        newPassword,
        confirmPassword,
        expectedAccountId: session.accountId,
      });
      res.json({
        updated: true,
        sessionVersion: account.sessionVersion,
        requiresRelogin: true,
        message: "Password updated securely. Please sign in again with your new password.",
      });
    } catch (error) {
      handleOtpError(res, error, "Could not update password.");
    }
  });

  // GET all tasks
  app.get("/api/tasks", async (_req, res) => {
    try {
      const tasks = await readTasks();
      res.json(tasks);
    } catch (error) {
      console.error("Failed to read tasks:", error);
      res.status(500).json({ error: "Failed to load tasks." });
    }
  });

  // POST create a task
  app.post("/api/tasks", async (req, res) => {
    try {
      const { title, course, dueDate, priority, completed, subtasks } =
        req.body ?? {};
      if (typeof title !== "string" || !title.trim()) {
        res.status(400).json({ error: "Task title is required." });
        return;
      }

      const newTask: TaskRecord = {
        id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: title.trim(),
        course:
          typeof course === "string" && course.trim()
            ? course.trim()
            : "General",
        dueDate: typeof dueDate === "string" ? dueDate.trim() : "",
        priority: normalizePriority(priority),
        completed: Boolean(completed),
        createdAt: new Date().toISOString(),
        subtasks: normalizeSubtasks(subtasks),
      };

      const tasks = await readTasks();
      const updated = [newTask, ...tasks];
      await writeTasks(updated);
      res.status(201).json(newTask);
    } catch (error) {
      console.error("Failed to create task:", error);
      res.status(500).json({ error: "Failed to create task." });
    }
  });

  // PUT update a task
  app.put("/api/tasks/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const tasks = await readTasks();
      const index = tasks.findIndex((item) => item.id === id);

      if (index === -1) {
        res.status(404).json({ error: "Task not found." });
        return;
      }

      const existing = tasks[index];
      const { title, course, dueDate, priority, completed, subtasks } =
        req.body ?? {};

      const updatedTask: TaskRecord = {
        ...existing,
        title:
          typeof title === "string" && title.trim()
            ? title.trim()
            : existing.title,
        course:
          typeof course === "string"
            ? course.trim() || "General"
            : existing.course,
        dueDate: typeof dueDate === "string" ? dueDate.trim() : existing.dueDate,
        priority:
          priority !== undefined ? normalizePriority(priority) : existing.priority,
        completed:
          typeof completed === "boolean" ? completed : existing.completed,
        subtasks:
          subtasks !== undefined
            ? normalizeSubtasks(subtasks)
            : existing.subtasks ?? [],
      };

      tasks[index] = updatedTask;
      await writeTasks(tasks);
      res.json(updatedTask);
    } catch (error) {
      console.error("Failed to update task:", error);
      res.status(500).json({ error: "Failed to update task." });
    }
  });

  // DELETE a task
  app.delete("/api/tasks/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const tasks = await readTasks();
      const filtered = tasks.filter((item) => item.id !== id);

      if (filtered.length === tasks.length) {
        res.status(404).json({ error: "Task not found." });
        return;
      }

      await writeTasks(filtered);
      res.json({ deleted: true, id });
    } catch (error) {
      console.error("Failed to delete task:", error);
      res.status(500).json({ error: "Failed to delete task." });
    }
  });

  // POST AI study planner breakdown using Gemini Interactions API
  app.post("/api/ai-planner", async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(500).json({
        error:
          "Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.",
      });
      return;
    }

    const { goal, course, deadline, dailyMinutes, existingTasks } = req.body ?? {};
    const hasExistingTasks =
      Array.isArray(existingTasks) && existingTasks.length > 0;

    if ((typeof goal !== "string" || !goal.trim()) && !hasExistingTasks) {
      res.status(400).json({
        error: "Please enter an assignment goal or select pending tasks to plan.",
      });
      return;
    }

    const todayStr = offsetDate(0);
    const targetDeadline =
      typeof deadline === "string" && deadline.trim()
        ? deadline.trim()
        : offsetDate(7);
    const courseName =
      typeof course === "string" && course.trim() ? course.trim() : "General";
    const minutesPerSession =
      typeof dailyMinutes === "number" && dailyMinutes >= 15 && dailyMinutes <= 360
        ? dailyMinutes
        : 45;

    const userPrompt = hasExistingTasks
      ? `Today's date: ${todayStr}
Preferred Study Session Length: ~${minutesPerSession} minutes per task
Pending Tasks to Schedule:
${existingTasks
  .slice(0, 12)
  .map(
    (t: { title?: string; course?: string; dueDate?: string; priority?: string }, i: number) =>
      `${i + 1}. "${t.title || "Task"}" (Course: ${t.course || "General"}, Due: ${t.dueDate || targetDeadline}, Priority: ${t.priority || "Medium"})`
  )
  .join("\n")}

Create a prioritized, day-by-day actionable study schedule of 4 to 7 focused study steps to complete these pending tasks before their due dates.`
      : `Today's date: ${todayStr}
Course / Subject: ${courseName}
Target Deadline: ${targetDeadline}
Preferred Study Session Length: ~${minutesPerSession} minutes per task
Assignment / Study Goal: ${String(goal).trim()}

Generate a realistic, chronological study plan ending on or before ${targetDeadline}.`;

    try {
      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error("AI_TIMEOUT")), 20000);
      });

      const interaction = await Promise.race([
        ai.interactions.create({
          model: "gemini-3.5-flash-lite",
          system_instruction:
            `You are an academic study planner for students. Break down assignments, projects, or pending coursework into 4 to 6 concrete daily study steps scheduled between ${todayStr} and ${targetDeadline}. Every dueDate MUST be a valid YYYY-MM-DD calendar date between ${todayStr} and ${targetDeadline}. Keep task titles short and clear (under 50 characters), avoid long paragraphs, and keep notes to a concise 4-8 word action phrase.`,
          input: userPrompt,
          generation_config: { thinking_level: "minimal" },
          store: false,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                summary: {
                  type: "string",
                  description:
                    "Short 1-line plan title (under 10 words).",
                },
                totalEstimatedMinutes: {
                  type: "integer",
                  description: "Sum of estimatedMinutes across all steps.",
                },
                steps: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      title: {
                        type: "string",
                        description: "Short, clear task name under 50 characters.",
                      },
                      course: {
                        type: "string",
                        description: "Short course code or subject name.",
                      },
                      dueDate: {
                        type: "string",
                        description: `Target completion date in YYYY-MM-DD format between ${todayStr} and ${targetDeadline}.`,
                      },
                      priority: {
                        type: "string",
                        enum: ["High", "Medium", "Low"],
                      },
                      estimatedMinutes: {
                        type: "integer",
                        description: "Estimated focus minutes for this step.",
                      },
                      notes: {
                        type: "string",
                        description: "Short 4-8 word key focus phrase (no long sentences).",
                      },
                    },
                    required: [
                      "title",
                      "course",
                      "dueDate",
                      "priority",
                      "estimatedMinutes",
                      "notes",
                    ],
                  },
                },
              },
              required: ["summary", "totalEstimatedMinutes", "steps"],
            },
          },
        }),
        timeoutPromise,
      ]);

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        throw new Error("Empty response from AI planner.");
      }

      const plan = JSON.parse(rawText);
      if (Array.isArray(plan.steps)) {
        plan.steps = plan.steps.map(
          (step: Record<string, unknown>, idx: number) => {
            const rawDate =
              typeof step.dueDate === "string" ? step.dueDate.trim() : "";
            const isValidIso = /^\d{4}-\d{2}-\d{2}$/.test(rawDate);
            return {
              ...step,
              dueDate: isValidIso ? rawDate : offsetDate(Math.min(idx + 1, 7)),
            };
          }
        );
      }
      res.json(plan);
    } catch (error: unknown) {
      console.error("AI Planner error:", error);
      const message =
        error instanceof Error ? error.message : "Failed to generate study plan.";
      if (message === "AI_TIMEOUT") {
        res.status(504).json({
          error:
            "The AI planner took too long to respond. Please try again.",
        });
        return;
      }
      if (
        message.includes("PERMISSION_DENIED") ||
        message.includes("API_KEY_INVALID")
      ) {
        res.status(403).json({
          error:
            "Invalid or unauthorized Gemini API key. Please verify your key in Settings > Secrets.",
        });
        return;
      }
      if (
        message.includes("RESOURCE_EXHAUSTED") ||
        message.includes("429") ||
        message.includes("Rate limit")
      ) {
        res.status(429).json({
          error:
            "AI rate limit reached. Please wait a moment and try again.",
        });
        return;
      }
      res.status(500).json({ error: "Could not generate study plan right now." });
    }
  });

  // DELETE all completed tasks
  app.delete("/api/tasks/completed/clear", async (_req, res) => {
    try {
      const tasks = await readTasks();
      const remaining = tasks.filter((item) => !item.completed);
      const removedCount = tasks.length - remaining.length;
      await writeTasks(remaining);
      res.json({ removedCount, remaining });
    } catch (error) {
      console.error("Failed to clear completed tasks:", error);
      res.status(500).json({ error: "Failed to clear completed tasks." });
    }
  });

  // GET focus stats
  app.get("/api/focus", async (_req, res) => {
    try {
      const stats = await readFocusStats();
      res.json(stats);
    } catch (error) {
      console.error("Failed to read focus stats:", error);
      res.status(500).json({ error: "Failed to load focus stats." });
    }
  });

  // POST log completed focus session
  app.post("/api/focus", async (req, res) => {
    try {
      const minutesRaw = req.body?.minutes;
      const minutes =
        typeof minutesRaw === "number" && minutesRaw >= 1 && minutesRaw <= 180
          ? Math.round(minutesRaw)
          : 15;

      const current = await readFocusStats();
      const updated: FocusRecord = {
        totalSessions: current.totalSessions + 1,
        totalMinutes: current.totalMinutes + minutes,
        todayDate: offsetDate(0),
        todayMinutes: current.todayMinutes + minutes,
        todaySessions: current.todaySessions + 1,
      };
      await writeFocusStats(updated);
      res.json(updated);
    } catch (error) {
      console.error("Failed to update focus stats:", error);
      res.status(500).json({ error: "Failed to save focus session." });
    }
  });

  // POST 15-Minute Sprint Strategist using Gemini Flash Lite
  app.post("/api/sprint-strategy", async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(500).json({
        error:
          "Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.",
      });
      return;
    }

    const { taskTitle, course } = req.body ?? {};
    if (typeof taskTitle !== "string" || !taskTitle.trim()) {
      res.status(400).json({ error: "Please enter or select a task first." });
      return;
    }

    try {
      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error("AI_TIMEOUT")), 20000);
      });

      const interaction = await Promise.race([
        ai.interactions.create({
          model: "gemini-3.5-flash-lite",
          system_instruction:
            "You are a pragmatic 15-Minute Task Execution Strategist for students. Analyze the given task inside a strict 15-minute window and produce a sharp, concrete, zero-fluff execution plan.",
          input: `Task: ${taskTitle.trim()}${
            typeof course === "string" && course.trim()
              ? `\nCourse / Context: ${course.trim()}`
              : ""
          }\n\nProvide a realistic 15-minute sprint plan with goalDefinition, 4 sequential timeBlocks totaling 15 minutes (e.g. 0-2 min, 2-7 min, 7-13 min, 13-15 min), firstSixtySeconds, 2-3 likely bottlenecks with quick fixes, and minimumViableOutput.`,
          generation_config: { thinking_level: "minimal" },
          store: false,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                goalDefinition: {
                  type: "string",
                  description:
                    "Clear, realistic outcome achievable within 15 minutes.",
                },
                timeBlocks: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      window: {
                        type: "string",
                        description: "Time window such as 0–3 min.",
                      },
                      action: {
                        type: "string",
                        description: "Exact concrete action for that block.",
                      },
                    },
                    required: ["window", "action"],
                  },
                },
                firstSixtySeconds: {
                  type: "string",
                  description:
                    "Single smallest zero-friction action to start immediately.",
                },
                bottlenecks: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      issue: { type: "string" },
                      quickFix: { type: "string" },
                    },
                    required: ["issue", "quickFix"],
                  },
                },
                minimumViableOutput: {
                  type: "string",
                  description:
                    "What good-enough-to-finish-on-time looks like.",
                },
              },
              required: [
                "goalDefinition",
                "timeBlocks",
                "firstSixtySeconds",
                "bottlenecks",
                "minimumViableOutput",
              ],
            },
          },
        }),
        timeoutPromise,
      ]);

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        throw new Error("Empty response from sprint strategist.");
      }

      res.json(JSON.parse(rawText));
    } catch (error: unknown) {
      console.error("Sprint strategy error:", error);
      const message =
        error instanceof Error ? error.message : "Failed to build sprint plan.";
      if (message === "AI_TIMEOUT") {
        res.status(504).json({
          error: "The sprint strategist took too long. Please try again.",
        });
        return;
      }
      if (
        message.includes("RESOURCE_EXHAUSTED") ||
        message.includes("429") ||
        message.includes("Rate limit")
      ) {
        res.status(429).json({
          error: "AI rate limit reached. Please wait a moment and try again.",
        });
        return;
      }
      res.status(500).json({ error: "Could not generate 15-minute sprint plan." });
    }
  });

  // GET all study notes
  app.get("/api/notes", async (_req, res) => {
    try {
      const notes = await readNotes();
      res.json(notes);
    } catch (error) {
      console.error("Failed to read notes:", error);
      res.status(500).json({ error: "Failed to load study notes." });
    }
  });

  // POST create a study note
  app.post("/api/notes", async (req, res) => {
    try {
      const { title, course, content } = req.body ?? {};
      if (typeof title !== "string" || !title.trim()) {
        res.status(400).json({ error: "Note title is required." });
        return;
      }
      if (typeof content !== "string" || !content.trim()) {
        res.status(400).json({ error: "Note content is required." });
        return;
      }

      const newNote: NoteRecord = {
        id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: title.trim(),
        course: typeof course === "string" && course.trim() ? course.trim() : "General",
        content: content.trim(),
        updatedAt: new Date().toISOString(),
      };

      const notes = await readNotes();
      await writeNotes([newNote, ...notes]);
      res.status(201).json(newNote);
    } catch (error) {
      console.error("Failed to create note:", error);
      res.status(500).json({ error: "Failed to save study note." });
    }
  });

  // PUT update a study note
  app.put("/api/notes/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const notes = await readNotes();
      const index = notes.findIndex((item) => item.id === id);
      if (index === -1) {
        res.status(404).json({ error: "Note not found." });
        return;
      }
      const existing = notes[index];
      const { title, course, content } = req.body ?? {};
      const updated: NoteRecord = {
        ...existing,
        title: typeof title === "string" && title.trim() ? title.trim() : existing.title,
        course: typeof course === "string" ? course.trim() || "General" : existing.course,
        content: typeof content === "string" && content.trim() ? content.trim() : existing.content,
        updatedAt: new Date().toISOString(),
      };
      notes[index] = updated;
      await writeNotes(notes);
      res.json(updated);
    } catch (error) {
      console.error("Failed to update note:", error);
      res.status(500).json({ error: "Failed to update study note." });
    }
  });

  // DELETE a study note
  app.delete("/api/notes/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const notes = await readNotes();
      const filtered = notes.filter((item) => item.id !== id);
      if (filtered.length === notes.length) {
        res.status(404).json({ error: "Note not found." });
        return;
      }
      await writeNotes(filtered);
      res.json({ deleted: true, id });
    } catch (error) {
      console.error("Failed to delete note:", error);
      res.status(500).json({ error: "Failed to delete note." });
    }
  });

  // POST generate AI flashcards from study notes or topic
  app.post("/api/flashcards", async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(500).json({
        error:
          "Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.",
      });
      return;
    }

    const { title, course, content } = req.body ?? {};
    const sourceText =
      typeof content === "string" && content.trim()
        ? content.trim()
        : typeof title === "string" && title.trim()
        ? title.trim()
        : "";

    if (!sourceText) {
      res.status(400).json({ error: "Note content or topic is required." });
      return;
    }

    try {
      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error("AI_TIMEOUT")), 20000);
      });

      const interaction = await Promise.race([
        ai.interactions.create({
          model: "gemini-3.5-flash-lite",
          system_instruction:
            "You are an academic flashcard tutor. Generate 5 to 6 crisp active-recall flashcards from the student's study notes or topic. Each flashcard must have a clear question/concept on front, a concise accurate answer on back, and a short memory hint.",
          input: `${course ? `Course: ${course}\n` : ""}${title ? `Topic: ${title}\n` : ""}Notes:\n${sourceText}`,
          generation_config: { thinking_level: "minimal" },
          store: false,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                cards: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      front: { type: "string" },
                      back: { type: "string" },
                      hint: { type: "string" },
                    },
                    required: ["front", "back", "hint"],
                  },
                },
              },
              required: ["cards"],
            },
          },
        }),
        timeoutPromise,
      ]);

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        throw new Error("Empty response from flashcard generator.");
      }

      res.json(JSON.parse(rawText));
    } catch (error: unknown) {
      console.error("Flashcards error:", error);
      const message =
        error instanceof Error ? error.message : "Failed to generate flashcards.";
      if (message === "AI_TIMEOUT") {
        res.status(504).json({
          error: "Flashcard generation timed out. Please try again.",
        });
        return;
      }
      if (
        message.includes("RESOURCE_EXHAUSTED") ||
        message.includes("429") ||
        message.includes("Rate limit")
      ) {
        res.status(429).json({
          error: "AI rate limit reached. Please wait a moment and try again.",
        });
        return;
      }
      res.status(500).json({ error: "Could not generate flashcards right now." });
    }
  });

  // POST generate AI MCQ Practice Quiz from study notes
  app.post("/api/quiz", async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(500).json({
        error:
          "Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.",
      });
      return;
    }

    const { title, course, content } = req.body ?? {};
    const sourceText =
      typeof content === "string" && content.trim()
        ? content.trim()
        : typeof title === "string" && title.trim()
        ? title.trim()
        : "";

    if (!sourceText) {
      res.status(400).json({ error: "Note content or topic is required." });
      return;
    }

    try {
      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error("AI_TIMEOUT")), 20000);
      });

      const interaction = await Promise.race([
        ai.interactions.create({
          model: "gemini-3.5-flash-lite",
          system_instruction:
            "You are a university tutor creating a quick 5-question multiple-choice practice quiz from the student's study notes. Each question must have 4 distinct options, the exact 0-based correctIndex (0 to 3), and a brief 1-sentence explanation.",
          input: `${course ? `Course: ${course}\n` : ""}${title ? `Topic: ${title}\n` : ""}Notes:\n${sourceText}`,
          generation_config: { thinking_level: "minimal" },
          store: false,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                questions: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      question: { type: "string" },
                      options: {
                        type: "array",
                        items: { type: "string" },
                      },
                      correctIndex: { type: "integer" },
                      explanation: { type: "string" },
                    },
                    required: [
                      "question",
                      "options",
                      "correctIndex",
                      "explanation",
                    ],
                  },
                },
              },
              required: ["questions"],
            },
          },
        }),
        timeoutPromise,
      ]);

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        throw new Error("Empty response from quiz generator.");
      }

      res.json(JSON.parse(rawText));
    } catch (error: unknown) {
      console.error("Quiz error:", error);
      const message =
        error instanceof Error ? error.message : "Failed to generate quiz.";
      if (message === "AI_TIMEOUT") {
        res.status(504).json({
          error: "Quiz generation timed out. Please try again.",
        });
        return;
      }
      if (
        message.includes("RESOURCE_EXHAUSTED") ||
        message.includes("429") ||
        message.includes("Rate limit")
      ) {
        res.status(429).json({
          error: "AI rate limit reached. Please wait a moment and try again.",
        });
        return;
      }
      res.status(500).json({ error: "Could not generate quiz right now." });
    }
  });

  // GET all courses & grades
  app.get("/api/courses", async (_req, res) => {
    try {
      const courses = await readCourses();
      res.json(courses);
    } catch (error) {
      console.error("Failed to read courses:", error);
      res.status(500).json({ error: "Failed to load courses." });
    }
  });

  // POST add course grade
  app.post("/api/courses", async (req, res) => {
    try {
      const { code, name, credits, score } = req.body ?? {};
      if (typeof name !== "string" || !name.trim()) {
        res.status(400).json({ error: "Course name is required." });
        return;
      }
      const parsedCredits =
        typeof credits === "number" && credits >= 0.5 && credits <= 12
          ? credits
          : 3;
      const parsedScore =
        typeof score === "number" && score >= 0 && score <= 100
          ? Math.round(score * 10) / 10
          : 85;

      const created: CourseGradeRecord = {
        id: `course-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        code: typeof code === "string" && code.trim() ? code.trim() : "GEN 101",
        name: name.trim(),
        credits: parsedCredits,
        score: parsedScore,
      };

      const courses = await readCourses();
      await writeCourses([...courses, created]);
      res.status(201).json(created);
    } catch (error) {
      console.error("Failed to create course:", error);
      res.status(500).json({ error: "Failed to save course." });
    }
  });

  // PUT update course grade
  app.put("/api/courses/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const courses = await readCourses();
      const index = courses.findIndex((c) => c.id === id);
      if (index === -1) {
        res.status(404).json({ error: "Course not found." });
        return;
      }

      const existing = courses[index];
      const { code, name, credits, score } = req.body ?? {};

      const updated: CourseGradeRecord = {
        ...existing,
        code:
          typeof code === "string" && code.trim() ? code.trim() : existing.code,
        name:
          typeof name === "string" && name.trim() ? name.trim() : existing.name,
        credits:
          typeof credits === "number" && credits >= 0.5 && credits <= 12
            ? credits
            : existing.credits,
        score:
          typeof score === "number" && score >= 0 && score <= 100
            ? Math.round(score * 10) / 10
            : existing.score,
      };

      courses[index] = updated;
      await writeCourses(courses);
      res.json(updated);
    } catch (error) {
      console.error("Failed to update course:", error);
      res.status(500).json({ error: "Failed to update course." });
    }
  });

  // DELETE course grade
  app.delete("/api/courses/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const courses = await readCourses();
      const filtered = courses.filter((c) => c.id !== id);
      if (filtered.length === courses.length) {
        res.status(404).json({ error: "Course not found." });
        return;
      }
      await writeCourses(filtered);
      res.json({ deleted: true, id });
    } catch (error) {
      console.error("Failed to delete course:", error);
      res.status(500).json({ error: "Failed to delete course." });
    }
  });

  // POST AI Doubt Solver & Lecture Summarizer
  app.post("/api/tutor", async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(500).json({
        error:
          "Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.",
      });
      return;
    }

    const { mode, course, prompt } = req.body ?? {};
    const tutorMode = mode === "summary" ? "summary" : "doubt";
    const cleanPrompt = typeof prompt === "string" ? prompt.trim() : "";
    const cleanCourse =
      typeof course === "string" && course.trim() ? course.trim() : "General";

    if (!cleanPrompt) {
      res.status(400).json({
        error:
          tutorMode === "summary"
            ? "Please paste lecture notes to summarize."
            : "Please enter a study question or concept.",
      });
      return;
    }

    try {
      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error("AI_TIMEOUT")), 28000);
      });

      const isSummary = tutorMode === "summary";
      const schema = isSummary
        ? {
            type: "object",
            properties: {
              title: { type: "string" },
              keyTakeaways: { type: "array", items: { type: "string" } },
              formulasOrTerms: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    term: { type: "string" },
                    detail: { type: "string" },
                  },
                  required: ["term", "detail"],
                },
              },
              quickRecap: { type: "string" },
            },
            required: ["title", "keyTakeaways", "formulasOrTerms", "quickRecap"],
          }
        : {
            type: "object",
            properties: {
              directAnswer: { type: "string" },
              stepByStep: { type: "array", items: { type: "string" } },
              exampleOrAnalogy: { type: "string" },
              followUpTip: { type: "string" },
            },
            required: [
              "directAnswer",
              "stepByStep",
              "exampleOrAnalogy",
              "followUpTip",
            ],
          };

      const interaction = await Promise.race([
        ai.interactions.create({
          model: "gemini-3.5-flash-lite",
          system_instruction: isSummary
            ? "Distill lecture notes into a concise title, 4-5 key takeaways, important terms/formulas, and a 2-sentence exam recap. Plain text only, no markdown asterisks."
            : "Answer the student's study doubt concisely with a directAnswer, 3-4 stepByStep points, an exampleOrAnalogy, and a short followUpTip. Plain text only.",
          input: `Course: ${cleanCourse}\n${
            isSummary ? "Notes:" : "Question:"
          } ${cleanPrompt.slice(0, 12000)}`,
          generation_config: { thinking_level: "minimal" },
          store: false,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema,
          },
        }),
        timeoutPromise,
      ]);

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        throw new Error("Empty response from AI tutor.");
      }

      res.json({ mode: tutorMode, data: JSON.parse(rawText) });
    } catch (error: unknown) {
      console.error("AI Tutor error:", error);
      const message =
        error instanceof Error ? error.message : "Failed to run AI Tutor.";
      if (message === "AI_TIMEOUT") {
        res.status(504).json({
          error: "AI Tutor took too long to respond. Please try again.",
        });
        return;
      }
      if (
        message.includes("RESOURCE_EXHAUSTED") ||
        message.includes("429") ||
        message.includes("Rate limit")
      ) {
        res.status(429).json({
          error: "AI rate limit reached. Please wait a moment and try again.",
        });
        return;
      }
      res.status(500).json({ error: "Could not complete AI Tutor request." });
    }
  });

  // Local AI Tutor history endpoints (used when signed out)
  app.get("/api/tutor/history", async (_req, res) => {
    try {
      const threads = await readTutorThreads();
      res.json(threads);
    } catch (error) {
      console.error("Failed to load tutor history:", error);
      res.status(500).json({ error: "Failed to load tutor history." });
    }
  });

  app.post("/api/tutor/history", async (req, res) => {
    try {
      const { mode, course, prompt, answer } = req.body ?? {};
      if (typeof prompt !== "string" || !prompt.trim()) {
        res.status(400).json({ error: "Prompt is required." });
        return;
      }
      if (typeof answer !== "string" || !answer.trim()) {
        res.status(400).json({ error: "Answer is required." });
        return;
      }

      const record: TutorThreadRecord = {
        id: `tutor-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        mode: mode === "summary" ? "summary" : "doubt",
        course:
          typeof course === "string" && course.trim()
            ? course.trim()
            : "General",
        prompt: prompt.trim().slice(0, 20000),
        answer: answer.trim().slice(0, 30000),
        createdAt: new Date().toISOString(),
      };

      const existing = await readTutorThreads();
      const updated = [record, ...existing].slice(0, 30);
      await writeTutorThreads(updated);
      res.status(201).json(record);
    } catch (error) {
      console.error("Failed to save tutor thread:", error);
      res.status(500).json({ error: "Failed to save tutor entry." });
    }
  });

  app.delete("/api/tutor/history/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const existing = await readTutorThreads();
      const filtered = existing.filter((item) => item.id !== id);
      await writeTutorThreads(filtered);
      res.json({ deleted: true, id });
    } catch (error) {
      console.error("Failed to delete tutor thread:", error);
      res.status(500).json({ error: "Failed to delete tutor entry." });
    }
  });

  // POST AI Study Assistant (Q&A, simple explanations, study plans, material/PDF summarization)
  app.post("/api/ai-assistant", express.json({ limit: "6mb" }), async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(500).json({
        error:
          "Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.",
      });
      return;
    }

    const { mode, subject, prompt, fileBase64, fileMimeType, fileName } = req.body ?? {};
    const validModes = ["question", "explain", "plan", "summarize"] as const;
    const assistantMode = validModes.includes(mode) ? (mode as (typeof validModes)[number]) : "question";
    const cleanSubject = typeof subject === "string" && subject.trim() ? subject.trim().slice(0, 100) : "General";
    const cleanPrompt = typeof prompt === "string" ? prompt.trim().slice(0, 20000) : "";
    const hasFile =
      typeof fileBase64 === "string" &&
      fileBase64.length > 0 &&
      typeof fileMimeType === "string" &&
      ["application/pdf", "text/plain", "text/markdown"].includes(fileMimeType);

    if (!cleanPrompt && !hasFile) {
      res.status(400).json({
        error: "Please enter a question, study notes, or upload a study file.",
      });
      return;
    }

    const systemMap: Record<typeof assistantMode, string> = {
      question:
        "You are StudyFlow AI Study Assistant, a clear and encouraging academic mentor. Answer the student's question accurately with well-structured plain sections: Direct Answer, Key Steps or Points, Concrete Example, and Quick Review Tip. Keep formatting clean and readable without excessive markdown asterisks.",
      explain:
        "You are StudyFlow AI Study Assistant. Explain the concept simply as if teaching a curious student from first principles. Include: Simple Definition, Everyday Analogy, Step-by-Step Breakdown, Common Mistake to Avoid, and 1 Quick Self-Check Question.",
      plan:
        "You are StudyFlow AI Study Assistant. Build a realistic, balanced study plan with clear daily/weekly milestones, recommended focus session lengths, revision checkpoints, and a practical exam-readiness tip.",
      summarize:
        "You are StudyFlow AI Study Assistant. Summarize the provided study material or document into: Core Overview, 5-7 Key Takeaways, Important Terms/Formulas, and 3 Likely Exam Questions to practice.",
    };

    try {
      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error("AI_TIMEOUT")), 35000);
      });

      const textInstruction =
        assistantMode === "summarize"
          ? `Subject: ${cleanSubject}\n${
              fileName ? `Document: ${String(fileName).slice(0, 120)}\n` : ""
            }${cleanPrompt || "Summarize this uploaded study material thoroughly for revision."}`
          : `Subject: ${cleanSubject}\nRequest: ${cleanPrompt}`;

      const inputContent = hasFile && fileMimeType === "application/pdf"
        ? [
            {
              type: "document" as const,
              mime_type: "application/pdf" as const,
              data: fileBase64,
            },
            {
              type: "text" as const,
              text: textInstruction,
            },
          ]
        : hasFile
          ? `${textInstruction}\n\nUploaded File Content:\n${Buffer.from(fileBase64, "base64").toString("utf-8").slice(0, 25000)}`
          : textInstruction;

      const interaction = await Promise.race([
        ai.interactions.create({
          model: "gemini-helium",
          system_instruction: systemMap[assistantMode],
          input: inputContent,
          store: false,
          generation_config: { thinking_level: "low" },
        }),
        timeoutPromise,
      ]);

      const answer = interaction.output_text?.trim();
      if (!answer) {
        throw new Error("Empty response from AI Study Assistant.");
      }

      res.json({ mode: assistantMode, subject: cleanSubject, answer });
    } catch (error: unknown) {
      console.error("AI Study Assistant error:", error);
      const message =
        error instanceof Error ? error.message : "Failed to run AI Study Assistant.";
      if (message === "AI_TIMEOUT") {
        res.status(504).json({
          error: "The assistant took too long to respond. Please try a shorter prompt or try again.",
        });
        return;
      }
      if (
        message.includes("PERMISSION_DENIED") ||
        message.includes("API_KEY_INVALID")
      ) {
        res.status(403).json({
          error: "Please check your Gemini API key in Settings > Secrets.",
        });
        return;
      }
      if (
        message.includes("RESOURCE_EXHAUSTED") ||
        message.includes("429")
      ) {
        res.status(429).json({
          error: "AI rate limit reached. Please wait a moment and try again.",
        });
        return;
      }
      res.status(500).json({ error: "Could not generate an answer right now." });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(
      express.static(distPath, {
        index: "index.html",
        maxAge: "1h",
      })
    );
    app.get("*", (req, res) => {
      if (req.path.startsWith("/api/")) {
        res.status(404).json({ error: "API route not found." });
        return;
      }
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`StudyFlow server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
