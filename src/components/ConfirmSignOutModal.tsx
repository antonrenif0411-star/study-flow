import React, { useEffect, useRef, useState } from "react";
import { LogOut } from "lucide-react";

interface ConfirmSignOutModalProps {
  open: boolean;
  busy?: boolean;
  forceLight?: boolean;
  onConfirm: () => Promise<void> | void;
  onCancel: () => void;
}

export default function ConfirmSignOutModal({
  open,
  busy = false,
  forceLight = false,
  onConfirm,
  onCancel,
}: ConfirmSignOutModalProps) {
  const [rendered, setRendered] = useState(open);
  const [visible, setVisible] = useState(false);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (open) {
      setRendered(true);
      const frame = window.requestAnimationFrame(() => {
        setVisible(true);
      });
      return () => window.cancelAnimationFrame(frame);
    } else {
      setVisible(false);
      const timer = window.setTimeout(() => {
        setRendered(false);
      }, 200);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    const focusTimer = window.setTimeout(() => {
      cancelBtnRef.current?.focus();
    }, 60);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.clearTimeout(focusTimer);
    };
  }, [open, busy, onCancel]);

  if (!rendered) return null;

  const cardSurface = forceLight
    ? "border-[#DCEBE2] bg-white text-[#252B2A] shadow-[0_28px_70px_-20px_rgba(22,134,106,0.22)]"
    : "border-[#DCEBE2] bg-white text-[#252B2A] shadow-[0_28px_70px_-20px_rgba(22,134,106,0.22)] dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#F1F4F2] dark:shadow-[0_28px_70px_-20px_rgba(0,0,0,0.7)]";

  const iconSurface = forceLight
    ? "bg-[#DCEBE2]/60 text-[#16866A] border-[#DCEBE2]"
    : "bg-[#DCEBE2]/60 text-[#16866A] border-[#DCEBE2] dark:border-[#344B40] dark:bg-[#344B40] dark:text-[#42C99A]";

  const msgColor = forceLight
    ? "text-[#252B2A]/70"
    : "text-[#252B2A]/70 dark:text-[#F1F4F2]/70";

  const noBtnSurface = forceLight
    ? "border-[#DCEBE2] bg-[#F7F8F5] text-[#252B2A] hover:bg-[#DCEBE2]/50"
    : "border-[#DCEBE2] bg-[#F7F8F5] text-[#252B2A] hover:bg-[#DCEBE2]/50 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:hover:bg-[#344B40]/60";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-signout-title"
      aria-describedby="confirm-signout-desc"
      onClick={() => {
        if (!busy) onCancel();
      }}
      className={`fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 transition-all duration-200 ease-out ${
        visible
          ? "bg-[#171C1B]/40 opacity-100 backdrop-blur-[4px]"
          : "bg-[#171C1B]/0 opacity-0 backdrop-blur-0 pointer-events-none"
      }`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-sm rounded-3xl border p-6 sm:p-7 text-center transition-all duration-200 ease-out ${cardSurface} ${
          visible
            ? "scale-100 translate-y-0 opacity-100"
            : "scale-95 translate-y-2 opacity-0"
        }`}
      >
        <div
          className={`mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border shadow-sm ${iconSurface}`}
        >
          <LogOut className="h-5 w-5" />
        </div>

        <h2
          id="confirm-signout-title"
          className="font-display text-xl font-extrabold tracking-tight"
        >
          Confirm Sign Out
        </h2>

        <p
          id="confirm-signout-desc"
          className={`mt-2 text-sm leading-relaxed ${msgColor}`}
        >
          Are you sure you want to sign out of your Study Flow account?
        </p>

        {/* Vertical button stack */}
        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => void onConfirm()}
            className="w-full rounded-xl bg-rose-600 px-5 py-3 text-sm font-bold text-white shadow-[0_12px_26px_-10px_rgba(225,29,72,0.45)] transition-all hover:bg-rose-700 active:scale-[0.98] disabled:opacity-60 dark:bg-rose-500 dark:hover:bg-rose-400"
          >
            {busy ? "Signing out..." : "Yes, Confirm Sign Out"}
          </button>

          <button
            ref={cancelBtnRef}
            type="button"
            disabled={busy}
            onClick={onCancel}
            className={`w-full rounded-xl border px-5 py-3 text-sm font-semibold shadow-sm transition-colors active:scale-[0.98] disabled:opacity-60 ${noBtnSurface}`}
          >
            No
          </button>
        </div>
      </div>
    </div>
  );
}
