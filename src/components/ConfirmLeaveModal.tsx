import React, { useEffect, useRef, useState } from "react";
import { LogOut } from "lucide-react";

interface ConfirmLeaveModalProps {
  open: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ConfirmLeaveModal({
  open,
  onConfirm,
  onCancel,
}: ConfirmLeaveModalProps) {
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
    }
    setVisible(false);
    const timer = window.setTimeout(() => {
      setRendered(false);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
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
  }, [open, onCancel]);

  if (!rendered) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-leave-title"
      aria-describedby="confirm-leave-desc"
      onClick={onCancel}
      className={`fixed inset-0 z-[110] flex items-center justify-center p-4 sm:p-6 transition-all duration-200 ease-out ${
        visible
          ? "bg-[#171C1B]/45 opacity-100 backdrop-blur-[4px]"
          : "bg-[#171C1B]/0 opacity-0 backdrop-blur-0 pointer-events-none"
      }`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-sm rounded-3xl border border-[#DCEBE2] bg-white p-6 sm:p-7 text-center text-[#252B2A] shadow-[0_28px_70px_-20px_rgba(22,134,106,0.22)] transition-all duration-200 ease-out dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#F1F4F2] dark:shadow-[0_28px_70px_-20px_rgba(0,0,0,0.72)] ${
          visible
            ? "scale-100 translate-y-0 opacity-100"
            : "scale-95 translate-y-2 opacity-0"
        }`}
      >
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#DCEBE2] bg-[#DCEBE2]/60 text-[#16866A] shadow-sm dark:border-[#344B40] dark:bg-[#344B40] dark:text-[#42C99A]">
          <LogOut className="h-5 w-5" />
        </div>

        <h2
          id="confirm-leave-title"
          className="font-display text-xl font-extrabold tracking-tight text-[#252B2A] dark:text-[#F1F4F2]"
        >
          Are you sure you want to leave?
        </h2>

        <p
          id="confirm-leave-desc"
          className="mt-2 text-sm leading-relaxed text-[#252B2A]/70 dark:text-[#9DB0AA]"
        >
          Your StudyFlow progress is safely saved. Do you want to close the
          workspace?
        </p>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row-reverse">
          <button
            type="button"
            onClick={onConfirm}
            className="w-full rounded-xl bg-[#16866A] px-5 py-2.5 text-sm font-bold text-white shadow-[0_12px_26px_-10px_rgba(22,134,106,0.45)] transition-all hover:bg-[#126F58] active:scale-[0.98] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#5AD8AB] whitespace-nowrap"
          >
            Yes, Close
          </button>

          <button
            ref={cancelBtnRef}
            type="button"
            onClick={onCancel}
            className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-5 py-2.5 text-sm font-semibold text-[#252B2A] shadow-xs transition-colors hover:bg-[#DCEBE2]/60 active:scale-[0.98] dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:hover:bg-[#344B40]/60 whitespace-nowrap"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
