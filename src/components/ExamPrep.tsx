import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Calendar,
  Check,
  Clock,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { deleteExam, fetchExams, saveExam } from "../studyFlowCloud";
import type { ExamPlan, SyllabusTopic } from "../types";

interface ExamPrepProps {
  cloudUid: string | null;
}

function daysUntil(dateStr: string): number | null {
  if (!dateStr) return null;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const target = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  return Math.round((target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

export default function ExamPrep({ cloudUid }: ExamPrepProps) {
  const [exams, setExams] = useState<ExamPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [newTopicText, setNewTopicText] = useState<Record<string, string>>({});

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [subject, setSubject] = useState("");
  const [examDate, setExamDate] = useState("");
  const [examTime, setExamTime] = useState("09:30");
  const [location, setLocation] = useState("");
  const [prepPlan, setPrepPlan] = useState("");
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
        const list = await fetchExams(cloudUid);
        if (active) setExams(list);
      } catch (err) {
        console.error(err);
        if (active) setError("Could not load exam schedules from Cloud.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [cloudUid]);

  const upcomingCount = useMemo(
    () => exams.filter((e) => {
      const d = daysUntil(e.examDate);
      return d !== null && d >= 0;
    }).length,
    [exams]
  );

  const avgSyllabusPct = useMemo(() => {
    const withTopics = exams.filter((e) => e.syllabus.length > 0);
    if (withTopics.length === 0) return 0;
    const sum = withTopics.reduce((acc, e) => {
      const done = e.syllabus.filter((t) => t.done).length;
      return acc + (done / e.syllabus.length) * 100;
    }, 0);
    return Math.round(sum / withTopics.length);
  }, [exams]);

  function openAdd() {
    setEditingId(null);
    setSubject("");
    setExamDate("");
    setExamTime("09:30");
    setLocation("");
    setPrepPlan("");
    setShowModal(true);
  }

  function openEdit(exam: ExamPlan) {
    setEditingId(exam.id);
    setSubject(exam.subject);
    setExamDate(exam.examDate);
    setExamTime(exam.examTime);
    setLocation(exam.location);
    setPrepPlan(exam.prepPlan);
    setShowModal(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!cloudUid || !subject.trim()) return;
    setSaving(true);
    setError("");
    try {
      const existing = exams.find((x) => x.id === editingId);
      const saved = await saveExam(cloudUid, {
        id: editingId || undefined,
        subject: subject.trim(),
        examDate,
        examTime,
        location: location.trim(),
        prepPlan: prepPlan.trim(),
        syllabus: existing ? existing.syllabus : [],
      });
      setExams((prev) => {
        const next = editingId
          ? prev.map((x) => (x.id === editingId ? saved : x))
          : [...prev, saved];
        return next.sort((a, b) => (a.examDate || "9999").localeCompare(b.examDate || "9999"));
      });
      setShowModal(false);
    } catch (err) {
      console.error(err);
      setError("Could not save exam schedule.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!cloudUid) return;
    setError("");
    try {
      await deleteExam(cloudUid, id);
      setExams((prev) => prev.filter((x) => x.id !== id));
    } catch (err) {
      console.error(err);
      setError("Could not delete exam.");
    }
  }

  async function handleAddTopic(exam: ExamPlan) {
    const title = (newTopicText[exam.id] || "").trim();
    if (!cloudUid || !title || exam.syllabus.length >= 40) return;
    const topic: SyllabusTopic = {
      id: `top-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title,
      done: false,
    };
    const nextSyllabus = [...exam.syllabus, topic];
    try {
      const saved = await saveExam(cloudUid, {
        id: exam.id,
        subject: exam.subject,
        examDate: exam.examDate,
        examTime: exam.examTime,
        location: exam.location,
        prepPlan: exam.prepPlan,
        syllabus: nextSyllabus,
      });
      setExams((prev) => prev.map((x) => (x.id === exam.id ? saved : x)));
      setNewTopicText((prev) => ({ ...prev, [exam.id]: "" }));
    } catch (err) {
      console.error(err);
      setError("Could not add syllabus topic.");
    }
  }

  async function handleToggleTopic(exam: ExamPlan, topicId: string) {
    if (!cloudUid) return;
    const nextSyllabus = exam.syllabus.map((t) =>
      t.id === topicId ? { ...t, done: !t.done } : t
    );
    try {
      const saved = await saveExam(cloudUid, {
        id: exam.id,
        subject: exam.subject,
        examDate: exam.examDate,
        examTime: exam.examTime,
        location: exam.location,
        prepPlan: exam.prepPlan,
        syllabus: nextSyllabus,
      });
      setExams((prev) => prev.map((x) => (x.id === exam.id ? saved : x)));
    } catch (err) {
      console.error(err);
      setError("Could not update syllabus topic.");
    }
  }

  async function handleRemoveTopic(exam: ExamPlan, topicId: string) {
    if (!cloudUid) return;
    const nextSyllabus = exam.syllabus.filter((t) => t.id !== topicId);
    try {
      const saved = await saveExam(cloudUid, {
        id: exam.id,
        subject: exam.subject,
        examDate: exam.examDate,
        examTime: exam.examTime,
        location: exam.location,
        prepPlan: exam.prepPlan,
        syllabus: nextSyllabus,
      });
      setExams((prev) => prev.map((x) => (x.id === exam.id ? saved : x)));
    } catch (err) {
      console.error(err);
      setError("Could not remove syllabus topic.");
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

      {/* Header Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="frosted-panel rounded-3xl p-5">
          <p className="text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Upcoming Exams</p>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#16866A] tabular-nums dark:text-[#42C99A]">
            {upcomingCount}
          </p>
        </div>
        <div className="frosted-panel rounded-3xl p-5">
          <p className="text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Average Syllabus Ready</p>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#B08A38] tabular-nums dark:text-[#D5B46A]">
            {avgSyllabusPct}%
          </p>
        </div>
        <div className="frosted-panel flex items-center justify-between rounded-3xl p-5">
          <div>
            <p className="text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Schedule New Exam</p>
            <p className="mt-1 text-xs text-[#5D6B67] dark:text-[#9DB0AA]">Add dates & syllabus units</p>
          </div>
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#16866A] px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-[#127058] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589] whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Add Exam
          </button>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {[0, 1].map((i) => (
            <div key={i} className="h-56 animate-pulse rounded-3xl bg-[#DCEBE2]/60 dark:bg-[#344B40]/50" />
          ))}
        </div>
      ) : exams.length === 0 ? (
        <div className="frosted-panel rounded-3xl p-12 text-center">
          <Calendar className="mx-auto h-8 w-8 text-[#16866A] dark:text-[#42C99A]" />
          <h3 className="mt-3 text-base font-bold text-[#252B2A] dark:text-[#F1F4F2]">
            No exams scheduled yet
          </h3>
          <p className="mt-1 text-sm text-[#5D6B67] dark:text-[#9DB0AA]">
            Create your first exam plan to track countdowns and syllabus completion.
          </p>
          <button
            type="button"
            onClick={openAdd}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#16866A] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#127058] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589]"
          >
            <Plus className="h-4 w-4" />
            Add First Exam
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {exams.map((exam) => {
            const left = daysUntil(exam.examDate);
            const doneCount = exam.syllabus.filter((t) => t.done).length;
            const pct = exam.syllabus.length
              ? Math.round((doneCount / exam.syllabus.length) * 100)
              : 0;
            return (
              <div
                key={exam.id}
                className="frosted-panel rounded-3xl p-6"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className={`text-xs font-semibold tabular-nums ${
                      left !== null && left <= 3 && left >= 0
                        ? "text-rose-600 dark:text-rose-400"
                        : left !== null && left < 0
                        ? "text-[#5D6B67] dark:text-[#9DB0AA]"
                        : "text-[#16866A] dark:text-[#42C99A]"
                    }`}>
                      {left === null
                        ? "Date TBD"
                        : left === 0
                        ? "Today"
                        : left > 0
                        ? `In ${left} ${left === 1 ? "day" : "days"}`
                        : "Completed"}
                    </p>
                    <h3 className="mt-1 text-lg font-bold text-[#252B2A] dark:text-[#F1F4F2]">
                      {exam.subject}
                    </h3>
                    <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[#5D6B67] tabular-nums dark:text-[#9DB0AA]">
                      {exam.examDate && (
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" /> {exam.examDate}
                        </span>
                      )}
                      {exam.examTime && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" /> {exam.examTime}
                        </span>
                      )}
                      {exam.location && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5" /> {exam.location}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(exam)}
                      aria-label={`Edit ${exam.subject}`}
                      className="rounded-lg p-1.5 text-[#5D6B67] hover:bg-[#DCEBE2] hover:text-[#16866A] dark:text-[#9DB0AA] dark:hover:bg-[#344B40] dark:hover:text-[#42C99A]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(exam.id)}
                      aria-label={`Delete ${exam.subject}`}
                      className="rounded-lg p-1.5 text-[#5D6B67] hover:bg-rose-50 hover:text-rose-600 dark:text-[#9DB0AA] dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {exam.prepPlan && (
                  <p className="mt-3 rounded-2xl bg-[#F7F8F5] p-3 text-xs leading-relaxed text-[#5D6B67] dark:bg-[#171C1B] dark:text-[#9DB0AA]">
                    {exam.prepPlan}
                  </p>
                )}

                {/* Syllabus progress */}
                <div className="mt-5 border-t border-[#DCEBE2]/70 pt-4 dark:border-[#344B40]">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                      Syllabus Progress
                    </span>
                    <span className="text-[#5D6B67] dark:text-[#9DB0AA]">
                      {doneCount}/{exam.syllabus.length} topics · {pct}%
                    </span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#DCEBE2] dark:bg-[#344B40]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#16866A] to-[#D5B46A] transition-all duration-300 dark:from-[#42C99A] dark:to-[#D5B46A]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="mt-3 space-y-2">
                    {exam.syllabus.map((topic) => (
                      <div key={topic.id} className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleTopic(exam, topic.id)}
                          className="flex min-w-0 flex-1 items-center gap-2.5 text-left text-xs text-[#252B2A] hover:text-[#16866A] dark:text-[#F1F4F2] dark:hover:text-[#42C99A]"
                        >
                          <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                            topic.done
                              ? "border-[#16866A] bg-[#16866A] text-white dark:border-[#42C99A] dark:bg-[#42C99A] dark:text-[#171C1B]"
                              : "border-[#DCEBE2] bg-white dark:border-[#344B40] dark:bg-[#171C1B]"
                          }`}>
                            {topic.done && <Check className="h-2.5 w-2.5" strokeWidth={2.5} />}
                          </span>
                          <span className={`truncate ${topic.done ? "text-[#5D6B67]/60 line-through dark:text-[#9DB0AA]/60" : ""}`}>
                            {topic.title}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveTopic(exam, topic.id)}
                          aria-label={`Remove ${topic.title}`}
                          className="rounded p-1 text-[#5D6B67] hover:text-rose-500 dark:text-[#9DB0AA]"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="mt-3 flex gap-2">
                    <input
                      value={newTopicText[exam.id] || ""}
                      onChange={(e) =>
                        setNewTopicText((prev) => ({ ...prev, [exam.id]: e.target.value }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void handleAddTopic(exam);
                        }
                      }}
                      placeholder="Add chapter or topic..."
                      className="flex-1 rounded-xl border border-[#DCEBE2] bg-white px-3 py-1.5 text-xs text-[#252B2A] placeholder:text-[#5D6B67]/60 focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#9DB0AA]/60 dark:focus:border-[#42C99A]"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddTopic(exam)}
                      className="rounded-xl border border-[#DCEBE2] bg-[#DCEBE2]/70 px-3 py-1.5 text-xs font-semibold text-[#16866A] hover:bg-[#DCEBE2] dark:border-[#344B40] dark:bg-[#344B40] dark:text-[#42C99A] dark:hover:bg-[#3E584B]"
                    >
                      Add
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add/Edit Exam Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl border border-[#DCEBE2] bg-white p-6 shadow-2xl dark:border-[#344B40] dark:bg-[#222A28]">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#252B2A] dark:text-[#F1F4F2]">
                {editingId ? "Edit Exam Plan" : "New Exam Plan"}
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
                <label className="mb-1 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Subject / Exam Title</label>
                <input
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. Discrete Mathematics Final"
                  className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Exam Date</label>
                  <input
                    type="date"
                    required
                    value={examDate}
                    onChange={(e) => setExamDate(e.target.value)}
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Time</label>
                  <input
                    type="time"
                    value={examTime}
                    onChange={(e) => setExamTime(e.target.value)}
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Room / Hall</label>
                <input
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Main Hall B"
                  className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">Preparation Strategy</label>
                <textarea
                  rows={3}
                  value={prepPlan}
                  onChange={(e) => setPrepPlan(e.target.value)}
                  placeholder="Key focus areas, past papers, revision dates..."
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
                  {saving ? "Saving..." : editingId ? "Save Changes" : "Add Exam"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
