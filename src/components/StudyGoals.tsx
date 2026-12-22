import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Flame,
  Minus,
  Plus,
  RotateCcw,
  Target,
  Trash2,
  X,
} from "lucide-react";
import {
  deleteStudyGoal,
  fetchStudyGoals,
  saveStudyGoal,
} from "../studyFlowCloud";
import type { GoalPeriod, StudyGoal } from "../types";

interface StudyGoalsProps {
  cloudUid: string | null;
}

export default function StudyGoals({ cloudUid }: StudyGoalsProps) {
  const [goals, setGoals] = useState<StudyGoal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [periodFilter, setPeriodFilter] = useState<"All" | GoalPeriod>("All");

  const [showModal, setShowModal] = useState(false);
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const [period, setPeriod] = useState<GoalPeriod>("Daily");
  const [targetValue, setTargetValue] = useState(2);
  const [unit, setUnit] = useState("hrs");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!cloudUid) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError("");
      try {
        const list = await fetchStudyGoals(cloudUid);
        if (active) setGoals(list);
      } catch (err) {
        console.error(err);
        if (active) setError("Could not load study goals from Cloud.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [cloudUid]);

  const filtered = useMemo(
    () =>
      goals.filter((g) => periodFilter === "All" || g.period === periodFilter),
    [goals, periodFilter]
  );

  const stats = useMemo(() => {
    const completed = goals.filter((g) => g.completed).length;
    const bestStreak = goals.reduce((m, g) => Math.max(m, g.streak), 0);
    const avgPct = goals.length
      ? Math.round(
          goals.reduce(
            (acc, g) => acc + Math.min(100, (g.currentValue / g.targetValue) * 100),
            0
          ) / goals.length
        )
      : 0;
    return { total: goals.length, completed, bestStreak, avgPct };
  }, [goals]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!cloudUid || !title.trim()) return;
    setSaving(true);
    setError("");
    try {
      const saved = await saveStudyGoal(cloudUid, {
        title: title.trim(),
        subject: subject.trim() || "General",
        period,
        targetValue: Math.max(0.5, Number(targetValue) || 1),
        currentValue: 0,
        unit: unit.trim() || "hrs",
        streak: 0,
        completed: false,
      });
      setGoals((prev) => [saved, ...prev]);
      setTitle("");
      setSubject("");
      setTargetValue(2);
      setUnit("hrs");
      setShowModal(false);
    } catch (err) {
      console.error(err);
      setError("Could not create goal.");
    } finally {
      setSaving(false);
    }
  }

  async function handleAdjust(goal: StudyGoal, delta: number) {
    if (!cloudUid) return;
    const nextVal = Math.max(0, Math.round((goal.currentValue + delta) * 10) / 10);
    const nowCompleted = nextVal >= goal.targetValue;
    const nextStreak =
      !goal.completed && nowCompleted ? goal.streak + 1 : goal.streak;
    try {
      const saved = await saveStudyGoal(cloudUid, {
        id: goal.id,
        title: goal.title,
        subject: goal.subject,
        period: goal.period,
        targetValue: goal.targetValue,
        currentValue: nextVal,
        unit: goal.unit,
        streak: nextStreak,
        completed: nowCompleted,
      });
      setGoals((prev) => prev.map((g) => (g.id === goal.id ? saved : g)));
    } catch (err) {
      console.error(err);
      setError("Could not update goal progress.");
    }
  }

  async function handleReset(goal: StudyGoal) {
    if (!cloudUid) return;
    try {
      const saved = await saveStudyGoal(cloudUid, {
        id: goal.id,
        title: goal.title,
        subject: goal.subject,
        period: goal.period,
        targetValue: goal.targetValue,
        currentValue: 0,
        unit: goal.unit,
        streak: goal.streak,
        completed: false,
      });
      setGoals((prev) => prev.map((g) => (g.id === goal.id ? saved : g)));
    } catch (err) {
      console.error(err);
      setError("Could not reset goal.");
    }
  }

  async function handleDelete(id: string) {
    if (!cloudUid) return;
    try {
      await deleteStudyGoal(cloudUid, id);
      setGoals((prev) => prev.filter((g) => g.id !== id));
    } catch (err) {
      console.error(err);
      setError("Could not delete goal.");
    }
  }

  return (
    <div className="space-y-6">
      {error && (
        <div role="alert" className="flex items-center gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Metrics */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="frosted-panel rounded-3xl p-5">
          <p className="text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Active Goals</p>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#252B2A] tabular-nums dark:text-[#F1F4F2]">{stats.total}</p>
        </div>
        <div className="frosted-panel rounded-3xl p-5">
          <p className="text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Completed</p>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#16866A] tabular-nums dark:text-[#42C99A]">{stats.completed}</p>
        </div>
        <div className="frosted-panel rounded-3xl p-5">
          <p className="text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Average Progress</p>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#16866A] tabular-nums dark:text-[#42C99A]">{stats.avgPct}%</p>
        </div>
        <div className="frosted-panel rounded-3xl p-5">
          <p className="text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Best Consistency</p>
          <p className="mt-2 inline-flex items-center gap-1.5 font-display text-3xl font-extrabold text-[#B08A38] tabular-nums dark:text-[#D5B46A]">
            <Flame className="h-6 w-6" /> {stats.bestStreak}
          </p>
        </div>
      </div>

      {/* Controls + Grid */}
      <div className="frosted-panel rounded-3xl p-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-2xl bg-[#DCEBE2]/75 p-1 dark:bg-[#171C1B]">
            {(["All", "Daily", "Weekly"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setPeriodFilter(tab)}
                className={`rounded-xl px-4 py-1.5 text-xs font-semibold transition-all whitespace-nowrap ${
                  periodFilter === tab
                    ? "bg-white text-[#16866A] shadow-xs dark:bg-[#344B40] dark:text-[#42C99A]"
                    : "text-[#5D6B67] hover:text-[#252B2A] dark:text-[#9DB0AA] dark:hover:text-[#F1F4F2]"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#16866A] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#127058] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589] whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            New Study Goal
          </button>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[0, 1].map((i) => (
              <div key={i} className="h-36 animate-pulse rounded-2xl bg-[#DCEBE2]/60 dark:bg-[#344B40]/50" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#DCEBE2] bg-[#F7F8F5] py-12 text-center dark:border-[#344B40] dark:bg-[#171C1B]/60">
            <Target className="mx-auto h-8 w-8 text-[#16866A] dark:text-[#42C99A]" />
            <p className="mt-2 text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
              No study goals yet
            </p>
            <p className="mt-1 text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
              Create daily or weekly learning targets to build study consistency.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filtered.map((goal) => {
              const pct = Math.min(100, Math.round((goal.currentValue / goal.targetValue) * 100));
              const step = goal.unit === "hrs" ? 0.5 : 1;
              return (
                <div
                  key={goal.id}
                  className="rounded-2xl border border-[#DCEBE2] bg-[#F7F8F5]/80 p-5 transition-all hover:shadow-md dark:border-[#344B40] dark:bg-[#171C1B]/65"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#16866A] dark:text-[#42C99A]">
                        {goal.period} · {goal.subject}
                        {goal.streak > 0 ? ` · ${goal.streak} streak` : ""}
                      </p>
                      <h3 className="mt-1 flex items-center gap-2 text-base font-bold text-[#252B2A] dark:text-[#F1F4F2]">
                        {goal.completed && (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16866A] dark:text-[#42C99A]" />
                        )}
                        <span className="truncate">{goal.title}</span>
                      </h3>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleReset(goal)}
                        aria-label={`Reset ${goal.title}`}
                        title="Reset cycle progress (keeps streak)"
                        className="rounded-lg p-1.5 text-[#5D6B67] hover:bg-[#DCEBE2] hover:text-[#16866A] dark:text-[#9DB0AA] dark:hover:bg-[#344B40] dark:hover:text-[#42C99A]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(goal.id)}
                        aria-label={`Delete ${goal.title}`}
                        className="rounded-lg p-1.5 text-[#5D6B67] hover:bg-rose-50 hover:text-rose-600 dark:text-[#9DB0AA] dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between text-xs tabular-nums">
                    <span className="font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                      {goal.currentValue} / {goal.targetValue} {goal.unit}
                    </span>
                    <span className="font-mono text-[#5D6B67] dark:text-[#9DB0AA]">{pct}%</span>
                  </div>
                  <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#DCEBE2] dark:bg-[#344B40]">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        goal.completed
                          ? "bg-[#16866A] dark:bg-[#42C99A]"
                          : "bg-gradient-to-r from-[#16866A] to-[#D5B46A] dark:from-[#42C99A] dark:to-[#D5B46A]"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="mt-4 flex items-center justify-between">
                    <span className="text-[11px] text-[#5D6B67] dark:text-[#9DB0AA]">
                      {goal.completed ? "Target reached!" : "Log progress"}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleAdjust(goal, -step)}
                        aria-label="Decrease progress"
                        className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#DCEBE2] bg-white text-[#5D6B67] hover:bg-[#DCEBE2]/50 dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#9DB0AA] dark:hover:bg-[#344B40]"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAdjust(goal, step)}
                        className="inline-flex h-8 items-center gap-1 rounded-xl bg-[#16866A] px-3 text-xs font-semibold text-white hover:bg-[#127058] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589]"
                      >
                        <Plus className="h-3.5 w-3.5" /> {step} {goal.unit}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add Goal Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl border border-[#DCEBE2] bg-white p-6 shadow-2xl dark:border-[#344B40] dark:bg-[#222A28]">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#252B2A] dark:text-[#F1F4F2]">Create Study Goal</h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-[#5D6B67] hover:bg-[#F7F8F5] dark:text-[#9DB0AA] dark:hover:bg-[#344B40]/60"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Goal Title</label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Solve Algorithms Practice"
                  className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Subject</label>
                  <input
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Algorithms"
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Period</label>
                  <select
                    value={period}
                    onChange={(e) => setPeriod(e.target.value as GoalPeriod)}
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                  >
                    <option value="Daily">Daily</option>
                    <option value="Weekly">Weekly</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Target</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    max="1000"
                    required
                    value={targetValue}
                    onChange={(e) => setTargetValue(Number(e.target.value))}
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Unit</label>
                  <select
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                  >
                    <option value="hrs">hrs</option>
                    <option value="pages">pages</option>
                    <option value="problems">problems</option>
                    <option value="chapters">chapters</option>
                    <option value="sessions">sessions</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-xl border border-[#DCEBE2] px-4 py-2 text-xs font-semibold text-[#5D6B67] hover:bg-[#F7F8F5] dark:border-[#344B40] dark:text-[#9DB0AA] dark:hover:bg-[#344B40]/60"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#16866A] px-5 py-2 text-xs font-semibold text-white hover:bg-[#127058] disabled:opacity-60 dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589]"
                >
                  {saving ? "Saving..." : "Create Goal"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
