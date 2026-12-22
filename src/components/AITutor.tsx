import { useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  BookOpen,
  Check,
  FileText,
  History,
  Lightbulb,
  Loader2,
  MessageSquare,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  createCloudTutorThread,
  deleteCloudTutorThread,
  fetchCloudTutorThreads,
} from "../cloudSync";
import type {
  StudyNote,
  TutorDoubtResponse,
  TutorSummaryResponse,
  TutorThread,
} from "../types";

interface AITutorProps {
  notes: StudyNote[];
  cloudUid: string | null;
  onSaveSummaryToNotes: (input: {
    title: string;
    course: string;
    content: string;
  }) => Promise<void>;
}

const SAMPLE_DOUBTS = [
  "Why does Dijkstra's algorithm fail with negative edge weights?",
  "How do I choose between integration by parts and u-substitution?",
  "Explain overfitting vs underfitting with a quick analogy",
];

function formatThreadSummary(
  mode: "doubt" | "summary",
  data: TutorDoubtResponse | TutorSummaryResponse
): string {
  return JSON.stringify({ mode, data });
}

function parseThreadAnswer(
  raw: string
): {
  mode: "doubt" | "summary";
  data: TutorDoubtResponse | TutorSummaryResponse;
} | null {
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && parsed.data) {
      return parsed as {
        mode: "doubt" | "summary";
        data: TutorDoubtResponse | TutorSummaryResponse;
      };
    }
  } catch {
    // Fallback if plain text
  }
  return null;
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function AITutor({
  notes,
  cloudUid,
  onSaveSummaryToNotes,
}: AITutorProps) {
  const [mode, setMode] = useState<"doubt" | "summary">("doubt");
  const [course, setCourse] = useState("");
  const [prompt, setPrompt] = useState("");
  const [selectedNoteId, setSelectedNoteId] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [doubtResult, setDoubtResult] = useState<TutorDoubtResponse | null>(
    null
  );
  const [summaryResult, setSummaryResult] =
    useState<TutorSummaryResponse | null>(null);
  const [savedNotice, setSavedNotice] = useState("");
  const [savingToNotes, setSavingToNotes] = useState(false);

  const [threads, setThreads] = useState<TutorThread[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function loadHistory() {
      setHistoryLoading(true);
      try {
        const list = cloudUid
          ? await fetchCloudTutorThreads(cloudUid)
          : await fetch("/api/tutor/history").then(async (res) => {
              if (!res.ok) return [];
              return (await res.json()) as TutorThread[];
            });
        if (active) {
          setThreads(list);
        }
      } catch (err) {
        console.error("Failed to load AI Tutor history:", err);
      } finally {
        if (active) {
          setHistoryLoading(false);
        }
      }
    }
    void loadHistory();
    return () => {
      active = false;
    };
  }, [cloudUid]);

  function handleSelectSavedNote(noteId: string) {
    setSelectedNoteId(noteId);
    const match = notes.find((n) => n.id === noteId);
    if (match) {
      setCourse(match.course);
      setPrompt(`${match.title}\n\n${match.content}`);
      setMode("summary");
      setError("");
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!prompt.trim() || loading) return;

    setLoading(true);
    setError("");
    setSavedNotice("");
    if (mode === "doubt") {
      setDoubtResult(null);
    } else {
      setSummaryResult(null);
    }

    try {
      const response = await fetch("/api/tutor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          course: course.trim() || "General",
          prompt: prompt.trim(),
        }),
      });

      const raw = await response.text();
      let payload: {
        mode?: "doubt" | "summary";
        data?: TutorDoubtResponse | TutorSummaryResponse;
        error?: string;
      };
      try {
        payload = JSON.parse(raw);
      } catch {
        throw new Error(
          "AI Tutor took too long to respond. Please try again."
        );
      }

      if (!response.ok || !payload.data) {
        throw new Error(payload.error || "Could not generate response.");
      }

      if (mode === "summary") {
        setSummaryResult(payload.data as TutorSummaryResponse);
      } else {
        setDoubtResult(payload.data as TutorDoubtResponse);
      }

      const serialized = formatThreadSummary(mode, payload.data);
      const savedEntry = cloudUid
        ? await createCloudTutorThread(cloudUid, {
            mode,
            course: course.trim() || "General",
            prompt: prompt.trim(),
            answer: serialized,
          })
        : await fetch("/api/tutor/history", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              mode,
              course: course.trim() || "General",
              prompt: prompt.trim(),
              answer: serialized,
            }),
          }).then(async (res) => {
            if (!res.ok) throw new Error("Could not save history.");
            return (await res.json()) as TutorThread;
          });

      setThreads((prev) => [savedEntry, ...prev].slice(0, 30));
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Could not get AI Tutor response."
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveSummaryAsNote() {
    if (!summaryResult || savingToNotes) return;
    setSavingToNotes(true);
    setSavedNotice("");
    try {
      const formattedContent = [
        summaryResult.quickRecap,
        "",
        "Key Takeaways:",
        ...summaryResult.keyTakeaways.map((t) => `- ${t}`),
        ...(summaryResult.formulasOrTerms.length > 0
          ? [
              "",
              "Key Terms & Formulas:",
              ...summaryResult.formulasOrTerms.map(
                (f) => `- ${f.term}: ${f.detail}`
              ),
            ]
          : []),
      ].join("\n");

      await onSaveSummaryToNotes({
        title: `${summaryResult.title} (Summary)`,
        course: course.trim() || "General",
        content: formattedContent,
      });
      setSavedNotice("Saved summary to Notes & Cards!");
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Could not save summary note."
      );
    } finally {
      setSavingToNotes(false);
    }
  }

  async function handleDeleteThread(threadId: string) {
    try {
      if (cloudUid) {
        await deleteCloudTutorThread(cloudUid, threadId);
      } else {
        await fetch(`/api/tutor/history/${threadId}`, { method: "DELETE" });
      }
      setThreads((prev) => prev.filter((t) => t.id !== threadId));
    } catch (err) {
      console.error("Failed to delete tutor entry:", err);
    }
  }

  function handleRestoreThread(thread: TutorThread) {
    const parsed = parseThreadAnswer(thread.answer);
    setMode(thread.mode);
    setCourse(thread.course);
    setPrompt(thread.prompt);
    setError("");
    setSavedNotice("");
    if (parsed?.mode === "summary") {
      setSummaryResult(parsed.data as TutorSummaryResponse);
      setDoubtResult(null);
    } else if (parsed?.mode === "doubt") {
      setDoubtResult(parsed.data as TutorDoubtResponse);
      setSummaryResult(null);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Prompt Input & Mode Switcher */}
      <section className="space-y-6 lg:col-span-5">
        <div className="frosted-panel rounded-2xl p-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                AI Study Tutor
              </h2>
              <p className="mt-0.5 text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
                Solve tricky doubts step-by-step or distill long lecture notes.
              </p>
            </div>
            <Sparkles className="h-5 w-5 text-[#16866A] dark:text-[#42C99A]" />
          </div>

          {/* Mode Segmented Toggle */}
          <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] p-1 dark:border-[#344B40] dark:bg-[#171C1B]">
            <button
              type="button"
              onClick={() => {
                setMode("doubt");
                setError("");
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                mode === "doubt"
                  ? "bg-white text-[#16866A] shadow-xs dark:bg-[#222A28] dark:text-[#42C99A]"
                  : "text-[#5D6B67] hover:text-[#252B2A] dark:text-[#9DB0AA] dark:hover:text-[#F1F4F2]"
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Doubt Solver
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("summary");
                setError("");
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                mode === "summary"
                  ? "bg-white text-[#16866A] shadow-xs dark:bg-[#222A28] dark:text-[#42C99A]"
                  : "text-[#5D6B67] hover:text-[#252B2A] dark:text-[#9DB0AA] dark:hover:text-[#F1F4F2]"
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              Lecture Summarizer
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "summary" && notes.length > 0 && (
              <div>
                <label
                  htmlFor="tutor-fill-note"
                  className="mb-1.5 block text-xs font-medium text-[#252B2A] dark:text-[#F1F4F2]"
                >
                  Quick-fill from saved note (Optional)
                </label>
                <select
                  id="tutor-fill-note"
                  value={selectedNoteId}
                  onChange={(e) => handleSelectSavedNote(e.target.value)}
                  className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                >
                  <option value="">Choose a note from Notes & Cards...</option>
                  {notes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.title} ({n.course})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label
                htmlFor="tutor-course"
                className="mb-1.5 block text-xs font-medium text-[#252B2A] dark:text-[#F1F4F2]"
              >
                Subject / Course (Optional)
              </label>
              <input
                id="tutor-course"
                type="text"
                value={course}
                onChange={(e) => setCourse(e.target.value)}
                placeholder="e.g., CS 201 · Algorithms"
                className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2 text-sm text-[#252B2A] placeholder:text-[#8E9B97] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#6E817B] dark:focus:border-[#42C99A]"
              />
            </div>

            <div>
              <label
                htmlFor="tutor-prompt"
                className="mb-1.5 block text-xs font-medium text-[#252B2A] dark:text-[#F1F4F2]"
              >
                {mode === "summary"
                  ? "Paste lecture notes or topic content"
                  : "Ask your study question"}
              </label>
              <textarea
                id="tutor-prompt"
                rows={mode === "summary" ? 6 : 4}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={
                  mode === "summary"
                    ? "Paste lecture transcripts, textbook paragraphs, or raw class notes..."
                    : "Ask any concept, formula, or problem-solving question..."
                }
                required
                className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2 text-sm text-[#252B2A] placeholder:text-[#8E9B97] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#6E817B] dark:focus:border-[#42C99A]"
              />
            </div>

            {mode === "doubt" && (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-[#5D6B67] dark:text-[#9DB0AA]">
                  Try an example:
                </p>
                <div className="flex flex-col gap-1.5">
                  {SAMPLE_DOUBTS.map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => setPrompt(sample)}
                      className="rounded-lg border border-[#DCEBE2] bg-[#F7F8F5] px-2.5 py-1.5 text-left text-xs text-[#252B2A] transition-colors hover:border-[#16866A] hover:bg-[#DCEBE2]/45 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:hover:border-[#42C99A] dark:hover:bg-[#344B40]/50"
                    >
                      {sample}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading || !prompt.trim()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#16866A] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#126F57] disabled:opacity-60 dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589] whitespace-nowrap"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {mode === "summary" ? "Summarizing..." : "Solving Doubt..."}
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  {mode === "summary"
                    ? "Summarize Lecture Notes"
                    : "Explain Concept"}
                </>
              )}
            </button>
          </form>
        </div>

        {/* Saved Recent Tutor History */}
        <div className="frosted-panel rounded-2xl p-6">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-[#16866A] dark:text-[#42C99A]" />
              <h3 className="text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                Recent Sessions
              </h3>
            </div>
            <span className="font-mono text-xs text-[#5D6B67] tabular-nums dark:text-[#9DB0AA]">
              {threads.length}
            </span>
          </div>

          {historyLoading ? (
            <div className="space-y-2">
              <div className="h-12 animate-pulse rounded-lg bg-[#DCEBE2]/60 dark:bg-[#344B40]/40" />
              <div className="h-12 animate-pulse rounded-lg bg-[#DCEBE2]/60 dark:bg-[#344B40]/40" />
            </div>
          ) : threads.length === 0 ? (
            <p className="py-4 text-center text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
              Your solved doubts and lecture summaries will appear here.
            </p>
          ) : (
            <div className="max-h-64 divide-y divide-[#DCEBE2] overflow-y-auto dark:divide-[#344B40]">
              {threads.map((item) => (
                <div
                  key={item.id}
                  className="flex items-start justify-between gap-2 py-2.5"
                >
                  <button
                    type="button"
                    onClick={() => handleRestoreThread(item)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="truncate text-xs font-semibold text-[#252B2A] hover:text-[#16866A] dark:text-[#F1F4F2] dark:hover:text-[#42C99A]">
                      {item.prompt}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#5D6B67] tabular-nums dark:text-[#9DB0AA]">
                      {item.mode === "summary" ? "Summary" : "Doubt"} ·{" "}
                      {item.course}
                      {item.createdAt
                        ? ` · ${formatDateTime(item.createdAt)}`
                        : ""}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteThread(item.id)}
                    aria-label="Delete session"
                    className="rounded p-1 text-[#5D6B67] hover:bg-rose-50 hover:text-rose-600 dark:text-[#9DB0AA] dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Right: Structured Doubt Answer or Lecture Summary */}
      <section className="frosted-panel rounded-2xl p-6 lg:col-span-7">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#DCEBE2] pb-4 dark:border-[#344B40]">
          <div>
            <h2 className="text-lg font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
              {mode === "summary"
                ? "Lecture Summary Sheet"
                : "Step-by-Step Explanation"}
            </h2>
            <p className="mt-0.5 text-sm text-[#5D6B67] dark:text-[#9DB0AA]">
              {mode === "summary"
                ? "Distilled key takeaways, formulas, and a quick revision recap."
                : "Clear conceptual breakdown with an example and study tip."}
            </p>
          </div>

          {mode === "summary" && summaryResult && (
            <button
              type="button"
              onClick={handleSaveSummaryAsNote}
              disabled={savingToNotes}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCEBE2] bg-white px-3 py-1.5 text-xs font-semibold text-[#252B2A] transition-colors hover:border-[#16866A] hover:bg-[#DCEBE2]/45 hover:text-[#16866A] disabled:opacity-60 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:hover:border-[#42C99A] dark:hover:text-[#42C99A] whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              {savingToNotes ? "Saving..." : "Save to Notes & Cards"}
            </button>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {savedNotice && (
          <div className="mb-4 flex items-center gap-2 rounded-lg border border-[#16866A]/30 bg-[#DCEBE2] px-3.5 py-2.5 text-xs font-medium text-[#16866A] dark:border-[#42C99A]/35 dark:bg-[#344B40] dark:text-[#42C99A]">
            <Check className="h-4 w-4 shrink-0" />
            <span>{savedNotice}</span>
          </div>
        )}

        {loading ? (
          <div className="flex min-h-[360px] flex-col items-center justify-center rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] p-8 text-center dark:border-[#344B40] dark:bg-[#171C1B]/60">
            <Loader2 className="mb-3 h-7 w-7 animate-spin text-[#16866A] dark:text-[#42C99A]" />
            <p className="text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
              {mode === "summary"
                ? "Distilling key concepts from your notes..."
                : "Breaking down your question step-by-step..."}
            </p>
          </div>
        ) : mode === "doubt" && doubtResult ? (
          <div className="divide-y divide-[#DCEBE2] text-sm dark:divide-[#344B40]">
            <div className="pb-4">
              <p className="text-xs font-semibold text-[#16866A] dark:text-[#42C99A]">
                Direct Answer
              </p>
              <p className="mt-1.5 leading-relaxed text-[#252B2A] dark:text-[#F1F4F2]">
                {doubtResult.directAnswer}
              </p>
            </div>

            <div className="py-4">
              <p className="mb-2.5 text-xs font-semibold text-[#16866A] dark:text-[#42C99A]">
                Step-by-Step Breakdown
              </p>
              <ol className="space-y-2.5">
                {doubtResult.stepByStep.map((step, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 text-[#252B2A] dark:text-[#F1F4F2]"
                  >
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-[#DCEBE2] font-mono text-xs font-semibold text-[#16866A] tabular-nums dark:bg-[#344B40] dark:text-[#42C99A]">
                      {idx + 1}
                    </span>
                    <span className="leading-relaxed">{step}</span>
                  </li>
                ))}
              </ol>
            </div>

            <div className="py-4">
              <p className="text-xs font-semibold text-[#16866A] dark:text-[#42C99A]">
                Example / Analogy
              </p>
              <p className="mt-1.5 leading-relaxed text-[#5D6B67] dark:text-[#9DB0AA]">
                {doubtResult.exampleOrAnalogy}
              </p>
            </div>

            <div className="pt-4">
              <div className="flex items-start gap-2.5 rounded-xl border border-[#D5B46A]/35 bg-[#D5B46A]/10 p-3.5 dark:border-[#D5B46A]/30 dark:bg-[#D5B46A]/10">
                <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[#B08A38] dark:text-[#D5B46A]" />
                <div>
                  <p className="text-xs font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                    Study & Exam Tip
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#5D6B67] dark:text-[#9DB0AA]">
                    {doubtResult.followUpTip}
                  </p>
                </div>
              </div>
            </div>
          </div>
        ) : mode === "summary" && summaryResult ? (
          <div className="divide-y divide-[#DCEBE2] text-sm dark:divide-[#344B40]">
            <div className="pb-4">
              <h3 className="text-base font-bold text-[#252B2A] dark:text-[#F1F4F2]">
                {summaryResult.title}
              </h3>
              <p className="mt-1.5 leading-relaxed text-[#5D6B67] dark:text-[#9DB0AA]">
                {summaryResult.quickRecap}
              </p>
            </div>

            <div className="py-4">
              <p className="mb-2.5 text-xs font-semibold text-[#16866A] dark:text-[#42C99A]">
                Key Takeaways
              </p>
              <ul className="space-y-2">
                {summaryResult.keyTakeaways.map((point, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 text-[#252B2A] dark:text-[#F1F4F2]"
                  >
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#16866A] dark:text-[#42C99A]" />
                    <span className="leading-relaxed">{point}</span>
                  </li>
                ))}
              </ul>
            </div>

            {summaryResult.formulasOrTerms.length > 0 && (
              <div className="pt-4">
                <p className="mb-2.5 text-xs font-semibold text-[#16866A] dark:text-[#42C99A]">
                  Key Terms & Formulas
                </p>
                <div className="space-y-2">
                  {summaryResult.formulasOrTerms.map((item, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 dark:border-[#344B40] dark:bg-[#171C1B]"
                    >
                      <span className="font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                        {item.term}:
                      </span>{" "}
                      <span className="text-[#5D6B67] dark:text-[#9DB0AA]">
                        {item.detail}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="flex min-h-[360px] flex-col items-center justify-center rounded-xl border border-dashed border-[#DCEBE2] bg-[#F7F8F5] px-6 py-12 text-center dark:border-[#344B40] dark:bg-[#171C1B]/50">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#DCEBE2] text-[#16866A] dark:bg-[#344B40] dark:text-[#42C99A]">
              <BookOpen className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
              {mode === "summary"
                ? "Ready to summarize your lecture"
                : "Ask any study question"}
            </h3>
            <p className="mt-1 max-w-sm text-sm text-[#5D6B67] dark:text-[#9DB0AA]">
              {mode === "summary"
                ? "Paste your class notes or pick a saved note on the left to extract key takeaways and formulas."
                : "Type a question or click an example prompt on the left for a clear step-by-step explanation."}
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
