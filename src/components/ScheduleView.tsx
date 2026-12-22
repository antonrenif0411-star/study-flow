import { useMemo } from "react";
import { Calendar, Check, Pencil, Plus } from "lucide-react";
import type { Priority, Task } from "../types";

interface ScheduleViewProps {
  tasks: Task[];
  onToggleTask: (id: string) => void;
  onEditTask: (task: Task) => void;
  onAddTaskForDate: (date: string) => void;
}

function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function priorityColorClass(priority: Priority): string {
  if (priority === "High") return "text-red-600";
  if (priority === "Medium") return "text-amber-600";
  return "text-emerald-600";
}

export default function ScheduleView({
  tasks,
  onToggleTask,
  onEditTask,
  onAddTaskForDate,
}: ScheduleViewProps) {
  const { todayIso, weekDays, overdueTasks, unscheduledTasks } = useMemo(() => {
    const today = new Date();
    const todayStr = toIsoDate(today);

    const days = Array.from({ length: 7 }, (_, offset) => {
      const d = new Date(today);
      d.setDate(today.getDate() + offset);
      const iso = toIsoDate(d);
      const label =
        offset === 0
          ? "Today"
          : offset === 1
          ? "Tomorrow"
          : d.toLocaleDateString("en-IN", { weekday: "short" });
      const dateDisplay = d.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
      });
      return {
        iso,
        label,
        dateDisplay,
        tasks: tasks.filter((t) => t.dueDate === iso),
      };
    });

    const weekEndIso = days[days.length - 1].iso;
    const overdue = tasks.filter(
      (t) => !t.completed && t.dueDate && t.dueDate < todayStr
    );
    const unscheduled = tasks.filter(
      (t) => !t.dueDate || t.dueDate > weekEndIso
    );

    return {
      todayIso: todayStr,
      weekDays: days,
      overdueTasks: overdue,
      unscheduledTasks: unscheduled,
    };
  }, [tasks]);

  return (
    <div className="space-y-6">
      {overdueTasks.length > 0 && (
        <section className="rounded-2xl border border-rose-200 bg-white p-6 dark:border-rose-500/35 dark:bg-[#222A28]">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-rose-700 dark:text-rose-300">
                Overdue Tasks
              </h2>
              <p className="text-xs text-[#252B2A]/60 dark:text-[#9DB0AA]">
                Past their due date ({todayIso}) — reschedule or complete them.
              </p>
            </div>
            <span className="font-mono text-xs font-semibold text-rose-600 tabular-nums dark:text-rose-300">
              {overdueTasks.length} overdue
            </span>
          </div>

          <div className="divide-y divide-[#DCEBE2]/70 border-t border-[#DCEBE2]/70 dark:divide-[#344B40] dark:border-[#344B40]">
            {overdueTasks.map((task) => (
              <div
                key={task.id}
                className="flex items-center justify-between gap-3 py-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onToggleTask(task.id)}
                    aria-label={`Mark "${task.title}" completed`}
                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded border border-[#DCEBE2] bg-white hover:border-[#16866A] dark:border-[#344B40] dark:bg-[#171C1B] dark:hover:border-[#42C99A]"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                      {task.title}
                    </p>
                    <p className="text-xs text-[#252B2A]/60 tabular-nums dark:text-[#9DB0AA]">
                      {task.course} · Due {task.dueDate}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onEditTask(task)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#DCEBE2] px-2.5 py-1.5 text-xs font-medium text-[#252B2A] hover:bg-[#F7F8F5] dark:border-[#344B40] dark:text-[#F1F4F2] dark:hover:bg-[#171C1B] whitespace-nowrap"
                >
                  <Pencil className="h-3 w-3" />
                  Reschedule
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 7-Day Rolling Week Grid */}
      <section className="rounded-2xl border border-[#DCEBE2] bg-white p-6 dark:border-[#344B40] dark:bg-[#222A28]">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#DCEBE2] pb-4 dark:border-[#344B40]">
          <div>
            <h2 className="text-lg font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
              7-Day Study Schedule
            </h2>
            <p className="mt-0.5 text-sm text-[#252B2A]/65 dark:text-[#9DB0AA]">
              Your upcoming week at a glance. Add tasks directly to any day.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-[#252B2A]/65 tabular-nums dark:text-[#9DB0AA]">
            <Calendar className="h-4 w-4 text-[#16866A] dark:text-[#42C99A]" />
            <span>Rolling 7 days</span>
          </div>
        </div>

        <div className="divide-y divide-[#DCEBE2]/70 dark:divide-[#344B40]/70">
          {weekDays.map((day) => (
            <div
              key={day.iso}
              className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="flex w-40 shrink-0 items-baseline justify-between sm:block">
                <p
                  className={`text-sm font-semibold ${
                    day.iso === todayIso
                      ? "text-[#16866A] dark:text-[#42C99A]"
                      : "text-[#252B2A] dark:text-[#F1F4F2]"
                  }`}
                >
                  {day.label}
                </p>
                <p className="font-mono text-xs text-[#252B2A]/55 tabular-nums dark:text-[#9DB0AA]">
                  {day.dateDisplay}
                </p>
              </div>

              <div className="min-w-0 flex-1 space-y-2">
                {day.tasks.length === 0 ? (
                  <p className="text-xs text-[#252B2A]/45 dark:text-[#9DB0AA]/70">
                    No tasks scheduled for this day.
                  </p>
                ) : (
                  day.tasks.map((task) => (
                    <div
                      key={task.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 dark:border-[#344B40] dark:bg-[#171C1B]/80"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <button
                          type="button"
                          onClick={() => onToggleTask(task.id)}
                          aria-label={`Toggle "${task.title}"`}
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                            task.completed
                              ? "border-[#16866A] bg-[#16866A] text-white dark:border-[#42C99A] dark:bg-[#42C99A] dark:text-[#171C1B]"
                              : "border-[#DCEBE2] bg-white hover:border-[#16866A] dark:border-[#344B40] dark:bg-[#222A28] dark:hover:border-[#42C99A]"
                          }`}
                        >
                          {task.completed && (
                            <Check className="h-3 w-3" strokeWidth={2.5} />
                          )}
                        </button>
                        <div className="min-w-0">
                          <p
                            className={`truncate text-sm font-medium ${
                              task.completed
                                ? "text-[#252B2A]/45 line-through dark:text-[#9DB0AA]/60"
                                : "text-[#252B2A] dark:text-[#F1F4F2]"
                            }`}
                          >
                            {task.title}
                          </p>
                          <p className="truncate text-xs text-[#252B2A]/60 dark:text-[#9DB0AA]">
                            {task.course} ·{" "}
                            <span className={priorityColorClass(task.priority)}>
                              {task.priority}
                            </span>
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onEditTask(task)}
                        aria-label={`Edit "${task.title}"`}
                        className="rounded-md p-1.5 text-[#252B2A]/50 hover:bg-white hover:text-[#252B2A] dark:text-[#9DB0AA] dark:hover:bg-[#222A28] dark:hover:text-[#F1F4F2]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              <button
                type="button"
                onClick={() => onAddTaskForDate(day.iso)}
                className="inline-flex shrink-0 items-center gap-1 self-start rounded-lg border border-[#DCEBE2] bg-white px-2.5 py-1.5 text-xs font-medium text-[#252B2A] transition-colors hover:border-[#16866A] hover:bg-[#DCEBE2]/50 hover:text-[#16866A] dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:hover:border-[#42C99A] dark:hover:bg-[#344B40] dark:hover:text-[#42C99A] whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </div>
          ))}
        </div>
      </section>

      {unscheduledTasks.length > 0 && (
        <section className="rounded-2xl border border-[#DCEBE2] bg-white p-6 dark:border-[#344B40] dark:bg-[#222A28]">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
              Later or Unscheduled
            </h2>
            <span className="font-mono text-xs text-[#252B2A]/60 tabular-nums dark:text-[#9DB0AA]">
              {unscheduledTasks.length}{" "}
              {unscheduledTasks.length === 1 ? "task" : "tasks"}
            </span>
          </div>
          <div className="divide-y divide-[#DCEBE2]/70 border-t border-[#DCEBE2]/70 dark:divide-[#344B40] dark:border-[#344B40]">
            {unscheduledTasks.map((task) => (
              <div
                key={task.id}
                className="flex items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0">
                  <p
                    className={`truncate text-sm font-medium ${
                      task.completed
                        ? "text-[#252B2A]/45 line-through dark:text-[#9DB0AA]/60"
                        : "text-[#252B2A] dark:text-[#F1F4F2]"
                    }`}
                  >
                    {task.title}
                  </p>
                  <p className="text-xs text-[#252B2A]/60 tabular-nums dark:text-[#9DB0AA]">
                    {task.course} · {task.dueDate || "No due date"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onEditTask(task)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#DCEBE2] px-2.5 py-1.5 text-xs font-medium text-[#252B2A] hover:bg-[#F7F8F5] dark:border-[#344B40] dark:text-[#F1F4F2] dark:hover:bg-[#171C1B] whitespace-nowrap"
                >
                  <Pencil className="h-3 w-3" />
                  Edit
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
