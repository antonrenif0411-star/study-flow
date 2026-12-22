import { useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Check,
  Clock,
  ListChecks,
  Loader2,
  Plus,
  Sparkles,
} from "lucide-react";
import { createCloudTask } from "../cloudSync";
import type { PlannedSubtask, StudyPlanResponse, Task } from "../types";

interface AIPlannerProps {
  pendingTasks: Task[];
  cloudUid: string | null;
  onTasksAdded: (newTasks: Task[]) => void;
  onViewTasks: () => void;
}

const SESSION_LENGTHS = [30, 45, 60, 90] as const;
const PLAN_STORAGE_KEY = "studyflow_ai_plan_v1";

const QUICK_TEMPLATES = [
  {
    label: "Research Paper",
    goal: "Write a 2,500-word research paper on renewable energy microgrids including literature review, data analysis, and citations.",
    course: "ENV 302 · Energy Systems",
  },
  {
    label: "Midterm Exam",
    goal: "Prepare for Algorithms midterm covering dynamic programming, graph traversals, shortest paths, and greedy proofs.",
    course: "CS 201 · Algorithms",
  },
  {
    label: "Lab Presentation",
    goal: "Build slide deck, verify experimental error margins, and rehearse 10-minute physics lab presentation.",
    course: "PHY 112 · Applied Physics",
  },
];

function getDefaultDeadline(): string {
  const date = new Date();
  date.setDate(date.getDate() + 7);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatShortDate(dateStr: string): string {
  if (!dateStr) return "Flexible";
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
}

function formatDayHeading(dateStr: string): string {
  if (!dateStr) return "Flexible Date";
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

function formatTotalDuration(totalMinutes: number): string {
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

function priorityColorClass(priority: PlannedSubtask["priority"]): string {
  if (priority === "High") return "text-red-600 dark:text-red-400";
  if (priority === "Medium") return "text-amber-600 dark:text-amber-400";
  return "text-emerald-600 dark:text-emerald-400";
}

function priorityBadgeClass(priority: PlannedSubtask["priority"]): string {
  if (priority === "High") {
    return "border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300";
  }
  if (priority === "Medium") {
    return "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300";
  }
  return "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-300";
}

export default function AIPlanner({
  pendingTasks,
  cloudUid,
  onTasksAdded,
  onViewTasks,
}: AIPlannerProps) {
  const [goal, setGoal] = useState("");
  const [course, setCourse] = useState("");
  const [deadline, setDeadline] = useState(getDefaultDeadline);
  const [dailyMinutes, setDailyMinutes] = useState<number>(45);
  const [scheduleLayout, setScheduleLayout] = useState<"timeline" | "table">(
    "timeline"
  );

  const [generating, setGenerating] = useState(false);
  const [savingAll, setSavingAll] = useState(false);
  const [savingIndex, setSavingIndex] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [plan, setPlan] = useState<StudyPlanResponse | null>(() => {
    try {
      const saved = localStorage.getItem(PLAN_STORAGE_KEY);
      if (saved) {
        return JSON.parse(saved) as StudyPlanResponse;
      }
    } catch {
      // Ignore storage errors
    }
    return null;
  });
  const [selectedIndices, setSelectedIndices] = useState<number[]>(() =>
    plan ? plan.steps.map((_, idx) => idx) : []
  );
  const [addedIndices, setAddedIndices] = useState<number[]>([]);

  useEffect(() => {
    try {
      if (plan) {
        localStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify(plan));
      } else {
        localStorage.removeItem(PLAN_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }, [plan]);

  async function requestPlan(payload: Record<string, unknown>) {
    setGenerating(true);
    setError("");
    setPlan(null);
    setSelectedIndices([]);
    setAddedIndices([]);

    try {
      const response = await fetch("/api/ai-planner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const raw = await response.text();
      let data: {
        error?: string;
        summary?: string;
        totalEstimatedMinutes?: number;
        steps?: PlannedSubtask[];
      };
      try {
        data = JSON.parse(raw);
      } catch {
        throw new Error(
          response.status >= 500
            ? "The server took too long to respond. Please try again."
            : "Unexpected response from server. Please refresh and try again."
        );
      }

      if (!response.ok) {
        throw new Error(data.error || "Could not generate study plan.");
      }

      const steps: PlannedSubtask[] = Array.isArray(data.steps)
        ? data.steps
        : [];
      const nextPlan: StudyPlanResponse = {
        summary: data.summary || "Chronological study schedule",
        totalEstimatedMinutes:
          typeof data.totalEstimatedMinutes === "number"
            ? data.totalEstimatedMinutes
            : steps.reduce((acc, s) => acc + (s.estimatedMinutes || 45), 0),
        steps,
      };
      setPlan(nextPlan);
      setSelectedIndices(steps.map((_, idx) => idx));
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Could not generate study plan."
      );
    } finally {
      setGenerating(false);
    }
  }

  async function handleGenerate(event: FormEvent) {
    event.preventDefault();
    if (!goal.trim()) return;

    await requestPlan({
      goal: goal.trim(),
      course: course.trim() || "General",
      deadline,
      dailyMinutes,
    });
  }

  async function handlePlanFromPendingTasks() {
    if (pendingTasks.length === 0) return;

    await requestPlan({
      dailyMinutes,
      deadline,
      existingTasks: pendingTasks.map((t) => ({
        title: t.title,
        course: t.course,
        dueDate: t.dueDate,
        priority: t.priority,
      })),
    });
  }

  function toggleIndex(index: number) {
    if (addedIndices.includes(index)) return;
    setSelectedIndices((prev) =>
      prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index]
    );
  }

  function toggleSelectAll() {
    if (!plan) return;
    const available = plan.steps
      .map((_, idx) => idx)
      .filter((idx) => !addedIndices.includes(idx));
    const allSelected = available.every((idx) => selectedIndices.includes(idx));
    if (allSelected) {
      setSelectedIndices([]);
    } else {
      setSelectedIndices(available);
    }
  }

  async function saveStep(step: PlannedSubtask): Promise<Task> {
    if (cloudUid) {
      return createCloudTask(cloudUid, {
        title: step.title,
        course: step.course || course.trim() || "General",
        dueDate: step.dueDate,
        priority: step.priority,
      });
    }

    const response = await fetch("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: step.title,
        course: step.course || course.trim() || "General",
        dueDate: step.dueDate,
        priority: step.priority,
      }),
    });

    const raw = await response.text();
    let data: Task & { error?: string };
    try {
      data = JSON.parse(raw) as Task & { error?: string };
    } catch {
      throw new Error("Could not save task. Please try again.");
    }
    if (!response.ok) {
      throw new Error(data.error || "Failed to save task.");
    }
    return data as Task;
  }

  async function handleAddSingle(index: number) {
    if (!plan || addedIndices.includes(index)) return;
    const step = plan.steps[index];
    if (!step) return;

    setSavingIndex(index);
    setError("");
    try {
      const created = await saveStep(step);
      onTasksAdded([created]);
      setAddedIndices((prev) => [...prev, index]);
      setSelectedIndices((prev) => prev.filter((i) => i !== index));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save task.");
    } finally {
      setSavingIndex(null);
    }
  }

  async function handleAddSelected() {
    if (!plan) return;
    const pendingIndices = selectedIndices.filter(
      (idx) => !addedIndices.includes(idx)
    );
    if (pendingIndices.length === 0) return;

    setSavingAll(true);
    setError("");
    try {
      const createdTasks: Task[] = [];
      const newlyAdded: number[] = [];
      for (const idx of pendingIndices) {
        const step = plan.steps[idx];
        if (!step) continue;
        const created = await saveStep(step);
        createdTasks.push(created);
        newlyAdded.push(idx);
      }
      if (createdTasks.length > 0) {
        onTasksAdded(createdTasks);
        setAddedIndices((prev) => [...prev, ...newlyAdded]);
        setSelectedIndices((prev) =>
          prev.filter((i) => !newlyAdded.includes(i))
        );
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save tasks.");
    } finally {
      setSavingAll(false);
    }
  }

  const remainingToAdd = selectedIndices.filter(
    (idx) => !addedIndices.includes(idx)
  ).length;
  const availableCount = plan
    ? plan.steps.filter((_, idx) => !addedIndices.includes(idx)).length
    : 0;

  // Group steps chronologically by dueDate for clear Day-by-Day display
  const groupedDays: Array<{
    date: string;
    dayNumber: number;
    totalMinutes: number;
    items: Array<{ step: PlannedSubtask; index: number }>;
  }> = [];

  if (plan) {
    const map = new Map<
      string,
      Array<{ step: PlannedSubtask; index: number }>
    >();
    plan.steps.forEach((step, index) => {
      const key = step.dueDate || "Flexible";
      const list = map.get(key) || [];
      list.push({ step, index });
      map.set(key, list);
    });
    const sortedDates = Array.from(map.keys()).sort((a, b) =>
      a.localeCompare(b)
    );
    sortedDates.forEach((date, idx) => {
      const items = map.get(date) || [];
      groupedDays.push({
        date,
        dayNumber: idx + 1,
        totalMinutes: items.reduce(
          (sum, item) => sum + (item.step.estimatedMinutes || 0),
          0
        ),
        items,
      });
    });
  }

  const spanText =
    groupedDays.length > 1
      ? `${formatShortDate(groupedDays[0].date)} – ${formatShortDate(
          groupedDays[groupedDays.length - 1].date
        )}`
      : groupedDays.length === 1
      ? formatShortDate(groupedDays[0].date)
      : "—";
  const highPriorityCount = plan
    ? plan.steps.filter((s) => s.priority === "High").length
    : 0;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Assignment Brief Form */}
      <section className="rounded-2xl border border-[#DCEBE2] bg-white p-6 lg:col-span-5 dark:border-[#344B40] dark:bg-[#222A28]">
        <div className="mb-5">
          <h2 className="text-lg font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
            Break down an assignment
          </h2>
          <p className="mt-1 text-sm text-[#252B2A]/65 dark:text-[#9DB0AA]">
            Schedule your pending coursework or break a new assignment into
            daily tasks.
          </p>
        </div>

        {pendingTasks.length > 0 && (
          <div className="mb-5 rounded-xl border border-[#DCEBE2] bg-[#DCEBE2]/55 p-3.5 dark:border-[#344B40] dark:bg-[#344B40]/50">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                  Plan from your active tasks
                </p>
                <p className="mt-0.5 text-xs text-[#16866A] tabular-nums dark:text-[#42C99A]">
                  {pendingTasks.length} pending{" "}
                  {pendingTasks.length === 1 ? "assignment" : "assignments"}{" "}
                  ready to schedule
                </p>
              </div>
              <button
                type="button"
                onClick={handlePlanFromPendingTasks}
                disabled={generating}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#16866A] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#126D56] disabled:opacity-60 dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#56D4A8] whitespace-nowrap"
              >
                <ListChecks className="h-3.5 w-3.5" />
                Auto-Plan
              </button>
            </div>
          </div>
        )}

        <div className="mb-5">
          <p className="mb-2 text-xs font-medium text-[#252B2A]/65 dark:text-[#9DB0AA]">
            Quick examples
          </p>
          <div className="flex flex-wrap gap-2">
            {QUICK_TEMPLATES.map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                onClick={() => {
                  setGoal(tpl.goal);
                  setCourse(tpl.course);
                }}
                className="rounded-lg border border-[#DCEBE2] bg-[#F7F8F5] px-2.5 py-1.5 text-xs font-medium text-[#252B2A] transition-colors hover:border-[#16866A] hover:bg-[#DCEBE2]/60 hover:text-[#16866A] dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:hover:border-[#42C99A] dark:hover:bg-[#344B40] dark:hover:text-[#42C99A] whitespace-nowrap"
              >
                {tpl.label}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleGenerate} className="space-y-4">
          <div>
            <label
              htmlFor="planner-goal"
              className="mb-1.5 block text-sm font-medium text-[#252B2A] dark:text-[#F1F4F2]"
            >
              Assignment or study goal
            </label>
            <textarea
              id="planner-goal"
              rows={4}
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="e.g., Prepare for Organic Chemistry Midterm covering stereochemistry, reaction mechanisms, and spectroscopy..."
              required
              className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] placeholder:text-[#252B2A]/40 focus:border-[#16866A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16866A]/15 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#9DB0AA]/60 dark:focus:border-[#42C99A]"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="planner-course"
                className="mb-1.5 block text-sm font-medium text-[#252B2A] dark:text-[#F1F4F2]"
              >
                Subject / Course
              </label>
              <input
                id="planner-course"
                type="text"
                value={course}
                onChange={(e) => setCourse(e.target.value)}
                placeholder="e.g., CHEM 204"
                className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2 text-sm text-[#252B2A] placeholder:text-[#252B2A]/40 focus:border-[#16866A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16866A]/15 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#9DB0AA]/60 dark:focus:border-[#42C99A]"
              />
            </div>

            <div>
              <label
                htmlFor="planner-deadline"
                className="mb-1.5 block text-sm font-medium text-[#252B2A] dark:text-[#F1F4F2]"
              >
                Target deadline
              </label>
              <input
                id="planner-deadline"
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2 text-sm text-[#252B2A] focus:border-[#16866A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16866A]/15 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
              />
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-sm font-medium text-[#252B2A] dark:text-[#F1F4F2]">
              Study session length
            </span>
            <div className="grid grid-cols-4 gap-1.5 rounded-xl bg-[#F7F8F5] p-1 ring-1 ring-[#DCEBE2] dark:bg-[#171C1B] dark:ring-[#344B40]">
              {SESSION_LENGTHS.map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => setDailyMinutes(mins)}
                  className={`rounded-lg py-1.5 text-xs font-medium tabular-nums transition-colors whitespace-nowrap ${
                    dailyMinutes === mins
                      ? "bg-white text-[#16866A] font-semibold shadow-xs dark:bg-[#344B40] dark:text-[#42C99A]"
                      : "text-[#252B2A]/65 hover:text-[#252B2A] dark:text-[#9DB0AA] dark:hover:text-[#F1F4F2]"
                  }`}
                >
                  {mins} min
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={generating || !goal.trim()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#16866A] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#126D56] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#56D4A8] whitespace-nowrap"
          >
            {generating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Building Study Plan...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Generate Daily Plan
              </>
            )}
          </button>
        </form>
      </section>

      {/* Right: Clear Visual Study Schedule */}
      <section className="rounded-2xl border border-[#DCEBE2] bg-white p-6 lg:col-span-7 dark:border-[#344B40] dark:bg-[#222A28]">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#DCEBE2] pb-4 dark:border-[#344B40]">
          <div>
            <h2 className="text-lg font-semibold text-[#252B2A] dark:text-[#D5B46A]">
              Study Schedule
            </h2>
            <p className="mt-0.5 text-xs text-[#252B2A]/65 dark:text-[#9DB0AA]">
              Organized day-by-day with clear dates, subjects, and study time.
            </p>
          </div>

          {plan && (
            <div className="inline-flex items-center gap-1 rounded-xl bg-[#F7F8F5] p-1 ring-1 ring-[#DCEBE2] dark:bg-[#171C1B] dark:ring-[#344B40]">
              <button
                type="button"
                onClick={() => setScheduleLayout("timeline")}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                  scheduleLayout === "timeline"
                    ? "bg-white text-[#16866A] shadow-xs dark:bg-[#344B40] dark:text-[#42C99A]"
                    : "text-[#252B2A]/65 hover:text-[#252B2A] dark:text-[#9DB0AA] dark:hover:text-[#F1F4F2]"
                }`}
              >
                Day-by-Day
              </button>
              <button
                type="button"
                onClick={() => setScheduleLayout("table")}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                  scheduleLayout === "table"
                    ? "bg-white text-[#16866A] shadow-xs dark:bg-[#344B40] dark:text-[#42C99A]"
                    : "text-[#252B2A]/65 hover:text-[#252B2A] dark:text-[#9DB0AA] dark:hover:text-[#F1F4F2]"
                }`}
              >
                Table View
              </button>
            </div>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {generating ? (
          <div className="space-y-3">
            {[0, 1, 2, 3].map((item) => (
              <div
                key={item}
                className="flex items-center justify-between rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] p-4 dark:border-[#344B40] dark:bg-[#171C1B]/60"
              >
                <div className="space-y-2">
                  <div className="h-4 w-56 animate-pulse rounded bg-[#DCEBE2] dark:bg-[#344B40]" />
                  <div className="h-3 w-80 animate-pulse rounded bg-[#DCEBE2]/70 dark:bg-[#344B40]/60" />
                </div>
                <div className="h-7 w-16 animate-pulse rounded bg-[#DCEBE2] dark:bg-[#344B40]" />
              </div>
            ))}
          </div>
        ) : !plan ? (
          <div className="flex min-h-[320px] flex-col items-center justify-center rounded-2xl border border-dashed border-[#DCEBE2] bg-[#F7F8F5] px-6 py-10 text-center dark:border-[#344B40] dark:bg-[#171C1B]/50">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#DCEBE2] text-[#16866A] dark:bg-[#344B40] dark:text-[#42C99A]">
              <Sparkles className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
              Ready to plan your study week
            </h3>
            <p className="mt-1 max-w-sm text-sm text-[#252B2A]/65 dark:text-[#9DB0AA]">
              Click Auto-Plan for your active tasks, pick a quick example, or
              enter any assignment goal on the left.
            </p>
          </div>
        ) : (
          <div>
            {/* Structured Overview Strip (Replaces long paragraph sentences) */}
            <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2.5 dark:border-[#344B40] dark:bg-[#171C1B]/80">
                <span className="block text-[11px] font-medium text-[#252B2A]/60 dark:text-[#9DB0AA]">
                  Dates
                </span>
                <span className="mt-0.5 block font-mono text-xs font-semibold text-[#252B2A] tabular-nums dark:text-[#F1F4F2]">
                  {spanText}
                </span>
              </div>
              <div className="rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2.5 dark:border-[#344B40] dark:bg-[#171C1B]/80">
                <span className="block text-[11px] font-medium text-[#252B2A]/60 dark:text-[#9DB0AA]">
                  Study Days
                </span>
                <span className="mt-0.5 block font-mono text-xs font-semibold text-[#252B2A] tabular-nums dark:text-[#F1F4F2]">
                  {groupedDays.length}{" "}
                  {groupedDays.length === 1 ? "day" : "days"}
                </span>
              </div>
              <div className="rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2.5 dark:border-[#344B40] dark:bg-[#171C1B]/80">
                <span className="block text-[11px] font-medium text-[#252B2A]/60 dark:text-[#9DB0AA]">
                  Total Time
                </span>
                <span className="mt-0.5 block font-mono text-xs font-semibold text-[#16866A] tabular-nums dark:text-[#42C99A]">
                  {formatTotalDuration(plan.totalEstimatedMinutes)}
                </span>
              </div>
              <div className="rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2.5 dark:border-[#344B40] dark:bg-[#171C1B]/80">
                <span className="block text-[11px] font-medium text-[#252B2A]/60 dark:text-[#9DB0AA]">
                  Tasks
                </span>
                <span className="mt-0.5 block font-mono text-xs font-semibold text-[#252B2A] tabular-nums dark:text-[#F1F4F2]">
                  {plan.steps.length} · {highPriorityCount} High
                </span>
              </div>
            </div>

            <div className="mb-4 flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#252B2A]/65 dark:text-[#9DB0AA]">
                {remainingToAdd} selected to add
              </span>
              {availableCount > 0 && (
                <button
                  type="button"
                  onClick={toggleSelectAll}
                  className="text-xs font-semibold text-[#16866A] hover:underline dark:text-[#42C99A] whitespace-nowrap"
                >
                  {remainingToAdd === availableCount
                    ? "Clear selection"
                    : "Select all"}
                </button>
              )}
            </div>

            {scheduleLayout === "timeline" ? (
              <div className="space-y-4">
                {groupedDays.map((group) => (
                  <div
                    key={group.date}
                    className="overflow-hidden rounded-2xl border border-[#DCEBE2] bg-[#F7F8F5]/60 dark:border-[#344B40] dark:bg-[#171C1B]/60"
                  >
                    {/* Day Header */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCEBE2] bg-[#DCEBE2]/45 px-4 py-2.5 dark:border-[#344B40] dark:bg-[#222A28]">
                      <div className="flex items-center gap-2.5">
                        <span className="rounded-md bg-[#D5B46A] px-2 py-0.5 font-mono text-[11px] font-bold text-[#171C1B]">
                          DAY {group.dayNumber}
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                          <Calendar className="h-3.5 w-3.5 text-[#D5B46A]" />
                          {formatDayHeading(group.date)}
                        </span>
                      </div>
                      <span className="font-mono text-xs font-medium text-[#252B2A]/65 tabular-nums dark:text-[#9DB0AA]">
                        {group.items.length}{" "}
                        {group.items.length === 1 ? "task" : "tasks"} ·{" "}
                        {group.totalMinutes} min
                      </span>
                    </div>

                    {/* Day Tasks */}
                    <div className="divide-y divide-[#DCEBE2]/70 dark:divide-[#344B40]">
                      {group.items.map(({ step, index }) => {
                        const isAdded = addedIndices.includes(index);
                        const isSelected = selectedIndices.includes(index);

                        return (
                          <div
                            key={`${step.title}-${index}`}
                            className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="flex min-w-0 items-start gap-3">
                              <button
                                type="button"
                                onClick={() => toggleIndex(index)}
                                disabled={isAdded}
                                aria-label={`Select step ${step.title}`}
                                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors ${
                                  isAdded
                                    ? "border-[#16866A] bg-[#16866A] text-white dark:border-[#42C99A] dark:bg-[#42C99A] dark:text-[#171C1B]"
                                    : isSelected
                                    ? "border-[#16866A] bg-[#16866A] text-white dark:border-[#42C99A] dark:bg-[#42C99A] dark:text-[#171C1B]"
                                    : "border-[#DCEBE2] bg-white hover:border-[#16866A] dark:border-[#344B40] dark:bg-[#222A28]"
                                }`}
                              >
                                {(isAdded || isSelected) && (
                                  <Check
                                    className="h-3.5 w-3.5"
                                    strokeWidth={2.5}
                                  />
                                )}
                              </button>

                              <div className="min-w-0 space-y-1.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="rounded border border-[#DCEBE2] bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-[#252B2A] dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#F1F4F2]">
                                    {step.course}
                                  </span>
                                  <span
                                    className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold ${priorityBadgeClass(
                                      step.priority
                                    )}`}
                                  >
                                    {step.priority}
                                  </span>
                                  <span className="inline-flex items-center gap-1 font-mono text-xs font-medium text-[#16866A] tabular-nums dark:text-[#42C99A]">
                                    <Clock className="h-3 w-3" />
                                    {step.estimatedMinutes} min
                                  </span>
                                </div>

                                <h3 className="text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                                  {step.title}
                                </h3>

                                {step.notes && (
                                  <p className="text-xs text-[#252B2A]/65 dark:text-[#9DB0AA]">
                                    <span className="font-medium text-[#252B2A] dark:text-[#F1F4F2]">
                                      Focus:
                                    </span>{" "}
                                    {step.notes}
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center pl-8 sm:pl-0">
                              {isAdded ? (
                                <span className="inline-flex items-center gap-1 text-xs font-medium text-[#16866A] dark:text-[#42C99A] whitespace-nowrap">
                                  <Check className="h-3.5 w-3.5" />
                                  Added
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleAddSingle(index)}
                                  disabled={savingIndex === index || savingAll}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#DCEBE2] bg-white px-2.5 py-1.5 text-xs font-medium text-[#252B2A] transition-colors hover:border-[#16866A] hover:bg-[#DCEBE2]/50 hover:text-[#16866A] disabled:opacity-50 dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#F1F4F2] dark:hover:border-[#42C99A] dark:hover:bg-[#344B40] whitespace-nowrap"
                                >
                                  {savingIndex === index ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Plus className="h-3.5 w-3.5" />
                                  )}
                                  Add Task
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              /* Scannable Table View */
              <div className="overflow-x-auto rounded-2xl border border-[#DCEBE2] dark:border-[#344B40]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#DCEBE2] bg-[#F7F8F5] text-[#252B2A]/65 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#9DB0AA]">
                      <th className="px-3 py-2.5 font-semibold">Date</th>
                      <th className="px-3 py-2.5 font-semibold">Subject</th>
                      <th className="px-3 py-2.5 font-semibold">Task</th>
                      <th className="px-3 py-2.5 font-semibold">Time</th>
                      <th className="px-3 py-2.5 font-semibold">Priority</th>
                      <th className="px-3 py-2.5 text-right font-semibold">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCEBE2]/70 dark:divide-[#344B40]">
                    {plan.steps.map((step, index) => {
                      const isAdded = addedIndices.includes(index);
                      return (
                        <tr
                          key={`${step.title}-${index}`}
                          className="hover:bg-[#F7F8F5] dark:hover:bg-[#171C1B]/60"
                        >
                          <td className="px-3 py-3 font-mono font-medium text-[#252B2A] tabular-nums whitespace-nowrap dark:text-[#F1F4F2]">
                            {formatShortDate(step.dueDate)}
                          </td>
                          <td className="px-3 py-3 font-mono text-[#252B2A]/65 whitespace-nowrap dark:text-[#9DB0AA]">
                            {step.course}
                          </td>
                          <td className="px-3 py-3 font-medium text-[#252B2A] dark:text-[#F1F4F2]">
                            {step.title}
                          </td>
                          <td className="px-3 py-3 font-mono text-[#16866A] tabular-nums whitespace-nowrap dark:text-[#42C99A]">
                            {step.estimatedMinutes}m
                          </td>
                          <td
                            className={`px-3 py-3 font-semibold whitespace-nowrap ${priorityColorClass(
                              step.priority
                            )}`}
                          >
                            {step.priority}
                          </td>
                          <td className="px-3 py-3 text-right whitespace-nowrap">
                            {isAdded ? (
                              <span className="inline-flex items-center gap-1 font-medium text-[#16866A] dark:text-[#42C99A]">
                                <Check className="h-3.5 w-3.5" />
                                Added
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleAddSingle(index)}
                                disabled={savingIndex === index || savingAll}
                                className="inline-flex items-center gap-1 rounded border border-[#DCEBE2] bg-white px-2 py-1 font-medium text-[#252B2A] hover:border-[#16866A] hover:text-[#16866A] dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]"
                              >
                                <Plus className="h-3 w-3" />
                                Add
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              {addedIndices.length > 0 ? (
                <button
                  type="button"
                  onClick={onViewTasks}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[#16866A] hover:underline dark:text-[#42C99A] whitespace-nowrap"
                >
                  View {addedIndices.length} added{" "}
                  {addedIndices.length === 1 ? "task" : "tasks"} in My Tasks
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <span className="text-xs text-[#252B2A]/65 dark:text-[#9DB0AA]">
                  Check steps above to add them together.
                </span>
              )}

              <button
                type="button"
                onClick={handleAddSelected}
                disabled={savingAll || remainingToAdd === 0}
                className="inline-flex items-center gap-2 rounded-xl bg-[#16866A] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#126D56] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#56D4A8] whitespace-nowrap"
              >
                {savingAll ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Adding Tasks...
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4" />
                    Add {remainingToAdd} Selected{" "}
                    {remainingToAdd === 1 ? "Task" : "Tasks"}
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

