import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Bell,
  Calendar,
  Check,
  Clock,
  GraduationCap,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import {
  deleteReminder,
  fetchAssignments,
  fetchExams,
  fetchReminders,
  fetchTimetable,
  saveReminder,
} from "../studyFlowCloud";
import type {
  AssignmentItem,
  ExamPlan,
  ReminderCategory,
  StudyReminder,
  TimetableEntry,
} from "../types";

interface ReminderCenterProps {
  cloudUid: string | null;
}

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

export default function ReminderCenter({ cloudUid }: ReminderCenterProps) {
  const [customReminders, setCustomReminders] = useState<StudyReminder[]>([]);
  const [assignments, setAssignments] = useState<AssignmentItem[]>([]);
  const [exams, setExams] = useState<ExamPlan[]>([]);
  const [classes, setClasses] = useState<TimetableEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"All" | ReminderCategory>("All");

  const [showModal, setShowModal] = useState(false);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<ReminderCategory>("Custom");
  const [dueDate, setDueDate] = useState(todayIso);
  const [dueTime, setDueTime] = useState("18:00");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const today = useMemo(() => todayIso(), []);
  const todayDayName = DAY_NAMES[new Date().getDay()];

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
        const [remList, asgList, examList, ttList] = await Promise.all([
          fetchReminders(cloudUid),
          fetchAssignments(cloudUid),
          fetchExams(cloudUid),
          fetchTimetable(cloudUid),
        ]);
        if (active) {
          setCustomReminders(remList);
          setAssignments(asgList);
          setExams(examList);
          setClasses(ttList);
        }
      } catch (err) {
        console.error(err);
        if (active) setError("Could not load reminders from Cloud.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [cloudUid]);

  const feed = useMemo(() => {
    const combined: Array<{
      id: string;
      source: "custom" | "assignment" | "exam" | "class";
      title: string;
      category: ReminderCategory;
      dueDate: string;
      dueTime: string;
      notes: string;
      completed: boolean;
      raw?: StudyReminder;
    }> = [];

    customReminders.forEach((r) =>
      combined.push({
        id: r.id,
        source: "custom",
        title: r.title,
        category: r.category,
        dueDate: r.dueDate,
        dueTime: r.dueTime,
        notes: r.notes,
        completed: r.completed,
        raw: r,
      })
    );

    assignments
      .filter((a) => !a.completed && a.reminderEnabled)
      .forEach((a) =>
        combined.push({
          id: `asg-${a.id}`,
          source: "assignment",
          title: `${a.title} (${a.subject})`,
          category: "Assignment",
          dueDate: a.dueDate,
          dueTime: "",
          notes: `${a.priority} priority assignment deadline`,
          completed: false,
        })
      );

    exams
      .filter((e) => !e.examDate || e.examDate >= today)
      .forEach((e) =>
        combined.push({
          id: `exam-${e.id}`,
          source: "exam",
          title: `${e.subject} Exam`,
          category: "Exam",
          dueDate: e.examDate,
          dueTime: e.examTime,
          notes: e.location ? `Hall: ${e.location}` : "Upcoming examination",
          completed: false,
        })
      );

    classes
      .filter((c) => c.day === todayDayName && c.reminderMinutes > 0)
      .forEach((c) =>
        combined.push({
          id: `cls-${c.id}`,
          source: "class",
          title: `${c.subject} Class`,
          category: "Class",
          dueDate: today,
          dueTime: c.startTime,
          notes: `${c.reminderMinutes} min before class${c.room ? ` · ${c.room}` : ""}`,
          completed: false,
        })
      );

    return combined
      .filter((i) => categoryFilter === "All" || i.category === categoryFilter)
      .sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));
  }, [customReminders, assignments, exams, classes, today, todayDayName, categoryFilter]);

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    if (!cloudUid || !title.trim()) return;
    setSaving(true);
    setError("");
    try {
      const saved = await saveReminder(cloudUid, {
        title: title.trim(),
        category,
        dueDate,
        dueTime,
        notes: notes.trim(),
        completed: false,
      });
      setCustomReminders((prev) => [saved, ...prev]);
      setTitle("");
      setNotes("");
      setShowModal(false);
    } catch (err) {
      console.error(err);
      setError("Could not create reminder.");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleCustom(r: StudyReminder) {
    if (!cloudUid) return;
    try {
      const saved = await saveReminder(cloudUid, {
        id: r.id,
        title: r.title,
        category: r.category,
        dueDate: r.dueDate,
        dueTime: r.dueTime,
        notes: r.notes,
        completed: !r.completed,
      });
      setCustomReminders((prev) => prev.map((x) => (x.id === r.id ? saved : x)));
    } catch (err) {
      console.error(err);
      setError("Could not update reminder.");
    }
  }

  async function handleDeleteCustom(id: string) {
    if (!cloudUid) return;
    try {
      await deleteReminder(cloudUid, id);
      setCustomReminders((prev) => prev.filter((x) => x.id !== id));
    } catch (err) {
      console.error(err);
      setError("Could not delete reminder.");
    }
  }

  const iconFor = (cat: ReminderCategory) => {
    if (cat === "Exam") return <GraduationCap className="h-4 w-4 text-rose-500" />;
    if (cat === "Class") return <Clock className="h-4 w-4 text-[#16866A] dark:text-[#42C99A]" />;
    if (cat === "Assignment") return <Calendar className="h-4 w-4 text-[#B08A38] dark:text-[#D5B46A]" />;
    return <Bell className="h-4 w-4 text-[#16866A] dark:text-[#42C99A]" />;
  };

  return (
    <div className="space-y-6">
      {error && (
        <div role="alert" className="flex items-center gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="frosted-panel rounded-3xl p-5">
          <p className="text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Active Alerts</p>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#252B2A] tabular-nums dark:text-[#F1F4F2]">
            {feed.filter((f) => !f.completed).length}
          </p>
        </div>
        <div className="frosted-panel rounded-3xl p-5">
          <p className="text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Assignments</p>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#B08A38] tabular-nums dark:text-[#D5B46A]">
            {assignments.filter((a) => !a.completed && a.reminderEnabled).length}
          </p>
        </div>
        <div className="frosted-panel rounded-3xl p-5">
          <p className="text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Upcoming Exams</p>
          <p className="mt-2 font-display text-3xl font-extrabold text-rose-600 tabular-nums dark:text-rose-400">
            {exams.filter((e) => !e.examDate || e.examDate >= today).length}
          </p>
        </div>
        <div className="frosted-panel rounded-3xl p-5">
          <p className="text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Classes Today</p>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#16866A] tabular-nums dark:text-[#42C99A]">
            {classes.filter((c) => c.day === todayDayName && c.reminderMinutes > 0).length}
          </p>
        </div>
      </div>

      <div className="frosted-panel rounded-3xl p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap rounded-2xl bg-[#DCEBE2]/75 p-1 dark:bg-[#171C1B]">
            {(["All", "Assignment", "Exam", "Class", "Custom"] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap ${
                  categoryFilter === cat
                    ? "bg-white text-[#16866A] shadow-xs dark:bg-[#344B40] dark:text-[#42C99A]"
                    : "text-[#5D6B67] hover:text-[#252B2A] dark:text-[#9DB0AA] dark:hover:text-[#F1F4F2]"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#16866A] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#127058] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589] whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Add Reminder
          </button>
        </div>

        {loading ? (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-16 animate-pulse rounded-2xl bg-[#DCEBE2]/60 dark:bg-[#344B40]/50" />
            ))}
          </div>
        ) : feed.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#DCEBE2] bg-[#F7F8F5] py-12 text-center dark:border-[#344B40] dark:bg-[#171C1B]/60">
            <Bell className="mx-auto h-7 w-7 text-[#16866A] dark:text-[#42C99A]" />
            <p className="mt-2 text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
              All clear! No active reminders here.
            </p>
            <p className="mt-1 text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
              Assignment deadlines, exam dates, and today&apos;s classes appear here automatically.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#DCEBE2]/70 border-t border-[#DCEBE2]/70 dark:divide-[#344B40] dark:border-[#344B40]">
            {feed.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-3 py-4">
                <div className="flex items-center gap-3 min-w-0">
                  {item.source === "custom" && item.raw ? (
                    <button
                      type="button"
                      onClick={() => handleToggleCustom(item.raw!)}
                      aria-label={`Mark ${item.title} done`}
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                        item.completed
                          ? "border-[#16866A] bg-[#16866A] text-white dark:border-[#42C99A] dark:bg-[#42C99A] dark:text-[#171C1B]"
                          : "border-[#DCEBE2] bg-white dark:border-[#344B40] dark:bg-[#171C1B]"
                      }`}
                    >
                      {item.completed && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
                    </button>
                  ) : (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#DCEBE2]/75 dark:bg-[#344B40]">
                      {iconFor(item.category)}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className={`truncate text-sm font-semibold ${item.completed ? "text-[#5D6B67]/60 line-through dark:text-[#9DB0AA]/60" : "text-[#252B2A] dark:text-[#F1F4F2]"}`}>
                      {item.title}
                    </p>
                    <p className="text-xs text-[#5D6B67] tabular-nums dark:text-[#9DB0AA]">
                      {item.category}
                      {item.dueDate ? ` · ${item.dueDate}` : ""}
                      {item.dueTime ? ` at ${item.dueTime}` : ""}
                      {item.notes ? ` · ${item.notes}` : ""}
                    </p>
                  </div>
                </div>
                {item.source === "custom" && item.raw && (
                  <button
                    type="button"
                    onClick={() => handleDeleteCustom(item.id)}
                    aria-label={`Delete ${item.title}`}
                    className="rounded-lg p-1.5 text-[#5D6B67] hover:bg-rose-50 hover:text-rose-600 dark:text-[#9DB0AA] dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl border border-[#DCEBE2] bg-white p-6 shadow-2xl dark:border-[#344B40] dark:bg-[#222A28]">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#252B2A] dark:text-[#F1F4F2]">New Study Reminder</h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-[#5D6B67] hover:bg-[#F7F8F5] dark:text-[#9DB0AA] dark:hover:bg-[#344B40]/60"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAdd} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Title</label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Revise linear algebra notes"
                  className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ReminderCategory)}
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-2.5 py-2.5 text-xs text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                  >
                    <option value="Custom">Custom</option>
                    <option value="Assignment">Assignment</option>
                    <option value="Exam">Exam</option>
                    <option value="Class">Class</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Date</label>
                  <input
                    type="date"
                    required
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-2.5 py-2.5 text-xs text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Time</label>
                  <input
                    type="time"
                    value={dueTime}
                    onChange={(e) => setDueTime(e.target.value)}
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-2.5 py-2.5 text-xs text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Notes (Optional)</label>
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Short detail..."
                  className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-xl border border-[#DCEBE2] px-4 py-2 text-xs font-semibold text-[#5D6B67] hover:bg-[#F7F8F5] dark:border-[#344B40] dark:text-[#9DB0AA]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#16866A] px-5 py-2 text-xs font-semibold text-white hover:bg-[#127058] disabled:opacity-60 dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589]"
                >
                  {saving ? "Saving..." : "Save Reminder"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
