import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Bell,
  BellOff,
  Calendar,
  Check,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import {
  deleteAssignment,
  fetchAssignments,
  saveAssignment,
  toggleAssignmentField,
} from "../studyFlowCloud";
import type { AssignmentItem, Priority } from "../types";

interface AssignmentManagerProps {
  cloudUid: string | null;
  onAssignmentsChange?: (items: AssignmentItem[]) => void;
}

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

export default function AssignmentManager({
  cloudUid,
  onAssignmentsChange,
}: AssignmentManagerProps) {
  const [items, setItems] = useState<AssignmentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<"All" | "Pending" | "Completed">("All");
  const [subjectFilter, setSubjectFilter] = useState("All");
  const [search, setSearch] = useState("");

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const [dueDate, setDueDate] = useState(todayIso);
  const [priority, setPriority] = useState<Priority>("Medium");
  const [reminderEnabled, setReminderEnabled] = useState(true);
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

  const today = useMemo(() => todayIso(), []);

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
        const list = await fetchAssignments(cloudUid);
        if (active) {
          setItems(list);
          onAssignmentsChange?.(list);
        }
      } catch (err) {
        console.error(err);
        if (active) setError("Could not load assignments from Cloud.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [cloudUid, onAssignmentsChange]);

  function updateList(next: AssignmentItem[]) {
    setItems(next);
    onAssignmentsChange?.(next);
  }

  const subjects = useMemo(
    () => ["All", ...Array.from(new Set(items.map((a) => a.subject))).sort()],
    [items]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((a) => {
      if (filter === "Pending" && a.completed) return false;
      if (filter === "Completed" && !a.completed) return false;
      if (subjectFilter !== "All" && a.subject !== subjectFilter) return false;
      if (q && !`${a.title} ${a.subject} ${a.description}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [items, filter, subjectFilter, search]);

  const stats = useMemo(() => {
    const completed = items.filter((a) => a.completed).length;
    const pending = items.length - completed;
    const overdue = items.filter((a) => !a.completed && a.dueDate && a.dueDate < today).length;
    return { total: items.length, pending, completed, overdue };
  }, [items, today]);

  function openAdd() {
    setEditingId(null);
    setTitle("");
    setSubject("");
    setDueDate(today);
    setPriority("Medium");
    setReminderEnabled(true);
    setDescription("");
    setShowModal(true);
  }

  function openEdit(item: AssignmentItem) {
    setEditingId(item.id);
    setTitle(item.title);
    setSubject(item.subject);
    setDueDate(item.dueDate);
    setPriority(item.priority);
    setReminderEnabled(item.reminderEnabled);
    setDescription(item.description);
    setShowModal(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!cloudUid || !title.trim()) return;
    setSaving(true);
    setError("");
    try {
      const existing = items.find((a) => a.id === editingId);
      const saved = await saveAssignment(cloudUid, {
        id: editingId || undefined,
        title: title.trim(),
        subject: subject.trim() || "General",
        dueDate,
        priority,
        completed: existing ? existing.completed : false,
        reminderEnabled,
        description: description.trim(),
      });
      const next = editingId
        ? items.map((a) => (a.id === editingId ? saved : a))
        : [saved, ...items];
      next.sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));
      updateList(next);
      setShowModal(false);
    } catch (err) {
      console.error(err);
      setError("Could not save assignment.");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(item: AssignmentItem, field: "completed" | "reminderEnabled") {
    if (!cloudUid) return;
    const nextVal = !item[field];
    setError("");
    try {
      await toggleAssignmentField(cloudUid, item.id, { [field]: nextVal });
      updateList(
        items.map((a) => (a.id === item.id ? { ...a, [field]: nextVal } : a))
      );
    } catch (err) {
      console.error(err);
      setError("Could not update assignment.");
    }
  }

  async function handleDelete(id: string) {
    if (!cloudUid) return;
    setError("");
    try {
      await deleteAssignment(cloudUid, id);
      updateList(items.filter((a) => a.id !== id));
    } catch (err) {
      console.error(err);
      setError("Could not delete assignment.");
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
          <p className="text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Total Assignments</p>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#252B2A] tabular-nums dark:text-[#F1F4F2]">{stats.total}</p>
        </div>
        <div className="frosted-panel rounded-3xl p-5">
          <p className="text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Pending</p>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#B08A38] tabular-nums dark:text-[#D5B46A]">{stats.pending}</p>
        </div>
        <div className="frosted-panel rounded-3xl p-5">
          <p className="text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Completed</p>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#16866A] tabular-nums dark:text-[#42C99A]">{stats.completed}</p>
        </div>
        <div className="frosted-panel rounded-3xl p-5">
          <p className="text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Overdue</p>
          <p className="mt-2 font-display text-3xl font-extrabold text-rose-600 tabular-nums dark:text-rose-400">{stats.overdue}</p>
        </div>
      </div>

      {/* Main List */}
      <div className="frosted-panel rounded-3xl p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex rounded-2xl bg-[#DCEBE2]/75 p-1 dark:bg-[#171C1B]">
              {(["All", "Pending", "Completed"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`rounded-xl px-4 py-1.5 text-xs font-semibold transition-all whitespace-nowrap ${
                    filter === tab
                      ? "bg-white text-[#16866A] shadow-xs dark:bg-[#344B40] dark:text-[#42C99A]"
                      : "text-[#5D6B67] hover:text-[#252B2A] dark:text-[#9DB0AA] dark:hover:text-[#F1F4F2]"
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            <select
              aria-label="Filter by subject"
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              className="rounded-xl border border-[#DCEBE2] bg-white px-3 py-1.5 text-xs font-medium text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
            >
              {subjects.map((sub) => (
                <option key={sub} value={sub}>{sub === "All" ? "All Subjects" : sub}</option>
              ))}
            </select>

            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search assignments..."
              className="w-44 rounded-xl border border-[#DCEBE2] bg-white px-3 py-1.5 text-xs text-[#252B2A] placeholder:text-[#5D6B67]/60 focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#9DB0AA]/60 dark:focus:border-[#42C99A]"
            />
          </div>

          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-2 rounded-xl bg-[#16866A] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#127058] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589] whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Add Assignment
          </button>
        </div>

        {loading ? (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-20 animate-pulse rounded-2xl bg-[#DCEBE2]/60 dark:bg-[#344B40]/50" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#DCEBE2] bg-[#F7F8F5] py-12 text-center dark:border-[#344B40] dark:bg-[#171C1B]/60">
            <p className="text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
              No assignments found
            </p>
            <p className="mt-1 text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
              Add your upcoming college assignments to track submission deadlines.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#DCEBE2]/70 border-t border-[#DCEBE2]/70 dark:divide-[#344B40] dark:border-[#344B40]">
            {filtered.map((item) => {
              const isOverdue = !item.completed && item.dueDate && item.dueDate < today;
              return (
                <div
                  key={item.id}
                  className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => handleToggle(item, "completed")}
                      aria-label={`Mark ${item.title} completed`}
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-all ${
                        item.completed
                          ? "border-[#16866A] bg-[#16866A] text-white dark:border-[#42C99A] dark:bg-[#42C99A] dark:text-[#171C1B]"
                          : "border-[#DCEBE2] bg-white hover:border-[#16866A] dark:border-[#344B40] dark:bg-[#171C1B] dark:hover:border-[#42C99A]"
                      }`}
                    >
                      {item.completed && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
                    </button>
                    <div className="min-w-0">
                      <h3 className={`truncate text-sm font-bold ${item.completed ? "text-[#5D6B67]/60 line-through dark:text-[#9DB0AA]/60" : "text-[#252B2A] dark:text-[#F1F4F2]"}`}>
                        {item.title}
                      </h3>
                      <p className="mt-0.5 text-xs text-[#5D6B67] tabular-nums dark:text-[#9DB0AA]">
                        {item.subject} ·{" "}
                        <span className={isOverdue ? "font-semibold text-rose-600 dark:text-rose-400" : ""}>
                          <Calendar className="mr-1 inline h-3 w-3 opacity-70" />
                          {item.dueDate || "No deadline"}{isOverdue ? " (Overdue)" : ""}
                        </span>{" "}
                        ·{" "}
                        <span className={`font-semibold ${
                          item.priority === "High"
                            ? "text-rose-600 dark:text-rose-400"
                            : item.priority === "Medium"
                            ? "text-[#B08A38] dark:text-[#D5B46A]"
                            : "text-[#16866A] dark:text-[#42C99A]"
                        }`}>
                          {item.priority}
                        </span>
                      </p>
                      {item.description && (
                        <p className="mt-1 line-clamp-1 text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
                          {item.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 pl-8 sm:pl-0 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggle(item, "reminderEnabled")}
                      aria-label={item.reminderEnabled ? "Disable reminder" : "Enable reminder"}
                      title={item.reminderEnabled ? "Reminder active" : "Reminder off"}
                      className={`rounded-xl border p-2 transition-colors ${
                        item.reminderEnabled
                          ? "border-[#16866A]/35 bg-[#DCEBE2] text-[#16866A] dark:border-[#42C99A]/35 dark:bg-[#344B40] dark:text-[#42C99A]"
                          : "border-[#DCEBE2] bg-white text-[#5D6B67] hover:text-[#252B2A] dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#9DB0AA]"
                      }`}
                    >
                      {item.reminderEnabled ? <Bell className="h-3.5 w-3.5" /> : <BellOff className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      className="rounded-xl border border-[#DCEBE2] bg-white px-2.5 py-1.5 text-xs font-medium text-[#252B2A] hover:bg-[#F7F8F5] dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:hover:bg-[#344B40]/60"
                    >
                      <Pencil className="inline h-3 w-3 mr-1" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      aria-label={`Delete ${item.title}`}
                      className="rounded-xl border border-[#DCEBE2] bg-white p-2 text-[#5D6B67] hover:bg-rose-50 hover:text-rose-600 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#9DB0AA] dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl border border-[#DCEBE2] bg-white p-6 shadow-2xl dark:border-[#344B40] dark:bg-[#222A28]">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#252B2A] dark:text-[#F1F4F2]">
                {editingId ? "Edit Assignment" : "New Assignment"}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-[#5D6B67] hover:bg-[#F7F8F5] dark:text-[#9DB0AA] dark:hover:bg-[#344B40]/60"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Title</label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Operating Systems Lab 4"
                  className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Subject</label>
                  <input
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="CS 302"
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Due Date</label>
                  <input
                    type="date"
                    required
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Priority</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as Priority)}
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                  >
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
                <div className="flex items-end pb-2">
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                    <input
                      type="checkbox"
                      checked={reminderEnabled}
                      onChange={(e) => setReminderEnabled(e.target.checked)}
                      className="h-4 w-4 rounded border-[#DCEBE2] accent-[#16866A] dark:accent-[#42C99A]"
                    />
                    Deadline Reminder
                  </label>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
                  Submission Details (Optional)
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Portal link, format guidelines, or notes..."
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
                  {saving ? "Saving..." : editingId ? "Save Changes" : "Add Assignment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
