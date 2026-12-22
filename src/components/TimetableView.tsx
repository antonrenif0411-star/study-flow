import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Bell,
  Calendar,
  Clock,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  User,
  X,
} from "lucide-react";
import {
  deleteTimetableEntry,
  fetchTimetable,
  saveTimetableEntry,
} from "../studyFlowCloud";
import type { DayOfWeek, TimetableEntry } from "../types";

interface TimetableViewProps {
  cloudUid: string | null;
}

const DAYS: DayOfWeek[] = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

const COLOR_STYLES: Record<string, { label: string; card: string; accent: string }> = {
  lavender: {
    label: "Sage",
    card: "bg-[#DCEBE2]/55 border-[#C4DDD0] dark:bg-[#344B40]/45 dark:border-[#3E584B]",
    accent: "text-[#16866A] dark:text-[#42C99A]",
  },
  sky: {
    label: "Mint",
    card: "bg-[#E6F4EF] border-[#BFE2D5] dark:bg-[#1E332C] dark:border-[#2F4F43]",
    accent: "text-[#127058] dark:text-[#6EE0B8]",
  },
  mint: {
    label: "Emerald",
    card: "bg-[#DDF5E8]/80 border-[#B8E3CC] dark:bg-[#243D34] dark:border-[#355A4D]",
    accent: "text-[#16866A] dark:text-[#42C99A]",
  },
  peach: {
    label: "Gold",
    card: "bg-[#FAF3DF] border-[#E7D4A3] dark:bg-[#2F2A1D] dark:border-[#4D4227]",
    accent: "text-[#9C7A2F] dark:text-[#D5B46A]",
  },
  rose: {
    label: "Rose",
    card: "bg-rose-50/85 border-rose-200/80 dark:bg-rose-950/30 dark:border-rose-800/50",
    accent: "text-rose-700 dark:text-rose-300",
  },
};

function getTodayDayName(): DayOfWeek {
  const idx = new Date().getDay();
  return idx === 0 ? "Sunday" : DAYS[idx - 1];
}

export default function TimetableView({ cloudUid }: TimetableViewProps) {
  const [entries, setEntries] = useState<TimetableEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [viewMode, setViewMode] = useState<"weekly" | "daily">("weekly");
  const [selectedDay, setSelectedDay] = useState<DayOfWeek>(getTodayDayName);
  const [subjectFilter, setSubjectFilter] = useState("All");

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [subject, setSubject] = useState("");
  const [day, setDay] = useState<DayOfWeek>(getTodayDayName);
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("10:00");
  const [room, setRoom] = useState("");
  const [instructor, setInstructor] = useState("");
  const [reminderMinutes, setReminderMinutes] = useState(10);
  const [color, setColor] = useState("lavender");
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
        const data = await fetchTimetable(cloudUid);
        if (active) setEntries(data);
      } catch (err) {
        console.error(err);
        if (active) setError("Could not load your timetable from Cloud.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [cloudUid]);

  const subjects = useMemo(
    () => ["All", ...Array.from(new Set(entries.map((e) => e.subject))).sort()],
    [entries]
  );

  const filteredEntries = useMemo(() => {
    return entries
      .filter((e) => subjectFilter === "All" || e.subject === subjectFilter)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [entries, subjectFilter]);

  const todayName = getTodayDayName();
  const todayClasses = useMemo(
    () => filteredEntries.filter((e) => e.day === todayName),
    [filteredEntries, todayName]
  );

  function openAdd(prefillDay?: DayOfWeek) {
    setEditingId(null);
    setSubject("");
    setDay(prefillDay || selectedDay);
    setStartTime("09:00");
    setEndTime("10:00");
    setRoom("");
    setInstructor("");
    setReminderMinutes(10);
    setColor("lavender");
    setShowModal(true);
  }

  function openEdit(entry: TimetableEntry) {
    setEditingId(entry.id);
    setSubject(entry.subject);
    setDay(entry.day);
    setStartTime(entry.startTime);
    setEndTime(entry.endTime);
    setRoom(entry.room);
    setInstructor(entry.instructor);
    setReminderMinutes(entry.reminderMinutes);
    setColor(entry.color || "lavender");
    setShowModal(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!cloudUid || !subject.trim()) return;
    setSaving(true);
    setError("");
    try {
      const saved = await saveTimetableEntry(cloudUid, {
        id: editingId || undefined,
        subject: subject.trim(),
        day,
        startTime,
        endTime,
        room: room.trim(),
        instructor: instructor.trim(),
        reminderMinutes: Number(reminderMinutes) || 0,
        color,
      });
      setEntries((prev) =>
        editingId
          ? prev.map((item) => (item.id === editingId ? saved : item))
          : [...prev, saved]
      );
      setShowModal(false);
    } catch (err) {
      console.error(err);
      setError("Could not save class entry. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!cloudUid) return;
    setError("");
    try {
      await deleteTimetableEntry(cloudUid, id);
      setEntries((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      console.error(err);
      setError("Could not delete class entry.");
    }
  }

  const dailyList = filteredEntries.filter((e) => e.day === selectedDay);

  return (
    <div className="space-y-6">
      {error && (
        <div role="alert" className="flex items-center gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Top Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="frosted-panel rounded-3xl p-5">
          <p className="text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Classes Today ({todayName})</p>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#252B2A] tabular-nums dark:text-[#F1F4F2]">
            {todayClasses.length}
          </p>
          <p className="mt-1 text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
            {todayClasses[0] ? `First at ${todayClasses[0].startTime}` : "No classes scheduled today"}
          </p>
        </div>
        <div className="frosted-panel rounded-3xl p-5">
          <p className="text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Weekly Sessions</p>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#252B2A] tabular-nums dark:text-[#F1F4F2]">
            {entries.length}
          </p>
          <p className="mt-1 text-xs text-[#5D6B67] tabular-nums dark:text-[#9DB0AA]">
            Across {Math.max(0, subjects.length - 1)} subjects
          </p>
        </div>
        <div className="frosted-panel rounded-3xl p-5">
          <p className="text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Reminders Enabled</p>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#16866A] tabular-nums dark:text-[#42C99A]">
            {entries.filter((e) => e.reminderMinutes > 0).length}
          </p>
          <p className="mt-1 text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
            Alerts before class starts
          </p>
        </div>
      </div>

      {/* Toolbar */}
      <div className="frosted-panel rounded-3xl p-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex rounded-2xl bg-[#DCEBE2]/75 p-1 dark:bg-[#171C1B]">
              <button
                type="button"
                onClick={() => setViewMode("weekly")}
                className={`rounded-xl px-4 py-1.5 text-xs font-semibold transition-all whitespace-nowrap ${
                  viewMode === "weekly"
                    ? "bg-white text-[#16866A] shadow-xs dark:bg-[#344B40] dark:text-[#42C99A]"
                    : "text-[#5D6B67] hover:text-[#252B2A] dark:text-[#9DB0AA] dark:hover:text-[#F1F4F2]"
                }`}
              >
                Weekly View
              </button>
              <button
                type="button"
                onClick={() => setViewMode("daily")}
                className={`rounded-xl px-4 py-1.5 text-xs font-semibold transition-all whitespace-nowrap ${
                  viewMode === "daily"
                    ? "bg-white text-[#16866A] shadow-xs dark:bg-[#344B40] dark:text-[#42C99A]"
                    : "text-[#5D6B67] hover:text-[#252B2A] dark:text-[#9DB0AA] dark:hover:text-[#F1F4F2]"
                }`}
              >
                Daily View
              </button>
            </div>

            <select
              aria-label="Filter by subject"
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              className="rounded-xl border border-[#DCEBE2] bg-white px-3 py-1.5 text-xs font-medium text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
            >
              {subjects.map((sub) => (
                <option key={sub} value={sub}>
                  {sub === "All" ? "All Subjects" : sub}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => openAdd()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#16866A] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-all hover:bg-[#127058] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589] whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Add Class
          </button>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-32 animate-pulse rounded-2xl bg-[#DCEBE2]/60 dark:bg-[#344B40]/50" />
            ))}
          </div>
        ) : viewMode === "daily" ? (
          <div className="space-y-5">
            <div className="flex flex-wrap gap-1.5">
              {DAYS.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setSelectedDay(d)}
                  className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
                    selectedDay === d
                      ? "bg-[#16866A] text-white shadow-sm dark:bg-[#42C99A] dark:text-[#171C1B]"
                      : "border border-[#DCEBE2] bg-white text-[#5D6B67] hover:bg-[#F7F8F5] dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#9DB0AA] dark:hover:bg-[#344B40]/50"
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>

            {dailyList.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#DCEBE2] bg-[#F7F8F5] p-10 text-center dark:border-[#344B40] dark:bg-[#171C1B]/60">
                <Calendar className="mx-auto h-7 w-7 text-[#16866A] dark:text-[#42C99A]" />
                <p className="mt-2 text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                  No classes scheduled for {selectedDay}
                </p>
                <button
                  type="button"
                  onClick={() => openAdd(selectedDay)}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#16866A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#127058] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add {selectedDay} Class
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {dailyList.map((entry) => {
                  const style = COLOR_STYLES[entry.color] || COLOR_STYLES.lavender;
                  return (
                    <div
                      key={entry.id}
                      className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center ${style.card}`}
                    >
                      <div className="min-w-0">
                        <p className={`text-xs font-semibold tabular-nums ${style.accent}`}>
                          {entry.startTime} – {entry.endTime}
                          {entry.reminderMinutes > 0 && ` · Reminder ${entry.reminderMinutes}m prior`}
                        </p>
                        <h3 className="mt-1 text-base font-bold text-[#252B2A] dark:text-[#F1F4F2]">
                          {entry.subject}
                        </h3>
                        <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
                          {entry.room && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5 opacity-70" />
                              {entry.room}
                            </span>
                          )}
                          {entry.instructor && (
                            <span className="inline-flex items-center gap-1">
                              <User className="h-3.5 w-3.5 opacity-70" />
                              {entry.instructor}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEdit(entry)}
                          className="inline-flex items-center gap-1 rounded-xl border border-[#DCEBE2] bg-white px-3 py-1.5 text-xs font-medium text-[#252B2A] hover:bg-[#F7F8F5] dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#F1F4F2] dark:hover:bg-[#344B40]/60"
                        >
                          <Pencil className="h-3 w-3" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(entry.id)}
                          aria-label={`Delete ${entry.subject}`}
                          className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:border-rose-500/30 dark:bg-[#222A28] dark:text-rose-400 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="h-3 w-3" /> Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {DAYS.map((dayName) => {
              const items = filteredEntries.filter((e) => e.day === dayName);
              const isToday = dayName === todayName;
              return (
                <div
                  key={dayName}
                  className={`flex flex-col rounded-2xl border p-4 ${
                    isToday
                      ? "border-[#16866A]/45 bg-[#DCEBE2]/40 dark:border-[#42C99A]/45 dark:bg-[#344B40]/35"
                      : "border-[#DCEBE2] bg-[#F7F8F5]/80 dark:border-[#344B40] dark:bg-[#171C1B]/55"
                  }`}
                >
                  <div className="mb-3 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-[#252B2A] dark:text-[#F1F4F2]">{dayName}</h3>
                      {isToday && (
                        <span className="text-[11px] font-semibold text-[#16866A] dark:text-[#42C99A]">
                          Today
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => openAdd(dayName)}
                      aria-label={`Add class on ${dayName}`}
                      className="rounded-lg p-1 text-[#5D6B67] hover:bg-[#DCEBE2] hover:text-[#16866A] dark:text-[#9DB0AA] dark:hover:bg-[#344B40] dark:hover:text-[#42C99A]"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>

                  {items.length === 0 ? (
                    <p className="py-5 text-center text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
                      Free day
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {items.map((entry) => {
                        const style = COLOR_STYLES[entry.color] || COLOR_STYLES.lavender;
                        return (
                          <div key={entry.id} className={`rounded-xl border p-3 ${style.card}`}>
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className={`text-[11px] font-semibold tabular-nums ${style.accent}`}>
                                  <Clock className="mr-1 inline h-3 w-3" />
                                  {entry.startTime}–{entry.endTime}
                                </p>
                                <p className="mt-0.5 truncate text-sm font-bold text-[#252B2A] dark:text-[#F1F4F2]">
                                  {entry.subject}
                                </p>
                                <p className="mt-0.5 truncate text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
                                  {[entry.room, entry.instructor].filter(Boolean).join(" · ") || "No room set"}
                                </p>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => openEdit(entry)}
                                  aria-label={`Edit ${entry.subject}`}
                                  className="rounded-lg p-1 text-[#5D6B67] hover:bg-white/80 hover:text-[#252B2A] dark:text-[#9DB0AA] dark:hover:bg-[#222A28] dark:hover:text-[#F1F4F2]"
                                >
                                  <Pencil className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDelete(entry.id)}
                                  aria-label={`Delete ${entry.subject}`}
                                  className="rounded-lg p-1 text-[#5D6B67] hover:bg-rose-100 hover:text-rose-600 dark:text-[#9DB0AA] dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                            {entry.reminderMinutes > 0 && (
                              <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-[#5D6B67] dark:text-[#9DB0AA]">
                                <Bell className="h-3 w-3" /> {entry.reminderMinutes}m reminder
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add / Edit Class Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl border border-[#DCEBE2] bg-white p-6 shadow-2xl dark:border-[#344B40] dark:bg-[#222A28]">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#252B2A] dark:text-[#F1F4F2]">
                {editingId ? "Edit Class Entry" : "Add Timetable Class"}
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
                <label className="mb-1 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
                  Subject Name
                </label>
                <input
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. Data Structures"
                  className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:bg-white focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Day</label>
                  <select
                    value={day}
                    onChange={(e) => setDay(e.target.value as DayOfWeek)}
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                  >
                    {DAYS.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
                    Reminder (mins)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={180}
                    value={reminderMinutes}
                    onChange={(e) => setReminderMinutes(Number(e.target.value))}
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Start Time</label>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">End Time</label>
                  <input
                    type="time"
                    required
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Room / Hall</label>
                  <input
                    value={room}
                    onChange={(e) => setRoom(e.target.value)}
                    placeholder="Room 302"
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Instructor</label>
                  <input
                    value={instructor}
                    onChange={(e) => setInstructor(e.target.value)}
                    placeholder="Prof. Rao"
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Card Color</label>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(COLOR_STYLES).map(([key, meta]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setColor(key)}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all ${meta.card} ${meta.accent} ${
                        color === key ? "ring-2 ring-[#16866A] dark:ring-[#42C99A]" : "opacity-75 hover:opacity-100"
                      }`}
                    >
                      {meta.label}
                    </button>
                  ))}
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
                  className="rounded-xl bg-[#16866A] px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#127058] disabled:opacity-60 dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589]"
                >
                  {saving ? "Saving..." : editingId ? "Save Changes" : "Add Class"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
