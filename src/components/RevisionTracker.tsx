import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Layers,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  deleteRevisionTopic,
  fetchRevisionTopics,
  saveRevisionTopic,
} from "../studyFlowCloud";
import type { RevisionMastery, RevisionTopic } from "../types";

interface RevisionTrackerProps {
  cloudUid: string | null;
}

const LOCAL_STORAGE_KEY = "studyflow_revisions_v1";

function addDaysIso(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

const STARTER_TOPICS: Array<{
  topic: string;
  subject: string;
  mastery: RevisionMastery;
  intervalDays: number;
  notes: string;
}> = [
  {
    topic: "Dynamic Programming & Memoization",
    subject: "Algorithms",
    mastery: "Practicing",
    intervalDays: 3,
    notes: "Review state transition formulation and knapsack complexity.",
  },
  {
    topic: "Thermodynamics — Entropy & Gibbs Free Energy",
    subject: "Chemistry",
    mastery: "Needs Review",
    intervalDays: 1,
    notes: "Practice spontaneity signs when ΔH and ΔS conflict.",
  },
  {
    topic: "Eigenvalues & Diagonalization",
    subject: "Linear Algebra",
    mastery: "Mastered",
    intervalDays: 14,
    notes: "Check symmetric orthogonal matrices and spectral theorem.",
  },
];

export default function RevisionTracker({ cloudUid }: RevisionTrackerProps) {
  const [topics, setTopics] = useState<RevisionTopic[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<"Due Today" | "All" | RevisionMastery>("All");

  const [showModal, setShowModal] = useState(false);
  const [topic, setTopic] = useState("");
  const [subject, setSubject] = useState("");
  const [mastery, setMastery] = useState<RevisionMastery>("Needs Review");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const todayIso = useMemo(() => addDaysIso(0), []);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      if (!cloudUid) {
        try {
          const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
          if (raw) {
            const parsed = JSON.parse(raw) as RevisionTopic[];
            if (active && Array.isArray(parsed)) setTopics(parsed);
          }
        } catch {
          // ignore
        } finally {
          if (active) setLoading(false);
        }
        return;
      }

      try {
        const list = await fetchRevisionTopics(cloudUid);
        if (active) setTopics(list);
      } catch (err) {
        console.error(err);
        if (active) setError("Could not load revision schedule.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [cloudUid]);

  function persistLocal(next: RevisionTopic[]) {
    if (!cloudUid) {
      try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
    }
  }

  const metrics = useMemo(() => {
    const dueCount = topics.filter((t) => t.nextReviewDate <= todayIso).length;
    const masteredCount = topics.filter((t) => t.mastery === "Mastered").length;
    const totalReviews = topics.reduce((sum, t) => sum + t.reviewCount, 0);
    return {
      total: topics.length,
      dueCount,
      masteredCount,
      totalReviews,
    };
  }, [topics, todayIso]);

  const filtered = useMemo(() => {
    return topics.filter((t) => {
      if (filter === "Due Today") return t.nextReviewDate <= todayIso;
      if (filter === "All") return true;
      return t.mastery === filter;
    });
  }, [topics, filter, todayIso]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!topic.trim()) return;
    setSaving(true);
    setError("");
    const intervalDays = mastery === "Mastered" ? 14 : mastery === "Practicing" ? 3 : 1;
    const nextReviewDate = mastery === "Needs Review" ? todayIso : addDaysIso(intervalDays);
    const now = new Date().toISOString();

    if (!cloudUid) {
      const localItem: RevisionTopic = {
        id: `rev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        topic: topic.trim(),
        subject: subject.trim() || "General",
        mastery,
        intervalDays,
        nextReviewDate,
        reviewCount: 0,
        notes: notes.trim(),
        createdAt: now,
        updatedAt: now,
      };
      const next = [localItem, ...topics];
      setTopics(next);
      persistLocal(next);
      setTopic("");
      setSubject("");
      setNotes("");
      setShowModal(false);
      setSaving(false);
      return;
    }

    try {
      const saved = await saveRevisionTopic(cloudUid, {
        topic: topic.trim(),
        subject: subject.trim() || "General",
        mastery,
        intervalDays,
        nextReviewDate,
        reviewCount: 0,
        notes: notes.trim(),
      });
      setTopics((prev) => [saved, ...prev]);
      setTopic("");
      setSubject("");
      setNotes("");
      setShowModal(false);
    } catch (err) {
      console.error(err);
      setError("Could not save revision topic.");
    } finally {
      setSaving(false);
    }
  }

  async function handleAddStarterPack() {
    setSaving(true);
    setError("");
    const now = new Date().toISOString();
    if (!cloudUid) {
      const items: RevisionTopic[] = STARTER_TOPICS.map((s, idx) => ({
        id: `rev-${Date.now()}-${idx}`,
        topic: s.topic,
        subject: s.subject,
        mastery: s.mastery,
        intervalDays: s.intervalDays,
        nextReviewDate: s.mastery === "Needs Review" ? todayIso : addDaysIso(s.intervalDays),
        reviewCount: 1,
        notes: s.notes,
        createdAt: now,
        updatedAt: now,
      }));
      const next = [...items, ...topics];
      setTopics(next);
      persistLocal(next);
      setSaving(false);
      return;
    }

    try {
      const savedList: RevisionTopic[] = [];
      for (const s of STARTER_TOPICS) {
        const saved = await saveRevisionTopic(cloudUid, {
          topic: s.topic,
          subject: s.subject,
          mastery: s.mastery,
          intervalDays: s.intervalDays,
          nextReviewDate: s.mastery === "Needs Review" ? todayIso : addDaysIso(s.intervalDays),
          reviewCount: 1,
          notes: s.notes,
        });
        savedList.push(saved);
      }
      setTopics((prev) => [...savedList, ...prev]);
    } catch (err) {
      console.error(err);
      setError("Could not add starter revision topics.");
    } finally {
      setSaving(false);
    }
  }

  async function handleReviewOutcome(item: RevisionTopic, outcome: "again" | "good" | "mastered") {
    const nextInterval =
      outcome === "again"
        ? 1
        : outcome === "good"
          ? Math.min(365, Math.max(3, item.intervalDays * 2))
          : Math.min(365, Math.max(14, item.intervalDays * 2));
    const nextMastery: RevisionMastery =
      outcome === "again"
        ? "Needs Review"
        : outcome === "mastered"
          ? "Mastered"
          : "Practicing";
    const nextReviewDate = addDaysIso(nextInterval);
    const nextCount = item.reviewCount + 1;

    if (!cloudUid) {
      const next = topics.map((t) =>
        t.id === item.id
          ? {
              ...t,
              mastery: nextMastery,
              intervalDays: nextInterval,
              nextReviewDate,
              reviewCount: nextCount,
              updatedAt: new Date().toISOString(),
            }
          : t
      );
      setTopics(next);
      persistLocal(next);
      return;
    }

    try {
      const saved = await saveRevisionTopic(cloudUid, {
        id: item.id,
        topic: item.topic,
        subject: item.subject,
        mastery: nextMastery,
        intervalDays: nextInterval,
        nextReviewDate,
        reviewCount: nextCount,
        notes: item.notes,
      });
      setTopics((prev) => prev.map((t) => (t.id === item.id ? saved : t)));
    } catch (err) {
      console.error(err);
      setError("Could not update review progress.");
    }
  }

  async function handleDelete(id: string) {
    if (!cloudUid) {
      const next = topics.filter((t) => t.id !== id);
      setTopics(next);
      persistLocal(next);
      return;
    }
    try {
      await deleteRevisionTopic(cloudUid, id);
      setTopics((prev) => prev.filter((t) => t.id !== id));
    } catch (err) {
      console.error(err);
      setError("Could not delete revision topic.");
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
            Topics Tracked
          </p>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#252B2A] tabular-nums dark:text-[#F1F4F2]">
            {metrics.total}
          </p>
        </div>
        <div className="frosted-panel rounded-3xl p-5">
          <p className="text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
            Due For Review
          </p>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#9C7A2F] tabular-nums dark:text-[#D5B46A]">
            {metrics.dueCount}
          </p>
        </div>
        <div className="frosted-panel rounded-3xl p-5">
          <p className="text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
            Mastered
          </p>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#16866A] tabular-nums dark:text-[#42C99A]">
            {metrics.masteredCount}
          </p>
        </div>
        <div className="frosted-panel rounded-3xl p-5">
          <p className="text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
            Revisions Logged
          </p>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#252B2A] tabular-nums dark:text-[#F1F4F2]">
            {metrics.totalReviews}
          </p>
        </div>
      </div>

      {/* Main Spaced Repetition Board */}
      <div className="frosted-panel rounded-3xl p-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap rounded-2xl bg-[#DCEBE2]/75 p-1 dark:bg-[#171C1B]">
            {(["All", "Due Today", "Needs Review", "Practicing", "Mastered"] as const).map(
              (tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap ${
                    filter === tab
                      ? "bg-white text-[#16866A] shadow-xs dark:bg-[#344B40] dark:text-[#42C99A]"
                      : "text-[#5D6B67] hover:text-[#252B2A] dark:text-[#9DB0AA] dark:hover:text-[#F1F4F2]"
                  }`}
                >
                  {tab}
                </button>
              )
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[#16866A] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#126F58] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#5AD8AB] whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Add Topic
          </button>
        </div>

        {loading ? (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-24 animate-pulse rounded-2xl bg-[#DCEBE2]/55 dark:bg-[#344B40]/45"
              />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#DCEBE2] bg-[#F7F8F5] py-12 text-center dark:border-[#344B40] dark:bg-[#171C1B]/60">
            <Layers className="mx-auto h-8 w-8 text-[#16866A] dark:text-[#42C99A]" />
            <p className="mt-2 text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
              No revision topics in this view
            </p>
            <p className="mx-auto mt-1 max-w-md text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
              Schedule spaced-repetition check-ins so key concepts stay fresh before exams.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowModal(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-[#16866A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#126F58] dark:bg-[#42C99A] dark:text-[#171C1B] whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                Add Revision Topic
              </button>
              {topics.length === 0 && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleAddStarterPack()}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#DCEBE2] bg-white px-4 py-2 text-xs font-semibold text-[#252B2A] hover:bg-[#DCEBE2]/45 dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#F1F4F2] dark:hover:bg-[#344B40] whitespace-nowrap"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#9C7A2F] dark:text-[#D5B46A]" />
                  Load Starter Topics
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((item) => {
              const isDue = item.nextReviewDate <= todayIso;
              return (
                <article
                  key={item.id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-[#DCEBE2] bg-[#F7F8F5]/75 p-4 sm:flex-row sm:items-center dark:border-[#344B40] dark:bg-[#171C1B]/75"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-[#16866A] tabular-nums dark:text-[#42C99A]">
                      {item.subject} &middot; {item.mastery} &middot;{" "}
                      {isDue ? "Due today" : `Next review ${item.nextReviewDate}`} &middot;{" "}
                      {item.reviewCount} reviews
                    </p>
                    <h3 className="mt-1 text-base font-bold text-[#252B2A] dark:text-[#F1F4F2]">
                      {item.topic}
                    </h3>
                    {item.notes && (
                      <p className="mt-1 text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
                        {item.notes}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleReviewOutcome(item, "again")}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#DCEBE2] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#5D6B67] hover:border-amber-400 hover:text-amber-700 dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#9DB0AA] dark:hover:text-[#D5B46A] whitespace-nowrap"
                    >
                      <RotateCcw className="h-3 w-3" />
                      1d
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleReviewOutcome(item, "good")}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#DCEBE2] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#16866A] hover:border-[#16866A] hover:bg-[#DCEBE2]/50 dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#42C99A] dark:hover:bg-[#344B40] whitespace-nowrap"
                    >
                      Good (&times;{Math.min(365, Math.max(3, item.intervalDays * 2))}d)
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleReviewOutcome(item, "mastered")}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#16866A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#126F58] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#5AD8AB] whitespace-nowrap"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Mastered
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(item.id)}
                      aria-label={`Delete ${item.topic}`}
                      className="rounded-xl p-1.5 text-[#5D6B67] hover:bg-rose-50 hover:text-rose-600 dark:text-[#9DB0AA] dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Add Revision Topic Modal */}
      {showModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-revision-title"
        >
          <div className="frosted-panel w-full max-w-md rounded-3xl p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2
                id="add-revision-title"
                className="text-lg font-bold text-[#252B2A] dark:text-[#F1F4F2]"
              >
                Add Revision Topic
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
                  Topic Name
                </label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g., Laplace Transforms"
                  className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
                    Subject
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="e.g., Calculus"
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
                    Confidence
                  </label>
                  <select
                    value={mastery}
                    onChange={(e) => setMastery(e.target.value as RevisionMastery)}
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]"
                  >
                    <option value="Needs Review">Needs Review</option>
                    <option value="Practicing">Practicing</option>
                    <option value="Mastered">Mastered</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
                  Recall Cue / Notes
                </label>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Key edge cases or chapters to test yourself on..."
                  className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]"
                />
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
                  {saving ? "Saving..." : "Save Topic"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
