import React, { useMemo } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  Flame,
  Plus,
  Quote,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import pastelMotivationArt from "../assets/images/dashboard_pastel_motivation_art_1797699100596.jpg";
import type { Task } from "../types";

interface DashboardLowerSectionProps {
  tasks: Task[];
  todayIso: string;
  darkMode: boolean;
  showMotivationCard?: boolean;
  weeklyStudyTargetHours?: number;
  dailyStudyGoalMinutes?: number;
  onEditTask: (task: Task) => void;
  onToggleTask: (task: Task) => void;
  onAddTask: () => void;
  onOpenAnalytics: () => void;
}

const DAILY_QUOTES = [
  {
    text: "Consistency turns small focused sessions into remarkable results.",
    author: "Daily Focus Principle",
  },
  {
    text: "Plan calmly, work deeply, and let progress speak for itself.",
    author: "Study Flow",
  },
  {
    text: "The secret of getting ahead is getting started on one clear task.",
    author: "Mark Twain",
  },
  {
    text: "Small disciplines repeated with consistency every day lead to great achievements.",
    author: "John C. Maxwell",
  },
  {
    text: "Focus is saying no to distractions so your best ideas can grow.",
    author: "Deep Work Ethos",
  },
  {
    text: "Your future is built in the quiet hours you dedicate today.",
    author: "Study Flow",
  },
  {
    text: "Progress is rarely loud—it lives in every task you finish.",
    author: "Momentum Guide",
  },
];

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

function formatShortDueLabel(dueIso: string, todayIso: string): {
  label: string;
  overdue: boolean;
} {
  if (!dueIso) return { label: "No date", overdue: false };
  const dueDate = parseIsoLocal(dueIso);
  const todayDate = parseIsoLocal(todayIso);
  if (!dueDate || !todayDate) return { label: dueIso, overdue: false };
  const diffDays = Math.round(
    (dueDate.getTime() - todayDate.getTime()) / (1000 * 60 * 60 * 24)
  );
  if (diffDays < 0) {
    return {
      label: `${Math.abs(diffDays)}d overdue`,
      overdue: true,
    };
  }
  if (diffDays === 0) return { label: "Today", overdue: false };
  if (diffDays === 1) return { label: "Tomorrow", overdue: false };
  return {
    label: dueDate.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    }),
    overdue: false,
  };
}

function getPriorityStyle(priority: Task["priority"]) {
  if (priority === "High") {
    return {
      dot: "bg-rose-500",
      chip: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-400/25",
    };
  }
  if (priority === "Medium") {
    return {
      dot: "bg-[#D5B46A]",
      chip: "bg-[#D5B46A]/15 text-[#99772E] border-[#D5B46A]/45 dark:bg-[#D5B46A]/15 dark:text-[#D5B46A] dark:border-[#D5B46A]/35",
    };
  }
  return {
    dot: "bg-[#16866A] dark:bg-[#42C99A]",
    chip: "bg-[#DCEBE2] text-[#16866A] border-[#16866A]/25 dark:bg-[#344B40] dark:text-[#42C99A] dark:border-[#42C99A]/30",
  };
}

export default function DashboardLowerSection({
  tasks,
  todayIso,
  darkMode,
  showMotivationCard = true,
  weeklyStudyTargetHours = 15,
  dailyStudyGoalMinutes = 120,
  onEditTask,
  onToggleTask,
  onAddTask,
  onOpenAnalytics,
}: DashboardLowerSectionProps) {
  const analytics = useMemo(() => {
    const total = tasks.length;
    const completed = tasks.filter((t) => t.completed);
    const pending = tasks.filter((t) => !t.completed);
    const completionRate =
      total > 0 ? Math.round((completed.length / total) * 100) : 0;

    const todayDate = parseIsoLocal(todayIso) ?? new Date();
    const weekEndDate = new Date(todayDate);
    weekEndDate.setDate(todayDate.getDate() + 7);
    const weekEndIso = toIsoLocal(weekEndDate);

    const overdueCount = pending.filter(
      (t) => t.dueDate && t.dueDate < todayIso
    ).length;
    const dueThisWeekCount = pending.filter(
      (t) => t.dueDate && t.dueDate >= todayIso && t.dueDate <= weekEndIso
    ).length;
    const highPriorityCount = pending.filter(
      (t) => t.priority === "High"
    ).length;

    const weekChart = Array.from({ length: 7 }, (_, idx) => {
      const day = new Date(todayDate);
      day.setDate(todayDate.getDate() - 3 + idx);
      const iso = toIsoLocal(day);
      const dayLabel = day.toLocaleDateString("en-US", { weekday: "short" });
      const dayTasks = tasks.filter((t) => t.dueDate === iso);
      const done = dayTasks.filter((t) => t.completed).length;
      const open = dayTasks.filter((t) => !t.completed).length;
      return {
        day: dayLabel,
        iso,
        completed: done,
        planned: dayTasks.length,
        pending: open,
      };
    });

    const upcomingDeadlines = [...pending]
      .sort((a, b) => {
        if (!a.dueDate && !b.dueDate) return 0;
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        return a.dueDate.localeCompare(b.dueDate);
      })
      .slice(0, 5);

    const recentActivity = [...completed]
      .sort((a, b) => (b.dueDate || "").localeCompare(a.dueDate || ""))
      .slice(0, 5);

    return {
      total,
      completedCount: completed.length,
      pendingCount: pending.length,
      completionRate,
      overdueCount,
      dueThisWeekCount,
      highPriorityCount,
      weekChart,
      upcomingDeadlines,
      recentActivity,
    };
  }, [tasks, todayIso]);

  const quote = useMemo(() => {
    const now = new Date();
    const startOfYear = new Date(now.getFullYear(), 0, 0);
    const dayOfYear = Math.floor(
      (now.getTime() - startOfYear.getTime()) / (1000 * 60 * 60 * 24)
    );
    return DAILY_QUOTES[dayOfYear % DAILY_QUOTES.length];
  }, []);

  const hasChartActivity = analytics.weekChart.some((d) => d.planned > 0);
  const axisTickColor = darkMode ? "#9DB0AA" : "#5E6B68";
  const gridStrokeColor = darkMode ? "rgba(241,244,242,0.08)" : "rgba(37,43,42,0.08)";
  const completedStroke = darkMode ? "#42C99A" : "#16866A";
  const plannedStroke = "#D5B46A";

  return (
    <section
      aria-label="Productivity insights and upcoming schedule"
      className="space-y-5"
    >
      {/* Dual-Theme Analytics Cards Row */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="frosted-card-hover group rounded-2xl border border-[#DCEBE2] bg-white p-4 shadow-[0_10px_28px_-14px_rgba(22,134,106,0.14)] sm:p-5 dark:border-[#344B40] dark:bg-[#222A28] dark:shadow-none">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#252B2A]/70 dark:text-[#9DB0AA]">
              Completion Rate
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#DCEBE2] text-[#16866A] shadow-2xs transition-transform duration-200 group-hover:scale-105 dark:bg-[#344B40] dark:text-[#42C99A]">
              <Target className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2.5 font-display text-2xl font-extrabold tracking-tight tabular-nums text-[#252B2A] dark:text-[#F1F4F2]">
            {analytics.completionRate}%
          </p>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#DCEBE2] dark:bg-[#171C1B]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#16866A] to-[#D5B46A] transition-all duration-500 dark:from-[#42C99A] dark:to-[#D5B46A]"
              style={{ width: `${analytics.completionRate}%` }}
            />
          </div>
        </div>

        <div className="frosted-card-hover group rounded-2xl border border-[#DCEBE2] bg-white p-4 shadow-[0_10px_28px_-14px_rgba(22,134,106,0.14)] sm:p-5 dark:border-[#344B40] dark:bg-[#222A28] dark:shadow-none">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#252B2A]/70 dark:text-[#9DB0AA]">
              Due Next 7 Days
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#DCEBE2] text-[#16866A] shadow-2xs transition-transform duration-200 group-hover:scale-105 dark:bg-[#344B40] dark:text-[#42C99A]">
              <CalendarClock className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2.5 font-display text-2xl font-extrabold tracking-tight tabular-nums text-[#252B2A] dark:text-[#F1F4F2]">
            {analytics.dueThisWeekCount}
          </p>
          <p className="mt-1 text-xs text-[#252B2A]/60 dark:text-[#9DB0AA]">
            {analytics.pendingCount} total open
          </p>
        </div>

        <div className="frosted-card-hover group rounded-2xl border border-[#DCEBE2] bg-white p-4 shadow-[0_10px_28px_-14px_rgba(213,180,106,0.2)] sm:p-5 dark:border-[#344B40] dark:bg-[#222A28] dark:shadow-none">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#252B2A]/70 dark:text-[#9DB0AA]">
              High Priority
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#D5B46A]/20 text-[#99772E] shadow-2xs transition-transform duration-200 group-hover:scale-105 dark:bg-[#D5B46A]/20 dark:text-[#D5B46A]">
              <Flame className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2.5 font-display text-2xl font-extrabold tracking-tight tabular-nums text-[#252B2A] dark:text-[#F1F4F2]">
            {analytics.highPriorityCount}
          </p>
          <p className="mt-1 text-xs text-[#252B2A]/60 dark:text-[#9DB0AA]">
            Needs focus first
          </p>
        </div>

        <div className="frosted-card-hover group rounded-2xl border border-[#DCEBE2] bg-white p-4 shadow-[0_10px_28px_-14px_rgba(37,43,42,0.12)] sm:p-5 dark:border-[#344B40] dark:bg-[#222A28] dark:shadow-none">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#252B2A]/70 dark:text-[#9DB0AA]">
              Overdue
            </span>
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-xl shadow-2xs transition-transform duration-200 group-hover:scale-105 ${
                analytics.overdueCount > 0
                  ? "bg-rose-50 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300"
                  : "bg-[#DCEBE2] text-[#16866A] dark:bg-[#344B40] dark:text-[#42C99A]"
              }`}
            >
              {analytics.overdueCount > 0 ? (
                <AlertTriangle className="h-4 w-4" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
            </span>
          </div>
          <p className="mt-2.5 font-display text-2xl font-extrabold tracking-tight tabular-nums text-[#252B2A] dark:text-[#F1F4F2]">
            {analytics.overdueCount}
          </p>
          <p className="mt-1 text-xs text-[#252B2A]/60 dark:text-[#9DB0AA]">
            {analytics.overdueCount > 0 ? "Review past dates" : "All caught up"}
          </p>
        </div>
      </div>

      {/* Row 1: Weekly Productivity Chart + Daily Motivation */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Weekly Productivity Card */}
        <div
          className={`frosted-panel flex flex-col rounded-3xl p-5 ${
            showMotivationCard ? "lg:col-span-7" : "lg:col-span-12"
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#16866A] dark:text-[#42C99A]">
                <TrendingUp className="h-3.5 w-3.5" />
                <span>Weekly Productivity</span>
              </div>
              <h3 className="mt-1 font-display text-lg font-bold tracking-tight text-[#252B2A] dark:text-[#F1F4F2]">
                7-Day Task Flow
              </h3>
              <p className="mt-0.5 text-xs text-[#252B2A]/60 dark:text-[#9DB0AA]">
                Scheduled vs. completed tasks across this week
              </p>
            </div>

            <button
              type="button"
              onClick={onOpenAnalytics}
              className="inline-flex items-center gap-1 rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-1.5 text-xs font-semibold text-[#252B2A] transition-colors hover:border-[#16866A] hover:bg-[#DCEBE2]/60 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:hover:border-[#42C99A]"
            >
              Full Analytics
              <ArrowUpRight className="h-3.5 w-3.5 text-[#16866A] dark:text-[#42C99A]" />
            </button>
          </div>

          <div className="mt-4 h-52 w-full">
            {hasChartActivity ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={analytics.weekChart}
                  margin={{ top: 10, right: 8, left: -24, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="sfPlannedEmeraldGold" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#D5B46A" stopOpacity={0.34} />
                      <stop offset="95%" stopColor="#D5B46A" stopOpacity={0.03} />
                    </linearGradient>
                    <linearGradient id="sfCompletedEmerald" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={completedStroke} stopOpacity={0.36} />
                      <stop offset="95%" stopColor={completedStroke} stopOpacity={0.04} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStrokeColor} vertical={false} />
                  <XAxis
                    dataKey="day"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: axisTickColor, fontSize: 12 }}
                  />
                  <YAxis
                    allowDecimals={false}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: axisTickColor, fontSize: 11 }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: darkMode ? "#222A28" : "#FFFFFF",
                      borderColor: darkMode ? "#344B40" : "#DCEBE2",
                      borderRadius: "14px",
                      fontSize: "12px",
                      color: darkMode ? "#F1F4F2" : "#252B2A",
                      boxShadow: "0 12px 30px -12px rgba(22,134,106,0.22)",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="planned"
                    name="Scheduled"
                    stroke={plannedStroke}
                    strokeWidth={2.25}
                    fill="url(#sfPlannedEmeraldGold)"
                    activeDot={{ r: 5, fill: plannedStroke, stroke: darkMode ? "#222A28" : "#FFFFFF", strokeWidth: 2 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="completed"
                    name="Completed"
                    stroke={completedStroke}
                    strokeWidth={2.25}
                    fill="url(#sfCompletedEmerald)"
                    activeDot={{ r: 5, fill: completedStroke, stroke: darkMode ? "#222A28" : "#FFFFFF", strokeWidth: 2 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full flex-col items-center justify-center rounded-2xl border border-dashed border-[#DCEBE2] bg-[#F7F8F5] px-6 text-center dark:border-[#344B40] dark:bg-[#171C1B]/70">
                <Sparkles className="h-6 w-6 text-[#16866A] dark:text-[#42C99A]" />
                <p className="mt-2 text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                  No tasks scheduled in this 7-day window yet
                </p>
                <p className="mt-1 text-xs text-[#252B2A]/60 dark:text-[#9DB0AA]">
                  Add due dates to your tasks to track weekly momentum here.
                </p>
              </div>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#DCEBE2]/70 pt-3.5 text-xs dark:border-[#344B40]/60">
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5 text-[#252B2A]/75 dark:text-[#F1F4F2]/85">
                <span className="h-2.5 w-2.5 rounded-full bg-[#D5B46A]" />
                Scheduled
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#252B2A]/75 dark:text-[#F1F4F2]/85">
                <span className="h-2.5 w-2.5 rounded-full bg-[#16866A] dark:bg-[#42C99A]" />
                Completed
              </span>
            </div>
            <span className="font-mono text-[#252B2A]/60 dark:text-[#9DB0AA] tabular-nums">
              {analytics.completedCount}/{analytics.total} done · Goal{" "}
              {Math.round((dailyStudyGoalMinutes / 60) * 10) / 10}h/day · {weeklyStudyTargetHours}h/wk
            </span>
          </div>
        </div>

        {/* Daily Motivation Card */}
        {showMotivationCard && (
          <div className="frosted-card-hover group relative flex flex-col justify-between overflow-hidden rounded-3xl border border-[#DCEBE2] bg-white shadow-[0_18px_46px_-18px_rgba(22,134,106,0.16)] lg:col-span-5 dark:border-[#344B40] dark:bg-[#222A28]">
            <img
              src={pastelMotivationArt}
              alt="Soft flowing motivation ribbon illustration"
              referrerPolicy="no-referrer"
              className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-700 group-hover:scale-105 dark:opacity-35"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#F7F8F5]/95 via-[#F7F8F5]/65 to-[#DCEBE2]/30 dark:from-[#171C1B]/95 dark:via-[#222A28]/75 dark:to-[#171C1B]/45" />

            <div className="relative z-10 flex h-full flex-col justify-between p-6">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#DCEBE2] bg-white/90 px-3 py-1 text-[11px] font-semibold tracking-wide text-[#16866A] shadow-2xs backdrop-blur-md dark:border-[#344B40] dark:bg-[#222A28]/90 dark:text-[#42C99A]">
                  <Sparkles className="h-3 w-3 text-[#D5B46A]" />
                  Daily Motivation
                </span>
                <Quote className="h-5 w-5 text-[#16866A]/55 dark:text-[#D5B46A]/80" />
              </div>

              <div className="mt-10 space-y-2.5">
                <blockquote className="font-display text-lg font-bold leading-snug tracking-tight text-[#252B2A] sm:text-xl dark:text-[#F1F4F2]">
                  &ldquo;{quote.text}&rdquo;
                </blockquote>
                <p className="text-xs font-semibold tracking-wide text-[#252B2A]/65 dark:text-[#9DB0AA]">
                  — {quote.author}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Row 2: Upcoming Deadlines + Recent Activity */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Upcoming Deadlines */}
        <div className="frosted-panel rounded-3xl p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#16866A] dark:text-[#42C99A]">
                <CalendarClock className="h-3.5 w-3.5" />
                <span>Upcoming Deadlines</span>
              </div>
              <h3 className="mt-1 font-display text-lg font-bold tracking-tight text-[#252B2A] dark:text-[#F1F4F2]">
                Next Up
              </h3>
            </div>

            <button
              type="button"
              onClick={onAddTask}
              className="inline-flex items-center gap-1 rounded-xl border border-[#DCEBE2] bg-[#DCEBE2]/70 px-3 py-1.5 text-xs font-semibold text-[#16866A] transition-colors hover:bg-[#DCEBE2] dark:border-[#344B40] dark:bg-[#344B40]/60 dark:text-[#42C99A] dark:hover:bg-[#344B40]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Task
            </button>
          </div>

          {analytics.upcomingDeadlines.length > 0 ? (
            <div className="mt-4 divide-y divide-[#DCEBE2]/70 dark:divide-[#344B40]/70">
              {analytics.upcomingDeadlines.map((task) => {
                const due = formatShortDueLabel(task.dueDate, todayIso);
                const pStyle = getPriorityStyle(task.priority);
                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => onEditTask(task)}
                    className="group -mx-2 flex w-full items-center justify-between gap-3 rounded-xl px-2 py-3 text-left transition-colors hover:bg-[#F7F8F5] dark:hover:bg-[#171C1B]/60"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`h-2.5 w-2.5 shrink-0 rounded-full ${pStyle.dot}`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#252B2A] transition-colors group-hover:text-[#16866A] dark:text-[#F1F4F2] dark:group-hover:text-[#42C99A]">
                          {task.title}
                        </p>
                        <p className="truncate text-xs text-[#252B2A]/60 dark:text-[#9DB0AA]">
                          {task.course || "General"}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={`hidden sm:inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${pStyle.chip}`}
                      >
                        {task.priority}
                      </span>
                      <span
                        className={`rounded-lg px-2.5 py-1 font-mono text-xs font-semibold tabular-nums ${
                          due.overdue
                            ? "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-200"
                            : "bg-[#DCEBE2]/75 text-[#16866A] dark:bg-[#344B40]/60 dark:text-[#42C99A]"
                        }`}
                      >
                        {due.label}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="mt-4 flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#DCEBE2] bg-[#F7F8F5]/75 px-6 py-8 text-center dark:border-[#344B40] dark:bg-[#171C1B]/60">
              <CheckCircle2 className="h-6 w-6 text-[#16866A] dark:text-[#42C99A]" />
              <p className="mt-2 text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                No upcoming deadlines
              </p>
              <button
                type="button"
                onClick={onAddTask}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#16866A] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#126D56] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#56D4A8]"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Task
              </button>
            </div>
          )}
        </div>

        {/* Recent Activity (Recently Completed Tasks) */}
        <div className="frosted-panel rounded-3xl p-5 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#16866A] dark:text-[#42C99A]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Recent Activity</span>
              </div>
              <h3 className="mt-1 font-display text-lg font-bold tracking-tight text-[#252B2A] dark:text-[#F1F4F2]">
                Completed Tasks
              </h3>
            </div>
            <span className="rounded-full border border-[#DCEBE2] bg-[#DCEBE2] px-2.5 py-0.5 font-mono text-xs font-semibold text-[#16866A] dark:border-[#344B40] dark:bg-[#344B40] dark:text-[#42C99A] tabular-nums">
              {analytics.completedCount}
            </span>
          </div>

          {analytics.recentActivity.length > 0 ? (
            <div className="mt-4 space-y-2.5">
              {analytics.recentActivity.map((task) => {
                const due = formatShortDueLabel(task.dueDate, todayIso);
                return (
                  <div
                    key={task.id}
                    className="group flex items-center justify-between gap-3 rounded-2xl border border-[#DCEBE2] bg-[#F7F8F5]/90 px-3.5 py-2.5 transition-colors hover:border-[#16866A]/45 hover:bg-[#DCEBE2]/45 dark:border-[#344B40] dark:bg-[#171C1B]/75 dark:hover:border-[#42C99A]/45 dark:hover:bg-[#344B40]/35"
                  >
                    <button
                      type="button"
                      onClick={() => onToggleTask(task)}
                      aria-label={`Mark ${task.title} incomplete`}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#DCEBE2] text-[#16866A] dark:bg-[#344B40] dark:text-[#42C99A]">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[#252B2A]/65 line-through decoration-[#252B2A]/40 dark:text-[#9DB0AA] dark:decoration-[#9DB0AA]/50">
                          {task.title}
                        </p>
                        <p className="truncate text-xs text-[#252B2A]/50 dark:text-[#9DB0AA]/75">
                          {task.course || "General"}
                        </p>
                      </div>
                    </button>
                    {task.dueDate && (
                      <span className="shrink-0 font-mono text-[11px] text-[#252B2A]/50 dark:text-[#9DB0AA] tabular-nums">
                        {due.label}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="mt-4 flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#DCEBE2] bg-[#F7F8F5]/75 px-6 py-8 text-center dark:border-[#344B40] dark:bg-[#171C1B]/60">
              <Sparkles className="h-6 w-6 text-[#D5B46A]" />
              <p className="mt-2 text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                Ready for your first win
              </p>
              <p className="mt-1 text-xs text-[#252B2A]/65 dark:text-[#9DB0AA]">
                Complete a task above and it will appear right here.
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
