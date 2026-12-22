import React, { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
} from "lucide-react";
import OtpVerification from "./OtpVerification";
import { updateCurrentFirebasePassword } from "../firebase";

interface AccountSecurityState {
  accountId: string;
  email: string;
  maskedRecoveryEmail: string;
  hasRecoveryEmail: boolean;
  recoveryEmailVerified: boolean;
  sessionVersion: number;
  passwordUpdatedAt: string | null;
  emailUpdatedAt: string | null;
  emailConfigured: boolean;
}

interface ActiveChallenge {
  challengeId: string;
  maskedEmail: string;
  expiresAt: number;
  resendAvailableAt: number;
}

interface AccountSettingsProps {
  getAuthToken: () => Promise<string | null>;
  currentEmail?: string | null;
  variant?: "light" | "auto";
  onPasswordChanged?: () => Promise<void>;
  onEmailUpdated?: (newEmail: string) => void;
}

export default function AccountSettings({
  getAuthToken,
  currentEmail,
  variant = "auto",
  onPasswordChanged,
  onEmailUpdated,
}: AccountSettingsProps) {
  const [security, setSecurity] = useState<AccountSecurityState | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"recovery" | "email" | "password">("recovery");

  // Shared feedback
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Recovery email setup / update
  const [recoveryEmailInput, setRecoveryEmailInput] = useState("");
  const [recoveryChallenge, setRecoveryChallenge] = useState<ActiveChallenge | null>(null);

  // Change email flow
  const [newEmail, setNewEmail] = useState("");
  const [emailChannel, setEmailChannel] = useState<"primary" | "recovery">("primary");
  const [emailChallenge, setEmailChallenge] = useState<ActiveChallenge | null>(null);

  // Change password flow
  const [passwordChannel, setPasswordChannel] = useState<"primary" | "recovery">("primary");
  const [passwordChallenge, setPasswordChallenge] = useState<ActiveChallenge | null>(null);
  const [passwordActionToken, setPasswordActionToken] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);

  const loadSecurity = useCallback(async () => {
    setLoading(true);
    try {
      const token = await getAuthToken();
      if (!token) {
        setLoading(false);
        return;
      }
      const res = await fetch("/api/account/security", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = (await res.json()) as AccountSecurityState;
        setSecurity(data);
      }
    } catch {
      // Non-fatal initial fetch error
    } finally {
      setLoading(false);
    }
  }, [getAuthToken]);

  useEffect(() => {
    void loadSecurity();
  }, [loadSecurity]);

  function switchTab(next: "recovery" | "email" | "password") {
    setActiveTab(next);
    setError("");
    setNotice("");
  }

  async function authedPost(url: string, body: Record<string, unknown>) {
    const token = await getAuthToken();
    if (!token) {
      throw new Error("Your session has expired. Please sign in again.");
    }
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      throw new Error(typeof data.error === "string" ? data.error : "Request could not be completed.");
    }
    return data;
  }

  // ---- RECOVERY EMAIL FLOW ----
  async function requestRecoveryEmailOtp(e?: FormEvent) {
    e?.preventDefault();
    setError("");
    setNotice("");
    if (!recoveryEmailInput.trim()) {
      setError("Please enter a recovery email address.");
      return;
    }
    setBusy(true);
    try {
      const data = await authedPost("/api/otp/recovery-email/request", {
        recoveryEmail: recoveryEmailInput.trim(),
      });
      setRecoveryChallenge({
        challengeId: String(data.challengeId),
        maskedEmail: String(data.maskedEmail),
        expiresAt: Number(data.expiresAt),
        resendAvailableAt: Number(data.resendAvailableAt),
      });
      setNotice("A 6-digit verification code has been sent to your recovery email.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send verification code.");
    } finally {
      setBusy(false);
    }
  }

  async function verifyRecoveryEmailOtp(otp: string) {
    if (!recoveryChallenge) return;
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const data = await authedPost("/api/otp/recovery-email/verify", {
        challengeId: recoveryChallenge.challengeId,
        otp,
      });
      setRecoveryChallenge(null);
      setRecoveryEmailInput("");
      setNotice(
        typeof data.message === "string"
          ? data.message
          : "Recovery email verified and linked successfully."
      );
      await loadSecurity();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification code could not be confirmed.");
    } finally {
      setBusy(false);
    }
  }

  // ---- CHANGE EMAIL FLOW ----
  async function requestEmailChangeOtp(e?: FormEvent) {
    e?.preventDefault();
    setError("");
    setNotice("");
    if (!newEmail.trim()) {
      setError("Please enter your new email address.");
      return;
    }
    setBusy(true);
    try {
      const data = await authedPost("/api/otp/change-email/request", {
        newEmail: newEmail.trim(),
        deliveryChannel: emailChannel,
      });
      setEmailChallenge({
        challengeId: String(data.challengeId),
        maskedEmail: String(data.maskedEmail),
        expiresAt: Number(data.expiresAt),
        resendAvailableAt: Number(data.resendAvailableAt),
      });
      setNotice("A 6-digit verification code has been sent to your email address.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send verification code.");
    } finally {
      setBusy(false);
    }
  }

  async function verifyEmailChangeOtp(otp: string) {
    if (!emailChallenge) return;
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const data = await authedPost("/api/otp/change-email/verify", {
        challengeId: emailChallenge.challengeId,
        otp,
      });
      const updatedEmail = typeof data.email === "string" ? data.email : newEmail.trim();
      setEmailChallenge(null);
      setNewEmail("");
      setNotice(
        typeof data.message === "string"
          ? data.message
          : `Email address updated to ${updatedEmail}.`
      );
      onEmailUpdated?.(updatedEmail);
      await loadSecurity();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification code could not be confirmed.");
    } finally {
      setBusy(false);
    }
  }

  // ---- CHANGE PASSWORD FLOW ----
  async function requestPasswordChangeOtp() {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const data = await authedPost("/api/otp/change-password/request", {
        deliveryChannel: passwordChannel,
      });
      setPasswordChallenge({
        challengeId: String(data.challengeId),
        maskedEmail: String(data.maskedEmail),
        expiresAt: Number(data.expiresAt),
        resendAvailableAt: Number(data.resendAvailableAt),
      });
      setPasswordActionToken(null);
      setNotice("A 6-digit verification code has been sent to your email address.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send verification code.");
    } finally {
      setBusy(false);
    }
  }

  async function verifyPasswordChangeOtp(otp: string) {
    if (!passwordChallenge) return;
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const data = await authedPost("/api/otp/change-password/verify", {
        challengeId: passwordChallenge.challengeId,
        otp,
      });
      setPasswordChallenge(null);
      setPasswordActionToken(String(data.actionToken));
      setNotice("Email verified. Enter your new password below.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification code could not be confirmed.");
    } finally {
      setBusy(false);
    }
  }

  async function submitNewPassword(e: FormEvent) {
    e.preventDefault();
    if (!passwordActionToken) return;
    setError("");
    setNotice("");
    if (newPassword.length < 6) {
      setError("New password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const data = await authedPost("/api/otp/change-password/confirm", {
        actionToken: passwordActionToken,
        newPassword,
        confirmPassword,
      });

      try {
        await updateCurrentFirebasePassword(newPassword);
      } catch (fbErr) {
        console.warn("Firebase password sync skipped:", fbErr);
      }

      setPasswordActionToken(null);
      setNewPassword("");
      setConfirmPassword("");
      setNotice(
        typeof data.message === "string"
          ? data.message
          : "Password updated securely. Previous sessions have been invalidated."
      );
      await loadSecurity();
      if (onPasswordChanged) {
        window.setTimeout(() => {
          void onPasswordChanged();
        }, 1200);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update password.");
    } finally {
      setBusy(false);
    }
  }

  const isAuto = variant === "auto";
  const cardCls = isAuto
    ? "border-[#DCEBE2] bg-white text-[#252B2A] dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#F1F4F2]"
    : "border-[#DCEBE2] bg-white text-[#252B2A]";
  const inputCls = isAuto
    ? "border-[#DCEBE2] bg-[#F7F8F5] text-[#252B2A] placeholder-[#252B2A]/40 focus:border-[#16866A] focus:bg-white focus:ring-[#16866A]/20 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder-[#F1F4F2]/40 dark:focus:border-[#42C99A] dark:focus:bg-[#171C1B] dark:focus:ring-[#42C99A]/25"
    : "border-[#DCEBE2] bg-[#F7F8F5] text-[#252B2A] placeholder-[#252B2A]/40 focus:border-[#16866A] focus:bg-white focus:ring-[#16866A]/20";
  const labelCls = isAuto ? "text-[#252B2A] dark:text-[#F1F4F2]" : "text-[#252B2A]";
  const mutedCls = isAuto ? "text-[#252B2A]/65 dark:text-[#F1F4F2]/65" : "text-[#252B2A]/65";
  const tabWrapCls = isAuto
    ? "border-[#DCEBE2] bg-[#F7F8F5] dark:border-[#344B40] dark:bg-[#171C1B]"
    : "border-[#DCEBE2] bg-[#F7F8F5]";
  const tabActiveCls = isAuto
    ? "bg-white text-[#16866A] shadow-xs dark:bg-[#344B40] dark:text-[#F1F4F2]"
    : "bg-white text-[#16866A] shadow-xs";
  const tabIdleCls = isAuto
    ? "text-[#252B2A]/60 hover:text-[#252B2A] dark:text-[#F1F4F2]/60 dark:hover:text-[#F1F4F2]"
    : "text-[#252B2A]/60 hover:text-[#252B2A]";
  const subBoxCls = isAuto
    ? "border-[#DCEBE2] bg-[#F7F8F5] dark:border-[#344B40] dark:bg-[#171C1B]"
    : "border-[#DCEBE2] bg-[#F7F8F5]";
  const primaryBtnCls =
    "w-full rounded-xl bg-[#16866A] px-5 py-3 text-sm font-bold text-white shadow-[0_10px_24px_-10px_rgba(22,134,106,0.45)] transition-all hover:bg-[#127058] disabled:opacity-50 dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#35B588]";

  return (
    <div className={`rounded-3xl border p-6 sm:p-7 shadow-[0_20px_50px_-24px_rgba(22,134,106,0.16)] transition-colors duration-300 ${cardCls}`}>
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#DCEBE2] pb-5 dark:border-[#344B40]">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#16866A] dark:text-[#42C99A]">
            <ShieldCheck className="h-4 w-4" />
            <span>Account Security &amp; Email OTP</span>
          </div>
          <h3 className="mt-1 font-display text-xl font-extrabold tracking-tight">
            Account Settings
          </h3>
          <p className={`mt-1 text-xs ${mutedCls}`}>
            Manage your recovery email and verify email or password changes with a 6-digit email OTP.
          </p>
        </div>

        <div className={`rounded-xl border px-3.5 py-2 text-xs ${subBoxCls}`}>
          <p className={mutedCls}>Recovery Email</p>
          <p className="mt-0.5 font-mono font-bold">
            {loading
              ? "Loading..."
              : security?.hasRecoveryEmail
              ? security.maskedRecoveryEmail
              : "Not set yet"}
          </p>
        </div>
      </div>

      {/* Friendly non-technical availability banner when email verification service is unavailable */}
      {!loading && security && !security.emailConfigured && (
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#D5B46A]/50 bg-[#D5B46A]/15 px-3.5 py-3 text-xs text-[#252B2A] dark:border-[#D5B46A]/40 dark:bg-[#D5B46A]/15 dark:text-[#F1F4F2]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#9A7B36] dark:text-[#D5B46A]" />
          <span>
            Email verification is temporarily unavailable right now. Please try again later.
          </span>
        </div>
      )}

      {/* Section Tabs */}
      <div className={`mt-5 grid grid-cols-3 gap-1 rounded-2xl border p-1 ${tabWrapCls}`}>
        <button
          type="button"
          onClick={() => switchTab("recovery")}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2 px-2 text-xs font-bold transition-all ${
            activeTab === "recovery" ? tabActiveCls : tabIdleCls
          }`}
        >
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Recovery Email</span>
        </button>
        <button
          type="button"
          onClick={() => switchTab("email")}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2 px-2 text-xs font-bold transition-all ${
            activeTab === "email" ? tabActiveCls : tabIdleCls
          }`}
        >
          <Mail className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Change Email</span>
        </button>
        <button
          type="button"
          onClick={() => switchTab("password")}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2 px-2 text-xs font-bold transition-all ${
            activeTab === "password" ? tabActiveCls : tabIdleCls
          }`}
        >
          <KeyRound className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Change Password</span>
        </button>
      </div>

      {/* Inline Feedback (when not inside OtpVerification step which shows its own) */}
      {!recoveryChallenge && !emailChallenge && !passwordChallenge && (
        <>
          {error && (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-500/40 dark:bg-rose-950/50 dark:text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
              <span>{error}</span>
            </div>
          )}
          {notice && (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#DCEBE2] bg-[#DCEBE2]/45 px-3.5 py-2.5 text-xs font-medium text-[#16866A] dark:border-[#344B40] dark:bg-[#344B40]/60 dark:text-[#42C99A]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#16866A] dark:text-[#42C99A]" />
              <span>{notice}</span>
            </div>
          )}
        </>
      )}

      {/* TAB 1: RECOVERY EMAIL */}
      {activeTab === "recovery" && (
        <div className="mt-5 space-y-4">
          {security?.hasRecoveryEmail && !recoveryChallenge && (
            <div className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs ${subBoxCls}`}>
              <div>
                <p className={mutedCls}>Registered Recovery Email</p>
                <p className="mt-0.5 font-mono text-sm font-bold">{security.maskedRecoveryEmail}</p>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  security.recoveryEmailVerified
                    ? "bg-[#DCEBE2] text-[#16866A] dark:bg-[#344B40] dark:text-[#42C99A]"
                    : "bg-[#D5B46A]/25 text-[#8A6D2B] dark:bg-[#D5B46A]/20 dark:text-[#D5B46A]"
                }`}
              >
                {security.recoveryEmailVerified ? "OTP Verified" : "Pending OTP"}
              </span>
            </div>
          )}

          {recoveryChallenge ? (
            <OtpVerification
              targetEmail={recoveryChallenge.maskedEmail}
              expiresAt={recoveryChallenge.expiresAt}
              resendAvailableAt={recoveryChallenge.resendAvailableAt}
              busy={busy}
              error={error}
              notice={notice}
              submitLabel="Verify Recovery Email"
              variant={variant}
              onVerify={verifyRecoveryEmailOtp}
              onResend={() => requestRecoveryEmailOtp()}
              onCancel={() => {
                setRecoveryChallenge(null);
                setError("");
                setNotice("");
              }}
            />
          ) : (
            <form onSubmit={(e) => void requestRecoveryEmailOtp(e)} className="space-y-4">
              <div>
                <label className={`mb-1.5 block text-xs font-semibold ${labelCls}`}>
                  {security?.hasRecoveryEmail ? "Update Recovery Email Address" : "Add Recovery Email Address"}
                </label>
                <input
                  type="email"
                  required
                  value={recoveryEmailInput}
                  onChange={(e) => setRecoveryEmailInput(e.target.value)}
                  placeholder="backup@gmail.com"
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-sm shadow-2xs focus:outline-none focus:ring-2 ${inputCls}`}
                />
                <p className={`mt-1.5 text-xs ${mutedCls}`}>
                  Used to recover your account email via 6-digit OTP if you forget it.
                </p>
              </div>
              <button
                type="submit"
                disabled={busy}
                className={primaryBtnCls}
              >
                {busy ? "Sending Code..." : "Send Verification Code"}
              </button>
            </form>
          )}
        </div>
      )}

      {/* TAB 2: CHANGE EMAIL ADDRESS */}
      {activeTab === "email" && (
        <div className="mt-5 space-y-4">
          <div className={`rounded-2xl border px-4 py-3 text-xs ${subBoxCls}`}>
            <p className={mutedCls}>Current Email Address</p>
            <p className="mt-0.5 font-mono text-sm font-semibold">
              {security?.email || currentEmail || "—"}
            </p>
          </div>

          {emailChallenge ? (
            <OtpVerification
              targetEmail={emailChallenge.maskedEmail}
              expiresAt={emailChallenge.expiresAt}
              resendAvailableAt={emailChallenge.resendAvailableAt}
              busy={busy}
              error={error}
              notice={notice}
              submitLabel="Verify Code & Update Email"
              variant={variant}
              onVerify={verifyEmailChangeOtp}
              onResend={() => requestEmailChangeOtp()}
              onCancel={() => {
                setEmailChallenge(null);
                setError("");
                setNotice("");
              }}
            />
          ) : (
            <form onSubmit={(e) => void requestEmailChangeOtp(e)} className="space-y-4">
              <div>
                <label className={`mb-1.5 block text-xs font-semibold ${labelCls}`}>
                  New Email Address
                </label>
                <input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="new.email@university.edu"
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-sm shadow-2xs focus:outline-none focus:ring-2 ${inputCls}`}
                />
              </div>

              {security?.hasRecoveryEmail && (
                <div>
                  <label className={`mb-1.5 block text-xs font-semibold ${labelCls}`}>
                    Send OTP To
                  </label>
                  <select
                    value={emailChannel}
                    onChange={(e) => setEmailChannel(e.target.value as "primary" | "recovery")}
                    className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 ${inputCls}`}
                  >
                    <option value="primary">
                      Primary Email ({security.email || currentEmail})
                    </option>
                    <option value="recovery">
                      Recovery Email ({security.maskedRecoveryEmail})
                    </option>
                  </select>
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className={primaryBtnCls}
              >
                {busy ? "Sending Code..." : "Send Verification Code"}
              </button>
            </form>
          )}
        </div>
      )}

      {/* TAB 3: CHANGE PASSWORD */}
      {activeTab === "password" && (
        <div className="mt-5 space-y-4">
          {passwordActionToken ? (
            <form onSubmit={(e) => void submitNewPassword(e)} className="space-y-4">
              <div>
                <label className={`mb-1.5 flex items-center gap-1.5 text-xs font-semibold ${labelCls}`}>
                  <Lock className="h-3.5 w-3.5 text-[#16866A] dark:text-[#42C99A]" />
                  New Password
                </label>
                <div className="relative">
                  <input
                    type={showPasswords ? "text" : "password"}
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className={`w-full rounded-xl border py-2.5 pl-3.5 pr-10 text-sm shadow-2xs focus:outline-none focus:ring-2 ${inputCls}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasswords((v) => !v)}
                    aria-label={showPasswords ? "Hide password" : "Show password"}
                    className="absolute right-3 top-2.5 text-[#252B2A]/45 hover:text-[#252B2A] dark:text-[#F1F4F2]/45 dark:hover:text-[#F1F4F2]"
                  >
                    {showPasswords ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className={`mb-1.5 block text-xs font-semibold ${labelCls}`}>
                  Confirm New Password
                </label>
                <input
                  type={showPasswords ? "text" : "password"}
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-sm shadow-2xs focus:outline-none focus:ring-2 ${inputCls}`}
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className={primaryBtnCls}
              >
                {busy ? "Updating Password..." : "Update Password Securely"}
              </button>
            </form>
          ) : passwordChallenge ? (
            <OtpVerification
              targetEmail={passwordChallenge.maskedEmail}
              expiresAt={passwordChallenge.expiresAt}
              resendAvailableAt={passwordChallenge.resendAvailableAt}
              busy={busy}
              error={error}
              notice={notice}
              submitLabel="Verify Code & Continue"
              variant={variant}
              onVerify={verifyPasswordChangeOtp}
              onResend={requestPasswordChangeOtp}
              onCancel={() => {
                setPasswordChallenge(null);
                setError("");
                setNotice("");
              }}
            />
          ) : (
            <div className="space-y-4">
              {security?.hasRecoveryEmail && (
                <div>
                  <label className={`mb-1.5 block text-xs font-semibold ${labelCls}`}>
                    Send Verification Code To
                  </label>
                  <select
                    value={passwordChannel}
                    onChange={(e) => setPasswordChannel(e.target.value as "primary" | "recovery")}
                    className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 ${inputCls}`}
                  >
                    <option value="primary">
                      Primary Email ({security.email || currentEmail})
                    </option>
                    <option value="recovery">
                      Recovery Email ({security.maskedRecoveryEmail})
                    </option>
                  </select>
                </div>
              )}

              <div className={`rounded-2xl border px-4 py-3 text-xs ${subBoxCls}`}>
                <p className={mutedCls}>
                  We will send a 6-digit verification code to your selected email address. After updating your password, older sessions are invalidated automatically.
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void requestPasswordChangeOtp()}
                className={primaryBtnCls}
              >
                {busy ? "Sending Code..." : "Send Email OTP to Change Password"}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
