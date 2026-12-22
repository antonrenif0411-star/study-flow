import React, { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import { AlertCircle, CheckCircle2, Clock, Mail, RefreshCw, ShieldCheck } from "lucide-react";

interface OtpVerificationProps {
  targetEmail: string;
  expiresAt: number;
  resendAvailableAt: number;
  busy?: boolean;
  error?: string;
  notice?: string;
  submitLabel?: string;
  variant?: "light" | "auto";
  onVerify: (otp: string) => Promise<void>;
  onResend: () => Promise<void>;
  onCancel?: () => void;
}

function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function OtpVerification({
  targetEmail,
  expiresAt,
  resendAvailableAt,
  busy = false,
  error = "",
  notice = "",
  submitLabel = "Verify Code",
  variant = "auto",
  onVerify,
  onResend,
  onCancel,
}: OtpVerificationProps) {
  const [digits, setDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    inputRefs.current[0]?.focus();
  }, [expiresAt]);

  const expirySeconds = Math.max(0, Math.ceil((expiresAt - nowMs) / 1000));
  const resendSeconds = Math.max(0, Math.ceil((resendAvailableAt - nowMs) / 1000));
  const isExpired = expirySeconds <= 0;
  const code = digits.join("");
  const isComplete = code.length === 6;

  function focusIndex(idx: number) {
    const clamped = Math.max(0, Math.min(5, idx));
    inputRefs.current[clamped]?.focus();
    inputRefs.current[clamped]?.select();
  }

  function handleChange(idx: number, rawValue: string) {
    const onlyDigits = rawValue.replace(/\D/g, "");
    if (!onlyDigits) {
      const next = [...digits];
      next[idx] = "";
      setDigits(next);
      return;
    }

    if (onlyDigits.length > 1) {
      const next = [...digits];
      for (let i = 0; i < onlyDigits.length && idx + i < 6; i++) {
        next[idx + i] = onlyDigits[i];
      }
      setDigits(next);
      focusIndex(Math.min(5, idx + onlyDigits.length));
      return;
    }

    const next = [...digits];
    next[idx] = onlyDigits;
    setDigits(next);
    if (idx < 5) {
      focusIndex(idx + 1);
    }
  }

  function handleKeyDown(idx: number, e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace") {
      if (digits[idx]) {
        const next = [...digits];
        next[idx] = "";
        setDigits(next);
      } else if (idx > 0) {
        const next = [...digits];
        next[idx - 1] = "";
        setDigits(next);
        focusIndex(idx - 1);
      }
      e.preventDefault();
      return;
    }
    if (e.key === "ArrowLeft" && idx > 0) {
      e.preventDefault();
      focusIndex(idx - 1);
      return;
    }
    if (e.key === "ArrowRight" && idx < 5) {
      e.preventDefault();
      focusIndex(idx + 1);
      return;
    }
    if (e.key === "Enter" && isComplete && !busy && !isExpired) {
      e.preventDefault();
      void onVerify(code);
    }
  }

  function handlePaste(e: ClipboardEvent<HTMLInputElement>) {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    const next = ["", "", "", "", "", ""];
    for (let i = 0; i < pasted.length; i++) {
      next[i] = pasted[i];
    }
    setDigits(next);
    focusIndex(Math.min(5, pasted.length - 1));
  }

  async function handleResendClick() {
    if (resendSeconds > 0 || busy) return;
    setDigits(["", "", "", "", "", ""]);
    await onResend();
    inputRefs.current[0]?.focus();
  }

  const isAutoDark = variant === "auto";
  const boxClass = isAutoDark
    ? "border-[#DCEBE2] bg-white text-[#252B2A] focus:border-[#16866A] focus:ring-[#16866A]/20 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A] dark:focus:ring-[#42C99A]/25"
    : "border-[#DCEBE2] bg-white text-[#252B2A] focus:border-[#16866A] focus:ring-[#16866A]/20";

  const surfaceClass = isAutoDark
    ? "border-[#DCEBE2] bg-[#F7F8F5] text-[#252B2A] dark:border-[#344B40] dark:bg-[#171C1B]/80 dark:text-[#F1F4F2]"
    : "border-[#DCEBE2] bg-[#F7F8F5] text-[#252B2A]";

  const mutedTextClass = isAutoDark
    ? "text-[#252B2A]/65 dark:text-[#F1F4F2]/65"
    : "text-[#252B2A]/65";

  return (
    <div className="space-y-4">
      <div className={`flex items-center gap-3 rounded-2xl border px-4 py-3 ${surfaceClass}`}>
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
            isAutoDark
              ? "bg-[#DCEBE2]/70 text-[#16866A] shadow-xs dark:bg-[#344B40] dark:text-[#42C99A]"
              : "bg-[#DCEBE2]/70 text-[#16866A] shadow-xs"
          }`}
        >
          <Mail className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <p className={`text-xs font-medium ${mutedTextClass}`}>
            6-digit code sent to
          </p>
          <p
            className={`truncate font-mono text-xs sm:text-sm font-bold tracking-wide ${
              isAutoDark ? "text-[#252B2A] dark:text-[#F1F4F2]" : "text-[#252B2A]"
            }`}
          >
            {targetEmail}
          </p>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-500/40 dark:bg-rose-950/50 dark:text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="flex items-start gap-2.5 rounded-xl border border-[#DCEBE2] bg-[#DCEBE2]/45 px-3.5 py-2.5 text-xs font-medium text-[#16866A] dark:border-[#344B40] dark:bg-[#344B40]/60 dark:text-[#42C99A]">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#16866A] dark:text-[#42C99A]" />
          <span>{notice}</span>
        </div>
      )}

      {/* 6 Separate OTP Input Boxes */}
      <div>
        <label
          className={`mb-2 block text-xs font-semibold ${
            isAutoDark ? "text-[#252B2A] dark:text-[#F1F4F2]" : "text-[#252B2A]"
          }`}
        >
          Enter Verification Code
        </label>
        <div
          className="grid grid-cols-6 gap-2 sm:gap-2.5"
          role="group"
          aria-label="6-digit email verification code"
        >
          {digits.map((digit, idx) => (
            <input
              key={idx}
              ref={(el) => {
                inputRefs.current[idx] = el;
              }}
              type="text"
              inputMode="numeric"
              autoComplete={idx === 0 ? "one-time-code" : "off"}
              maxLength={6}
              value={digit}
              disabled={busy || isExpired}
              aria-label={`OTP digit ${idx + 1}`}
              onChange={(e) => handleChange(idx, e.target.value)}
              onKeyDown={(e) => handleKeyDown(idx, e)}
              onPaste={handlePaste}
              onFocus={(e) => e.target.select()}
              className={`h-12 sm:h-13 w-full rounded-xl border text-center font-mono text-lg sm:text-xl font-bold shadow-2xs transition-all focus:outline-none focus:ring-2 disabled:opacity-50 ${boxClass}`}
            />
          ))}
        </div>
      </div>

      {/* Countdown Timer & Resend Action */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="inline-flex items-center gap-1.5 font-medium">
          <Clock
            className={`h-3.5 w-3.5 ${
              isExpired
                ? "text-rose-500"
                : expirySeconds <= 60
                ? "text-[#D5B46A]"
                : isAutoDark
                ? "text-[#16866A] dark:text-[#42C99A]"
                : "text-[#16866A]"
            }`}
          />
          {isExpired ? (
            <span className="text-rose-600 dark:text-rose-400 font-semibold">
              Code expired. Request a new code below.
            </span>
          ) : (
            <span className={mutedTextClass}>
              Expires in{" "}
              <span
                className={`font-mono font-bold ${
                  expirySeconds <= 60
                    ? "text-[#9A7B36] dark:text-[#D5B46A]"
                    : isAutoDark
                    ? "text-[#252B2A] dark:text-[#F1F4F2]"
                    : "text-[#252B2A]"
                }`}
              >
                {formatCountdown(expirySeconds)}
              </span>
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => void handleResendClick()}
          disabled={resendSeconds > 0 || busy}
          className={`inline-flex items-center gap-1.5 font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
            isAutoDark
              ? "text-[#16866A] hover:text-[#116B54] dark:text-[#42C99A] dark:hover:text-[#68DBB3]"
              : "text-[#16866A] hover:text-[#116B54]"
          }`}
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {resendSeconds > 0 ? `Resend in ${resendSeconds}s` : "Resend Code"}
        </button>
      </div>

      {/* Verify / Cancel Buttons */}
      <div className="flex flex-wrap items-center gap-2.5 pt-1">
        <button
          type="button"
          disabled={!isComplete || busy || isExpired}
          onClick={() => void onVerify(code)}
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#16866A] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_10px_24px_-10px_rgba(22,134,106,0.45)] transition-all duration-200 hover:bg-[#127058] active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#35B588]"
        >
          <ShieldCheck className="h-4 w-4" />
          {busy ? "Verifying..." : submitLabel}
        </button>

        {onCancel && (
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className={`rounded-xl border px-4 py-2.5 text-xs font-semibold transition-colors ${
              isAutoDark
                ? "border-[#DCEBE2] bg-white text-[#252B2A] hover:bg-[#F7F8F5] dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:hover:bg-[#344B40]/50"
                : "border-[#DCEBE2] bg-white text-[#252B2A] hover:bg-[#F7F8F5]"
            }`}
          >
            Back
          </button>
        )}
      </div>
    </div>
  );
}
