import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Calendar, ChevronLeft, ChevronRight, X } from "lucide-react";

interface CompactDatePickerProps {
  id?: string;
  value: string; // YYYY-MM-DD or ""
  onChange: (nextIso: string) => void;
  todayIso: string;
  variant?: "field" | "inline";
  placeholder?: string;
  displayLabel?: string;
  className?: string;
  allowClear?: boolean;
  ariaLabel?: string;
  isOverdue?: boolean;
  isDueToday?: boolean;
}

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const POPOVER_WIDTH = 272;
const POPOVER_ESTIMATED_HEIGHT = 316;

function parseIsoLocal(iso: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function toIsoLocal(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatReadableDate(iso: string): string {
  const date = parseIsoLocal(iso);
  if (!date) return iso;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function CompactDatePicker({
  id,
  value,
  onChange,
  todayIso,
  variant = "field",
  placeholder = "Select due date",
  displayLabel,
  className = "",
  allowClear = true,
  ariaLabel = "Select due date",
  isOverdue = false,
  isDueToday = false,
}: CompactDatePickerProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<{ top: number; left: number }>({
    top: 0,
    left: 0,
  });

  const initialViewDate = useMemo(() => {
    return parseIsoLocal(value) ?? parseIsoLocal(todayIso) ?? new Date();
  }, [value, todayIso]);

  const [viewYear, setViewYear] = useState(initialViewDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialViewDate.getMonth());

  function updatePosition() {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left =
      variant === "inline"
        ? rect.right - POPOVER_WIDTH
        : rect.left;

    // Clamp cleanly inside viewport on desktop and mobile
    left = Math.max(12, Math.min(left, vw - POPOVER_WIDTH - 12));

    const spaceBelow = vh - rect.bottom;
    const openAbove =
      spaceBelow < POPOVER_ESTIMATED_HEIGHT + 12 &&
      rect.top > POPOVER_ESTIMATED_HEIGHT + 12;

    const top = openAbove
      ? Math.max(12, rect.top - POPOVER_ESTIMATED_HEIGHT - 6)
      : Math.min(vh - POPOVER_ESTIMATED_HEIGHT - 12, rect.bottom + 6);

    setCoords({ top: Math.max(12, top), left });
  }

  function handleOpenToggle() {
    if (!open) {
      const anchor =
        parseIsoLocal(value) ?? parseIsoLocal(todayIso) ?? new Date();
      setViewYear(anchor.getFullYear());
      setViewMonth(anchor.getMonth());
      updatePosition();
      setOpen(true);
    } else {
      setOpen(false);
    }
  }

  useEffect(() => {
    if (!open) return;

    function handleOutside(event: MouseEvent | TouchEvent) {
      const target = event.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      setOpen(false);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    function handleViewportChange() {
      updatePosition();
    }

    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("touchstart", handleOutside);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("scroll", handleViewportChange, true);

    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("touchstart", handleOutside);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("scroll", handleViewportChange, true);
    };
  }, [open, variant]);

  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const startWeekday = firstOfMonth.getDay();
    const startDate = new Date(viewYear, viewMonth, 1 - startWeekday);

    return Array.from({ length: 42 }, (_, idx) => {
      const cellDate = new Date(startDate);
      cellDate.setDate(startDate.getDate() + idx);
      const iso = toIsoLocal(cellDate);
      return {
        iso,
        day: cellDate.getDate(),
        inCurrentMonth: cellDate.getMonth() === viewMonth,
        isToday: iso === todayIso,
        isSelected: iso === value,
      };
    });
  }, [viewYear, viewMonth, todayIso, value]);

  const monthHeading = new Date(viewYear, viewMonth, 1).toLocaleDateString(
    "en-US",
    { month: "long", year: "numeric" }
  );

  function goPrevMonth() {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function goNextMonth() {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  function selectDate(iso: string) {
    onChange(iso);
    setOpen(false);
  }

  const labelText =
    displayLabel !== undefined
      ? displayLabel
      : value
        ? formatReadableDate(value)
        : placeholder;

  const popover = open
    ? createPortal(
        <div
          ref={popoverRef}
          role="dialog"
          aria-label="Choose date"
          style={{
            position: "fixed",
            top: `${coords.top}px`,
            left: `${coords.left}px`,
            width: `${POPOVER_WIDTH}px`,
          }}
          className="z-[90] rounded-2xl border border-[#DCEBE2] bg-white p-3.5 shadow-[0_20px_50px_-16px_rgba(37,43,42,0.18)] dark:border-[#344B40] dark:bg-[#222A28] dark:shadow-[0_22px_54px_-14px_rgba(0,0,0,0.65)]"
        >
          {/* Month Header */}
          <div className="mb-2.5 flex items-center justify-between">
            <button
              type="button"
              onClick={goPrevMonth}
              aria-label="Previous month"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-[#252B2A]/70 transition-colors hover:bg-[#DCEBE2]/70 hover:text-[#252B2A] dark:text-[#9DB0AA] dark:hover:bg-[#344B40] dark:hover:text-[#F1F4F2]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-xs font-bold tracking-tight text-[#252B2A] dark:text-[#F1F4F2]">
              {monthHeading}
            </span>
            <button
              type="button"
              onClick={goNextMonth}
              aria-label="Next month"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-[#252B2A]/70 transition-colors hover:bg-[#DCEBE2]/70 hover:text-[#252B2A] dark:text-[#9DB0AA] dark:hover:bg-[#344B40] dark:hover:text-[#F1F4F2]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Weekday Headers */}
          <div className="mb-1 grid grid-cols-7 text-center">
            {WEEKDAYS.map((day) => (
              <span
                key={day}
                className="py-1 text-[10px] font-semibold uppercase tracking-wide text-[#252B2A]/50 dark:text-[#9DB0AA]"
              >
                {day}
              </span>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-0.5">
            {calendarCells.map((cell) => (
              <button
                key={cell.iso}
                type="button"
                onClick={() => selectDate(cell.iso)}
                aria-label={formatReadableDate(cell.iso)}
                aria-pressed={cell.isSelected}
                className={`flex h-8 w-8 items-center justify-center rounded-lg text-xs font-medium tabular-nums transition-colors ${
                  cell.isSelected
                    ? "bg-[#16866A] font-bold text-white shadow-xs dark:bg-[#42C99A] dark:text-[#171C1B]"
                    : cell.isToday
                      ? "bg-[#DCEBE2] font-bold text-[#16866A] ring-1 ring-[#16866A]/45 hover:bg-[#CFE3D7] dark:bg-[#344B40] dark:text-[#F1F4F2] dark:ring-[#42C99A]/50"
                      : cell.inCurrentMonth
                        ? "text-[#252B2A] hover:bg-[#DCEBE2]/65 dark:text-[#F1F4F2] dark:hover:bg-[#344B40]/70"
                        : "text-[#252B2A]/30 hover:bg-[#F7F8F5] dark:text-[#9DB0AA]/40 dark:hover:bg-[#171C1B]/60"
                }`}
              >
                {cell.day}
              </button>
            ))}
          </div>

          {/* Footer Quick Actions */}
          <div className="mt-2.5 flex items-center justify-between border-t border-[#DCEBE2]/80 pt-2.5 dark:border-[#344B40]">
            <button
              type="button"
              onClick={() => selectDate(todayIso)}
              className="rounded-lg bg-[#DCEBE2] px-2.5 py-1 text-xs font-semibold text-[#16866A] transition-colors hover:bg-[#CBE0D4] dark:bg-[#344B40] dark:text-[#42C99A] dark:hover:bg-[#3E584C]"
            >
              Today
            </button>
            <div className="flex items-center gap-1">
              {allowClear && value && (
                <button
                  type="button"
                  onClick={() => selectDate("")}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-[#252B2A]/65 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:text-[#9DB0AA] dark:hover:bg-rose-500/15 dark:hover:text-rose-300"
                >
                  <X className="h-3 w-3" />
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg px-2.5 py-1 text-xs font-medium text-[#252B2A]/65 transition-colors hover:bg-[#F7F8F5] hover:text-[#252B2A] dark:text-[#9DB0AA] dark:hover:bg-[#171C1B] dark:hover:text-[#F1F4F2]"
              >
                Close
              </button>
            </div>
          </div>
        </div>,
        document.body
      )
    : null;

  if (variant === "inline") {
    return (
      <>
        <button
          ref={triggerRef}
          id={id}
          type="button"
          onClick={handleOpenToggle}
          aria-label={ariaLabel}
          aria-haspopup="dialog"
          aria-expanded={open}
          title="Click to change due date"
          className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs tabular-nums transition-colors whitespace-nowrap hover:bg-[#DCEBE2]/75 dark:hover:bg-[#344B40]/60 ${
            isOverdue
              ? "bg-rose-50 font-semibold text-rose-700 dark:bg-rose-500/15 dark:text-rose-200"
              : isDueToday
                ? "bg-[#DCEBE2]/90 font-semibold text-[#16866A] dark:bg-[#344B40]/80 dark:text-[#42C99A]"
                : "text-[#252B2A]/75 dark:text-[#9DB0AA]"
          } ${open ? "ring-1 ring-[#16866A]/60 bg-[#DCEBE2] dark:ring-[#42C99A]/60 dark:bg-[#344B40]" : ""} ${className}`}
        >
          <Calendar className="h-3.5 w-3.5 shrink-0 opacity-85" />
          <span>{labelText}</span>
        </button>
        {popover}
      </>
    );
  }

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        onClick={handleOpenToggle}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-left text-sm transition-colors focus:outline-none focus:ring-2 ${
          open
            ? "border-[#16866A] bg-white ring-2 ring-[#DCEBE2] dark:border-[#42C99A] dark:bg-[#171C1B] dark:ring-[#344B40]"
            : "border-[#DCEBE2] bg-[#F7F8F5] hover:border-[#16866A]/50 hover:bg-white dark:border-[#344B40] dark:bg-[#171C1B] dark:hover:border-[#42C99A]/60"
        } ${value ? "text-[#252B2A] dark:text-[#F1F4F2]" : "text-[#252B2A]/45 dark:text-[#9DB0AA]"} ${className}`}
      >
        <span className="truncate tabular-nums">{labelText}</span>
        <Calendar className="h-4 w-4 shrink-0 text-[#16866A] dark:text-[#42C99A]" />
      </button>
      {popover}
    </>
  );
}
