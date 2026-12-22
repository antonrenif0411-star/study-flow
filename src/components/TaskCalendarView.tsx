import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ListChecks,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import type { Priority, Task } from "../types";

interface TaskCalendarViewProps {
  /** Filtered tasks displayed inside calendar cells */
  tasks: Task[];
  /** Full unfiltered task list used for accurate summary metrics */
  allTasks: Task[];
  todayIso: string;
  onToggleTask: (taskId: string) => void;
  onEditTask: (task: Task) => void;
  onDeleteTask: (task: Task) => void;
  onAddTaskForDate: (isoDate: string) => void;
  onUpdateDueDate: (taskId: string, newDueDate: string) => Promise<void> | void;
}

type CalendarMode = "month" | "week";

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseIsoDate(iso: string): Date {
  const parts = iso.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return new Date();
  }
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

function formatReadableDate(iso: string): string {
  if (!iso) return "No due date";
  const d = parseIsoDate(iso);
  return d.toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function priorityChipClasses(priority: Priority, completed: boolean): string {
  if (completed) {
    return "border-[#DCEBE2] bg-[#F7F8F5] text-[#8E9B97] line-through dark:border-[#344B40] dark:bg-[#171C1B]/80 dark:text-[#6E817B]";
  }
  if (priority === "High") {
    return "border-red-200 bg-red-50 text-red-700 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-300";
  }
  if (priority === "Medium") {
    return "border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-500/40 dark:bg-orange-500/15 dark:text-orange-300";
  }
  return "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300";
}

function priorityBadgeClasses(priority: Priority): string {
  if (priority === "High") {
    return "border-red-200 bg-red-50 text-red-700 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-300";
  }
  if (priority === "Medium") {
    return "border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-500/40 dark:bg-orange-500/15 dark:text-orange-300";
  }
  return "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300";
}

function priorityDotColor(priority: Priority): string {
  if (priority === "High") return "bg-red-500";
  if (priority === "Medium") return "bg-orange-500";
  return "bg-emerald-500";
}

const PRIORITY_ORDER: Record<Priority, number> = {
  High: 0,
  Medium: 1,
  Low: 2,
};

export default function TaskCalendarView({
  tasks,
  allTasks,
  todayIso,
  onToggleTask,
  onEditTask,
  onDeleteTask,
  onAddTaskForDate,
  onUpdateDueDate,
}: TaskCalendarViewProps) {
  const [calendarMode, setCalendarMode] = useState<CalendarMode>("month");
  const [cursorDate, setCursorDate] = useState<Date>(() => parseIsoDate(todayIso));
  const [selectedIso, setSelectedIso] = useState<string>(todayIso);
  const [reschedulingId, setReschedulingId] = useState<string | null>(null);

  // Summary metrics always computed from real database tasks
  const summary = useMemo(() => {
    let completed = 0;
    let pending = 0;
    let overdue = 0;
    for (const task of allTasks) {
      if (task.completed) {
        completed += 1;
      } else {
        pending += 1;
        if (task.dueDate && task.dueDate < todayIso) {
          overdue += 1;
        }
      }
    }
    return {
      total: allTasks.length,
      completed,
      pending,
      overdue,
    };
  }, [allTasks, todayIso]);

  // Map tasks by ISO dueDate, sorted by completion then priority
  const tasksByDate = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const task of tasks) {
      if (!task.dueDate) continue;
      const list = map.get(task.dueDate) ?? [];
      list.push(task);
      map.set(task.dueDate, list);
    }
    for (const [dateKey, list] of map.entries()) {
      list.sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        return PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
      });
      map.set(dateKey, list);
    }
    return map;
  }, [tasks]);

  // Undated tasks so none are hidden silently
  const undatedTasks = useMemo(
    () => tasks.filter((t) => !t.dueDate),
    [tasks]
  );

  // Build visible month cells (always complete Sun–Sat rows)
  const monthCells = useMemo(() => {
    const year = cursorDate.getFullYear();
    const month = cursorDate.getMonth();
    const firstOfMonth = new Date(year, month, 1);
    const startOffset = firstOfMonth.getDay();
    const gridStart = new Date(year, month, 1 - startOffset);

    const lastOfMonth = new Date(year, month + 1, 0);
    const totalDays = startOffset + lastOfMonth.getDate();
    const cellCount = Math.ceil(totalDays / 7) * 7;

    const cells: Array<{ iso: string; date: Date; inMonth: boolean }> = [];
    for (let i = 0; i < cellCount; i += 1) {
      const d = new Date(
        gridStart.getFullYear(),
        gridStart.getMonth(),
        gridStart.getDate() + i
      );
      cells.push({
        iso: toIsoDate(d),
        date: d,
        inMonth: d.getMonth() === month,
      });
    }
    return cells;
  }, [cursorDate]);

  // Build visible week cells (Sun–Sat containing cursorDate)
  const weekCells = useMemo(() => {
    const start = new Date(
      cursorDate.getFullYear(),
      cursorDate.getMonth(),
      cursorDate.getDate() - cursorDate.getDay()
    );
    const cells: Array<{ iso: string; date: Date; inMonth: boolean }> = [];
    for (let i = 0; i < 7; i += 1) {
      const d = new Date(
        start.getFullYear(),
        start.getMonth(),
        start.getDate() + i
      );
      cells.push({
        iso: toIsoDate(d),
        date: d,
        inMonth: true,
      });
    }
    return cells;
  }, [cursorDate]);

  const visibleCells = calendarMode === "month" ? monthCells : weekCells;

  const selectedDateTasks = useMemo(
    () => tasksByDate.get(selectedIso) ?? [],
    [tasksByDate, selectedIso]
  );

  const headerTitle = useMemo(() => {
    if (calendarMode === "month") {
      return cursorDate.toLocaleDateString("en-US", {
        month: "long",
        year: "numeric",
      });
    }
    const first = weekCells[0]?.date;
    const last = weekCells[6]?.date;
    if (!first || !last) return "";
    const firstLabel = first.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
    const lastLabel = last.toLocaleDateString("en-US", {
      month: first.getMonth() === last.getMonth() ? undefined : "short",
      day: "numeric",
      year: "numeric",
    });
    return `${firstLabel} – ${lastLabel}`;
  }, [calendarMode, cursorDate, weekCells]);

  function handlePrev() {
    setCursorDate((prev) =>
      calendarMode === "month"
        ? new Date(prev.getFullYear(), prev.getMonth() - 1, 1)
        : new Date(prev.getFullYear(), prev.getMonth(), prev.getDate() - 7)
    );
  }

  function handleNext() {
    setCursorDate((prev) =>
      calendarMode === "month"
        ? new Date(prev.getFullYear(), prev.getMonth() + 1, 1)
        : new Date(prev.getFullYear(), prev.getMonth(), prev.getDate() + 7)
    );
  }

  function handleGoToday() {
    const today = parseIsoDate(todayIso);
    setCursorDate(today);
    setSelectedIso(todayIso);
  }

  async function handleDateChange(taskId: string, nextDate: string) {
    setReschedulingId(taskId);
    try {
      await onUpdateDueDate(taskId, nextDate);
      if (nextDate) {
        setSelectedIso(nextDate);
        setCursorDate(parseIsoDate(nextDate));
      }
    } finally {
      setReschedulingId(null);
    }
  }

  return (
    <div className="space-y-5">
      {/* Compact Task Summary Above the Calendar */}
      <div
        className="grid grid-cols-2 gap-3 sm:grid-cols-4"
        aria-label="Calendar task summary"
      >
        <div className="rounded-2xl border border-[#DCEBE2] bg-white px-4 py-3 transition-all hover:shadow-sm dark:border-[#344B40] dark:bg-[#222A28]">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold tracking-wide text-[#252B2A]/60 uppercase dark:text-[#9DB0AA]">
              Total Tasks
            </span>
            <ListChecks className="h-4 w-4 text-[#16866A] dark:text-[#42C99A]" />
          </div>
          <p className="mt-1.5 font-display text-2xl font-extrabold text-[#252B2A] tabular-nums dark:text-[#F1F4F2]">
            {summary.total}
          </p>
        </div>

        <div className="rounded-2xl border border-[#DCEBE2] bg-[#DCEBE2]/45 px-4 py-3 transition-all hover:shadow-sm dark:border-[#344B40] dark:bg-[#222A28]">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold tracking-wide text-[#252B2A]/60 uppercase dark:text-[#9DB0AA]">
              Completed
            </span>
            <CheckCircle2 className="h-4 w-4 text-[#16866A] dark:text-[#42C99A]" />
          </div>
          <p className="mt-1.5 font-display text-2xl font-extrabold text-[#16866A] tabular-nums dark:text-[#42C99A]">
            {summary.completed}
          </p>
        </div>

        <div className="rounded-2xl border border-[#DCEBE2] bg-[#F7F8F5] px-4 py-3 transition-all hover:shadow-sm dark:border-[#344B40] dark:bg-[#222A28]">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold tracking-wide text-[#252B2A]/60 uppercase dark:text-[#9DB0AA]">
              Pending
            </span>
            <Clock className="h-4 w-4 text-[#D5B46A]" />
          </div>
          <p className="mt-1.5 font-display text-2xl font-extrabold text-[#252B2A] tabular-nums dark:text-[#D5B46A]">
            {summary.pending}
          </p>
        </div>

        <div className="rounded-2xl border border-rose-200/80 bg-rose-50/60 px-4 py-3 transition-all hover:shadow-sm dark:border-rose-500/35 dark:bg-[#222A28]">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold tracking-wide text-[#252B2A]/60 uppercase dark:text-[#9DB0AA]">
              Overdue
            </span>
            <AlertTriangle className="h-4 w-4 text-rose-500 dark:text-rose-400" />
          </div>
          <p className="mt-1.5 font-display text-2xl font-extrabold text-rose-600 tabular-nums dark:text-rose-400">
            {summary.overdue}
          </p>
        </div>
      </div>

      {/* Calendar Controls Header */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#DCEBE2] bg-white p-3.5 shadow-2xs sm:flex-row sm:items-center sm:justify-between dark:border-[#344B40] dark:bg-[#222A28]">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handlePrev}
              aria-label={
                calendarMode === "month" ? "Previous month" : "Previous week"
              }
              title={
                calendarMode === "month" ? "Previous Month" : "Previous Week"
              }
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#DCEBE2] bg-white text-[#252B2A] transition-all hover:border-[#16866A] hover:bg-[#DCEBE2]/60 hover:text-[#16866A] dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:hover:border-[#42C99A] dark:hover:text-[#42C99A]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label={calendarMode === "month" ? "Next month" : "Next week"}
              title={calendarMode === "month" ? "Next Month" : "Next Week"}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#DCEBE2] bg-white text-[#252B2A] transition-all hover:border-[#16866A] hover:bg-[#DCEBE2]/60 hover:text-[#16866A] dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:hover:border-[#42C99A] dark:hover:text-[#42C99A]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <h3 className="min-w-[155px] font-display text-base font-bold tracking-tight text-[#252B2A] sm:text-lg dark:text-[#F1F4F2]">
            {headerTitle}
          </h3>

          <button
            type="button"
            onClick={handleGoToday}
            className="rounded-xl border border-[#DCEBE2] bg-[#DCEBE2]/75 px-3 py-1.5 text-xs font-semibold text-[#16866A] transition-colors hover:bg-[#DCEBE2] dark:border-[#344B40] dark:bg-[#344B40] dark:text-[#42C99A] dark:hover:bg-[#3E584C]"
          >
            Today
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
          {/* Priority Color Legend */}
          <div
            className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-[#252B2A]/65 dark:text-[#9DB0AA]"
            aria-label="Priority legend"
          >
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-red-500" />
              High
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-orange-500" />
              Medium
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
              Low
            </span>
          </div>

          {/* Monthly / Weekly Toggle */}
          <div
            className="inline-flex items-center gap-1 rounded-xl bg-[#F7F8F5] p-1 ring-1 ring-[#DCEBE2] dark:bg-[#171C1B] dark:ring-[#344B40]"
            role="group"
            aria-label="Calendar range"
          >
            <button
              type="button"
              onClick={() => setCalendarMode("month")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap ${
                calendarMode === "month"
                  ? "bg-white text-[#16866A] shadow-xs dark:bg-[#344B40] dark:text-[#42C99A]"
                  : "text-[#252B2A]/65 hover:text-[#252B2A] dark:text-[#9DB0AA] dark:hover:text-[#F1F4F2]"
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setCalendarMode("week")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap ${
                calendarMode === "week"
                  ? "bg-white text-[#16866A] shadow-xs dark:bg-[#344B40] dark:text-[#42C99A]"
                  : "text-[#252B2A]/65 hover:text-[#252B2A] dark:text-[#9DB0AA] dark:hover:text-[#F1F4F2]"
              }`}
            >
              Weekly
            </button>
          </div>
        </div>
      </div>

      {/* Main Split: Calendar Grid + Selected Date Tasks Drawer */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Calendar Grid */}
        <div className="min-w-0 xl:col-span-8">
          <div className="overflow-x-auto pb-1">
            <div className="min-w-[600px]">
              {/* Day of Week Labels */}
              <div className="mb-2 grid grid-cols-7 gap-2">
                {WEEKDAY_LABELS.map((day) => (
                  <div
                    key={day}
                    className="py-1 text-center text-[11px] font-semibold tracking-wider text-[#252B2A]/55 uppercase dark:text-[#9DB0AA]"
                  >
                    {day}
                  </div>
                ))}
              </div>

              {/* Date Cells */}
              <div className="grid grid-cols-7 gap-2">
                {visibleCells.map((cell) => {
                  const dayTasks = tasksByDate.get(cell.iso) ?? [];
                  const isToday = cell.iso === todayIso;
                  const isSelected = cell.iso === selectedIso;
                  const hasOverdue = dayTasks.some(
                    (t) => !t.completed && cell.iso < todayIso
                  );
                  const maxVisible = calendarMode === "week" ? 6 : 3;
                  const overflowCount = Math.max(0, dayTasks.length - maxVisible);

                  return (
                    <div
                      key={cell.iso}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedIso(cell.iso)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedIso(cell.iso);
                        }
                      }}
                      aria-label={`${formatReadableDate(cell.iso)}, ${dayTasks.length} ${
                        dayTasks.length === 1 ? "task" : "tasks"
                      }${hasOverdue ? ", has overdue tasks" : ""}`}
                      aria-pressed={isSelected}
                      className={`group relative flex flex-col rounded-2xl border p-2 text-left transition-all duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#16866A] dark:focus-visible:ring-[#42C99A] ${
                        calendarMode === "week"
                          ? "min-h-[190px]"
                          : "min-h-[108px]"
                      } ${
                        isSelected
                          ? "border-[#16866A] bg-[#DCEBE2]/45 shadow-[0_6px_18px_-6px_rgba(22,134,106,0.28)] ring-1 ring-[#16866A]/40 dark:border-[#42C99A] dark:bg-[#344B40]/55"
                          : cell.inMonth
                            ? hasOverdue
                              ? "border-rose-200/90 bg-white hover:-translate-y-0.5 hover:border-rose-300 hover:shadow-md dark:border-rose-500/35 dark:bg-[#222A28] dark:hover:border-rose-400/60"
                              : "border-[#DCEBE2] bg-white hover:-translate-y-0.5 hover:border-[#16866A]/60 hover:shadow-md dark:border-[#344B40] dark:bg-[#222A28] dark:hover:border-[#42C99A]/60"
                            : "border-[#DCEBE2]/50 bg-[#F7F8F5]/70 opacity-60 hover:opacity-90 dark:border-[#344B40]/40 dark:bg-[#171C1B]/60"
                      }`}
                    >
                      {/* Top row: Date number + overdue warning + quick add button */}
                      <div className="mb-1.5 flex items-center justify-between gap-1">
                        <span
                          className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums transition-transform ${
                            isToday
                              ? "bg-[#16866A] text-white shadow-[0_4px_12px_-2px_rgba(22,134,106,0.45)] dark:bg-[#42C99A] dark:text-[#171C1B]"
                              : cell.inMonth
                                ? "text-[#252B2A] dark:text-[#F1F4F2]"
                                : "text-[#252B2A]/40 dark:text-[#9DB0AA]/50"
                          }`}
                        >
                          {cell.date.getDate()}
                        </span>

                        <div className="flex items-center gap-1">
                          {hasOverdue && (
                            <span
                              title="Contains overdue task"
                              className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-rose-100 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300"
                            >
                              <AlertTriangle className="h-3 w-3" />
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedIso(cell.iso);
                              onAddTaskForDate(cell.iso);
                            }}
                            aria-label={`Add task for ${formatReadableDate(cell.iso)}`}
                            title="Add task on this date"
                            className="flex h-5 w-5 items-center justify-center rounded-full bg-[#DCEBE2] text-[#16866A] opacity-0 transition-all hover:bg-[#16866A] hover:text-white group-hover:opacity-100 focus:opacity-100 dark:bg-[#344B40] dark:text-[#42C99A] dark:hover:bg-[#42C99A] dark:hover:text-[#171C1B]"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      </div>

                      {/* Task Title Chips Inside Date Cell */}
                      <div className="flex-1 space-y-1 overflow-hidden">
                        {dayTasks.slice(0, maxVisible).map((task) => {
                          const isTaskOverdue =
                            !task.completed && task.dueDate < todayIso;
                          return (
                            <button
                              key={task.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedIso(cell.iso);
                                onEditTask(task);
                              }}
                              title={`${task.title} · ${task.priority} priority${
                                task.course ? ` · ${task.course}` : ""
                              }${isTaskOverdue ? " · Overdue" : ""}`}
                              className={`flex w-full items-center gap-1 truncate rounded-md border px-1.5 py-0.5 text-left text-[11px] font-medium transition-opacity hover:opacity-85 ${priorityChipClasses(
                                task.priority,
                                task.completed
                              )}`}
                            >
                              <span
                                className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                  task.completed
                                    ? "bg-[#252B2A]/40 dark:bg-[#9DB0AA]"
                                    : priorityDotColor(task.priority)
                                }`}
                              />
                              <span className="truncate">{task.title}</span>
                            </button>
                          );
                        })}

                        {overflowCount > 0 && (
                          <div className="px-1 text-[10px] font-semibold text-[#16866A] dark:text-[#42C99A]">
                            +{overflowCount} more
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Selected Date Detail Panel */}
        <aside
          aria-label="Selected date tasks"
          className="flex flex-col rounded-2xl border border-[#DCEBE2] bg-white p-4 xl:col-span-4 dark:border-[#344B40] dark:bg-[#222A28]"
        >
          <div className="mb-4 flex items-start justify-between gap-2 border-b border-[#DCEBE2] pb-3 dark:border-[#344B40]">
            <div className="min-w-0">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#16866A] uppercase dark:text-[#42C99A]">
                <CalendarDays className="h-3.5 w-3.5" />
                {selectedIso === todayIso ? "Today" : "Selected Date"}
              </p>
              <h4 className="mt-0.5 truncate font-display text-base font-bold text-[#252B2A] dark:text-[#F1F4F2]">
                {formatReadableDate(selectedIso)}
              </h4>
              <p className="mt-0.5 text-xs text-[#252B2A]/60 tabular-nums dark:text-[#9DB0AA]">
                {selectedDateTasks.length}{" "}
                {selectedDateTasks.length === 1 ? "task" : "tasks"} scheduled
              </p>
            </div>

            <button
              type="button"
              onClick={() => onAddTaskForDate(selectedIso)}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#16866A] px-3 py-2 text-xs font-semibold text-white shadow-sm transition-all hover:bg-[#126D56] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#56D4A8] whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Task
            </button>
          </div>

          {selectedDateTasks.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-[#DCEBE2] bg-[#F7F8F5] px-4 py-10 text-center dark:border-[#344B40] dark:bg-[#171C1B]/60">
              <CalendarIcon className="mb-2 h-8 w-8 text-[#16866A]/60 dark:text-[#42C99A]/60" />
              <p className="text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                No tasks on this day
              </p>
              <p className="mt-1 text-xs text-[#252B2A]/60 dark:text-[#9DB0AA]">
                Click below to schedule a task for this date.
              </p>
              <button
                type="button"
                onClick={() => onAddTaskForDate(selectedIso)}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-[#DCEBE2] bg-[#DCEBE2]/75 px-3.5 py-2 text-xs font-semibold text-[#16866A] transition-colors hover:bg-[#DCEBE2] dark:border-[#344B40] dark:bg-[#344B40] dark:text-[#42C99A] dark:hover:bg-[#3E584C]"
              >
                <Plus className="h-3.5 w-3.5" />
                Schedule Task
              </button>
            </div>
          ) : (
            <div className="space-y-2.5 overflow-y-auto pr-0.5 max-h-[500px]">
              {selectedDateTasks.map((task) => {
                const isOverdue = !task.completed && task.dueDate < todayIso;
                return (
                  <div
                    key={task.id}
                    className={`rounded-2xl border bg-[#F7F8F5] p-3.5 shadow-2xs transition-all hover:shadow-sm dark:bg-[#171C1B]/80 ${
                      isOverdue
                        ? "border-rose-200 dark:border-rose-500/40"
                        : "border-[#DCEBE2] dark:border-[#344B40]"
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <button
                        type="button"
                        onClick={() => onToggleTask(task.id)}
                        aria-label={
                          task.completed
                            ? `Mark "${task.title}" as pending`
                            : `Mark "${task.title}" as completed`
                        }
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-all ${
                          task.completed
                            ? "border-[#16866A] bg-[#16866A] text-white dark:border-[#42C99A] dark:bg-[#42C99A] dark:text-[#171C1B]"
                            : "border-[#DCEBE2] bg-white hover:border-[#16866A] dark:border-[#344B40] dark:bg-[#222A28] dark:hover:border-[#42C99A]"
                        }`}
                      >
                        {task.completed && (
                          <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-sm font-semibold leading-snug ${
                            task.completed
                              ? "text-[#252B2A]/45 line-through dark:text-[#9DB0AA]/60"
                              : "text-[#252B2A] dark:text-[#F1F4F2]"
                          }`}
                        >
                          {task.title}
                        </p>

                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${priorityBadgeClasses(
                              task.priority
                            )}`}
                          >
                            {task.priority}
                          </span>
                          {task.course && (
                            <span className="truncate rounded-md bg-[#DCEBE2]/70 px-2 py-0.5 text-[10px] font-medium text-[#252B2A] dark:bg-[#344B40]/60 dark:text-[#F1F4F2]">
                              {task.course}
                            </span>
                          )}
                          {isOverdue && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
                              <AlertTriangle className="h-2.5 w-2.5" />
                              Overdue
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Direct Due Date Reschedule + Edit / Delete */}
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#DCEBE2]/80 pt-2.5 dark:border-[#344B40]">
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#252B2A]/65 dark:text-[#9DB0AA]">
                        <span>Due:</span>
                        <input
                          type="date"
                          value={task.dueDate}
                          disabled={reschedulingId === task.id}
                          onChange={(e) =>
                            void handleDateChange(task.id, e.target.value)
                          }
                          aria-label={`Change due date for ${task.title}`}
                          className="rounded-lg border border-[#DCEBE2] bg-white px-2 py-1 text-[11px] font-medium text-[#252B2A] focus:border-[#16866A] focus:outline-none disabled:opacity-60 dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                        />
                      </label>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEditTask(task)}
                          aria-label={`Edit ${task.title}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#DCEBE2] bg-white px-2 py-1 text-[11px] font-medium text-[#252B2A] transition-colors hover:border-[#16866A] hover:text-[#16866A] dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#F1F4F2] dark:hover:border-[#42C99A] dark:hover:text-[#42C99A]"
                        >
                          <Pencil className="h-3 w-3" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteTask(task)}
                          aria-label={`Delete ${task.title}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#DCEBE2] bg-white px-2 py-1 text-[11px] font-medium text-[#252B2A]/70 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#9DB0AA] dark:hover:border-rose-500/50 dark:hover:bg-rose-500/15 dark:hover:text-rose-300"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Undated tasks helper section */}
          {undatedTasks.length > 0 && (
            <div className="mt-4 border-t border-[#DCEBE2] pt-3 dark:border-[#344B40]">
              <p className="mb-2 text-[11px] font-semibold tracking-wide text-[#252B2A]/60 uppercase dark:text-[#9DB0AA]">
                Unscheduled Tasks ({undatedTasks.length})
              </p>
              <div className="max-h-32 space-y-1.5 overflow-y-auto pr-0.5">
                {undatedTasks.map((task) => (
                  <div
                    key={task.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-2.5 py-1.5 text-xs dark:border-[#344B40] dark:bg-[#171C1B]"
                  >
                    <button
                      type="button"
                      onClick={() => onEditTask(task)}
                      className="min-w-0 truncate text-left font-medium text-[#252B2A] hover:text-[#16866A] dark:text-[#F1F4F2] dark:hover:text-[#42C99A]"
                    >
                      {task.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDateChange(task.id, selectedIso)}
                      disabled={reschedulingId === task.id}
                      className="shrink-0 rounded-md bg-[#DCEBE2] px-2 py-0.5 text-[10px] font-semibold text-[#16866A] hover:bg-[#CFE3D7] dark:bg-[#344B40] dark:text-[#42C99A]"
                    >
                      Assign
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
