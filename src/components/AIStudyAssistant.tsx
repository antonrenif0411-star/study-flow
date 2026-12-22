import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import {
  AlertCircle,
  BookOpen,
  CalendarDays,
  FileText,
  History,
  Lightbulb,
  Loader2,
  MessageSquareText,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  createAssistantThread,
  deleteAssistantThread,
  fetchAssistantThreads,
  fetchStudyResources,
} from "../studyFlowCloud";
import type {
  AssistantMode,
  AssistantThread,
  StudyNote,
  StudyResource,
} from "../types";

interface AIStudyAssistantProps {
  cloudUid: string | null;
  notes: StudyNote[];
  prefillResource?: StudyResource | null;
  onClearPrefill?: () => void;
}

const MODES: Array<{
  id: AssistantMode;
  label: string;
  desc: string;
  icon: typeof MessageSquareText;
  placeholder: string;
}> = [
  {
    id: "question",
    label: "Ask Question",
    desc: "Clear step-by-step academic answers",
    icon: MessageSquareText,
    placeholder: "Ask any academic question, problem, or derivation...",
  },
  {
    id: "explain",
    label: "Simple Explain",
    desc: "First-principles breakdowns with analogies",
    icon: Lightbulb,
    placeholder: "Enter a difficult topic to explain simply...",
  },
  {
    id: "plan",
    label: "Study Plan",
    desc: "Balanced day-by-day preparation roadmap",
    icon: CalendarDays,
    placeholder: "e.g. I have a Calculus exam in 10 days covering Integrals & Series...",
  },
  {
    id: "summarize",
    label: "Summarize Material",
    desc: "Upload a PDF/TXT or paste notes to distill",
    icon: FileText,
    placeholder: "Paste study material here, pick a saved resource, or upload a PDF...",
  },
];

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error("Could not read file."));
    reader.readAsDataURL(file);
  });
}

export default function AIStudyAssistant({
  cloudUid,
  notes,
  prefillResource,
  onClearPrefill,
}: AIStudyAssistantProps) {
  const [mode, setMode] = useState<AssistantMode>("question");
  const [subject, setSubject] = useState("");
  const [prompt, setPrompt] = useState("");
  const [answer, setAnswer] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [uploadedFile, setUploadedFile] = useState<{
    name: string;
    mimeType: string;
    base64: string;
    sizeLabel: string;
  } | null>(null);

  const [resources, setResources] = useState<StudyResource[]>([]);
  const [history, setHistory] = useState<AssistantThread[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);

  useEffect(() => {
    if (prefillResource) {
      setMode("summarize");
      setSubject(prefillResource.subject);
      setPrompt(
        prefillResource.textContent
          ? `Summarize "${prefillResource.title}":\n\n${prefillResource.textContent}`
          : `Create a structured study guide and key takeaways for "${prefillResource.title}" (${prefillResource.subject}).`
      );
      onClearPrefill?.();
    }
  }, [prefillResource, onClearPrefill]);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!cloudUid) {
        setHistoryLoading(false);
        return;
      }
      setHistoryLoading(true);
      try {
        const [threads, resList] = await Promise.all([
          fetchAssistantThreads(cloudUid),
          fetchStudyResources(cloudUid),
        ]);
        if (active) {
          setHistory(threads);
          setResources(resList);
        }
      } catch (err) {
        console.error(err);
      } finally {
        if (active) setHistoryLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [cloudUid]);

  async function handleFileSelect(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setError("Please upload a file smaller than 4 MB.");
      return;
    }
    const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    const isMd = file.name.toLowerCase().endsWith(".md");
    const isTxt = file.type === "text/plain" || file.name.toLowerCase().endsWith(".txt");
    if (!isPdf && !isMd && !isTxt) {
      setError("Supported formats: PDF, TXT, and Markdown (.md).");
      return;
    }
    try {
      const base64 = await fileToBase64(file);
      setUploadedFile({
        name: file.name,
        mimeType: isPdf ? "application/pdf" : isMd ? "text/markdown" : "text/plain",
        base64,
        sizeLabel: `${Math.max(1, Math.round(file.size / 1024))} KB`,
      });
      setMode("summarize");
      setError("");
    } catch {
      setError("Could not read selected file.");
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!prompt.trim() && !uploadedFile) {
      setError("Enter a prompt or upload a study material first.");
      return;
    }
    setLoading(true);
    setError("");
    setAnswer("");

    try {
      const response = await fetch("/api/ai-assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          subject: subject.trim() || "General",
          prompt: prompt.trim(),
          fileBase64: uploadedFile?.base64,
          fileMimeType: uploadedFile?.mimeType,
          fileName: uploadedFile?.name,
        }),
      });
      const data = (await response.json()) as { answer?: string; error?: string };
      if (!response.ok || !data.answer) {
        throw new Error(data.error || "Could not get a response from AI Study Assistant.");
      }
      setAnswer(data.answer);

      if (cloudUid) {
        try {
          const saved = await createAssistantThread(cloudUid, {
            mode,
            subject: subject.trim() || "General",
            prompt:
              prompt.trim() ||
              `Summarized uploaded file: ${uploadedFile?.name || "Material"}`,
            answer: data.answer,
          });
          setHistory((prev) => [saved, ...prev]);
        } catch (saveErr) {
          console.error("Failed to save assistant thread:", saveErr);
        }
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not reach AI Study Assistant."
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleDeleteHistory(id: string) {
    if (!cloudUid) return;
    try {
      await deleteAssistantThread(cloudUid, id);
      setHistory((prev) => prev.filter((t) => t.id !== id));
    } catch (err) {
      console.error(err);
    }
  }

  const activeMeta = MODES.find((m) => m.id === mode) || MODES[0];

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="space-y-6 lg:col-span-8">
        {/* Mode Selector */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {MODES.map((m) => {
            const Icon = m.icon;
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className={`rounded-2xl border p-3.5 text-left transition-all ${
                  active
                    ? "border-[#16866A] bg-[#DCEBE2]/70 shadow-sm dark:border-[#42C99A] dark:bg-[#344B40]/70"
                    : "border-[#DCEBE2] bg-white hover:border-[#16866A]/45 dark:border-[#344B40] dark:bg-[#222A28] dark:hover:border-[#42C99A]/45"
                }`}
              >
                <Icon
                  className={`h-5 w-5 ${
                    active ? "text-[#16866A] dark:text-[#42C99A]" : "text-[#5D6B67] dark:text-[#9DB0AA]"
                  }`}
                />
                <p className="mt-2 text-xs font-bold text-[#252B2A] dark:text-[#F1F4F2]">
                  {m.label}
                </p>
                <p className="mt-0.5 line-clamp-2 text-[11px] text-[#5D6B67] dark:text-[#9DB0AA]">
                  {m.desc}
                </p>
              </button>
            );
          })}
        </div>

        {/* Prompt Form */}
        <div className="frosted-panel rounded-3xl p-6">
          {error && (
            <div role="alert" className="mb-4 flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                  Subject
                </label>
                <input
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. Organic Chemistry, Algorithms"
                  className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2 text-sm text-[#252B2A] placeholder:text-[#8E9B97] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#6E817B] dark:focus:border-[#42C99A]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                  Load from Notes / Resources
                </label>
                <select
                  defaultValue=""
                  onChange={(e) => {
                    const val = e.target.value;
                    if (!val) return;
                    if (val.startsWith("note:")) {
                      const n = notes.find((x) => x.id === val.slice(5));
                      if (n) {
                        setMode("summarize");
                        setSubject(n.course);
                        setPrompt(`Summarize note "${n.title}":\n\n${n.content}`);
                      }
                    } else if (val.startsWith("res:")) {
                      const r = resources.find((x) => x.id === val.slice(4));
                      if (r) {
                        setMode("summarize");
                        setSubject(r.subject);
                        setPrompt(
                          r.textContent
                            ? `Summarize "${r.title}":\n\n${r.textContent}`
                            : `Summarize key concepts for "${r.title}" (${r.subject}).`
                        );
                      }
                    }
                    e.target.value = "";
                  }}
                  className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                >
                  <option value="">Optional: choose saved material...</option>
                  {notes.map((n) => (
                    <option key={`note-${n.id}`} value={`note:${n.id}`}>
                      Note: {n.title}
                    </option>
                  ))}
                  {resources.map((r) => (
                    <option key={`res-${r.id}`} value={`res:${r.id}`}>
                      Resource: {r.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <textarea
                rows={5}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={activeMeta.placeholder}
                className="w-full rounded-2xl border border-[#DCEBE2] bg-[#F7F8F5] p-4 text-sm text-[#252B2A] placeholder:text-[#8E9B97] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#6E817B] dark:focus:border-[#42C99A]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DCEBE2] bg-white px-3.5 py-2 text-xs font-semibold text-[#252B2A] hover:bg-[#DCEBE2]/45 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:hover:bg-[#344B40]/60">
                  <Upload className="h-3.5 w-3.5 text-[#16866A] dark:text-[#42C99A]" />
                  Upload PDF / TXT / MD
                  <input
                    type="file"
                    accept=".pdf,.txt,.md"
                    onChange={handleFileSelect}
                    className="hidden"
                  />
                </label>
                {uploadedFile && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#16866A] dark:text-[#42C99A]">
                    {uploadedFile.name} ({uploadedFile.sizeLabel})
                    <button
                      type="button"
                      onClick={() => setUploadedFile(null)}
                      aria-label="Remove uploaded file"
                      className="rounded p-0.5 hover:bg-[#DCEBE2] dark:hover:bg-[#344B40]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </span>
                )}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-xl bg-[#16866A] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#126F57] disabled:opacity-60 dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589] whitespace-nowrap"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Thinking...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Generate Response
                  </>
                )}
              </button>
            </div>
          </form>

          {answer && (
            <div className="mt-6 rounded-2xl border border-[#DCEBE2] bg-[#F7F8F5] p-5 dark:border-[#344B40] dark:bg-[#171C1B]">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-semibold text-[#16866A] dark:text-[#42C99A]">
                  Study Assistant Response · {activeMeta.label}
                </p>
                <button
                  type="button"
                  onClick={() => navigator.clipboard?.writeText(answer)}
                  className="text-xs font-medium text-[#5D6B67] hover:text-[#16866A] dark:text-[#9DB0AA] dark:hover:text-[#42C99A]"
                >
                  Copy
                </button>
              </div>
              <div className="whitespace-pre-wrap text-sm leading-relaxed text-[#252B2A] dark:text-[#F1F4F2]">
                {answer}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* History Panel */}
      <aside className="frosted-panel rounded-3xl p-6 lg:col-span-4">
        <div className="mb-4 flex items-center gap-2">
          <History className="h-4 w-4 text-[#16866A] dark:text-[#42C99A]" />
          <h3 className="text-base font-bold text-[#252B2A] dark:text-[#F1F4F2]">
            Saved Sessions
          </h3>
        </div>

        {historyLoading ? (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-16 animate-pulse rounded-2xl bg-[#DCEBE2]/60 dark:bg-[#344B40]/40" />
            ))}
          </div>
        ) : history.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#DCEBE2] bg-[#F7F8F5] p-6 text-center dark:border-[#344B40] dark:bg-[#171C1B]/50">
            <BookOpen className="mx-auto h-6 w-6 text-[#16866A] dark:text-[#42C99A]" />
            <p className="mt-2 text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
              Your AI Study Assistant history will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
            {history.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl border border-[#DCEBE2] bg-[#F7F8F5] p-3.5 transition-colors hover:border-[#16866A]/45 dark:border-[#344B40] dark:bg-[#171C1B] dark:hover:border-[#42C99A]/45"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMode(item.mode);
                      setSubject(item.subject);
                      setPrompt(item.prompt);
                      setAnswer(item.answer);
                    }}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="text-[11px] font-semibold text-[#16866A] dark:text-[#42C99A]">
                      {item.mode.charAt(0).toUpperCase() + item.mode.slice(1)} · {item.subject}
                    </p>
                    <p className="mt-1 line-clamp-2 text-xs font-medium text-[#252B2A] dark:text-[#F1F4F2]">
                      {item.prompt}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteHistory(item.id)}
                    aria-label="Delete session"
                    className="rounded p-1 text-[#5D6B67] hover:text-rose-600 dark:text-[#9DB0AA] dark:hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </aside>
    </div>
  );
}
