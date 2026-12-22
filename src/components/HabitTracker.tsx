import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Check,
  Flame,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  deleteStudyHabit,
  fetchStudyHabits,
  saveStudyHabit,
} from "../studyFlowCloud";
import type { HabitCategory, StudyHabit } from "../types";

interface HabitTrackerProps {
  cloudUid: string | null;
}

const LOCAL_STORAGE_KEY = "studyflow_habits_v1";

const CATEGORIES: HabitCategory[] = ["Study", "Revision", "Practice", "Wellness"];

function getLocalIsoDate(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getLast7Days(): Array<{ iso: string; shortLabel: string; dayNum: string }> {
  const list: Array<{ iso: string; shortLabel: string; dayNum: string }> = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    list.push({
      iso: `${y}-${m}-${day}`,
      shortLabel: d.toLocaleDateString(undefined, { weekday: "short" }),
      dayNum: String(d.getDate()),
    });
  }
  return list;
}

function calculateStreak(completedDates: string[]): number {
  const set = new Set(completedDates);
  let streak = 0;
  const today = getLocalIsoDate(0);
  const yesterday = getLocalIsoDate(-1);
  let cursor = set.has(today) ? 0 : set.has(yesterday) ? -1 : null;
  if (cursor === null) return 0;
  while (set.has(getLocalIsoDate(cursor))) {
    streak += 1;
    cursor -= 1;
  }
  return streak;
}

const STARTER_HABITS: Array<{
  title: string;
  category: HabitCategory;
  targetDaysPerWeek: number;
}> = [
  { title: "Review spaced repetition flashcards", category: "Revision", targetDaysPerWeek: 6 },
  { title: "Complete one distraction-free study sprint", category: "Study", targetDaysPerWeek: 5 },
  { title: "Solve 5 core practice problems", category: "Practice", targetDaysPerWeek: 5 },
];

export default function HabitTracker({ cloudUid }: HabitTrackerProps) {
  const [habits, setHabits] = useState<StudyHabit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"All" | HabitCategory>("All");

  const [showModal, setShowModal] = useState(false);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<HabitCategory>("Study");
  const [targetDaysPerWeek, setTargetDaysPerWeek] = useState(5);
  const [saving, setSaving] = useState(false);

  const days = useMemo(() => getLast7Days(), []);
  const todayIso = days[days.length - 1].iso;

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      if (!cloudUid) {
        try {
          const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
          if (raw) {
            const parsed = JSON.parse(raw) as StudyHabit[];
            if (active && Array.isArray(parsed)) setHabits(parsed);
          }
        } catch {
          // ignore corrupted storage
        } finally {
          if (active) setLoading(false);
        }
        return;
      }

      try {
        const list = await fetchStudyHabits(cloudUid);
        if (active) setHabits(list);
      } catch (err) {
        console.error(err);
        if (active) setError("Could not load habits from Cloud.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [cloudUid]);

  function persistLocal(next: StudyHabit[]) {
    if (!cloudUid) {
      try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore quota issues
      }
    }
  }

  const filtered = useMemo(
    () =>
      habits.filter(
        (h) => categoryFilter === "All" || h.category === categoryFilter
      ),
    [habits, categoryFilter]
  );

  const stats = useMemo(() => {
    const doneToday = habits.filter((h) => h.completedDates.includes(todayIso)).length;
    const bestStreak = habits.reduce(
      (max, h) => Math.max(max, calculateStreak(h.completedDates)),
      0
    );
    const weekTargetTotal = habits.reduce((sum, h) => sum + h.targetDaysPerWeek, 0);
    const weekDoneTotal = habits.reduce((sum, h) => {
      const count = days.filter((d) => h.completedDates.includes(d.iso)).length;
      return sum + Math.min(count, h.targetDaysPerWeek);
    }, 0);
    const weeklyConsistency = weekTargetTotal
      ? Math.round((weekDoneTotal / weekTargetTotal) * 100)
      : 0;
    return {
      total: habits.length,
      doneToday,
      bestStreak,
      weeklyConsistency,
    };
  }, [habits, days, todayIso]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    setError("");
    const now = new Date().toISOString();

    if (!cloudUid) {
      const localItem: StudyHabit = {
        id: `hab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: title.trim(),
        category,
        targetDaysPerWeek,
        completedDates: [],
        createdAt: now,
        updatedAt: now,
      };
      const next = [localItem, ...habits];
      setHabits(next);
      persistLocal(next);
      setTitle("");
      setTargetDaysPerWeek(5);
      setShowModal(false);
      setSaving(false);
      return;
    }

    try {
      const saved = await saveStudyHabit(cloudUid, {
        title: title.trim(),
        category,
        targetDaysPerWeek,
        completedDates: [],
      });
      setHabits((prev) => [saved, ...prev]);
      setTitle("");
      setTargetDaysPerWeek(5);
      setShowModal(false);
    } catch (err) {
      console.error(err);
      setError("Could not save habit.");
    } finally {
      setSaving(false);
    }
  }

  async function handleAddStarterPack() {
    setSaving(true);
    setError("");
    const now = new Date().toISOString();
    if (!cloudUid) {
      const items: StudyHabit[] = STARTER_HABITS.map((s, idx) => ({
        id: `hab-${Date.now()}-${idx}`,
        title: s.title,
        category: s.category,
        targetDaysPerWeek: s.targetDaysPerWeek,
        completedDates: [],
        createdAt: now,
        updatedAt: now,
      }));
      const next = [...items, ...habits];
      setHabits(next);
      persistLocal(next);
      setSaving(false);
      return;
    }

    try {
      const savedList: StudyHabit[] = [];
      for (const s of STARTER_HABITS) {
        const saved = await saveStudyHabit(cloudUid, {
          title: s.title,
          category: s.category,
          targetDaysPerWeek: s.targetDaysPerWeek,
          completedDates: [],
        });
        savedList.push(saved);
      }
      setHabits((prev) => [...savedList, ...prev]);
    } catch (err) {
      console.error(err);
      setError("Could not add starter habits.");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleDate(habit: StudyHabit, dateIso: string) {
    const exists = habit.completedDates.includes(dateIso);
    const nextDates = exists
      ? habit.completedDates.filter((d) => d !== dateIso)
      : [...habit.completedDates, dateIso].sort();

    if (!cloudUid) {
      const next = habits.map((h) =>
        h.id === habit.id
          ? { ...h, completedDates: nextDates, updatedAt: new Date().toISOString() }
          : h
      );
      setHabits(next);
      persistLocal(next);
      return;
    }

    try {
      const saved = await saveStudyHabit(cloudUid, {
        id: habit.id,
        title: habit.title,
        category: habit.category,
        targetDaysPerWeek: habit.targetDaysPerWeek,
        completedDates: nextDates,
      });
      setHabits((prev) => prev.map((h) => (h.id === habit.id ? saved : h)));
    } catch (err) {
      console.error(err);
      setError("Could not update habit check-in.");
    }
  }

  async function handleDelete(id: string) {
    if (!cloudUid) {
      const next = habits.filter((h) => h.id !== id);
      setHabits(next);
      persistLocal(next);
      return;
    }
    try {
      await deleteStudyHabit(cloudUid, id);
      setHabits((prev) => prev.filter((h) => h.id !== id));
    } catch (err) {
      console.error(err);
      setError("Could not delete habit.");
    }
  }

  return (
    <div className="space-y-6">
      {error && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* KPI Metrics */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="frosted-panel rounded-3xl p-5">
          <p className="text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
            Active Habits
          </p>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#252B2A] tabular-nums dark:text-[#F1F4F2]">
            {stats.total}
          </p>
        </div>
        <div className="frosted-panel rounded-3xl p-5">
          <p className="text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
            Completed Today
          </p>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#16866A] tabular-nums dark:text-[#42C99A]">
            {stats.doneToday}/{stats.total}
          </p>
        </div>
        <div className="frosted-panel rounded-3xl p-5">
          <p className="text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
            Weekly Consistency
          </p>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#16866A] tabular-nums dark:text-[#42C99A]">
            {stats.weeklyConsistency}%
          </p>
        </div>
        <div className="frosted-panel rounded-3xl p-5">
          <p className="text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
            Best Streak
          </p>
          <p className="mt-2 inline-flex items-center gap-1.5 font-display text-3xl font-extrabold text-[#9C7A2F] tabular-nums dark:text-[#D5B46A]">
            <Flame className="h-6 w-6" /> {stats.bestStreak}d
          </p>
        </div>
      </div>

      {/* Main Habit Matrix */}
      <div className="frosted-panel rounded-3xl p-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap rounded-2xl bg-[#DCEBE2]/75 p-1 dark:bg-[#171C1B]">
            {(["All", ...CATEGORIES] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setCategoryFilter(tab)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap ${
                  categoryFilter === tab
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
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[#16866A] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#126F58] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#5AD8AB] whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            New Habit
          </button>
        </div>

        {loading ? (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-20 animate-pulse rounded-2xl bg-[#DCEBE2]/55 dark:bg-[#344B40]/45"
              />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#DCEBE2] bg-[#F7F8F5] py-12 text-center dark:border-[#344B40] dark:bg-[#171C1B]/60">
            <Flame className="mx-auto h-8 w-8 text-[#16866A] dark:text-[#42C99A]" />
            <p className="mt-2 text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
              No study habits added yet
            </p>
            <p className="mx-auto mt-1 max-w-md text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
              Track daily revision, problem-solving, and deep-work rituals with a 7-day check-in matrix.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowModal(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-[#16866A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#126F58] dark:bg-[#42C99A] dark:text-[#171C1B] whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                Create Habit
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleAddStarterPack()}
                className="inline-flex items-center gap-2 rounded-xl border border-[#DCEBE2] bg-white px-4 py-2 text-xs font-semibold text-[#252B2A] hover:bg-[#DCEBE2]/45 dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#F1F4F2] dark:hover:bg-[#344B40] whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#9C7A2F] dark:text-[#D5B46A]" />
                Load 3 Starter Habits
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse">
              <thead>
                <tr className="border-b border-[#DCEBE2]/80 text-left text-[11px] font-semibold tracking-wide text-[#5D6B67] uppercase dark:border-[#344B40]/60 dark:text-[#9DB0AA]">
                  <th className="py-3 pr-4">Habit & Rhythm</th>
                  {days.map((d) => (
                    <th key={d.iso} className="px-2 py-3 text-center">
                      <span className="block">{d.shortLabel}</span>
                      <span
                        className={`mt-0.5 block text-[11px] tabular-nums ${
                          d.iso === todayIso
                            ? "font-bold text-[#16866A] dark:text-[#42C99A]"
                            : "opacity-75"
                        }`}
                      >
                        {d.dayNum}
                      </span>
                    </th>
                  ))}
                  <th className="py-3 pl-4 text-right">Streak</th>
                  <th className="w-10 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCEBE2]/70 dark:divide-[#344B40]/50">
                {filtered.map((habit) => {
                  const streak = calculateStreak(habit.completedDates);
                  const weekCompleted = days.filter((d) =>
                    habit.completedDates.includes(d.iso)
                  ).length;
                  return (
                    <tr
                      key={habit.id}
                      className="transition-colors hover:bg-[#F7F8F5]/80 dark:hover:bg-[#171C1B]/50"
                    >
                      <td className="py-3.5 pr-4">
                        <p className="text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                          {habit.title}
                        </p>
                        <p className="mt-0.5 text-xs text-[#5D6B67] tabular-nums dark:text-[#9DB0AA]">
                          {habit.category} &middot; {weekCompleted}/{habit.targetDaysPerWeek} days this week
                        </p>
                      </td>
                      {days.map((d) => {
                        const checked = habit.completedDates.includes(d.iso);
                        const isToday = d.iso === todayIso;
                        return (
                          <td key={d.iso} className="px-2 py-3.5 text-center">
                            <button
                              type="button"
                              onClick={() => void handleToggleDate(habit, d.iso)}
                              aria-label={`${habit.title} on ${d.iso}: ${
                                checked ? "completed" : "not completed"
                              }`}
                              className={`mx-auto flex h-9 w-9 items-center justify-center rounded-xl border transition-all ${
                                checked
                                  ? "border-[#16866A] bg-[#16866A] text-white shadow-xs dark:border-[#42C99A] dark:bg-[#42C99A] dark:text-[#171C1B]"
                                  : isToday
                                    ? "border-[#16866A]/60 bg-[#DCEBE2]/55 text-transparent hover:border-[#16866A] dark:border-[#42C99A]/50 dark:bg-[#344B40]/40"
                                    : "border-[#DCEBE2] bg-white text-transparent hover:border-[#16866A]/60 dark:border-[#344B40] dark:bg-[#171C1B]"
                              }`}
                            >
                              <Check className="h-4 w-4 stroke-[2.5]" />
                            </button>
                          </td>
                        );
                      })}
                      <td className="py-3.5 pl-4 text-right">
                        <span className="inline-flex items-center gap-1 text-sm font-bold text-[#9C7A2F] tabular-nums dark:text-[#D5B46A]">
                          <Flame className="h-4 w-4" />
                          {streak}d
                        </span>
                      </td>
                      <td className="py-3.5 pl-2 text-right">
                        <button
                          type="button"
                          onClick={() => void handleDelete(habit.id)}
                          aria-label={`Delete ${habit.title}`}
                          className="rounded-lg p-1.5 text-[#5D6B67] transition-colors hover:bg-rose-50 hover:text-rose-600 dark:text-[#9DB0AA] dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Habit Modal */}
      {showModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-habit-title"
        >
          <div className="frosted-panel w-full max-w-md rounded-3xl p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2
                id="create-habit-title"
                className="text-lg font-bold text-[#252B2A] dark:text-[#F1F4F2]"
              >
                Create Study Habit
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label="Close modal"
                className="rounded-xl p-1.5 text-[#5D6B67] hover:bg-[#DCEBE2]/60 dark:text-[#9DB0AA] dark:hover:bg-[#344B40]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
                  Habit Title
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Revise lecture notes for 25 mins"
                  className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as HabitCategory)}
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
                    Weekly Target (days)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={7}
                    value={targetDaysPerWeek}
                    onChange={(e) =>
                      setTargetDaysPerWeek(
                        Math.min(7, Math.max(1, Number(e.target.value) || 1))
                      )
                    }
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] tabular-nums focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-xl border border-[#DCEBE2] bg-white px-4 py-2 text-xs font-semibold text-[#252B2A] hover:bg-[#F7F8F5] dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#16866A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#126F58] disabled:opacity-50 dark:bg-[#42C99A] dark:text-[#171C1B] whitespace-nowrap"
                >
                  {saving ? "Saving..." : "Save Habit"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
