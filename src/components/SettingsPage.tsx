import React, { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { User } from "firebase/auth";
import {
  AlertCircle,
  Bell,
  BellRing,
  CalendarClock,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileText,
  Globe,
  HelpCircle,
  Info,
  KeyRound,
  Languages,
  LayoutGrid,
  Lock,
  LogOut,
  Mail,
  MailCheck,
  MonitorSmartphone,
  Moon,
  Palette,
  Phone,
  Search,
  Shield,
  ShieldCheck,
  Sliders,
  Sparkles,
  Sun,
  Target,
  Trash2,
  Type,
  Upload,
  User as UserIcon,
  UserCheck,
  X,
} from "lucide-react";
import OtpVerification from "./OtpVerification";
import {
  ActiveSessionsModal,
  AppInfoModal,
  HelpSupportModal,
  LogoutAllConfirmModal,
  SettingsModalShell,
} from "./SettingsDialogs";
import { updateCurrentFirebasePassword, updateFirebaseUserProfile } from "../firebase";
import { ensureUserProfile } from "../cloudSync";
import { getStrings, LANGUAGE_OPTIONS } from "../i18n/translations";
import type {
  AccentThemeId,
  AccountProfileSnapshot,
  FontSizePreference,
  LanguageCode,
  LoginSessionInfo,
  TaskFilter,
  TaskSort,
  UserPreferences,
} from "../types";

export interface AccentThemeOption {
  id: AccentThemeId;
  label: string;
  swatch: string;
}

interface SettingsPageProps {
  user: User | null;
  displayEmail: string | null;
  customAvatarUrl: string;
  customFullName: string;
  darkMode: boolean;
  onToggleDarkMode: (next: boolean) => void;
  accentTheme: AccentThemeId;
  accentThemes: readonly AccentThemeOption[];
  onChangeAccentTheme: (next: AccentThemeId) => void;
  preferences: UserPreferences;
  onUpdatePreferences: (next: UserPreferences) => Promise<void>;
  getAuthToken: (deviceId?: string) => Promise<string | null>;
  deviceId: string;
  onProfileUpdated: (updates: { fullName?: string; avatarUrl?: string }) => void;
  onEmailUpdated: (newEmail: string) => void;
  onOpenLoginPage: () => void;
  onForceSignOut: () => Promise<void>;
}

type ActiveDialog =
  | null
  | "name"
  | "email"
  | "recovery_email"
  | "password"
  | "avatar"
  | "phone"
  | "account_info"
  | "theme_color"
  | "font_size"
  | "language"
  | "daily_goal"
  | "reminder_time"
  | "weekly_target"
  | "dashboard_prefs"
  | "sessions"
  | "logout_all"
  | "help";

interface ActiveChallenge {
  challengeId: string;
  maskedEmail: string;
  expiresAt: number;
  resendAvailableAt: number;
}

function AndroidSwitch({
  checked,
  disabled,
  label,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  label: string;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        onChange(!checked);
      }}
      className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-[#16866A]/35 dark:focus:ring-[#42C99A]/35 disabled:cursor-not-allowed disabled:opacity-50 ${
        checked
          ? "border-transparent bg-[#16866A] dark:bg-[#42C99A]"
          : "border-[#DCEBE2] bg-[#DCEBE2]/75 dark:border-[#344B40] dark:bg-[#344B40]"
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? "translate-x-5" : "translate-x-0.5"
        }`}
      />
    </button>
  );
}

function formatReminderTime(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const suffix = h >= 12 ? "PM" : "AM";
  const hr12 = h % 12 === 0 ? 12 : h % 12;
  return `${hr12}:${String(m).padStart(2, "0")} ${suffix}`;
}

function formatMinutesLabel(mins: number): string {
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  if (hrs === 0) return `${rem} min/day`;
  if (rem === 0) return `${hrs} ${hrs === 1 ? "hour" : "hours"}/day`;
  return `${hrs}h ${rem}m/day`;
}

async function compressImageToAvatarDataUrl(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
    throw new Error("Please select a PNG, JPG, or WebP image file.");
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not read selected image."));
      el.src = objectUrl;
    });
    const size = 192;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Image processing is unavailable.");
    const minSide = Math.min(img.width, img.height);
    const sx = (img.width - minSide) / 2;
    const sy = (img.height - minSide) / 2;
    ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export default function SettingsPage({
  user,
  displayEmail,
  customAvatarUrl,
  customFullName,
  darkMode,
  onToggleDarkMode,
  accentTheme,
  accentThemes,
  onChangeAccentTheme,
  preferences,
  onUpdatePreferences,
  getAuthToken,
  deviceId,
  onProfileUpdated,
  onEmailUpdated,
  onOpenLoginPage,
  onForceSignOut,
}: SettingsPageProps) {
  const strings = useMemo(() => getStrings(preferences.language), [preferences.language]);

  const [query, setQuery] = useState("");
  const [profile, setProfile] = useState<AccountProfileSnapshot | null>(null);
  const [sessions, setSessions] = useState<LoginSessionInfo[]>([]);
  const [loadingProfile, setLoadingProfile] = useState(false);

  const [toastMessage, setToastMessage] = useState("");
  const [toastError, setToastError] = useState("");

  const [activeDialog, setActiveDialog] = useState<ActiveDialog>(null);
  const [appInfoMode, setAppInfoMode] = useState<"about" | "version" | "privacy" | "terms" | null>(
    null
  );

  // Dialog states
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState("");

  // Name
  const [nameInput, setNameInput] = useState("");

  // Phone
  const [phoneInput, setPhoneInput] = useState("");

  // Avatar
  const [avatarInput, setAvatarInput] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Email OTP inside Settings
  const [newEmailInput, setNewEmailInput] = useState("");
  const [emailChannel, setEmailChannel] = useState<"primary" | "recovery">("primary");
  const [emailChallenge, setEmailChallenge] = useState<ActiveChallenge | null>(null);
  const [otpNotice, setOtpNotice] = useState("");

  // Recovery Email OTP inside Settings
  const [recoveryInput, setRecoveryInput] = useState("");
  const [recoveryChallenge, setRecoveryChallenge] = useState<ActiveChallenge | null>(null);

  // Password OTP inside Settings
  const [passwordChannel, setPasswordChannel] = useState<"primary" | "recovery">("primary");
  const [passwordChallenge, setPasswordChallenge] = useState<ActiveChallenge | null>(null);
  const [passwordActionToken, setPasswordActionToken] = useState<string | null>(null);
  const [newPasswordInput, setNewPasswordInput] = useState("");
  const [confirmPasswordInput, setConfirmPasswordInput] = useState("");

  // Study Preferences dialog inputs
  const [goalMinutesDraft, setGoalMinutesDraft] = useState(
    preferences.studyPreferences.dailyStudyGoalMinutes
  );
  const [reminderTimeDraft, setReminderTimeDraft] = useState(
    preferences.studyPreferences.reminderTime
  );
  const [weeklyHoursDraft, setWeeklyHoursDraft] = useState(
    preferences.studyPreferences.weeklyStudyTargetHours
  );
  const [dashFilterDraft, setDashFilterDraft] = useState<TaskFilter>(
    preferences.studyPreferences.defaultTaskFilter
  );
  const [dashSortDraft, setDashSortDraft] = useState<TaskSort>(
    preferences.studyPreferences.defaultTaskSort
  );
  const [dashMotivationDraft, setDashMotivationDraft] = useState<boolean>(
    preferences.studyPreferences.showMotivationCard
  );

  // Sessions loading/revoking
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [logoutAllBusy, setLogoutAllBusy] = useState(false);

  const showConfirmation = useCallback((msg: string) => {
    setToastError("");
    setToastMessage(msg);
  }, []);

  const showErrorBanner = useCallback((msg: string) => {
    setToastMessage("");
    setToastError(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(""), 4500);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  const authedHeaders = useCallback(
    async (withJson = true): Promise<Record<string, string>> => {
      const token = await getAuthToken(deviceId);
      if (!token) {
        throw new Error("Please sign in to manage your account settings.");
      }
      return {
        ...(withJson ? { "Content-Type": "application/json" } : {}),
        Authorization: `Bearer ${token}`,
        "X-StudyFlow-Device-Id": deviceId,
      };
    },
    [deviceId, getAuthToken]
  );

  const fetchFullProfile = useCallback(async () => {
    if (!user) {
      setProfile(null);
      setSessions([]);
      return;
    }
    setLoadingProfile(true);
    try {
      const headers = await authedHeaders(false);
      const res = await fetch("/api/account/profile", { headers });
      if (res.ok) {
        const data = (await res.json()) as AccountProfileSnapshot;
        setProfile(data);
        setSessions(data.sessions || []);
      }
    } catch {
      // Ignore transient network errors
    } finally {
      setLoadingProfile(false);
    }
  }, [authedHeaders, user]);

  useEffect(() => {
    void fetchFullProfile();
  }, [fetchFullProfile]);

  const effectiveFullName =
    customFullName || profile?.fullName || user?.displayName || "Guest Student";
  const effectiveEmail =
    displayEmail || profile?.email || user?.email || "Sign in to sync your account";
  const effectiveAvatar = customAvatarUrl || profile?.avatarUrl || user?.photoURL || "";

  function openDialog(dialog: ActiveDialog) {
    setDialogError("");
    setOtpNotice("");
    if (dialog === "name") {
      setNameInput(
        customFullName || profile?.fullName || user?.displayName || ""
      );
    } else if (dialog === "phone") {
      setPhoneInput(profile?.phone || "");
    } else if (dialog === "avatar") {
      setAvatarInput(effectiveAvatar);
    } else if (dialog === "email") {
      setNewEmailInput("");
      setEmailChallenge(null);
    } else if (dialog === "recovery_email") {
      setRecoveryInput("");
      setRecoveryChallenge(null);
    } else if (dialog === "password") {
      setPasswordChallenge(null);
      setPasswordActionToken(null);
      setNewPasswordInput("");
      setConfirmPasswordInput("");
    } else if (dialog === "daily_goal") {
      setGoalMinutesDraft(preferences.studyPreferences.dailyStudyGoalMinutes);
    } else if (dialog === "reminder_time") {
      setReminderTimeDraft(preferences.studyPreferences.reminderTime);
    } else if (dialog === "weekly_target") {
      setWeeklyHoursDraft(preferences.studyPreferences.weeklyStudyTargetHours);
    } else if (dialog === "dashboard_prefs") {
      setDashFilterDraft(preferences.studyPreferences.defaultTaskFilter);
      setDashSortDraft(preferences.studyPreferences.defaultTaskSort);
      setDashMotivationDraft(preferences.studyPreferences.showMotivationCard);
    } else if (dialog === "sessions") {
      void refreshSessions();
    }
    setActiveDialog(dialog);
  }

  function requireSignedInOrPrompt(action: () => void) {
    if (!user) {
      showErrorBanner("Sign in to your Study Flow account to manage account & security details.");
      return;
    }
    action();
  }

  // ---- ACCOUNT HANDLERS ----
  async function handleSaveFullName(e: FormEvent) {
    e.preventDefault();
    setDialogError("");
    const trimmed = nameInput.trim();
    if (trimmed.length < 2 || trimmed.length > 100) {
      setDialogError("Full name must be between 2 and 100 characters.");
      return;
    }
    setBusy(true);
    try {
      const headers = await authedHeaders(true);
      const res = await fetch("/api/account/profile", {
        method: "PATCH",
        headers,
        body: JSON.stringify({ fullName: trimmed }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; fullName?: string };
      if (!res.ok) throw new Error(data.error || "Could not update full name.");

      try {
        await updateFirebaseUserProfile({ displayName: trimmed });
        if (user) await ensureUserProfile(user);
      } catch (fbErr) {
        console.warn("Firebase displayName sync note:", fbErr);
      }

      onProfileUpdated({ fullName: trimmed });
      setActiveDialog(null);
      showConfirmation(`Full name updated to "${trimmed}".`);
      void fetchFullProfile();
    } catch (err) {
      setDialogError(err instanceof Error ? err.message : "Could not update full name.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSavePhone(e: FormEvent) {
    e.preventDefault();
    setDialogError("");
    setBusy(true);
    try {
      const headers = await authedHeaders(true);
      const res = await fetch("/api/account/profile", {
        method: "PATCH",
        headers,
        body: JSON.stringify({ phone: phoneInput.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        phone?: string;
      };
      if (!res.ok) throw new Error(data.error || "Could not update phone number.");

      setActiveDialog(null);
      showConfirmation(
        phoneInput.trim()
          ? "Phone number updated and saved securely."
          : "Phone number removed from your account."
      );
      void fetchFullProfile();
    } catch (err) {
      setDialogError(err instanceof Error ? err.message : "Could not update phone number.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveAvatar(e?: FormEvent, overrideUrl?: string) {
    e?.preventDefault();
    setDialogError("");
    const nextUrl = (overrideUrl !== undefined ? overrideUrl : avatarInput).trim();
    setBusy(true);
    try {
      const headers = await authedHeaders(true);
      const res = await fetch("/api/account/profile", {
        method: "PATCH",
        headers,
        body: JSON.stringify({ avatarUrl: nextUrl }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        avatarUrl?: string;
      };
      if (!res.ok) throw new Error(data.error || "Could not update profile picture.");

      if (!nextUrl || /^https:\/\//i.test(nextUrl)) {
        try {
          await updateFirebaseUserProfile({ photoURL: nextUrl });
          if (user) await ensureUserProfile(user);
        } catch (fbErr) {
          console.warn("Firebase photoURL sync note:", fbErr);
        }
      }

      onProfileUpdated({ avatarUrl: nextUrl });
      setActiveDialog(null);
      showConfirmation(nextUrl ? "Profile picture updated." : "Profile picture removed.");
      void fetchFullProfile();
    } catch (err) {
      setDialogError(err instanceof Error ? err.message : "Could not update profile picture.");
    } finally {
      setBusy(false);
    }
  }

  async function handleAvatarFilePick(file: File | undefined) {
    if (!file) return;
    setDialogError("");
    try {
      const compressed = await compressImageToAvatarDataUrl(file);
      setAvatarInput(compressed);
    } catch (err) {
      setDialogError(err instanceof Error ? err.message : "Could not load selected image.");
    }
  }

  // ---- EMAIL OTP HANDLERS ----
  async function requestEmailChangeOtp(e?: FormEvent) {
    e?.preventDefault();
    setDialogError("");
    setOtpNotice("");
    if (!newEmailInput.trim()) {
      setDialogError("Please enter your new email address.");
      return;
    }
    setBusy(true);
    try {
      const headers = await authedHeaders(true);
      const res = await fetch("/api/otp/change-email/request", {
        method: "POST",
        headers,
        body: JSON.stringify({
          newEmail: newEmailInput.trim(),
          deliveryChannel: emailChannel,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        throw new Error(typeof data.error === "string" ? data.error : "Could not send code.");
      }
      setEmailChallenge({
        challengeId: String(data.challengeId),
        maskedEmail: String(data.maskedEmail),
        expiresAt: Number(data.expiresAt),
        resendAvailableAt: Number(data.resendAvailableAt),
      });
      setOtpNotice("A 6-digit verification code has been sent.");
    } catch (err) {
      setDialogError(err instanceof Error ? err.message : "Could not send verification code.");
    } finally {
      setBusy(false);
    }
  }

  async function verifyEmailChangeOtp(otp: string) {
    if (!emailChallenge) return;
    setDialogError("");
    setOtpNotice("");
    setBusy(true);
    try {
      const headers = await authedHeaders(true);
      const res = await fetch("/api/otp/change-email/verify", {
        method: "POST",
        headers,
        body: JSON.stringify({ challengeId: emailChallenge.challengeId, otp }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        throw new Error(typeof data.error === "string" ? data.error : "Could not verify code.");
      }
      const nextEmail = typeof data.email === "string" ? data.email : newEmailInput.trim();
      onEmailUpdated(nextEmail);
      setEmailChallenge(null);
      setActiveDialog(null);
      showConfirmation(`Email address updated to ${nextEmail}.`);
      void fetchFullProfile();
    } catch (err) {
      setDialogError(err instanceof Error ? err.message : "Could not verify code.");
    } finally {
      setBusy(false);
    }
  }

  async function requestRecoveryEmailOtp(e?: FormEvent) {
    e?.preventDefault();
    setDialogError("");
    setOtpNotice("");
    if (!recoveryInput.trim()) {
      setDialogError("Please enter a recovery email address.");
      return;
    }
    setBusy(true);
    try {
      const headers = await authedHeaders(true);
      const res = await fetch("/api/otp/recovery-email/request", {
        method: "POST",
        headers,
        body: JSON.stringify({ recoveryEmail: recoveryInput.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        throw new Error(typeof data.error === "string" ? data.error : "Could not send code.");
      }
      setRecoveryChallenge({
        challengeId: String(data.challengeId),
        maskedEmail: String(data.maskedEmail),
        expiresAt: Number(data.expiresAt),
        resendAvailableAt: Number(data.resendAvailableAt),
      });
      setOtpNotice("Verification code sent to your recovery email.");
    } catch (err) {
      setDialogError(err instanceof Error ? err.message : "Could not send verification code.");
    } finally {
      setBusy(false);
    }
  }

  async function verifyRecoveryEmailOtp(otp: string) {
    if (!recoveryChallenge) return;
    setDialogError("");
    setOtpNotice("");
    setBusy(true);
    try {
      const headers = await authedHeaders(true);
      const res = await fetch("/api/otp/recovery-email/verify", {
        method: "POST",
        headers,
        body: JSON.stringify({ challengeId: recoveryChallenge.challengeId, otp }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        throw new Error(typeof data.error === "string" ? data.error : "Could not verify code.");
      }
      setRecoveryChallenge(null);
      setActiveDialog("account_info");
      showConfirmation("Recovery email verified and linked.");
      void fetchFullProfile();
    } catch (err) {
      setDialogError(err instanceof Error ? err.message : "Could not verify code.");
    } finally {
      setBusy(false);
    }
  }

  async function requestPasswordChangeOtp() {
    setDialogError("");
    setOtpNotice("");
    setBusy(true);
    try {
      const headers = await authedHeaders(true);
      const res = await fetch("/api/otp/change-password/request", {
        method: "POST",
        headers,
        body: JSON.stringify({ deliveryChannel: passwordChannel }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        throw new Error(typeof data.error === "string" ? data.error : "Could not send code.");
      }
      setPasswordChallenge({
        challengeId: String(data.challengeId),
        maskedEmail: String(data.maskedEmail),
        expiresAt: Number(data.expiresAt),
        resendAvailableAt: Number(data.resendAvailableAt),
      });
      setOtpNotice("6-digit verification code sent to your email.");
    } catch (err) {
      setDialogError(err instanceof Error ? err.message : "Could not send verification code.");
    } finally {
      setBusy(false);
    }
  }

  async function verifyPasswordChangeOtp(otp: string) {
    if (!passwordChallenge) return;
    setDialogError("");
    setOtpNotice("");
    setBusy(true);
    try {
      const headers = await authedHeaders(true);
      const res = await fetch("/api/otp/change-password/verify", {
        method: "POST",
        headers,
        body: JSON.stringify({ challengeId: passwordChallenge.challengeId, otp }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        throw new Error(typeof data.error === "string" ? data.error : "Could not verify code.");
      }
      setPasswordChallenge(null);
      setPasswordActionToken(String(data.actionToken));
      setOtpNotice("Code verified. Choose your new password below.");
    } catch (err) {
      setDialogError(err instanceof Error ? err.message : "Could not verify code.");
    } finally {
      setBusy(false);
    }
  }

  async function submitPasswordChange(e: FormEvent) {
    e.preventDefault();
    if (!passwordActionToken) return;
    setDialogError("");
    if (newPasswordInput.length < 6) {
      setDialogError("Password must be at least 6 characters long.");
      return;
    }
    if (newPasswordInput !== confirmPasswordInput) {
      setDialogError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const headers = await authedHeaders(true);
      const res = await fetch("/api/otp/change-password/confirm", {
        method: "POST",
        headers,
        body: JSON.stringify({
          actionToken: passwordActionToken,
          newPassword: newPasswordInput,
          confirmPassword: confirmPasswordInput,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        throw new Error(typeof data.error === "string" ? data.error : "Could not update password.");
      }
      try {
        await updateCurrentFirebasePassword(newPasswordInput);
      } catch (fbErr) {
        console.warn("Firebase password sync skipped:", fbErr);
      }
      setPasswordActionToken(null);
      setActiveDialog(null);
      showConfirmation("Password changed successfully. Existing sessions have been refreshed.");
    } catch (err) {
      setDialogError(err instanceof Error ? err.message : "Could not update password.");
    } finally {
      setBusy(false);
    }
  }

  // ---- PREFERENCES & NOTIFICATIONS HANDLERS ----
  async function savePreferences(
    next: UserPreferences,
    confirmationText: string
  ): Promise<void> {
    try {
      await onUpdatePreferences(next);
      showConfirmation(confirmationText);
    } catch (err) {
      showErrorBanner(err instanceof Error ? err.message : "Could not save preferences.");
    }
  }

  async function handleMasterNotificationsToggle(nextEnabled: boolean) {
    if (
      nextEnabled &&
      typeof window !== "undefined" &&
      "Notification" in window &&
      window.Notification.permission === "default"
    ) {
      try {
        await window.Notification.requestPermission();
      } catch {
        // Ignore if blocked inside embedded iframe
      }
    }
    await savePreferences(
      {
        ...preferences,
        notifications: {
          ...preferences.notifications,
          enabled: nextEnabled,
        },
      },
      nextEnabled ? "Notifications enabled." : "All notifications paused."
    );
  }

  async function handleNotificationSubToggle(
    key: keyof Omit<UserPreferences["notifications"], "enabled">,
    nextVal: boolean,
    label: string
  ) {
    await savePreferences(
      {
        ...preferences,
        notifications: {
          ...preferences.notifications,
          enabled: nextVal ? true : preferences.notifications.enabled,
          [key]: nextVal,
        },
      },
      `${label} ${nextVal ? "enabled" : "disabled"}.`
    );
  }

  // ---- SECURITY & SESSIONS HANDLERS ----
  async function handleToggleTwoStep(next: boolean) {
    if (!user) {
      showErrorBanner("Please sign in to configure Two-Step Verification.");
      return;
    }
    try {
      const headers = await authedHeaders(true);
      const res = await fetch("/api/account/two-step", {
        method: "POST",
        headers,
        body: JSON.stringify({ enabled: next }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        twoStepEnabled?: boolean;
        message?: string;
      };
      if (!res.ok) throw new Error(data.error || "Could not update Two-Step Verification.");
      setProfile((prev) =>
        prev ? { ...prev, twoStepEnabled: Boolean(data.twoStepEnabled) } : prev
      );
      showConfirmation(
        data.message ||
          (next ? "Two-step verification enabled." : "Two-step verification turned off.")
      );
    } catch (err) {
      showErrorBanner(
        err instanceof Error ? err.message : "Could not update Two-Step Verification."
      );
    }
  }

  async function refreshSessions() {
    if (!user) return;
    setSessionsLoading(true);
    try {
      const headers = await authedHeaders(false);
      const res = await fetch("/api/account/sessions", { headers });
      if (res.ok) {
        const data = (await res.json()) as { sessions?: LoginSessionInfo[] };
        setSessions(data.sessions || []);
      }
    } catch {
      // Ignore refresh error
    } finally {
      setSessionsLoading(false);
    }
  }

  async function handleRevokeSession(sessionId: string) {
    setRevokingId(sessionId);
    try {
      const headers = await authedHeaders(false);
      const res = await fetch(`/api/account/sessions/${encodeURIComponent(sessionId)}`, {
        method: "DELETE",
        headers,
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        sessions?: LoginSessionInfo[];
      };
      if (!res.ok) throw new Error(data.error || "Could not revoke session.");
      setSessions(data.sessions || []);
      showConfirmation("Selected device session has been signed out.");
    } catch (err) {
      showErrorBanner(err instanceof Error ? err.message : "Could not revoke session.");
    } finally {
      setRevokingId(null);
    }
  }

  async function handleLogoutAllDevices() {
    setLogoutAllBusy(true);
    try {
      const headers = await authedHeaders(true);
      const res = await fetch("/api/account/sessions/logout-all", {
        method: "POST",
        headers,
        body: JSON.stringify({}),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Could not sign out from all devices.");
      setActiveDialog(null);
      await onForceSignOut();
    } catch (err) {
      showErrorBanner(
        err instanceof Error ? err.message : "Could not sign out from all devices."
      );
    } finally {
      setLogoutAllBusy(false);
    }
  }

  // ---- SETTINGS SECTIONS MODEL (ANDROID STYLE) ----
  const activeAccentLabel =
    accentThemes.find((t) => t.id === accentTheme)?.label || "Soft Lavender";
  const activeLangLabel =
    LANGUAGE_OPTIONS.find((l) => l.code === preferences.language)?.nativeLabel || "English";
  const fontSizeLabel =
    preferences.fontSize === "small"
      ? "Small"
      : preferences.fontSize === "large"
      ? "Large"
      : "Default";

  type RowConfig = {
    id: string;
    title: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string }>;
    iconBg: string;
    iconText: string;
    keywords: string;
    rightType: "chevron" | "switch" | "accent_chevron";
    checked?: boolean;
    disabled?: boolean;
    destructive?: boolean;
    onClick?: () => void;
    onToggle?: (next: boolean) => void;
  };

  const sections: Array<{ id: string; title: string; items: RowConfig[] }> = [
    {
      id: "account",
      title: strings.sectionAccount,
      items: [
        {
          id: "full-name",
          title: "Change Full Name",
          subtitle: user ? effectiveFullName : "Sign in to set your display name",
          icon: UserIcon,
          iconBg: "bg-[#DCEBE2] dark:bg-[#344B40]",
          iconText: "text-[#16866A] dark:text-[#42C99A]",
          keywords: "name profile display",
          rightType: "chevron",
          onClick: () => requireSignedInOrPrompt(() => openDialog("name")),
        },
        {
          id: "change-email",
          title: "Change Email Address",
          subtitle: user ? effectiveEmail : "Not signed in",
          icon: Mail,
          iconBg: "bg-[#E6F4EF] dark:bg-[#1E332C]",
          iconText: "text-[#16866A] dark:text-[#42C99A]",
          keywords: "email otp verify primary address",
          rightType: "chevron",
          onClick: () => requireSignedInOrPrompt(() => openDialog("email")),
        },
        {
          id: "change-password-account",
          title: "Change Password",
          subtitle: "Update your password using Email OTP verification",
          icon: KeyRound,
          iconBg: "bg-[#FAF3DF] dark:bg-[#2F2A1D]",
          iconText: "text-[#B08A38] dark:text-[#D5B46A]",
          keywords: "password reset security otp",
          rightType: "chevron",
          onClick: () => requireSignedInOrPrompt(() => openDialog("password")),
        },
        {
          id: "profile-picture",
          title: "Profile Picture Update",
          subtitle: effectiveAvatar ? "Custom photo active" : "Upload photo or paste image link",
          icon: Camera,
          iconBg: "bg-[#DCEBE2] dark:bg-[#344B40]",
          iconText: "text-[#16866A] dark:text-[#42C99A]",
          keywords: "avatar photo picture image upload",
          rightType: "chevron",
          onClick: () => requireSignedInOrPrompt(() => openDialog("avatar")),
        },
        {
          id: "phone-number",
          title: "Phone Number Update",
          subtitle: profile?.maskedPhone || (user ? "Add phone number" : "Not signed in"),
          icon: Phone,
          iconBg: "bg-[#E6F4EF] dark:bg-[#1E332C]",
          iconText: "text-[#16866A] dark:text-[#42C99A]",
          keywords: "phone mobile contact number",
          rightType: "chevron",
          onClick: () => requireSignedInOrPrompt(() => openDialog("phone")),
        },
        {
          id: "account-info",
          title: "Account Information",
          subtitle: "Account ID, recovery email, sign-in method & status",
          icon: UserCheck,
          iconBg: "bg-[#FAF3DF] dark:bg-[#2F2A1D]",
          iconText: "text-[#B08A38] dark:text-[#D5B46A]",
          keywords: "account info recovery email verified created id",
          rightType: "chevron",
          onClick: () => requireSignedInOrPrompt(() => openDialog("account_info")),
        },
      ],
    },
    {
      id: "personalization",
      title: strings.sectionPersonalization,
      items: [
        {
          id: "dark-mode",
          title: "Light Mode / Dark Mode",
          subtitle: darkMode ? "Deep charcoal dark theme active" : "Soft pearl light theme active",
          icon: darkMode ? Moon : Sun,
          iconBg: "bg-[#FAF3DF] dark:bg-[#2F2A1D]",
          iconText: "text-[#B08A38] dark:text-[#D5B46A]",
          keywords: "theme dark light mode appearance",
          rightType: "switch",
          checked: darkMode,
          onToggle: (next) => {
            onToggleDarkMode(next);
            showConfirmation(next ? "Dark mode enabled." : "Light mode enabled.");
          },
        },
        {
          id: "theme-color",
          title: "Theme Color Selection",
          subtitle: activeAccentLabel,
          icon: Palette,
          iconBg: "bg-[#DCEBE2] dark:bg-[#344B40]",
          iconText: "text-[#16866A] dark:text-[#42C99A]",
          keywords: "accent color swatch palette",
          rightType: "accent_chevron",
          onClick: () => openDialog("theme_color"),
        },
        {
          id: "font-size",
          title: "Font Size Adjustment",
          subtitle: `${fontSizeLabel} text size`,
          icon: Type,
          iconBg: "bg-[#E6F4EF] dark:bg-[#1E332C]",
          iconText: "text-[#16866A] dark:text-[#42C99A]",
          keywords: "font size text scale readability",
          rightType: "chevron",
          onClick: () => openDialog("font_size"),
        },
        {
          id: "language",
          title: "Language Selection",
          subtitle: activeLangLabel,
          icon: Languages,
          iconBg: "bg-[#DCEBE2] dark:bg-[#344B40]",
          iconText: "text-[#16866A] dark:text-[#42C99A]",
          keywords: "language locale hindi tamil spanish french english",
          rightType: "chevron",
          onClick: () => openDialog("language"),
        },
      ],
    },
    {
      id: "notifications",
      title: strings.sectionNotifications,
      items: [
        {
          id: "notif-master",
          title: "Enable / Disable Notifications",
          subtitle: preferences.notifications.enabled
            ? "Notifications are active"
            : "All alerts paused",
          icon: Bell,
          iconBg: "bg-[#DCEBE2] dark:bg-[#344B40]",
          iconText: "text-[#16866A] dark:text-[#42C99A]",
          keywords: "notifications alerts master toggle",
          rightType: "switch",
          checked: preferences.notifications.enabled,
          onToggle: (next) => void handleMasterNotificationsToggle(next),
        },
        {
          id: "notif-study",
          title: "Study Reminders",
          subtitle: `Daily prompt at ${formatReminderTime(preferences.studyPreferences.reminderTime)}`,
          icon: BellRing,
          iconBg: "bg-[#FAF3DF] dark:bg-[#2F2A1D]",
          iconText: "text-[#B08A38] dark:text-[#D5B46A]",
          keywords: "study reminders prompt alert",
          rightType: "switch",
          checked:
            preferences.notifications.enabled && preferences.notifications.studyReminders,
          disabled: !preferences.notifications.enabled,
          onToggle: (next) =>
            void handleNotificationSubToggle("studyReminders", next, "Study Reminders"),
        },
        {
          id: "notif-due",
          title: "Task Due Date Alerts",
          subtitle: "Alert when tasks or assignments are due today",
          icon: CalendarClock,
          iconBg: "bg-[#FAF3DF] dark:bg-[#2F2A1D]",
          iconText: "text-[#B08A38] dark:text-[#D5B46A]",
          keywords: "due date deadlines alert tasks",
          rightType: "switch",
          checked:
            preferences.notifications.enabled && preferences.notifications.taskDueAlerts,
          disabled: !preferences.notifications.enabled,
          onToggle: (next) =>
            void handleNotificationSubToggle("taskDueAlerts", next, "Task Due Date Alerts"),
        },
        {
          id: "notif-daily",
          title: "Daily Study Notifications",
          subtitle: "Morning digest of your study schedule and focus goals",
          icon: Sparkles,
          iconBg: "bg-[#DCEBE2] dark:bg-[#344B40]",
          iconText: "text-[#16866A] dark:text-[#42C99A]",
          keywords: "daily study summary notifications",
          rightType: "switch",
          checked: preferences.notifications.enabled && preferences.notifications.dailyStudy,
          disabled: !preferences.notifications.enabled,
          onToggle: (next) =>
            void handleNotificationSubToggle("dailyStudy", next, "Daily Study Notifications"),
        },
        {
          id: "notif-email",
          title: "Email Notifications",
          subtitle: "Security alerts and weekly progress updates via email",
          icon: MailCheck,
          iconBg: "bg-[#E6F4EF] dark:bg-[#1E332C]",
          iconText: "text-[#16866A] dark:text-[#42C99A]",
          keywords: "email alerts updates notifications",
          rightType: "switch",
          checked:
            preferences.notifications.enabled && preferences.notifications.emailNotifications,
          disabled: !preferences.notifications.enabled,
          onToggle: (next) =>
            void handleNotificationSubToggle("emailNotifications", next, "Email Notifications"),
        },
      ],
    },
    {
      id: "study-preferences",
      title: strings.sectionStudyPreferences,
      items: [
        {
          id: "daily-goal",
          title: "Daily Study Goal",
          subtitle: formatMinutesLabel(preferences.studyPreferences.dailyStudyGoalMinutes),
          icon: Target,
          iconBg: "bg-[#DCEBE2] dark:bg-[#344B40]",
          iconText: "text-[#16866A] dark:text-[#42C99A]",
          keywords: "daily goal hours minutes target",
          rightType: "chevron",
          onClick: () => openDialog("daily_goal"),
        },
        {
          id: "reminder-time",
          title: "Study Reminder Time",
          subtitle: formatReminderTime(preferences.studyPreferences.reminderTime),
          icon: Clock,
          iconBg: "bg-[#FAF3DF] dark:bg-[#2F2A1D]",
          iconText: "text-[#B08A38] dark:text-[#D5B46A]",
          keywords: "reminder time schedule clock",
          rightType: "chevron",
          onClick: () => openDialog("reminder_time"),
        },
        {
          id: "weekly-target",
          title: "Weekly Study Target",
          subtitle: `${preferences.studyPreferences.weeklyStudyTargetHours} hours per week`,
          icon: Sliders,
          iconBg: "bg-[#E6F4EF] dark:bg-[#1E332C]",
          iconText: "text-[#16866A] dark:text-[#42C99A]",
          keywords: "weekly target hours study goal",
          rightType: "chevron",
          onClick: () => openDialog("weekly_target"),
        },
        {
          id: "dashboard-prefs",
          title: "Default Dashboard Preferences",
          subtitle: `Filter: ${preferences.studyPreferences.defaultTaskFilter} · Sort: ${
            preferences.studyPreferences.defaultTaskSort === "dueDate"
              ? "Due Date"
              : preferences.studyPreferences.defaultTaskSort === "priority"
              ? "Priority"
              : "Newest"
          }`,
          icon: LayoutGrid,
          iconBg: "bg-[#FAF3DF] dark:bg-[#2F2A1D]",
          iconText: "text-[#B08A38] dark:text-[#D5B46A]",
          keywords: "dashboard filter sort motivation default layout",
          rightType: "chevron",
          onClick: () => openDialog("dashboard_prefs"),
        },
      ],
    },
    {
      id: "privacy-security",
      title: strings.sectionPrivacySecurity,
      items: [
        {
          id: "change-password-security",
          title: "Change Password",
          subtitle: "Email OTP protected password update",
          icon: Lock,
          iconBg: "bg-[#FAF3DF] dark:bg-[#2F2A1D]",
          iconText: "text-[#B08A38] dark:text-[#D5B46A]",
          keywords: "password change security otp",
          rightType: "chevron",
          onClick: () => requireSignedInOrPrompt(() => openDialog("password")),
        },
        {
          id: "two-step",
          title: "Two-Step Verification",
          subtitle: profile?.twoStepEnabled
            ? "Enabled · Extra email code protection active"
            : "Off · Protect sign-ins and sensitive actions",
          icon: ShieldCheck,
          iconBg: "bg-[#DCEBE2] dark:bg-[#344B40]",
          iconText: "text-[#16866A] dark:text-[#42C99A]",
          keywords: "2fa two step verification security otp",
          rightType: "switch",
          checked: Boolean(profile?.twoStepEnabled),
          onToggle: (next) => void handleToggleTwoStep(next),
        },
        {
          id: "active-sessions",
          title: "Active Login Sessions",
          subtitle: user
            ? `${sessions.length || 1} active ${sessions.length === 1 ? "device" : "devices"}`
            : "Sign in to view active sessions",
          icon: MonitorSmartphone,
          iconBg: "bg-[#E6F4EF] dark:bg-[#1E332C]",
          iconText: "text-[#16866A] dark:text-[#42C99A]",
          keywords: "sessions devices browsers active login revoke",
          rightType: "chevron",
          onClick: () => requireSignedInOrPrompt(() => openDialog("sessions")),
        },
        {
          id: "logout-all",
          title: "Logout from All Devices",
          subtitle: "Immediately sign out all browsers and mobile sessions",
          icon: LogOut,
          iconBg: "bg-rose-50 dark:bg-rose-500/15",
          iconText: "text-rose-600 dark:text-rose-400",
          keywords: "logout sign out all devices revoke",
          rightType: "chevron",
          destructive: true,
          onClick: () => requireSignedInOrPrompt(() => openDialog("logout_all")),
        },
      ],
    },
    {
      id: "app-settings",
      title: strings.sectionAppSettings,
      items: [
        {
          id: "about",
          title: "About Study Flow",
          subtitle: "Workspace overview, mission & highlights",
          icon: Info,
          iconBg: "bg-[#DCEBE2] dark:bg-[#344B40]",
          iconText: "text-[#16866A] dark:text-[#42C99A]",
          keywords: "about study flow info",
          rightType: "chevron",
          onClick: () => setAppInfoMode("about"),
        },
        {
          id: "app-version",
          title: "App Version",
          subtitle: "v2.5.0 (Build 2026.12)",
          icon: Sparkles,
          iconBg: "bg-[#FAF3DF] dark:bg-[#2F2A1D]",
          iconText: "text-[#B08A38] dark:text-[#D5B46A]",
          keywords: "version update release notes build",
          rightType: "chevron",
          onClick: () => setAppInfoMode("version"),
        },
        {
          id: "privacy-policy",
          title: "Privacy Policy",
          subtitle: "How your study records and account data are protected",
          icon: Shield,
          iconBg: "bg-[#E6F4EF] dark:bg-[#1E332C]",
          iconText: "text-[#16866A] dark:text-[#42C99A]",
          keywords: "privacy policy data security",
          rightType: "chevron",
          onClick: () => setAppInfoMode("privacy"),
        },
        {
          id: "terms",
          title: "Terms & Conditions",
          subtitle: "Usage terms for Study Flow",
          icon: FileText,
          iconBg: "bg-[#FAF3DF] dark:bg-[#2F2A1D]",
          iconText: "text-[#B08A38] dark:text-[#D5B46A]",
          keywords: "terms conditions legal",
          rightType: "chevron",
          onClick: () => setAppInfoMode("terms"),
        },
        {
          id: "help-support",
          title: "Help & Support",
          subtitle: "FAQs and contact support team",
          icon: HelpCircle,
          iconBg: "bg-[#DCEBE2] dark:bg-[#344B40]",
          iconText: "text-[#16866A] dark:text-[#42C99A]",
          keywords: "help support faq contact feedback",
          rightType: "chevron",
          onClick: () => openDialog("help"),
        },
      ],
    },
  ];

  const normalizedQuery = query.trim().toLowerCase();
  const filteredSections = useMemo(() => {
    if (!normalizedQuery) return sections;
    return sections
      .map((sec) => ({
        ...sec,
        items: sec.items.filter(
          (item) =>
            item.title.toLowerCase().includes(normalizedQuery) ||
            item.subtitle.toLowerCase().includes(normalizedQuery) ||
            item.keywords.toLowerCase().includes(normalizedQuery) ||
            sec.title.toLowerCase().includes(normalizedQuery)
        ),
      }))
      .filter((sec) => sec.items.length > 0);
  }, [normalizedQuery, sections]);

  const currentAccentSwatch =
    accentThemes.find((t) => t.id === accentTheme)?.swatch || "#16866A";

  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-8">
      {/* Android-style Search Bar */}
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#5D6B67] dark:text-[#9DB0AA]" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={strings.searchSettingsPlaceholder}
          aria-label="Search settings"
          className="w-full rounded-full border border-[#DCEBE2] bg-white py-3 pr-10 pl-11 text-sm text-[#252B2A] shadow-sm placeholder:text-[#5D6B67]/70 focus:border-[#16866A] focus:outline-none focus:ring-2 focus:ring-[#DCEBE2] dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#F1F4F2] dark:placeholder:text-[#9DB0AA]/70 dark:focus:border-[#42C99A] dark:focus:ring-[#344B40]"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label="Clear settings search"
            className="absolute top-1/2 right-3.5 -translate-y-1/2 rounded-full p-1 text-[#5D6B67] hover:bg-[#F7F8F5] hover:text-[#252B2A] dark:text-[#9DB0AA] dark:hover:bg-[#344B40]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Confirmation / Error Feedback Banner */}
      {toastMessage && (
        <div className="flex items-center justify-between gap-2.5 rounded-2xl border border-[#16866A]/30 bg-[#DCEBE2] px-4 py-3 text-sm font-medium text-[#252B2A] shadow-xs dark:border-[#42C99A]/30 dark:bg-[#344B40] dark:text-[#F1F4F2]">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16866A] dark:text-[#42C99A]" />
            <span>{toastMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMessage("")}
            aria-label="Dismiss confirmation"
            className="rounded-lg p-1 hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {toastError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/50 dark:text-rose-200"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{toastError}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastError("")}
            aria-label="Dismiss error"
            className="rounded-lg p-1 hover:bg-rose-100 dark:hover:bg-rose-900"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Top Android-Style Account Profile Card */}
      <section className="overflow-hidden rounded-3xl border border-[#DCEBE2] bg-gradient-to-br from-[#DCEBE2]/75 via-white to-[#FAF3DF]/65 p-5 shadow-sm dark:border-[#344B40] dark:from-[#222A28] dark:via-[#222A28] dark:to-[#1E2B26]">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <button
              type="button"
              onClick={() => requireSignedInOrPrompt(() => openDialog("avatar"))}
              title="Update profile picture"
              className="group relative h-16 w-16 shrink-0 overflow-hidden rounded-full border-2 border-[#DCEBE2] bg-[#DCEBE2] shadow-sm dark:border-[#344B40] dark:bg-[#344B40]"
            >
              {effectiveAvatar ? (
                <img
                  src={effectiveAvatar}
                  alt={effectiveFullName}
                  className="h-full w-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center font-display text-xl font-extrabold text-[#16866A] dark:text-[#42C99A]">
                  {(effectiveFullName[0] || "S").toUpperCase()}
                </div>
              )}
              <span className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
                <Camera className="h-4 w-4 text-white" />
              </span>
            </button>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate font-display text-lg font-extrabold text-[#252B2A] dark:text-[#F1F4F2]">
                  {effectiveFullName}
                </h2>
                {user && profile?.twoStepEnabled && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#DCEBE2] px-2.5 py-0.5 text-[11px] font-bold text-[#16866A] dark:bg-[#344B40] dark:text-[#42C99A]">
                    <ShieldCheck className="h-3 w-3" />
                    2-Step On
                  </span>
                )}
              </div>
              <p className="mt-0.5 truncate text-xs font-medium text-[#5D6B67] dark:text-[#9DB0AA]">
                {effectiveEmail}
              </p>
              <p className="mt-1 text-[11px] text-[#5D6B67] dark:text-[#9DB0AA]">
                {loadingProfile
                  ? "Syncing account status..."
                  : user
                  ? `${profile?.providerLabel || "Study Flow"} · ${
                      profile?.hasRecoveryEmail ? "Recovery email linked" : "No recovery email yet"
                    }`
                  : "Guest workspace · Sign in to sync across devices"}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {user ? (
              <button
                type="button"
                onClick={() => openDialog("account_info")}
                className="inline-flex items-center gap-1.5 rounded-2xl border border-[#DCEBE2] bg-white px-4 py-2 text-xs font-semibold text-[#252B2A] shadow-2xs transition-colors hover:bg-[#F7F8F5] dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:hover:bg-[#344B40]"
              >
                <UserCheck className="h-3.5 w-3.5 text-[#16866A] dark:text-[#42C99A]" />
                Account Info
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenLoginPage}
                className="inline-flex items-center gap-1.5 rounded-2xl bg-[#16866A] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#127058] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589]"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Grouped Android Settings Cards */}
      {filteredSections.length === 0 ? (
        <div className="rounded-3xl border border-[#DCEBE2] bg-white p-10 text-center dark:border-[#344B40] dark:bg-[#222A28]">
          <Search className="mx-auto h-7 w-7 text-[#5D6B67] dark:text-[#9DB0AA]" />
          <p className="mt-3 text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
            No settings matched &ldquo;{query}&rdquo;
          </p>
          <p className="mt-1 text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
            Try searching for password, theme, notifications, goals, or privacy.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {filteredSections.map((section) => (
            <section key={section.id} aria-labelledby={`settings-sec-${section.id}`}>
              <h3
                id={`settings-sec-${section.id}`}
                className="mb-2.5 px-3 text-[11px] font-bold tracking-wider text-[#16866A] uppercase dark:text-[#42C99A]"
              >
                {section.title}
              </h3>

              <div className="divide-y divide-[#DCEBE2]/60 overflow-hidden rounded-3xl border border-[#DCEBE2] bg-white shadow-sm dark:divide-[#344B40]/60 dark:border-[#344B40] dark:bg-[#222A28] dark:shadow-none">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const isSwitch = item.rightType === "switch";
                  return (
                    <div
                      key={item.id}
                      role={isSwitch ? undefined : "button"}
                      tabIndex={isSwitch ? undefined : 0}
                      onClick={() => {
                        if (isSwitch) {
                          if (!item.disabled && item.onToggle) {
                            item.onToggle(!item.checked);
                          }
                        } else {
                          item.onClick?.();
                        }
                      }}
                      onKeyDown={(e) => {
                        if (!isSwitch && (e.key === "Enter" || e.key === " ")) {
                          e.preventDefault();
                          item.onClick?.();
                        }
                      }}
                      className={`flex items-center justify-between gap-4 px-4 py-3.5 transition-colors sm:px-5 ${
                        item.disabled
                          ? "opacity-55"
                          : "cursor-pointer hover:bg-[#F7F8F5] dark:hover:bg-[#344B40]/35"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3.5">
                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${item.iconBg} ${item.iconText}`}
                        >
                          <Icon className="h-5 w-5" />
                        </div>

                        <div className="min-w-0">
                          <p
                            className={`truncate text-sm font-semibold ${
                              item.destructive
                                ? "text-rose-600 dark:text-rose-400"
                                : "text-[#252B2A] dark:text-[#F1F4F2]"
                            }`}
                          >
                            {item.title}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
                            {item.subtitle}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2.5">
                        {item.rightType === "accent_chevron" && (
                          <span
                            className="h-5 w-5 rounded-full border border-white shadow-xs ring-1 ring-black/10"
                            style={{ backgroundColor: currentAccentSwatch }}
                            aria-hidden="true"
                          />
                        )}
                        {item.rightType === "switch" ? (
                          <AndroidSwitch
                            checked={Boolean(item.checked)}
                            disabled={item.disabled}
                            label={item.title}
                            onChange={(next) => item.onToggle?.(next)}
                          />
                        ) : (
                          <ChevronRight className="h-4 w-4 text-[#5D6B67] dark:text-[#9DB0AA]" />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* ---------------- DIALOGS ---------------- */}

      {/* 1. Change Full Name */}
      <SettingsModalShell
        open={activeDialog === "name"}
        onClose={() => setActiveDialog(null)}
        title="Change Full Name"
        subtitle="Your name appears in greetings, shared notes, and your profile badge."
        maxWidthClass="max-w-md"
      >
        <form onSubmit={(e) => void handleSaveFullName(e)} className="space-y-4">
          {dialogError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-200">
              {dialogError}
            </div>
          )}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
              Full Name
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={100}
              autoFocus
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="Enter your full name"
              className="w-full rounded-xl border border-[#DCEBE2] bg-white px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none focus:ring-2 focus:ring-[#DCEBE2] dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setActiveDialog(null)}
              className="rounded-xl border border-[#DCEBE2] px-4 py-2 text-xs font-semibold text-[#5D6B67] hover:bg-[#F7F8F5] dark:border-[#344B40] dark:text-[#9DB0AA]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-[#16866A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#127058] disabled:opacity-60 dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589]"
            >
              {busy ? "Saving..." : "Save Name"}
            </button>
          </div>
        </form>
      </SettingsModalShell>

      {/* 2. Change Email Address (Email OTP Verified) */}
      <SettingsModalShell
        open={activeDialog === "email"}
        onClose={() => setActiveDialog(null)}
        title="Change Email Address"
        subtitle="Verify with a 6-digit email OTP before switching your account email."
      >
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#DCEBE2] bg-[#F7F8F5] px-4 py-3 text-xs dark:border-[#344B40] dark:bg-[#171C1B]">
            <p className="text-[#5D6B67] dark:text-[#9DB0AA]">Current Account Email</p>
            <p className="mt-0.5 font-mono text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
              {effectiveEmail}
            </p>
          </div>

          {!emailChallenge && dialogError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-200">
              {dialogError}
            </div>
          )}

          {emailChallenge ? (
            <OtpVerification
              targetEmail={emailChallenge.maskedEmail}
              expiresAt={emailChallenge.expiresAt}
              resendAvailableAt={emailChallenge.resendAvailableAt}
              busy={busy}
              error={dialogError}
              notice={otpNotice}
              submitLabel="Verify Code & Update Email"
              variant="auto"
              onVerify={verifyEmailChangeOtp}
              onResend={() => requestEmailChangeOtp()}
              onCancel={() => {
                setEmailChallenge(null);
                setDialogError("");
              }}
            />
          ) : (
            <form onSubmit={(e) => void requestEmailChangeOtp(e)} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
                  New Email Address
                </label>
                <input
                  type="email"
                  required
                  value={newEmailInput}
                  onChange={(e) => setNewEmailInput(e.target.value)}
                  placeholder="new.email@university.edu"
                  className="w-full rounded-xl border border-[#DCEBE2] bg-white px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                />
              </div>

              {profile?.hasRecoveryEmail && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
                    Send Verification Code To
                  </label>
                  <select
                    value={emailChannel}
                    onChange={(e) => setEmailChannel(e.target.value as "primary" | "recovery")}
                    className="w-full rounded-xl border border-[#DCEBE2] bg-white px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                  >
                    <option value="primary">Primary Email ({effectiveEmail})</option>
                    <option value="recovery">
                      Recovery Email ({profile.maskedRecoveryEmail})
                    </option>
                  </select>
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-[#16866A] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#127058] disabled:opacity-60 dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589]"
              >
                {busy ? "Sending Verification Code..." : "Send Verification Code"}
              </button>
            </form>
          )}
        </div>
      </SettingsModalShell>

      {/* 2b. Link / Update Recovery Email (Email OTP) */}
      <SettingsModalShell
        open={activeDialog === "recovery_email"}
        onClose={() => setActiveDialog(null)}
        title="Recovery Email Address"
        subtitle="Used to recover your account email or receive OTP codes."
      >
        <div className="space-y-4">
          {!recoveryChallenge && dialogError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-200">
              {dialogError}
            </div>
          )}

          {recoveryChallenge ? (
            <OtpVerification
              targetEmail={recoveryChallenge.maskedEmail}
              expiresAt={recoveryChallenge.expiresAt}
              resendAvailableAt={recoveryChallenge.resendAvailableAt}
              busy={busy}
              error={dialogError}
              notice={otpNotice}
              submitLabel="Verify Recovery Email"
              variant="auto"
              onVerify={verifyRecoveryEmailOtp}
              onResend={() => requestRecoveryEmailOtp()}
              onCancel={() => {
                setRecoveryChallenge(null);
                setDialogError("");
              }}
            />
          ) : (
            <form onSubmit={(e) => void requestRecoveryEmailOtp(e)} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
                  Recovery Email Address
                </label>
                <input
                  type="email"
                  required
                  value={recoveryInput}
                  onChange={(e) => setRecoveryInput(e.target.value)}
                  placeholder="backup@gmail.com"
                  className="w-full rounded-xl border border-[#DCEBE2] bg-white px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-[#16866A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#127058] disabled:opacity-60 dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589]"
              >
                {busy ? "Sending Code..." : "Send Verification Code"}
              </button>
            </form>
          )}
        </div>
      </SettingsModalShell>

      {/* 3. Change Password (Email OTP Verified) */}
      <SettingsModalShell
        open={activeDialog === "password"}
        onClose={() => setActiveDialog(null)}
        title="Change Password"
        subtitle="Verify with a 6-digit email OTP before setting a new password."
      >
        <div className="space-y-4">
          {!passwordChallenge && dialogError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-200">
              {dialogError}
            </div>
          )}

          {passwordActionToken ? (
            <form onSubmit={(e) => void submitPasswordChange(e)} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
                  New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPasswordInput}
                  onChange={(e) => setNewPasswordInput(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full rounded-xl border border-[#DCEBE2] bg-white px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPasswordInput}
                  onChange={(e) => setConfirmPasswordInput(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full rounded-xl border border-[#DCEBE2] bg-white px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-[#16866A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#127058] disabled:opacity-60 dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589]"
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
              error={dialogError}
              notice={otpNotice}
              submitLabel="Verify Code & Continue"
              variant="auto"
              onVerify={verifyPasswordChangeOtp}
              onResend={requestPasswordChangeOtp}
              onCancel={() => {
                setPasswordChallenge(null);
                setDialogError("");
              }}
            />
          ) : (
            <div className="space-y-4">
              {profile?.hasRecoveryEmail && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
                    Send Verification Code To
                  </label>
                  <select
                    value={passwordChannel}
                    onChange={(e) =>
                      setPasswordChannel(e.target.value as "primary" | "recovery")
                    }
                    className="w-full rounded-xl border border-[#DCEBE2] bg-white px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                  >
                    <option value="primary">Primary Email ({effectiveEmail})</option>
                    <option value="recovery">
                      Recovery Email ({profile.maskedRecoveryEmail})
                    </option>
                  </select>
                </div>
              )}

              <p className="rounded-2xl border border-[#DCEBE2] bg-[#F7F8F5] p-3.5 text-xs text-[#5D6B67] dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#9DB0AA]">
                We will send a 6-digit verification code to confirm your identity before allowing a
                password change.
              </p>

              <button
                type="button"
                disabled={busy}
                onClick={() => void requestPasswordChangeOtp()}
                className="w-full rounded-xl bg-[#16866A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#127058] disabled:opacity-60 dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589]"
              >
                {busy ? "Sending Code..." : "Send Email OTP to Change Password"}
              </button>
            </div>
          )}
        </div>
      </SettingsModalShell>

      {/* 4. Profile Picture Update */}
      <SettingsModalShell
        open={activeDialog === "avatar"}
        onClose={() => setActiveDialog(null)}
        title="Profile Picture Update"
        subtitle="Upload an image from your device or paste an HTTPS image link."
        maxWidthClass="max-w-md"
      >
        <form onSubmit={(e) => void handleSaveAvatar(e)} className="space-y-4">
          {dialogError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-200">
              {dialogError}
            </div>
          )}

          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#DCEBE2] bg-[#DCEBE2] dark:border-[#344B40] dark:bg-[#344B40]">
              {avatarInput ? (
                <img
                  src={avatarInput}
                  alt="Preview"
                  className="h-full w-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span className="font-display text-xl font-bold text-[#16866A] dark:text-[#42C99A]">
                  {(effectiveFullName[0] || "S").toUpperCase()}
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => void handleAvatarFilePick(e.target.files?.[0])}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2 text-xs font-semibold text-[#252B2A] hover:bg-[#DCEBE2]/50 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]"
              >
                <Upload className="h-3.5 w-3.5" />
                Upload Photo
              </button>
              {avatarInput && (
                <button
                  type="button"
                  onClick={() => {
                    setAvatarInput("");
                    void handleSaveAvatar(undefined, "");
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
              Or Paste HTTPS Image URL
            </label>
            <input
              type="text"
              value={avatarInput.startsWith("data:") ? "" : avatarInput}
              onChange={(e) => setAvatarInput(e.target.value)}
              placeholder="https://example.com/avatar.jpg"
              className="w-full rounded-xl border border-[#DCEBE2] bg-white px-3.5 py-2 text-xs text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setActiveDialog(null)}
              className="rounded-xl border border-[#DCEBE2] px-4 py-2 text-xs font-semibold text-[#5D6B67] dark:border-[#344B40] dark:text-[#9DB0AA]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-[#16866A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#127058] disabled:opacity-60 dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589]"
            >
              {busy ? "Saving..." : "Save Photo"}
            </button>
          </div>
        </form>
      </SettingsModalShell>

      {/* 5. Phone Number Update */}
      <SettingsModalShell
        open={activeDialog === "phone"}
        onClose={() => setActiveDialog(null)}
        title="Phone Number Update"
        subtitle="Save a contact phone number for your Study Flow account profile."
        maxWidthClass="max-w-md"
      >
        <form onSubmit={(e) => void handleSavePhone(e)} className="space-y-4">
          {dialogError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-200">
              {dialogError}
            </div>
          )}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
              Phone Number
            </label>
            <input
              type="tel"
              autoFocus
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="+91 9876543210"
              className="w-full rounded-xl border border-[#DCEBE2] bg-white px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
            />
            <p className="mt-1.5 text-[11px] text-[#5D6B67] dark:text-[#9DB0AA]">
              Include country code if outside your region. Leave blank and save to remove.
            </p>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setActiveDialog(null)}
              className="rounded-xl border border-[#DCEBE2] px-4 py-2 text-xs font-semibold text-[#5D6B67] dark:border-[#344B40] dark:text-[#9DB0AA]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-[#16866A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#127058] disabled:opacity-60 dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589]"
            >
              {busy ? "Saving..." : "Save Phone"}
            </button>
          </div>
        </form>
      </SettingsModalShell>

      {/* 6. Account Information */}
      <SettingsModalShell
        open={activeDialog === "account_info"}
        onClose={() => setActiveDialog(null)}
        title="Account Information"
        subtitle="Verified account details synced with Study Flow"
      >
        <div className="space-y-3 text-xs">
          {[
            { label: "Full Name", value: effectiveFullName },
            { label: "Primary Email", value: effectiveEmail },
            {
              label: "Recovery Email",
              value: profile?.hasRecoveryEmail
                ? `${profile.maskedRecoveryEmail} (${
                    profile.recoveryEmailVerified ? "Verified" : "Pending OTP"
                  })`
                : "Not linked yet",
            },
            { label: "Phone Number", value: profile?.maskedPhone || "Not set" },
            { label: "Sign-in Method", value: profile?.providerLabel || "Firebase Auth" },
            {
              label: "Two-Step Verification",
              value: profile?.twoStepEnabled ? "Enabled" : "Off",
            },
            { label: "Account ID", value: profile?.accountId || user?.uid || "—" },
            {
              label: "Member Since",
              value: profile?.createdAt
                ? new Date(profile.createdAt).toLocaleDateString()
                : "Active",
            },
          ].map((row) => (
            <div
              key={row.label}
              className="flex items-center justify-between gap-3 rounded-2xl border border-[#DCEBE2] bg-[#F7F8F5] px-4 py-3 dark:border-[#344B40] dark:bg-[#171C1B]"
            >
              <span className="font-medium text-[#5D6B67] dark:text-[#9DB0AA]">{row.label}</span>
              <span className="truncate font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                {row.value}
              </span>
            </div>
          ))}

          <div className="pt-2">
            <button
              type="button"
              onClick={() => openDialog("recovery_email")}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-[#DCEBE2] bg-[#DCEBE2]/70 px-4 py-2.5 text-xs font-semibold text-[#16866A] hover:bg-[#DCEBE2] dark:border-[#344B40] dark:bg-[#344B40] dark:text-[#42C99A]"
            >
              <MailCheck className="h-4 w-4" />
              {profile?.hasRecoveryEmail ? "Update Recovery Email" : "Link Recovery Email via OTP"}
            </button>
          </div>
        </div>
      </SettingsModalShell>

      {/* 7. Theme Color Selection */}
      <SettingsModalShell
        open={activeDialog === "theme_color"}
        onClose={() => setActiveDialog(null)}
        title="Theme Color Selection"
        subtitle="Choose your preferred accent palette across Study Flow."
        maxWidthClass="max-w-md"
      >
        <div className="grid grid-cols-2 gap-3">
          {accentThemes.map((opt) => {
            const selected = accentTheme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  onChangeAccentTheme(opt.id);
                  void savePreferences(
                    { ...preferences, themeColor: opt.id },
                    `Theme color set to ${opt.label}.`
                  );
                  setActiveDialog(null);
                }}
                className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition-all ${
                  selected
                    ? "border-[#16866A] bg-[#DCEBE2]/75 ring-2 ring-[#16866A]/20 dark:border-[#42C99A] dark:bg-[#344B40] dark:ring-[#42C99A]/25"
                    : "border-[#DCEBE2] bg-[#F7F8F5] hover:bg-white dark:border-[#344B40] dark:bg-[#171C1B]"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className="h-6 w-6 rounded-full border border-white shadow-xs"
                    style={{ backgroundColor: opt.swatch }}
                  />
                  <span className="text-xs font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                    {opt.label}
                  </span>
                </div>
                {selected && <Check className="h-4 w-4 text-[#16866A] dark:text-[#42C99A]" />}
              </button>
            );
          })}
        </div>
      </SettingsModalShell>

      {/* 8. Font Size Adjustment */}
      <SettingsModalShell
        open={activeDialog === "font_size"}
        onClose={() => setActiveDialog(null)}
        title="Font Size Adjustment"
        subtitle="Scale interface typography comfortably for reading."
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#DCEBE2] bg-[#F7F8F5] p-4 dark:border-[#344B40] dark:bg-[#171C1B]">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5D6B67] dark:text-[#9DB0AA]">
              Preview
            </p>
            <p
              className="mt-1 font-medium text-[#252B2A] dark:text-[#F1F4F2]"
              style={{
                fontSize:
                  preferences.fontSize === "small"
                    ? "13px"
                    : preferences.fontSize === "large"
                    ? "17px"
                    : "15px",
              }}
            >
              Stay focused on one milestone at a time — Study Flow.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            {(
              [
                { id: "small", label: "Small", desc: "Compact" },
                { id: "default", label: "Default", desc: "Balanced" },
                { id: "large", label: "Large", desc: "Comfortable" },
              ] as Array<{ id: FontSizePreference; label: string; desc: string }>
            ).map((opt) => {
              const selected = preferences.fontSize === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    void savePreferences(
                      { ...preferences, fontSize: opt.id },
                      `Font size changed to ${opt.label}.`
                    );
                    setActiveDialog(null);
                  }}
                  className={`rounded-2xl border p-3 text-center transition-all ${
                    selected
                      ? "border-[#16866A] bg-[#DCEBE2]/75 dark:border-[#42C99A] dark:bg-[#344B40]"
                      : "border-[#DCEBE2] bg-[#F7F8F5] hover:bg-white dark:border-[#344B40] dark:bg-[#171C1B]"
                  }`}
                >
                  <p className="text-xs font-bold text-[#252B2A] dark:text-[#F1F4F2]">{opt.label}</p>
                  <p className="mt-0.5 text-[11px] text-[#5D6B67] dark:text-[#9DB0AA]">
                    {opt.desc}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </SettingsModalShell>

      {/* 9. Language Selection */}
      <SettingsModalShell
        open={activeDialog === "language"}
        onClose={() => setActiveDialog(null)}
        title="Language Selection"
        subtitle="Select your preferred display language."
        maxWidthClass="max-w-md"
      >
        <div className="space-y-2">
          {LANGUAGE_OPTIONS.map((lang) => {
            const selected = preferences.language === lang.code;
            return (
              <button
                key={lang.code}
                type="button"
                onClick={() => {
                  void savePreferences(
                    { ...preferences, language: lang.code as LanguageCode },
                    `Language updated to ${lang.label}.`
                  );
                  setActiveDialog(null);
                }}
                className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left transition-colors ${
                  selected
                    ? "border-[#16866A] bg-[#DCEBE2]/75 dark:border-[#42C99A] dark:bg-[#344B40]"
                    : "border-[#DCEBE2] bg-[#F7F8F5] hover:bg-white dark:border-[#344B40] dark:bg-[#171C1B]"
                }`}
              >
                <div className="flex items-center gap-3">
                  <Globe className="h-4 w-4 text-[#16866A] dark:text-[#42C99A]" />
                  <div>
                    <p className="text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                      {lang.nativeLabel}
                    </p>
                    <p className="text-[11px] text-[#5D6B67] dark:text-[#9DB0AA]">{lang.label}</p>
                  </div>
                </div>
                {selected && <Check className="h-4 w-4 text-[#16866A] dark:text-[#42C99A]" />}
              </button>
            );
          })}
        </div>
      </SettingsModalShell>

      {/* 10. Daily Study Goal */}
      <SettingsModalShell
        open={activeDialog === "daily_goal"}
        onClose={() => setActiveDialog(null)}
        title="Daily Study Goal"
        subtitle="Set your daily focused study target."
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div className="rounded-2xl bg-[#DCEBE2]/75 p-4 text-center dark:bg-[#344B40]">
            <p className="font-display text-2xl font-extrabold text-[#16866A] dark:text-[#42C99A]">
              {formatMinutesLabel(goalMinutesDraft)}
            </p>
          </div>

          <input
            type="range"
            min={30}
            max={360}
            step={15}
            value={goalMinutesDraft}
            onChange={(e) => setGoalMinutesDraft(Number(e.target.value))}
            className="w-full accent-[#16866A] dark:accent-[#42C99A]"
          />

          <div className="grid grid-cols-3 gap-2">
            {[60, 90, 120, 180, 240, 300].map((mins) => (
              <button
                key={mins}
                type="button"
                onClick={() => setGoalMinutesDraft(mins)}
                className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                  goalMinutesDraft === mins
                    ? "border-[#16866A] bg-[#DCEBE2]/80 text-[#16866A] dark:border-[#42C99A] dark:bg-[#344B40] dark:text-[#42C99A]"
                    : "border-[#DCEBE2] bg-[#F7F8F5] text-[#5D6B67] dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#9DB0AA]"
                }`}
              >
                {formatMinutesLabel(mins)}
              </button>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setActiveDialog(null)}
              className="rounded-xl border border-[#DCEBE2] px-4 py-2 text-xs font-semibold text-[#5D6B67] dark:border-[#344B40] dark:text-[#9DB0AA]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                void savePreferences(
                  {
                    ...preferences,
                    studyPreferences: {
                      ...preferences.studyPreferences,
                      dailyStudyGoalMinutes: goalMinutesDraft,
                    },
                  },
                  `Daily study goal set to ${formatMinutesLabel(goalMinutesDraft)}.`
                );
                setActiveDialog(null);
              }}
              className="rounded-xl bg-[#16866A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#127058] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589]"
            >
              Save Goal
            </button>
          </div>
        </div>
      </SettingsModalShell>

      {/* 11. Study Reminder Time */}
      <SettingsModalShell
        open={activeDialog === "reminder_time"}
        onClose={() => setActiveDialog(null)}
        title="Study Reminder Time"
        subtitle="Pick when you'd like your daily study reminder prompt."
        maxWidthClass="max-w-sm"
      >
        <div className="space-y-4">
          <input
            type="time"
            value={reminderTimeDraft}
            onChange={(e) => setReminderTimeDraft(e.target.value)}
            className="w-full rounded-2xl border border-[#DCEBE2] bg-[#F7F8F5] px-4 py-3 text-center font-mono text-lg font-bold text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setActiveDialog(null)}
              className="rounded-xl border border-[#DCEBE2] px-4 py-2 text-xs font-semibold text-[#5D6B67] dark:border-[#344B40] dark:text-[#9DB0AA]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                void savePreferences(
                  {
                    ...preferences,
                    studyPreferences: {
                      ...preferences.studyPreferences,
                      reminderTime: reminderTimeDraft,
                    },
                  },
                  `Study reminder time updated to ${formatReminderTime(reminderTimeDraft)}.`
                );
                setActiveDialog(null);
              }}
              className="rounded-xl bg-[#16866A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#127058] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589]"
            >
              Save Time
            </button>
          </div>
        </div>
      </SettingsModalShell>

      {/* 12. Weekly Study Target */}
      <SettingsModalShell
        open={activeDialog === "weekly_target"}
        onClose={() => setActiveDialog(null)}
        title="Weekly Study Target"
        subtitle="Used across your dashboard and analytics progress summaries."
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div className="rounded-2xl bg-[#FAF3DF] p-4 text-center dark:bg-[#2F2A1D]">
            <p className="font-display text-2xl font-extrabold text-[#B08A38] dark:text-[#D5B46A]">
              {weeklyHoursDraft} hours / week
            </p>
          </div>

          <input
            type="range"
            min={1}
            max={60}
            step={1}
            value={weeklyHoursDraft}
            onChange={(e) => setWeeklyHoursDraft(Number(e.target.value))}
            className="w-full accent-[#16866A] dark:accent-[#42C99A]"
          />

          <div className="grid grid-cols-3 gap-2">
            {[5, 10, 15, 20, 25, 35].map((hrs) => (
              <button
                key={hrs}
                type="button"
                onClick={() => setWeeklyHoursDraft(hrs)}
                className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                  weeklyHoursDraft === hrs
                    ? "border-[#16866A] bg-[#DCEBE2]/80 text-[#16866A] dark:border-[#42C99A] dark:bg-[#344B40] dark:text-[#42C99A]"
                    : "border-[#DCEBE2] bg-[#F7F8F5] text-[#5D6B67] dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#9DB0AA]"
                }`}
              >
                {hrs} hrs/wk
              </button>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setActiveDialog(null)}
              className="rounded-xl border border-[#DCEBE2] px-4 py-2 text-xs font-semibold text-[#5D6B67] dark:border-[#344B40] dark:text-[#9DB0AA]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                void savePreferences(
                  {
                    ...preferences,
                    studyPreferences: {
                      ...preferences.studyPreferences,
                      weeklyStudyTargetHours: weeklyHoursDraft,
                    },
                  },
                  `Weekly study target updated to ${weeklyHoursDraft} hours/week.`
                );
                setActiveDialog(null);
              }}
              className="rounded-xl bg-[#16866A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#127058] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589]"
            >
              Save Target
            </button>
          </div>
        </div>
      </SettingsModalShell>

      {/* 13. Default Dashboard Preferences */}
      <SettingsModalShell
        open={activeDialog === "dashboard_prefs"}
        onClose={() => setActiveDialog(null)}
        title="Default Dashboard Preferences"
        subtitle="Customize how your Home Dashboard displays tasks and cards."
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
              Default Task Filter
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(["All", "Pending", "Completed"] as TaskFilter[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setDashFilterDraft(f)}
                  className={`rounded-xl border py-2 text-xs font-semibold ${
                    dashFilterDraft === f
                      ? "border-[#16866A] bg-[#DCEBE2]/80 text-[#16866A] dark:border-[#42C99A] dark:bg-[#344B40] dark:text-[#42C99A]"
                      : "border-[#DCEBE2] bg-[#F7F8F5] text-[#5D6B67] dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#9DB0AA]"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
              Default Task Sort Order
            </label>
            <select
              value={dashSortDraft}
              onChange={(e) => setDashSortDraft(e.target.value as TaskSort)}
              className="w-full rounded-xl border border-[#DCEBE2] bg-white px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
            >
              <option value="dueDate">Due Date (Earliest First)</option>
              <option value="priority">Priority (High to Low)</option>
              <option value="newest">Newest Added</option>
            </select>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-[#DCEBE2] bg-[#F7F8F5] px-4 py-3 dark:border-[#344B40] dark:bg-[#171C1B]">
            <div>
              <p className="text-xs font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                Show Daily Motivation Card
              </p>
              <p className="text-[11px] text-[#5D6B67] dark:text-[#9DB0AA]">
                Display daily focus quote artwork on Dashboard
              </p>
            </div>
            <AndroidSwitch
              checked={dashMotivationDraft}
              label="Show Daily Motivation Card"
              onChange={setDashMotivationDraft}
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setActiveDialog(null)}
              className="rounded-xl border border-[#DCEBE2] px-4 py-2 text-xs font-semibold text-[#5D6B67] dark:border-[#344B40] dark:text-[#9DB0AA]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                void savePreferences(
                  {
                    ...preferences,
                    studyPreferences: {
                      ...preferences.studyPreferences,
                      defaultTaskFilter: dashFilterDraft,
                      defaultTaskSort: dashSortDraft,
                      showMotivationCard: dashMotivationDraft,
                    },
                  },
                  "Default dashboard preferences updated."
                );
                setActiveDialog(null);
              }}
              className="rounded-xl bg-[#16866A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#127058] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589]"
            >
              Save Preferences
            </button>
          </div>
        </div>
      </SettingsModalShell>

      {/* 14. Active Login Sessions */}
      <ActiveSessionsModal
        open={activeDialog === "sessions"}
        sessions={sessions}
        loading={sessionsLoading}
        revokingId={revokingId}
        onRefresh={() => void refreshSessions()}
        onRevoke={(id) => void handleRevokeSession(id)}
        onLogoutAll={() => openDialog("logout_all")}
        onClose={() => setActiveDialog(null)}
      />

      {/* 15. Logout All Devices Confirmation */}
      <LogoutAllConfirmModal
        open={activeDialog === "logout_all"}
        busy={logoutAllBusy}
        onConfirm={() => void handleLogoutAllDevices()}
        onClose={() => setActiveDialog(null)}
      />

      {/* 16. About / Version / Privacy / Terms */}
      <AppInfoModal mode={appInfoMode} onClose={() => setAppInfoMode(null)} />

      {/* 17. Help & Support */}
      <HelpSupportModal
        open={activeDialog === "help"}
        signedIn={Boolean(user)}
        getAuthToken={() => getAuthToken(deviceId)}
        onSuccess={(msg) => showConfirmation(msg)}
        onClose={() => setActiveDialog(null)}
      />
    </div>
  );
}
