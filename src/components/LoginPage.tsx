import React, { useEffect, useRef, useState, type FormEvent } from "react";
import type { User } from "firebase/auth";
import {
  LogIn,
  LogOut,
  Mail,
  Lock,
  Eye,
  EyeOff,
  UserCheck,
  CheckCircle2,
  AlertCircle,
  LayoutDashboard,
  Minus,
  Maximize2,
  Minimize2,
  X,
  ArrowRight,
  CalendarDays,
  CheckSquare,
  TrendingUp,
  Sun,
  Moon,
  ShieldCheck,
} from "lucide-react";
import studyFlowSplitEditorial from "../assets/images/studyflow_split_editorial_1797698642101.jpg";
import OtpVerification from "./OtpVerification";
import AccountSettings from "./AccountSettings";

interface ForgotChallengeState {
  challengeId: string;
  maskedEmail: string;
  expiresAt: number;
  resendAvailableAt: number;
}

interface LoginPageProps {
  user: User | null;
  displayEmail?: string | null;
  authBusy: boolean;
  apiError: string;
  setApiError: (err: string) => void;
  authNotice: string;
  setAuthNotice: (notice: string) => void;
  onSignInWithGoogle: () => Promise<void>;
  onSignInWithApple: () => Promise<void>;
  onEmailAuth: (
    mode: "signin" | "signup",
    email: string,
    pass: string,
    recoveryMeta?: { recoveryEmail?: string }
  ) => Promise<void>;
  onSignOut: () => Promise<void> | void;
  onForceSignOut?: () => Promise<void>;
  onGoToDashboard: () => void;
  getAuthToken: () => Promise<string | null>;
  onEmailUpdated?: (newEmail: string) => void;
  darkMode?: boolean;
  onToggleTheme?: () => void;
  isMaximized?: boolean;
  onMinimizeWindow?: () => void;
  onToggleMaximize?: () => void;
  onCloseWindow?: () => void;
}

const FEATURE_HIGHLIGHTS = [
  {
    id: "planning",
    title: "Smart Planning",
    description: "Classes, schedules, and deadlines in one calm view.",
    icon: CalendarDays,
  },
  {
    id: "tracking",
    title: "Task Tracking",
    description: "Clear checklists with priorities and due-date reminders.",
    icon: CheckSquare,
  },
  {
    id: "progress",
    title: "Daily Progress",
    description: "Build consistent study momentum day after day.",
    icon: TrendingUp,
  },
];

export default function LoginPage({
  user,
  displayEmail,
  authBusy,
  apiError,
  setApiError,
  authNotice,
  setAuthNotice,
  onSignInWithGoogle,
  onSignInWithApple,
  onEmailAuth,
  onSignOut,
  onForceSignOut,
  onGoToDashboard,
  getAuthToken,
  onEmailUpdated,
  darkMode = false,
  onToggleTheme,
  isMaximized = false,
  onMinimizeWindow,
  onToggleMaximize,
  onCloseWindow,
}: LoginPageProps) {
  const [authMode, setAuthMode] = useState<"signin" | "signup" | "forgot">("signin");
  const [recoveryType, setRecoveryType] = useState<"password" | "email">("password");
  const [forgotStep, setForgotStep] = useState<"input" | "otp" | "reset" | "found_email">("input");
  const [otpBusy, setOtpBusy] = useState(false);

  const [email, setEmail] = useState("");
  const [recoveryEmail, setRecoveryEmail] = useState("");
  const [recoveredAccountEmail, setRecoveredAccountEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [forgotChallenge, setForgotChallenge] = useState<ForgotChallengeState | null>(null);
  const [resetToken, setResetToken] = useState<string | null>(null);

  const [emailConfigured, setEmailConfigured] = useState<boolean | null>(null);

  const authCardRef = useRef<HTMLDivElement | null>(null);
  const emailInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/otp/config-status")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { emailConfigured?: boolean } | null) => {
        if (active && data && typeof data.emailConfigured === "boolean") {
          setEmailConfigured(data.emailConfigured);
        }
      })
      .catch(() => {
        // Ignore initial availability check error
      });
    return () => {
      active = false;
    };
  }, []);

  function resetForgotState() {
    setForgotStep("input");
    setForgotChallenge(null);
    setResetToken(null);
    setRecoveredAccountEmail("");
    setPassword("");
    setConfirmPassword("");
  }

  function switchAuthMode(
    next: "signin" | "signup" | "forgot",
    nextRecoveryType?: "password" | "email"
  ) {
    setAuthMode(next);
    setApiError("");
    setAuthNotice("");
    if (nextRecoveryType) {
      setRecoveryType(nextRecoveryType);
    }
    if (next !== "forgot") {
      resetForgotState();
    } else {
      setForgotStep("input");
      setForgotChallenge(null);
      setResetToken(null);
      setRecoveredAccountEmail("");
    }
  }

  function switchRecoveryType(nextType: "password" | "email") {
    setRecoveryType(nextType);
    setApiError("");
    setAuthNotice("");
    resetForgotState();
  }

  function focusAuthCard(mode?: "signin" | "signup" | "forgot") {
    if (mode) {
      switchAuthMode(mode);
    }
    authCardRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    window.setTimeout(() => {
      emailInputRef.current?.focus({ preventScroll: true });
    }, 300);
  }

  async function requestForgotOtp(e?: FormEvent) {
    e?.preventDefault();
    setApiError("");
    setAuthNotice("");

    const isForgotEmail = recoveryType === "email";
    const targetInput = isForgotEmail ? recoveryEmail.trim() : email.trim();

    if (!targetInput) {
      setApiError(
        isForgotEmail
          ? "Please enter your registered recovery email address."
          : "Please enter your registered email address."
      );
      return;
    }

    setOtpBusy(true);
    try {
      const endpoint = isForgotEmail
        ? "/api/otp/forgot-email/request"
        : "/api/otp/forgot-password/request";
      const payload = isForgotEmail
        ? { recoveryEmail: targetInput }
        : { email: targetInput };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        setApiError(
          typeof data.error === "string"
            ? data.error
            : "Could not send verification code right now."
        );
        return;
      }
      setForgotChallenge({
        challengeId: String(data.challengeId),
        maskedEmail: String(data.maskedEmail),
        expiresAt: Number(data.expiresAt),
        resendAvailableAt: Number(data.resendAvailableAt),
      });
      setForgotStep("otp");
      setAuthNotice(
        isForgotEmail
          ? "A 6-digit verification code has been sent to your recovery email."
          : "A 6-digit verification code has been sent to your registered email address."
      );
    } catch {
      setApiError("Could not connect to send the verification code. Please try again.");
    } finally {
      setOtpBusy(false);
    }
  }

  async function verifyForgotOtp(otp: string) {
    if (!forgotChallenge) return;
    setApiError("");
    setAuthNotice("");
    setOtpBusy(true);

    const isForgotEmail = recoveryType === "email";

    try {
      const endpoint = isForgotEmail
        ? "/api/otp/forgot-email/verify"
        : "/api/otp/forgot-password/verify";

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challengeId: forgotChallenge.challengeId,
          otp,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        setApiError(
          typeof data.error === "string"
            ? data.error
            : "Verification code could not be confirmed."
        );
        return;
      }

      setForgotChallenge(null);

      if (isForgotEmail) {
        const found = typeof data.accountEmail === "string" ? data.accountEmail : "";
        setRecoveredAccountEmail(found);
        setForgotStep("found_email");
        setAuthNotice(
          typeof data.message === "string"
            ? data.message
            : "Recovery email verified. Your registered email address is shown below."
        );
      } else {
        setResetToken(String(data.resetToken));
        setForgotStep("reset");
        setPassword("");
        setConfirmPassword("");
        setAuthNotice("Email verified. Create your new password below.");
      }
    } catch {
      setApiError("Could not verify your code right now. Please try again.");
    } finally {
      setOtpBusy(false);
    }
  }

  async function submitForgotReset(e: FormEvent) {
    e.preventDefault();
    setApiError("");
    setAuthNotice("");
    if (!resetToken) {
      setApiError("Verification session expired. Please request a new code.");
      setForgotStep("input");
      return;
    }
    if (password.length < 6) {
      setApiError("New password must be at least 6 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setApiError("Passwords do not match.");
      return;
    }
    setOtpBusy(true);
    try {
      const res = await fetch("/api/otp/forgot-password/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resetToken,
          newPassword: password,
          confirmPassword,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        setApiError(
          typeof data.error === "string" ? data.error : "Could not update password."
        );
        return;
      }
      if (typeof data.email === "string" && data.email) {
        setEmail(data.email);
      }
      resetForgotState();
      setAuthMode("signin");
      setAuthNotice(
        typeof data.message === "string"
          ? data.message
          : "Password updated successfully! Sign in with your new password."
      );
    } catch {
      setApiError("Could not reset password right now. Please try again.");
    } finally {
      setOtpBusy(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setApiError("");
    setAuthNotice("");

    if (authMode === "forgot") {
      if (forgotStep === "input") {
        await requestForgotOtp();
      } else if (forgotStep === "reset") {
        await submitForgotReset(e);
      }
      return;
    }

    if (!email.trim()) {
      setApiError("Please enter your email address.");
      return;
    }

    if (!password.trim()) {
      setApiError("Please enter your password.");
      return;
    }

    if (authMode === "signup") {
      if (password.length < 6) {
        setApiError("Password must be at least 6 characters.");
        return;
      }
      if (password !== confirmPassword) {
        setApiError("Passwords do not match.");
        return;
      }
      if (
        recoveryEmail.trim() &&
        recoveryEmail.trim().toLowerCase() === email.trim().toLowerCase()
      ) {
        setApiError("Recovery email must be different from your primary email address.");
        return;
      }
      await onEmailAuth("signup", email.trim(), password, {
        recoveryEmail: recoveryEmail.trim() || undefined,
      });
      return;
    }

    await onEmailAuth("signin", email.trim(), password);
  }

  const themeToggleButton = onToggleTheme ? (
    <button
      type="button"
      onClick={onToggleTheme}
      aria-label={darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
      title={darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
      className="group relative flex h-9 items-center gap-2 rounded-xl border border-[#DCEBE2] bg-white px-2.5 text-xs font-semibold text-[#252B2A] shadow-xs transition-all duration-200 hover:border-[#16866A] hover:bg-[#DCEBE2]/40 dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#F1F4F2] dark:hover:border-[#42C99A] dark:hover:bg-[#344B40]/60 whitespace-nowrap shrink-0"
    >
      <span className="relative flex h-4 w-4 items-center justify-center">
        <Sun
          className={`h-4 w-4 text-[#D5B46A] transition-all duration-300 ${
            darkMode
              ? "rotate-90 scale-0 opacity-0 absolute"
              : "rotate-0 scale-100 opacity-100"
          }`}
        />
        <Moon
          className={`h-4 w-4 text-[#42C99A] transition-all duration-300 ${
            darkMode
              ? "rotate-0 scale-100 opacity-100"
              : "-rotate-90 scale-0 opacity-0 absolute"
          }`}
        />
      </span>
      <span className="hidden md:inline">{darkMode ? "Dark" : "Light"}</span>
    </button>
  ) : null;

  const windowControls =
    onMinimizeWindow || onToggleMaximize || onCloseWindow ? (
      <div
        className="flex items-center gap-1 rounded-xl border border-[#DCEBE2] bg-white/90 p-1 shadow-xs backdrop-blur-md transition-colors duration-200 dark:border-[#344B40] dark:bg-[#222A28]/90"
        role="group"
        aria-label="Window controls"
      >
        {onMinimizeWindow && (
          <button
            type="button"
            onClick={onMinimizeWindow}
            aria-label="Minimize window"
            title="Minimize"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[#252B2A]/65 transition-colors hover:bg-[#DCEBE2]/50 hover:text-[#252B2A] dark:text-[#F1F4F2]/70 dark:hover:bg-[#344B40] dark:hover:text-[#F1F4F2]"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
        )}
        {onToggleMaximize && (
          <button
            type="button"
            onClick={onToggleMaximize}
            aria-label={isMaximized ? "Restore window" : "Maximize window"}
            title={isMaximized ? "Restore" : "Maximize"}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[#252B2A]/65 transition-colors hover:bg-[#DCEBE2]/60 hover:text-[#16866A] dark:text-[#F1F4F2]/70 dark:hover:bg-[#344B40] dark:hover:text-[#42C99A]"
          >
            {isMaximized ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
        )}
        {onCloseWindow && (
          <button
            type="button"
            onClick={onCloseWindow}
            aria-label="Close window"
            title="Close"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[#252B2A]/65 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:text-[#F1F4F2]/70 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    ) : null;

  // Dual-theme Pearl/Sage Light & Charcoal/Emerald Dark ambient backdrop
  const balancedBackground = (
    <div className="fixed inset-0 z-0 overflow-hidden pointer-events-none bg-gradient-to-br from-[#F7F8F5] via-[#F2F5F1] to-[#DCEBE2]/60 transition-colors duration-300 dark:from-[#171C1B] dark:via-[#1B2220] dark:to-[#131817]">
      <div className="absolute -top-32 -left-24 h-[32rem] w-[32rem] rounded-full bg-white/85 blur-[110px] transition-colors duration-500 dark:bg-[#42C99A]/10" />
      <div className="absolute top-1/4 right-[-8rem] h-[30rem] w-[30rem] rounded-full bg-[#DCEBE2]/55 blur-[120px] transition-colors duration-500 dark:bg-[#344B40]/30" />
      <div className="absolute bottom-[-8rem] left-1/3 h-[26rem] w-[26rem] rounded-full bg-[#D5B46A]/15 blur-[110px] transition-colors duration-500 dark:bg-[#D5B46A]/10" />
    </div>
  );

  const brandLockup = (
    <div className="flex items-center gap-3 min-w-0">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#16866A] via-[#13745B] to-[#0E5643] font-display text-sm font-extrabold text-white shadow-[0_6px_16px_-6px_rgba(22,134,106,0.45)] dark:from-[#42C99A] dark:to-[#249972] dark:text-[#171C1B]">
        SF
      </div>
      <div className="flex items-center gap-3 min-w-0">
        <span className="font-display text-lg font-extrabold tracking-tight text-[#252B2A] transition-colors duration-200 dark:text-[#F1F4F2] whitespace-nowrap shrink-0">
          Study Flow
        </span>
        <span className="hidden sm:inline-block h-4 w-px bg-[#DCEBE2] dark:bg-[#344B40] shrink-0" />
        <span className="hidden sm:inline-block text-xs font-medium text-[#252B2A]/65 transition-colors duration-200 dark:text-[#F1F4F2]/65 whitespace-nowrap">
          Make Every Moment Count
        </span>
      </div>
    </div>
  );

  // Signed-in account profile + Email OTP Account Settings
  if (user) {
    return (
      <div className="relative min-h-screen w-full overflow-x-hidden text-[#252B2A] transition-colors duration-300 dark:text-[#F1F4F2] font-sans">
        {balancedBackground}

        <div className="relative z-10 flex min-h-screen w-full flex-col justify-between px-4 py-4 sm:px-8 lg:px-10">
          <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 rounded-2xl border border-[#DCEBE2] bg-white/90 px-4 py-3 shadow-[0_8px_28px_-14px_rgba(22,134,106,0.12)] backdrop-blur-xl transition-colors duration-300 dark:border-[#344B40] dark:bg-[#222A28]/90 sm:px-6">
            {brandLockup}
            <div className="flex items-center gap-2.5 sm:gap-3">
              {themeToggleButton}
              {windowControls}
            </div>
          </header>

          <main className="mx-auto my-auto w-full max-w-4xl space-y-5 py-8">
            <div className="overflow-hidden rounded-[26px] border border-[#DCEBE2] bg-white p-7 text-[#252B2A] shadow-[0_24px_60px_-24px_rgba(22,134,106,0.18)] transition-colors duration-300 dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#F1F4F2] dark:shadow-[0_24px_60px_-24px_rgba(0,0,0,0.6)] sm:p-8">
              <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-5">
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || "User Avatar"}
                      className="h-16 w-16 rounded-2xl border-2 border-[#16866A]/40 object-cover shadow-md dark:border-[#42C99A]/50"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#16866A] font-display text-2xl font-bold text-white shadow-md dark:bg-[#42C99A] dark:text-[#171C1B]">
                      {(user.displayName?.[0] || user.email?.[0] || "S").toUpperCase()}
                    </div>
                  )}
                  <div>
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#16866A] dark:text-[#42C99A]">
                      <UserCheck className="h-3.5 w-3.5" />
                      <span>Signed In</span>
                    </div>
                    <h2 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-[#252B2A] dark:text-[#F1F4F2]">
                      Hello, {user.displayName || "Student"}
                    </h2>
                    <p className="mt-0.5 font-mono text-xs text-[#252B2A]/65 dark:text-[#F1F4F2]/70">
                      {displayEmail || user.email}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={onGoToDashboard}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#16866A] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#127058] active:scale-[0.98] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#35B588] whitespace-nowrap"
                  >
                    <LayoutDashboard className="h-4 w-4" />
                    Open Workspace
                  </button>
                  <button
                    type="button"
                    onClick={onSignOut}
                    disabled={authBusy}
                    className="inline-flex items-center gap-2 rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-4 py-2.5 text-xs font-semibold text-[#252B2A] transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:hover:border-rose-500/50 dark:hover:bg-rose-950/50 dark:hover:text-rose-300 whitespace-nowrap"
                  >
                    <LogOut className="h-4 w-4" />
                    {authBusy ? "Signing out..." : "Sign Out"}
                  </button>
                </div>
              </div>
            </div>

            <AccountSettings
              getAuthToken={getAuthToken}
              currentEmail={displayEmail || user.email}
              variant="auto"
              onEmailUpdated={onEmailUpdated}
              onPasswordChanged={onForceSignOut || (() => Promise.resolve(onSignOut()))}
            />
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden text-[#252B2A] transition-colors duration-300 dark:text-[#F1F4F2] font-sans selection:bg-[#DCEBE2] selection:text-[#16866A] dark:selection:bg-[#344B40] dark:selection:text-[#42C99A]">
      {balancedBackground}

      <div className="relative z-10 flex min-h-screen w-full flex-col px-4 py-4 sm:px-8 lg:px-10">
        {/* Clean Minimal Top Bar */}
        <header className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4 rounded-2xl border border-[#DCEBE2] bg-white/85 px-4 py-3 shadow-[0_8px_28px_-16px_rgba(22,134,106,0.14)] backdrop-blur-xl transition-colors duration-300 dark:border-[#344B40] dark:bg-[#222A28]/90 sm:px-6">
          {brandLockup}

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => focusAuthCard("signin")}
              className="hidden sm:inline-flex items-center rounded-xl px-3.5 py-2 text-xs font-semibold text-[#252B2A]/75 transition-colors hover:bg-[#DCEBE2]/50 hover:text-[#16866A] dark:text-[#F1F4F2]/80 dark:hover:bg-[#344B40]/70 dark:hover:text-[#42C99A] whitespace-nowrap shrink-0"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => focusAuthCard("signup")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#16866A] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-all duration-200 hover:bg-[#127058] active:scale-[0.98] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#35B588] whitespace-nowrap shrink-0"
            >
              <span>Get Started</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            {themeToggleButton}
            {windowControls}
          </div>
        </header>

        {/* Balanced Split-Screen Main Container */}
        <main className="mx-auto flex w-full max-w-7xl flex-1 items-center pt-5 pb-1 sm:pt-6 sm:pb-2">
          <div className="grid w-full grid-cols-1 items-stretch overflow-hidden rounded-[28px] border border-[#DCEBE2] bg-white shadow-[0_28px_72px_-28px_rgba(22,134,106,0.2)] backdrop-blur-xl transition-all duration-300 dark:border-[#344B40] dark:bg-[#222A28] dark:shadow-[0_28px_72px_-24px_rgba(0,0,0,0.65)] lg:grid-cols-12">
            {/* LEFT SECTION — Pearl White (Light) / Elevated Graphite (Dark) Editorial Showcase */}
            <section
              aria-label="Study Flow overview"
              className="flex flex-col justify-between gap-7 bg-gradient-to-br from-[#FFFFFF] via-[#F7F8F5] to-[#DCEBE2]/45 p-7 text-[#252B2A] transition-colors duration-300 sm:p-9 lg:col-span-6 lg:p-10 xl:col-span-7 dark:from-[#222A28] dark:via-[#1D2523] dark:to-[#171C1B] dark:text-[#F1F4F2]"
            >
              <div className="space-y-4">
                <p className="text-xs font-semibold tracking-wide text-[#16866A] dark:text-[#42C99A]">
                  Student Productivity Workspace
                </p>

                <h1 className="font-display text-4xl font-extrabold leading-[1.04] tracking-[-0.03em] text-[#252B2A] dark:text-[#F1F4F2] text-balance sm:text-5xl xl:text-[3.5rem]">
                  HELLO<span className="text-[#D5B46A]">,</span>
                </h1>

                <p className="max-w-xl font-display text-base font-medium leading-relaxed text-[#252B2A]/75 dark:text-[#F1F4F2]/75 sm:text-lg">
                  Dream Big. Stay Focused. Make Every Day Count.
                </p>
              </div>

              {/* Editorial Studio Workspace Illustration */}
              <div className="relative overflow-hidden rounded-2xl border border-[#DCEBE2] bg-[#F7F8F5] shadow-[0_18px_40px_-22px_rgba(22,134,106,0.22)] dark:border-[#344B40] dark:bg-[#171C1B]">
                <div className="aspect-[16/10] w-full overflow-hidden">
                  <img
                    src={studyFlowSplitEditorial}
                    alt="Minimal student desk workspace displaying a calm task timeline, notebook, mug, and diffused daylight"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover object-center transition-transform duration-700 hover:scale-[1.02] dark:brightness-90 dark:contrast-105"
                  />
                </div>
              </div>

              {/* Minimal Feature Highlights */}
              <div className="grid grid-cols-1 gap-5 border-t border-[#DCEBE2] pt-6 dark:border-[#344B40] sm:grid-cols-3">
                {FEATURE_HIGHLIGHTS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div key={item.id} className="space-y-2">
                      <div className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#DCEBE2] bg-white text-[#16866A] shadow-2xs dark:border-[#344B40] dark:bg-[#2A3532] dark:text-[#42C99A]">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div>
                        <h2 className="font-display text-sm font-bold text-[#252B2A] dark:text-[#F1F4F2]">
                          {item.title}
                        </h2>
                        <p className="mt-0.5 text-xs leading-relaxed text-[#252B2A]/68 dark:text-[#F1F4F2]/68">
                          {item.description}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* RIGHT SECTION — Refined Emerald-Charcoal Gradient + Dual-Theme Readable Login Card */}
            <section
              ref={authCardRef}
              id="auth-card"
              aria-label="Account sign in"
              className="relative flex flex-col justify-center overflow-hidden bg-gradient-to-br from-[#1C2A26] via-[#21342E] to-[#174639] p-6 transition-colors duration-300 dark:from-[#171C1B] dark:via-[#1B2421] dark:to-[#222A28] sm:p-9 lg:col-span-6 lg:p-10 xl:col-span-5"
            >
              {/* Subtle sage & champagne gold ambient glow */}
              <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-[#42C99A]/15 blur-3xl" />
              <div className="pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-[#D5B46A]/12 blur-3xl" />

              <div className="relative z-10 mx-auto w-full max-w-md space-y-5">
                {/* Panel Heading */}
                <div className="space-y-1.5 text-[#F1F4F2]">
                  <p className="text-xs font-semibold tracking-wide text-[#D5B46A]">
                    {authMode === "signup"
                      ? "Create Account"
                      : authMode === "forgot"
                        ? "Email OTP Recovery"
                        : "Welcome Back"}
                  </p>
                  <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-[1.7rem]">
                    {authMode === "signup"
                      ? "Start your calm study space"
                      : authMode === "forgot"
                        ? recoveryType === "email"
                          ? "Recover Account Email"
                          : "Reset with Email OTP"
                        : "Sign in to Study Flow"}
                  </h2>
                  <p className="text-xs leading-relaxed text-[#F1F4F2]/75">
                    {authMode === "signup"
                      ? "Optionally add a recovery email to find your account or verify security updates."
                      : authMode === "forgot"
                        ? forgotStep === "otp"
                          ? recoveryType === "email"
                            ? "Enter the 6-digit verification code sent to your recovery email. Codes expire in 5 minutes."
                            : "Enter the 6-digit verification code sent to your registered email address. Codes expire in 5 minutes."
                          : forgotStep === "reset"
                            ? "Your email is verified. Set a strong new password below."
                            : forgotStep === "found_email"
                              ? "Your recovery email is verified. Use your registered account email below to sign in."
                              : recoveryType === "email"
                                ? "Enter your registered recovery email address to receive a 6-digit verification code."
                                : "Enter your registered email address to receive a 6-digit password reset code."
                        : "Manage assignments, schedules, and daily progress in one place."}
                  </p>
                </div>

                {/* High-Contrast Login Card (Pure White in Light Mode, Dark Graphite in Dark Mode) */}
                <div className="rounded-2xl border border-white/90 bg-white p-5 text-[#252B2A] shadow-[0_22px_50px_-18px_rgba(0,0,0,0.4)] backdrop-blur-xl transition-colors duration-300 dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#F1F4F2] sm:p-6">
                  {/* Mode Switch Tabs */}
                  <div className="mb-5 flex items-center rounded-xl bg-[#F7F8F5] p-1 border border-[#DCEBE2]/70 dark:border-[#344B40] dark:bg-[#171C1B]">
                    <button
                      type="button"
                      onClick={() => switchAuthMode("signin")}
                      className={`flex-1 rounded-lg py-2 text-xs font-semibold transition-all duration-150 whitespace-nowrap ${
                        authMode === "signin"
                          ? "bg-white text-[#16866A] shadow-xs dark:bg-[#344B40] dark:text-[#F1F4F2]"
                          : "text-[#252B2A]/60 hover:text-[#252B2A] dark:text-[#F1F4F2]/60 dark:hover:text-[#F1F4F2]"
                      }`}
                    >
                      Sign In
                    </button>
                    <button
                      type="button"
                      onClick={() => switchAuthMode("signup")}
                      className={`flex-1 rounded-lg py-2 text-xs font-semibold transition-all duration-150 whitespace-nowrap ${
                        authMode === "signup"
                          ? "bg-white text-[#16866A] shadow-xs dark:bg-[#344B40] dark:text-[#F1F4F2]"
                          : "text-[#252B2A]/60 hover:text-[#252B2A] dark:text-[#F1F4F2]/60 dark:hover:text-[#F1F4F2]"
                      }`}
                    >
                      Register
                    </button>
                    <button
                      type="button"
                      onClick={() => switchAuthMode("forgot")}
                      className={`flex-1 rounded-lg py-2 text-xs font-semibold transition-all duration-150 whitespace-nowrap ${
                        authMode === "forgot"
                          ? "bg-white text-[#16866A] shadow-xs dark:bg-[#344B40] dark:text-[#F1F4F2]"
                          : "text-[#252B2A]/60 hover:text-[#252B2A] dark:text-[#F1F4F2]/60 dark:hover:text-[#F1F4F2]"
                      }`}
                    >
                      Reset OTP
                    </button>
                  </div>

                  {/* Forgot Password vs Forgot Email Sub-Switcher */}
                  {authMode === "forgot" && forgotStep === "input" && (
                    <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] p-1 dark:border-[#344B40] dark:bg-[#171C1B]">
                      <button
                        type="button"
                        onClick={() => switchRecoveryType("password")}
                        className={`rounded-lg py-1.5 text-xs font-semibold transition-all ${
                          recoveryType === "password"
                            ? "bg-white text-[#16866A] shadow-2xs dark:bg-[#344B40] dark:text-[#F1F4F2]"
                            : "text-[#252B2A]/60 hover:text-[#252B2A] dark:text-[#F1F4F2]/60 dark:hover:text-[#F1F4F2]"
                        }`}
                      >
                        Forgot Password
                      </button>
                      <button
                        type="button"
                        onClick={() => switchRecoveryType("email")}
                        className={`rounded-lg py-1.5 text-xs font-semibold transition-all ${
                          recoveryType === "email"
                            ? "bg-white text-[#16866A] shadow-2xs dark:bg-[#344B40] dark:text-[#F1F4F2]"
                            : "text-[#252B2A]/60 hover:text-[#252B2A] dark:text-[#F1F4F2]/60 dark:hover:text-[#F1F4F2]"
                        }`}
                      >
                        Forgot Email
                      </button>
                    </div>
                  )}

                  {/* Friendly non-technical availability notice when Email OTP is unavailable */}
                  {authMode === "forgot" && emailConfigured === false && (
                    <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-[#D5B46A]/50 bg-[#D5B46A]/15 px-3.5 py-2.5 text-xs font-medium text-[#252B2A] dark:border-[#D5B46A]/40 dark:bg-[#D5B46A]/15 dark:text-[#F1F4F2]">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#9A7B36] dark:text-[#D5B46A]" />
                      <span>
                        Email verification is temporarily unavailable right now. Please try again later.
                      </span>
                    </div>
                  )}

                  {/* Forgot Flow Step 2: 6-Digit Email OTP Verification */}
                  {authMode === "forgot" && forgotStep === "otp" && forgotChallenge ? (
                    <OtpVerification
                      targetEmail={forgotChallenge.maskedEmail}
                      expiresAt={forgotChallenge.expiresAt}
                      resendAvailableAt={forgotChallenge.resendAvailableAt}
                      busy={otpBusy}
                      error={apiError}
                      notice={authNotice}
                      submitLabel={
                        recoveryType === "email" ? "Verify & Reveal Email" : "Verify Code"
                      }
                      variant="auto"
                      onVerify={verifyForgotOtp}
                      onResend={() => requestForgotOtp()}
                      onCancel={() => {
                        setForgotChallenge(null);
                        setForgotStep("input");
                        setApiError("");
                        setAuthNotice("");
                      }}
                    />
                  ) : authMode === "forgot" && forgotStep === "found_email" && recoveredAccountEmail ? (
                    <div className="space-y-4">
                      {authNotice && (
                        <div className="flex items-start gap-2.5 rounded-xl border border-[#DCEBE2] bg-[#DCEBE2]/45 px-3.5 py-2.5 text-xs font-medium text-[#16866A] dark:border-[#344B40] dark:bg-[#344B40]/60 dark:text-[#42C99A]">
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#16866A] dark:text-[#42C99A]" />
                          <span>{authNotice}</span>
                        </div>
                      )}

                      <div className="rounded-2xl border border-[#DCEBE2] bg-[#F7F8F5] p-4 text-center dark:border-[#344B40] dark:bg-[#171C1B]">
                        <p className="text-xs font-medium text-[#252B2A]/65 dark:text-[#F1F4F2]/65">
                          Your Registered Study Flow Email
                        </p>
                        <p className="mt-1.5 break-all font-mono text-sm font-bold text-[#252B2A] dark:text-[#F1F4F2]">
                          {recoveredAccountEmail}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setEmail(recoveredAccountEmail);
                          resetForgotState();
                          setAuthMode("signin");
                          setAuthNotice("Your account email has been filled in below.");
                        }}
                        className="w-full rounded-xl bg-[#16866A] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_10px_24px_-10px_rgba(22,134,106,0.45)] transition-all duration-200 hover:bg-[#127058] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#35B588]"
                      >
                        Continue to Sign In
                      </button>
                    </div>
                  ) : (
                    <>
                      {apiError && (
                        <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-500/40 dark:bg-rose-950/50 dark:text-rose-200">
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                          <span>{apiError}</span>
                        </div>
                      )}

                      {authNotice && (
                        <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-[#DCEBE2] bg-[#DCEBE2]/45 px-3.5 py-2.5 text-xs font-medium text-[#16866A] dark:border-[#344B40] dark:bg-[#344B40]/60 dark:text-[#42C99A]">
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#16866A] dark:text-[#42C99A]" />
                          <span>{authNotice}</span>
                        </div>
                      )}

                      <form onSubmit={handleSubmit} className="space-y-3.5">
                        {/* Primary Email Input (Sign In, Register, Forgot Password input) */}
                        {(authMode !== "forgot" ||
                          (forgotStep === "input" && recoveryType === "password")) && (
                          <div>
                            <div className="mb-1.5 flex items-center justify-between gap-2">
                              <label className="flex items-center gap-1.5 text-xs font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                                <Mail className="h-3.5 w-3.5 text-[#16866A] dark:text-[#42C99A]" />
                                {authMode === "forgot" ? "Registered Email Address" : "Email Address"}
                              </label>
                              {authMode === "signin" && (
                                <button
                                  type="button"
                                  onClick={() => switchAuthMode("forgot", "email")}
                                  className="text-xs font-semibold text-[#16866A] transition-colors hover:text-[#116B54] dark:text-[#42C99A] dark:hover:text-[#68DBB3]"
                                >
                                  Forgot Email?
                                </button>
                              )}
                            </div>
                            <input
                              ref={emailInputRef}
                              type="email"
                              required
                              value={email}
                              onChange={(e) => setEmail(e.target.value)}
                              placeholder="you@university.edu"
                              className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] placeholder-[#252B2A]/40 transition-colors focus:border-[#16866A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16866A]/20 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder-[#F1F4F2]/40 dark:focus:border-[#42C99A] dark:focus:bg-[#171C1B] dark:focus:ring-[#42C99A]/25"
                            />
                          </div>
                        )}

                        {/* Recovery Email Input (Optional during Register, Required on Forgot Email) */}
                        {(authMode === "signup" ||
                          (authMode === "forgot" &&
                            forgotStep === "input" &&
                            recoveryType === "email")) && (
                          <div>
                            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                              <ShieldCheck className="h-3.5 w-3.5 text-[#16866A] dark:text-[#42C99A]" />
                              {authMode === "signup"
                                ? "Recovery Email Address (Optional)"
                                : "Registered Recovery Email Address"}
                            </label>
                            <input
                              type="email"
                              required={authMode === "forgot" && recoveryType === "email"}
                              value={recoveryEmail}
                              onChange={(e) => setRecoveryEmail(e.target.value)}
                              placeholder="backup@gmail.com"
                              className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] placeholder-[#252B2A]/40 transition-colors focus:border-[#16866A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16866A]/20 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder-[#F1F4F2]/40 dark:focus:border-[#42C99A] dark:focus:bg-[#171C1B] dark:focus:ring-[#42C99A]/25"
                            />
                          </div>
                        )}

                        {(authMode !== "forgot" || forgotStep === "reset") && (
                          <div>
                            <div className="mb-1.5 flex items-center justify-between gap-2">
                              <label className="flex items-center gap-1.5 text-xs font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                                <Lock className="h-3.5 w-3.5 text-[#16866A] dark:text-[#42C99A]" />
                                {authMode === "forgot" ? "New Password" : "Password"}
                              </label>
                              {authMode === "signin" && (
                                <button
                                  type="button"
                                  onClick={() => switchAuthMode("forgot", "password")}
                                  className="text-xs font-semibold text-[#16866A] transition-colors hover:text-[#116B54] dark:text-[#42C99A] dark:hover:text-[#68DBB3]"
                                >
                                  Forgot Password?
                                </button>
                              )}
                            </div>
                            <div className="relative">
                              <input
                                type={showPassword ? "text" : "password"}
                                required
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="••••••••"
                                className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] py-2.5 pl-3.5 pr-10 text-sm text-[#252B2A] placeholder-[#252B2A]/40 transition-colors focus:border-[#16866A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16866A]/20 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder-[#F1F4F2]/40 dark:focus:border-[#42C99A] dark:focus:bg-[#171C1B] dark:focus:ring-[#42C99A]/25"
                              />
                              <button
                                type="button"
                                onClick={() => setShowPassword(!showPassword)}
                                aria-label={showPassword ? "Hide password" : "Show password"}
                                className="absolute right-3 top-2.5 text-[#252B2A]/45 transition-colors hover:text-[#252B2A] dark:text-[#F1F4F2]/45 dark:hover:text-[#F1F4F2]"
                              >
                                {showPassword ? (
                                  <EyeOff className="h-4 w-4" />
                                ) : (
                                  <Eye className="h-4 w-4" />
                                )}
                              </button>
                            </div>
                          </div>
                        )}

                        {(authMode === "signup" ||
                          (authMode === "forgot" && forgotStep === "reset")) && (
                          <div>
                            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                              <Lock className="h-3.5 w-3.5 text-[#16866A] dark:text-[#42C99A]" />
                              {authMode === "forgot"
                                ? "Confirm New Password"
                                : "Confirm Password"}
                            </label>
                            <input
                              type={showPassword ? "text" : "password"}
                              required
                              value={confirmPassword}
                              onChange={(e) => setConfirmPassword(e.target.value)}
                              placeholder="••••••••"
                              className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] placeholder-[#252B2A]/40 transition-colors focus:border-[#16866A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16866A]/20 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder-[#F1F4F2]/40 dark:focus:border-[#42C99A] dark:focus:bg-[#171C1B] dark:focus:ring-[#42C99A]/25"
                            />
                          </div>
                        )}

                        <button
                          type="submit"
                          disabled={authBusy || otpBusy}
                          className="mt-1 w-full rounded-xl bg-[#16866A] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_10px_24px_-10px_rgba(22,134,106,0.45)] transition-all duration-200 hover:bg-[#127058] active:scale-[0.99] disabled:opacity-50 dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#35B588]"
                        >
                          {authBusy || otpBusy
                            ? "Please wait..."
                            : authMode === "signup"
                              ? "Create Study Flow Account"
                              : authMode === "forgot"
                                ? forgotStep === "reset"
                                  ? "Update Password"
                                  : "Send 6-Digit Email OTP"
                                : "Sign In to Workspace"}
                        </button>
                      </form>
                    </>
                  )}

                  {/* Social Auth */}
                  {authMode !== "forgot" && (
                    <>
                      <div className="relative my-4 text-center">
                        <div className="absolute inset-0 flex items-center">
                          <div className="w-full border-t border-[#DCEBE2] dark:border-[#344B40]" />
                        </div>
                        <span className="relative bg-white px-3 text-[11px] font-medium text-[#252B2A]/50 transition-colors duration-300 dark:bg-[#222A28] dark:text-[#F1F4F2]/55">
                          or continue with
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={onSignInWithGoogle}
                          disabled={authBusy}
                          className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2.5 text-xs font-semibold text-[#252B2A] transition-colors hover:border-[#16866A] hover:bg-[#DCEBE2]/50 disabled:opacity-60 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:hover:border-[#42C99A] dark:hover:bg-[#344B40]/60 whitespace-nowrap"
                        >
                          <LogIn className="h-3.5 w-3.5 text-[#16866A] dark:text-[#42C99A]" />
                          Google
                        </button>

                        <button
                          type="button"
                          onClick={onSignInWithApple}
                          disabled={authBusy}
                          className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2.5 text-xs font-semibold text-[#252B2A] transition-colors hover:border-[#16866A] hover:bg-[#DCEBE2]/50 disabled:opacity-60 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:hover:border-[#42C99A] dark:hover:bg-[#344B40]/60 whitespace-nowrap"
                        >
                          <svg className="h-3.5 w-3.5 fill-current text-[#252B2A] dark:text-[#F1F4F2]" viewBox="0 0 24 24">
                            <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.31c.65-.79 1.09-1.89.97-2.99-.96.04-2.12.64-2.79 1.43-.6.7-1.12 1.82-.98 2.91 1.08.08 2.15-.53 2.8-1.35z" />
                          </svg>
                          Apple
                        </button>
                      </div>
                    </>
                  )}

                  <p className="mt-4 text-center text-xs text-[#252B2A]/65 dark:text-[#F1F4F2]/65">
                    {authMode === "signin" ? (
                      <>
                        New to Study Flow?{" "}
                        <button
                          type="button"
                          onClick={() => switchAuthMode("signup")}
                          className="font-semibold text-[#16866A] transition-colors hover:text-[#116B54] dark:text-[#42C99A] dark:hover:text-[#68DBB3]"
                        >
                          Create an account
                        </button>
                      </>
                    ) : (
                      <>
                        Already have an account?{" "}
                        <button
                          type="button"
                          onClick={() => switchAuthMode("signin")}
                          className="font-semibold text-[#16866A] transition-colors hover:text-[#116B54] dark:text-[#42C99A] dark:hover:text-[#68DBB3]"
                        >
                          Sign in
                        </button>
                      </>
                    )}
                  </p>
                </div>

                {/* Quiet Security Note */}
                <div className="flex items-center justify-center gap-2 text-[11px] font-medium text-[#F1F4F2]/80">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#D5B46A]" />
                  <span>Protected with 6-digit Email OTP verification</span>
                </div>
              </div>
            </section>
          </div>
        </main>
      </div>
    </div>
  );
}
