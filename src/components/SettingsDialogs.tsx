import React, { useState, type FormEvent } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Info,
  Laptop,
  LogOut,
  RefreshCw,
  Shield,
  Smartphone,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { LoginSessionInfo } from "../types";

export function SettingsModalShell({
  open,
  title,
  subtitle,
  onClose,
  maxWidthClass = "max-w-lg",
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  maxWidthClass?: string;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={`max-h-[88vh] w-full ${maxWidthClass} flex flex-col overflow-hidden rounded-3xl border border-[#DCEBE2] bg-white shadow-[0_24px_70px_-20px_rgba(23,28,27,0.35)] dark:border-[#344B40] dark:bg-[#222A28]`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#DCEBE2]/70 px-6 py-4 dark:border-[#344B40]">
          <div>
            <h2 className="font-display text-lg font-bold tracking-tight text-[#252B2A] dark:text-[#F1F4F2]">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-xl p-1.5 text-[#5D6B67] transition-colors hover:bg-[#F7F8F5] hover:text-[#252B2A] dark:text-[#9DB0AA] dark:hover:bg-[#344B40]/60 dark:hover:text-[#F1F4F2]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </div>
  );
}

export function ActiveSessionsModal({
  open,
  sessions,
  loading,
  revokingId,
  onRefresh,
  onRevoke,
  onLogoutAll,
  onClose,
}: {
  open: boolean;
  sessions: LoginSessionInfo[];
  loading: boolean;
  revokingId: string | null;
  onRefresh: () => void;
  onRevoke: (sessionId: string) => void;
  onLogoutAll: () => void;
  onClose: () => void;
}) {
  return (
    <SettingsModalShell
      open={open}
      onClose={onClose}
      title="Active Login Sessions"
      subtitle="Devices and browsers currently signed in to your Study Flow account."
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-medium text-[#5D6B67] dark:text-[#9DB0AA]">
            {sessions.length} active {sessions.length === 1 ? "session" : "sessions"}
          </p>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-1.5 text-xs font-semibold text-[#252B2A] transition-colors hover:bg-[#DCEBE2]/50 disabled:opacity-50 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:hover:bg-[#344B40]/60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        {sessions.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#DCEBE2] bg-[#F7F8F5] p-6 text-center text-xs text-[#5D6B67] dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#9DB0AA]">
            No active session records found for this account yet.
          </div>
        ) : (
          <div className="space-y-2.5">
            {sessions.map((sess) => {
              const isMobile = /iPhone|Android|iPad/i.test(sess.os);
              return (
                <div
                  key={sess.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[#DCEBE2] bg-[#F7F8F5] p-3.5 dark:border-[#344B40] dark:bg-[#171C1B]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#DCEBE2] text-[#16866A] dark:bg-[#344B40] dark:text-[#42C99A]">
                      {isMobile ? (
                        <Smartphone className="h-5 w-5" />
                      ) : (
                        <Laptop className="h-5 w-5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                          {sess.deviceLabel}
                        </p>
                        {sess.isCurrent && (
                          <span className="rounded-full bg-[#DCEBE2] px-2 py-0.5 text-[10px] font-bold text-[#16866A] dark:bg-[#344B40] dark:text-[#42C99A]">
                            This device
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
                        {sess.ipAddress} · Last active{" "}
                        {new Date(sess.lastActiveAt).toLocaleString()}
                      </p>
                    </div>
                  </div>

                  {!sess.isCurrent && (
                    <button
                      type="button"
                      disabled={revokingId === sess.id}
                      onClick={() => onRevoke(sess.id)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-50 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {revokingId === sess.id ? "Revoking..." : "Revoke"}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div className="border-t border-[#DCEBE2]/70 pt-4 dark:border-[#344B40]">
          <button
            type="button"
            onClick={onLogoutAll}
            className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700 transition-colors hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/70"
          >
            <LogOut className="h-4 w-4" />
            Logout from All Devices
          </button>
        </div>
      </div>
    </SettingsModalShell>
  );
}

export function LogoutAllConfirmModal({
  open,
  busy,
  onConfirm,
  onClose,
}: {
  open: boolean;
  busy: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <SettingsModalShell
      open={open}
      onClose={onClose}
      title="Logout from All Devices?"
      maxWidthClass="max-w-md"
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-2xl border border-[#D5B46A]/40 bg-[#FAF3DF] p-3.5 text-xs leading-relaxed text-[#6E541B] dark:border-[#D5B46A]/30 dark:bg-[#2F2A1D] dark:text-[#F1E1B8]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B08A38] dark:text-[#D5B46A]" />
          <span>
            This will immediately revoke every active Study Flow session across all browsers and
            devices, including this one. You will need to sign in again.
          </span>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="rounded-xl border border-[#DCEBE2] bg-white px-4 py-2 text-sm font-medium text-[#252B2A] hover:bg-[#F7F8F5] dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
          >
            <LogOut className="h-4 w-4" />
            {busy ? "Signing out..." : "Logout All Devices"}
          </button>
        </div>
      </div>
    </SettingsModalShell>
  );
}

export function AppInfoModal({
  mode,
  onClose,
}: {
  mode: "about" | "version" | "privacy" | "terms" | null;
  onClose: () => void;
}) {
  if (!mode) return null;

  const meta = {
    about: {
      title: "About Study Flow",
      subtitle: "Student Productivity & Academic Ecosystem",
    },
    version: {
      title: "App Version",
      subtitle: "Study Flow v2.5.0 · Release Information",
    },
    privacy: {
      title: "Privacy Policy",
      subtitle: "How Study Flow handles and protects your academic data",
    },
    terms: {
      title: "Terms & Conditions",
      subtitle: "Guidelines for using Study Flow",
    },
  }[mode];

  return (
    <SettingsModalShell open title={meta.title} subtitle={meta.subtitle} onClose={onClose}>
      {mode === "about" && (
        <div className="space-y-4 text-sm text-[#5D6B67] dark:text-[#9DB0AA]">
          <div className="flex items-center gap-3.5 rounded-2xl bg-[#DCEBE2]/75 p-4 dark:bg-[#171C1B]">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#16866A] font-display text-lg font-extrabold text-white shadow-sm dark:bg-[#42C99A] dark:text-[#171C1B]">
              SF
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-[#252B2A] dark:text-[#F1F4F2]">
                Study Flow
              </h3>
              <p className="text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
                Version 2.5.0 · Calm Focus & Academic Planning
              </p>
            </div>
          </div>
          <p className="leading-relaxed">
            Study Flow is designed to help students organize coursework, classes, exam schedules,
            study goals, flashcards, and focus sessions in one calm, clutter-free workspace.
          </p>
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-2xl border border-[#DCEBE2] bg-[#F7F8F5] p-3 dark:border-[#344B40] dark:bg-[#171C1B]">
              <Sparkles className="mb-1 h-4 w-4 text-[#16866A] dark:text-[#42C99A]" />
              <p className="font-semibold text-[#252B2A] dark:text-[#F1F4F2]">Smart Planning</p>
              <p className="mt-0.5 text-[#5D6B67] dark:text-[#9DB0AA]">
                Tasks, timetables, exams, and AI study guidance
              </p>
            </div>
            <div className="rounded-2xl border border-[#DCEBE2] bg-[#F7F8F5] p-3 dark:border-[#344B40] dark:bg-[#171C1B]">
              <Shield className="mb-1 h-4 w-4 text-[#B08A38] dark:text-[#D5B46A]" />
              <p className="font-semibold text-[#252B2A] dark:text-[#F1F4F2]">Account Security</p>
              <p className="mt-0.5 text-[#5D6B67] dark:text-[#9DB0AA]">
                Email OTP verification & session management
              </p>
            </div>
          </div>
        </div>
      )}

      {mode === "version" && (
        <div className="space-y-4 text-sm text-[#5D6B67] dark:text-[#9DB0AA]">
          <div className="rounded-2xl border border-[#DCEBE2] bg-[#F7F8F5] p-4 dark:border-[#344B40] dark:bg-[#171C1B]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#5D6B67] dark:text-[#9DB0AA]">
                Current Release
              </span>
              <span className="rounded-full bg-[#DCEBE2] px-2.5 py-0.5 text-xs font-bold text-[#16866A] dark:bg-[#344B40] dark:text-[#42C99A]">
                Up to date
              </span>
            </div>
            <p className="mt-1 font-display text-2xl font-extrabold text-[#252B2A] dark:text-[#F1F4F2]">
              v2.5.0
            </p>
            <p className="mt-0.5 font-mono text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
              Build 2026.12 · Web Workspace
            </p>
          </div>
          <div className="space-y-2 text-xs">
            <p className="font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
              What&apos;s New in v2.5.0
            </p>
            <ul className="list-disc space-y-1.5 pl-4 text-[#5D6B67] dark:text-[#9DB0AA]">
              <li>Android-style unified Settings experience with live search.</li>
              <li>Real Email OTP verification for password reset, recovery, and email updates.</li>
              <li>Custom study goals, notification preferences, font sizing, and languages.</li>
              <li>Active device session tracking with remote sign-out controls.</li>
            </ul>
          </div>
        </div>
      )}

      {mode === "privacy" && (
        <div className="space-y-3.5 text-xs leading-relaxed text-[#5D6B67] dark:text-[#9DB0AA]">
          <div className="flex items-center gap-2 text-sm font-bold text-[#252B2A] dark:text-[#F1F4F2]">
            <Info className="h-4 w-4 text-[#16866A] dark:text-[#42C99A]" />
            <span>Your Privacy Matters</span>
          </div>
          <p>
            <strong>1. Data We Store:</strong> Study Flow stores the academic tasks, timetables,
            notes, grades, preferences, and account details (name, email, optional recovery email,
            and optional phone number) that you explicitly provide.
          </p>
          <p>
            <strong>2. Security & Encryption:</strong> Passwords and verification codes are hashed
            with strong cryptographic functions and are never exposed in plaintext. Active sessions
            can be inspected or revoked anytime in Privacy &amp; Security.
          </p>
          <p>
            <strong>3. No Unauthorized Selling:</strong> Your personal study records and contact
            details are never sold or shared with third-party advertisers.
          </p>
          <p>
            <strong>4. Control & Deletion:</strong> You can update your profile, revoke device
            sessions, sign out from all devices, or export your task history as CSV at any time.
          </p>
        </div>
      )}

      {mode === "terms" && (
        <div className="space-y-3.5 text-xs leading-relaxed text-[#5D6B67] dark:text-[#9DB0AA]">
          <p>
            <strong>1. Acceptable Use:</strong> Study Flow is provided as an academic planning and
            personal productivity workspace. You agree to use the service responsibly and safeguard
            your sign-in credentials.
          </p>
          <p>
            <strong>2. Account Responsibility:</strong> Keep your primary email and recovery email
            accurate so Email OTP security verification and account recovery work reliably.
          </p>
          <p>
            <strong>3. Study Content & AI Tools:</strong> Study plans, flashcards, and tutor
            suggestions are study aids designed to support learning. Always verify critical
            submission deadlines and exam instructions with your institution.
          </p>
          <p>
            <strong>4. Service Availability:</strong> We aim for reliable cloud synchronization and
            continuous availability, and may roll out feature improvements from time to time.
          </p>
        </div>
      )}
    </SettingsModalShell>
  );
}

const FAQS = [
  {
    q: "How does Email OTP verification work?",
    a: "When you reset your password, change your email, or recover your account, Study Flow sends a single-use 6-digit code valid for 5 minutes to your verified email or recovery email.",
  },
  {
    q: "How do Daily Study Goal and Weekly Target update my Dashboard?",
    a: "Your Daily Study Goal and Weekly Study Target in Study Preferences immediately update your progress targets and reminder schedule across the workspace.",
  },
  {
    q: "How do I sign out of a lost or shared device?",
    a: "Open Privacy & Security → Active Login Sessions to revoke an individual device, or tap Logout from All Devices to invalidate every active session immediately.",
  },
];

export function HelpSupportModal({
  open,
  signedIn,
  getAuthToken,
  onSuccess,
  onClose,
}: {
  open: boolean;
  signedIn: boolean;
  getAuthToken: () => Promise<string | null>;
  onSuccess: (message: string) => void;
  onClose: () => void;
}) {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [category, setCategory] = useState("Account & Login");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ticketConfirmation, setTicketConfirmation] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setTicketConfirmation("");
    if (!signedIn) {
      setError("Please sign in to submit a support request.");
      return;
    }
    setBusy(true);
    try {
      const token = await getAuthToken();
      if (!token) {
        throw new Error("Please sign in again to submit a support request.");
      }
      const res = await fetch("/api/support", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ category, subject, message }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        message?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Could not submit support request.");
      }
      const msg = data.message || "Support request submitted.";
      setTicketConfirmation(msg);
      setSubject("");
      setMessage("");
      onSuccess(msg);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit support request.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SettingsModalShell
      open={open}
      onClose={onClose}
      title="Help & Support"
      subtitle="Answers to common questions and direct support"
    >
      <div className="space-y-5">
        <div>
          <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#5D6B67] dark:text-[#9DB0AA]">
            <HelpCircle className="h-3.5 w-3.5 text-[#16866A] dark:text-[#42C99A]" />
            Frequently Asked Questions
          </p>
          <div className="divide-y divide-[#DCEBE2]/70 rounded-2xl border border-[#DCEBE2] bg-[#F7F8F5] dark:divide-[#344B40] dark:border-[#344B40] dark:bg-[#171C1B]">
            {FAQS.map((item, idx) => {
              const expanded = openFaq === idx;
              return (
                <div key={item.q} className="p-3.5">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(expanded ? null : idx)}
                    className="flex w-full items-center justify-between gap-2 text-left text-xs font-semibold text-[#252B2A] dark:text-[#F1F4F2]"
                  >
                    <span>{item.q}</span>
                    {expanded ? (
                      <ChevronUp className="h-4 w-4 shrink-0 text-[#5D6B67] dark:text-[#9DB0AA]" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0 text-[#5D6B67] dark:text-[#9DB0AA]" />
                    )}
                  </button>
                  {expanded && (
                    <p className="mt-2 text-xs leading-relaxed text-[#5D6B67] dark:text-[#9DB0AA]">
                      {item.a}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3 border-t border-[#DCEBE2]/70 pt-4 dark:border-[#344B40]">
          <p className="text-xs font-bold uppercase tracking-wider text-[#5D6B67] dark:text-[#9DB0AA]">
            Contact Support
          </p>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-200">
              {error}
            </div>
          )}
          {ticketConfirmation && (
            <div className="flex items-start gap-2 rounded-xl border border-[#16866A]/30 bg-[#DCEBE2] px-3 py-2 text-xs text-[#252B2A] dark:border-[#42C99A]/30 dark:bg-[#344B40] dark:text-[#F1F4F2]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#16866A] dark:text-[#42C99A]" />
              <span>{ticketConfirmation}</span>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
              Topic
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-xl border border-[#DCEBE2] bg-white px-3 py-2 text-xs text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
            >
              <option value="Account & Login">Account &amp; Login</option>
              <option value="Email OTP Verification">Email OTP Verification</option>
              <option value="Tasks & Sync">Tasks &amp; Cloud Sync</option>
              <option value="Feature Feedback">Feature Feedback</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
              Subject
            </label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={120}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Brief summary of your issue"
              className="w-full rounded-xl border border-[#DCEBE2] bg-white px-3 py-2 text-xs text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
              Message
            </label>
            <textarea
              required
              minLength={10}
              maxLength={2000}
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Describe what happened or how we can help..."
              className="w-full rounded-xl border border-[#DCEBE2] bg-white px-3 py-2 text-xs text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-[#16866A] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#127058] disabled:opacity-60 dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589]"
          >
            {busy ? "Sending..." : "Send Support Request"}
          </button>
        </form>
      </div>
    </SettingsModalShell>
  );
}
