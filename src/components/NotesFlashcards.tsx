import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  AlertCircle,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  RotateCw,
  Shuffle,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  deleteCloudNote,
  fetchCloudNotes,
  saveCloudNote,
} from "../cloudSync";
import type { Flashcard, QuizQuestion, StudyNote } from "../types";

type DeckMode = "flashcards" | "quiz";

interface NotesFlashcardsProps {
  cloudUid: string | null;
  onNotesChange?: (notes: StudyNote[]) => void;
}

export default function NotesFlashcards({
  cloudUid,
  onNotesChange,
}: NotesFlashcardsProps) {
  const [notes, setNotes] = useState<StudyNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Selected note or editor state
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [course, setCourse] = useState("");
  const [content, setContent] = useState("");
  const [saving, setSaving] = useState(false);

  // Mode toggle: Flashcards vs Practice Quiz
  const [mode, setMode] = useState<DeckMode>("flashcards");

  // Flashcards state
  const [cards, setCards] = useState<Flashcard[]>([]);
  const [cardIndex, setCardIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [masteredIndices, setMasteredIndices] = useState<number[]>([]);
  const [generatingCards, setGeneratingCards] = useState(false);

  // Practice Quiz state
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
  const [selectedAnswers, setSelectedAnswers] = useState<
    Record<number, number>
  >({});
  const [generatingQuiz, setGeneratingQuiz] = useState(false);

  const onNotesChangeRef = useRef(onNotesChange);
  onNotesChangeRef.current = onNotesChange;

  useEffect(() => {
    let active = true;
    async function loadNotes() {
      setLoading(true);
      setError("");
      try {
        const data = cloudUid
          ? await fetchCloudNotes(cloudUid)
          : await fetch("/api/notes").then(async (res) => {
              if (!res.ok) throw new Error("Failed to load study notes.");
              return (await res.json()) as StudyNote[];
            });
        if (!active) return;
        setNotes(data);
        onNotesChangeRef.current?.(data);
        setSelectedNoteId((prev) =>
          prev && data.some((n) => n.id === prev) ? prev : data[0]?.id ?? null
        );
      } catch (err: unknown) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Failed to load study notes."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadNotes();
    return () => {
      active = false;
    };
  }, [cloudUid]);

  const selectedNote = notes.find((n) => n.id === selectedNoteId) || null;

  function startNewNote() {
    setEditingId("new");
    setTitle("");
    setCourse("");
    setContent("");
    setError("");
  }

  function startEditNote(note: StudyNote) {
    setEditingId(note.id);
    setTitle(note.title);
    setCourse(note.course);
    setContent(note.content);
    setError("");
  }

  function cancelEdit() {
    setEditingId(null);
    setTitle("");
    setCourse("");
    setContent("");
  }

  async function handleSaveNote(event: FormEvent) {
    event.preventDefault();
    if (!title.trim() || !content.trim()) return;

    setSaving(true);
    setError("");
    try {
      const isNew = editingId === "new";
      let savedNote: StudyNote;

      if (cloudUid) {
        savedNote = await saveCloudNote(cloudUid, {
          id: isNew ? undefined : editingId ?? undefined,
          title: title.trim(),
          course: course.trim() || "General",
          content: content.trim(),
        });
      } else {
        const url = isNew ? "/api/notes" : `/api/notes/${editingId}`;
        const method = isNew ? "POST" : "PUT";

        const res = await fetch(url, {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: title.trim(),
            course: course.trim() || "General",
            content: content.trim(),
          }),
        });

        const raw = await res.text();
        const data = JSON.parse(raw) as StudyNote & { error?: string };
        if (!res.ok) throw new Error(data.error || "Could not save note.");
        savedNote = data;
      }

      setNotes((prev) => {
        const next = isNew
          ? [savedNote, ...prev]
          : prev.map((n) => (n.id === savedNote.id ? savedNote : n));
        onNotesChange?.(next);
        return next;
      });
      setSelectedNoteId(savedNote.id);
      cancelEdit();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not save note.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteNote(id: string) {
    setError("");
    try {
      if (cloudUid) {
        await deleteCloudNote(cloudUid, id);
      } else {
        const res = await fetch(`/api/notes/${id}`, { method: "DELETE" });
        if (!res.ok) throw new Error("Failed to delete note.");
      }
      setNotes((prev) => {
        const remaining = prev.filter((n) => n.id !== id);
        onNotesChange?.(remaining);
        if (selectedNoteId === id) {
          setSelectedNoteId(remaining[0]?.id ?? null);
        }
        return remaining;
      });
      if (editingId === id) {
        cancelEdit();
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to delete note.");
    }
  }

  async function handleGenerateFlashcards(note: StudyNote) {
    setMode("flashcards");
    setGeneratingCards(true);
    setError("");
    setCards([]);
    setCardIndex(0);
    setIsFlipped(false);
    setShowHint(false);
    setMasteredIndices([]);

    try {
      const res = await fetch("/api/flashcards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: note.title,
          course: note.course,
          content: note.content,
        }),
      });

      const raw = await res.text();
      let data: { cards?: Flashcard[]; error?: string };
      try {
        data = JSON.parse(raw);
      } catch {
        throw new Error(
          "Flashcard generator took too long to respond. Please try again."
        );
      }
      if (!res.ok) {
        throw new Error(data.error || "Could not generate flashcards.");
      }

      const generated = Array.isArray(data.cards) ? data.cards : [];
      if (generated.length === 0) {
        throw new Error("No flashcards were returned. Try adding more detail.");
      }
      setCards(generated);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Could not generate flashcards."
      );
    } finally {
      setGeneratingCards(false);
    }
  }

  async function handleGenerateQuiz(note: StudyNote) {
    setMode("quiz");
    setGeneratingQuiz(true);
    setError("");
    setQuizQuestions([]);
    setSelectedAnswers({});

    try {
      const res = await fetch("/api/quiz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: note.title,
          course: note.course,
          content: note.content,
        }),
      });

      const raw = await res.text();
      let data: { questions?: QuizQuestion[]; error?: string };
      try {
        data = JSON.parse(raw);
      } catch {
        throw new Error(
          "Quiz generator took too long to respond. Please try again."
        );
      }
      if (!res.ok) {
        throw new Error(data.error || "Could not generate practice quiz.");
      }

      const generated = Array.isArray(data.questions) ? data.questions : [];
      if (generated.length === 0) {
        throw new Error("No quiz questions returned. Try adding more notes.");
      }
      setQuizQuestions(generated);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Could not generate practice quiz."
      );
    } finally {
      setGeneratingQuiz(false);
    }
  }

  function shuffleDeck() {
    if (cards.length < 2) return;
    const shuffled = [...cards].sort(() => Math.random() - 0.5);
    setCards(shuffled);
    setCardIndex(0);
    setIsFlipped(false);
    setShowHint(false);
    setMasteredIndices([]);
  }

  function toggleMastered(idx: number) {
    setMasteredIndices((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  }

  const currentCard = cards[cardIndex] || null;
  const answeredCount = Object.keys(selectedAnswers).length;
  const correctCount = quizQuestions.reduce((acc, q, idx) => {
    return acc + (selectedAnswers[idx] === q.correctIndex ? 1 : 0);
  }, 0);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Saved Study Notes List & Editor */}
      <section className="space-y-6 lg:col-span-5">
        <div className="frosted-panel rounded-2xl p-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                Study Notes
              </h2>
              <p className="mt-0.5 text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
                Save notes and turn them into flashcards or practice quizzes.
              </p>
            </div>
            <button
              type="button"
              onClick={startNewNote}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#16866A] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#126F57] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589] whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              New Note
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {editingId !== null ? (
            <form onSubmit={handleSaveNote} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#252B2A] dark:text-[#F1F4F2]">
                  Topic / Title
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Operating Systems Deadlocks"
                  required
                  className="w-full rounded-lg border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2 text-sm text-[#252B2A] placeholder:text-[#8E9B97] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#6E817B] dark:focus:border-[#42C99A]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#252B2A] dark:text-[#F1F4F2]">
                  Course / Subject
                </label>
                <input
                  type="text"
                  value={course}
                  onChange={(e) => setCourse(e.target.value)}
                  placeholder="e.g., CS 305"
                  className="w-full rounded-lg border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2 text-sm text-[#252B2A] placeholder:text-[#8E9B97] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#6E817B] dark:focus:border-[#42C99A]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#252B2A] dark:text-[#F1F4F2]">
                  Summary / Key Points
                </label>
                <textarea
                  rows={5}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Paste lecture summary, formulas, or definitions..."
                  required
                  className="w-full rounded-lg border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2 text-sm text-[#252B2A] placeholder:text-[#8E9B97] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#6E817B] dark:focus:border-[#42C99A]"
                />
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={cancelEdit}
                  className="rounded-lg border border-[#DCEBE2] bg-white px-3.5 py-2 text-xs font-medium text-[#252B2A] hover:bg-[#F7F8F5] dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:hover:bg-[#344B40]/50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#16866A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#126F57] disabled:opacity-60 dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589]"
                >
                  {saving ? "Saving..." : "Save Note"}
                </button>
              </div>
            </form>
          ) : loading ? (
            <div className="space-y-3">
              {[0, 1].map((i) => (
                <div
                  key={i}
                  className="h-20 animate-pulse rounded-lg bg-[#DCEBE2]/60 dark:bg-[#344B40]/40"
                />
              ))}
            </div>
          ) : notes.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#DCEBE2] bg-[#F7F8F5] p-8 text-center dark:border-[#344B40] dark:bg-[#171C1B]/60">
              <BookOpen className="mx-auto mb-2 h-7 w-7 text-[#16866A] dark:text-[#42C99A]" />
              <p className="text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                No study notes yet
              </p>
              <p className="mt-1 text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
                Add your first summary note to build flashcards or a quiz from
                it.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#DCEBE2] border-t border-[#DCEBE2] dark:divide-[#344B40] dark:border-[#344B40]">
              {notes.map((note) => {
                const isSelected = note.id === selectedNoteId;
                return (
                  <div
                    key={note.id}
                    className={`py-3.5 transition-colors ${
                      isSelected
                        ? "rounded-xl bg-[#DCEBE2]/45 px-2.5 -mx-2.5 dark:bg-[#344B40]/45"
                        : ""
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedNoteId(note.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <h3 className="truncate text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                          {note.title}
                        </h3>
                        <p className="mt-0.5 text-xs font-medium text-[#16866A] dark:text-[#42C99A]">
                          {note.course}
                        </p>
                        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#5D6B67] dark:text-[#9DB0AA]">
                          {note.content}
                        </p>
                      </button>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startEditNote(note)}
                          aria-label={`Edit ${note.title}`}
                          className="rounded-lg p-1.5 text-[#5D6B67] hover:bg-white hover:text-[#252B2A] dark:text-[#9DB0AA] dark:hover:bg-[#171C1B] dark:hover:text-[#F1F4F2]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteNote(note.id)}
                          aria-label={`Delete ${note.title}`}
                          className="rounded-lg p-1.5 text-[#5D6B67] hover:bg-white hover:text-rose-600 dark:text-[#9DB0AA] dark:hover:bg-[#171C1B] dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {isSelected && (
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleGenerateFlashcards(note)}
                          disabled={generatingCards || generatingQuiz}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#16866A] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#126F57] disabled:opacity-60 dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589] whitespace-nowrap"
                        >
                          {generatingCards ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              Generating...
                            </>
                          ) : (
                            <>
                              <Sparkles className="h-3.5 w-3.5" />
                              Flashcards
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleGenerateQuiz(note)}
                          disabled={generatingCards || generatingQuiz}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCEBE2] bg-white px-3 py-1.5 text-xs font-semibold text-[#252B2A] transition-colors hover:border-[#16866A] hover:bg-[#DCEBE2]/45 hover:text-[#16866A] disabled:opacity-60 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:hover:border-[#42C99A] dark:hover:bg-[#344B40]/60 dark:hover:text-[#42C99A] whitespace-nowrap"
                        >
                          {generatingQuiz ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              Building Quiz...
                            </>
                          ) : (
                            <>
                              <HelpCircle className="h-3.5 w-3.5" />
                              Practice Quiz
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Right: Flashcard Deck OR Practice Quiz */}
      <section className="frosted-panel rounded-2xl p-6 lg:col-span-7">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#DCEBE2] pb-4 dark:border-[#344B40]">
          <div>
            <h2 className="text-lg font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
              {mode === "flashcards"
                ? "Flashcard Study Deck"
                : "MCQ Practice Quiz"}
            </h2>
            <p className="mt-0.5 text-sm text-[#5D6B67] dark:text-[#9DB0AA]">
              {selectedNote
                ? `Active note: ${selectedNote.title}`
                : "Select a study note and generate flashcards or a practice quiz."}
            </p>
          </div>

          <div className="inline-flex items-center gap-1 rounded-xl bg-[#F7F8F5] p-1 border border-[#DCEBE2] dark:border-[#344B40] dark:bg-[#171C1B]">
            <button
              type="button"
              onClick={() => setMode("flashcards")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                mode === "flashcards"
                  ? "bg-white text-[#16866A] shadow-xs dark:bg-[#222A28] dark:text-[#42C99A]"
                  : "text-[#5D6B67] hover:text-[#252B2A] dark:text-[#9DB0AA] dark:hover:text-[#F1F4F2]"
              }`}
            >
              Flashcards
            </button>
            <button
              type="button"
              onClick={() => setMode("quiz")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                mode === "quiz"
                  ? "bg-white text-[#16866A] shadow-xs dark:bg-[#222A28] dark:text-[#42C99A]"
                  : "text-[#5D6B67] hover:text-[#252B2A] dark:text-[#9DB0AA] dark:hover:text-[#F1F4F2]"
              }`}
            >
              Practice Quiz
            </button>
          </div>
        </div>

        {mode === "flashcards" ? (
          generatingCards ? (
            <div className="flex min-h-[320px] flex-col items-center justify-center rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] p-8 text-center dark:border-[#344B40] dark:bg-[#171C1B]/60">
              <Loader2 className="mb-3 h-7 w-7 animate-spin text-[#16866A] dark:text-[#42C99A]" />
              <p className="text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                Creating active-recall flashcards...
              </p>
            </div>
          ) : !currentCard ? (
            <div className="flex min-h-[320px] flex-col items-center justify-center rounded-xl border border-dashed border-[#DCEBE2] bg-[#F7F8F5] px-6 py-10 text-center dark:border-[#344B40] dark:bg-[#171C1B]/50">
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#DCEBE2] text-[#16866A] dark:bg-[#344B40] dark:text-[#42C99A]">
                <BookOpen className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                No flashcards active
              </h3>
              <p className="mt-1 max-w-sm text-sm text-[#5D6B67] dark:text-[#9DB0AA]">
                Pick a study note on the left and click{" "}
                <strong className="font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                  Flashcards
                </strong>{" "}
                to start active recall practice.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex items-center justify-between text-xs text-[#5D6B67] tabular-nums dark:text-[#9DB0AA]">
                <span>
                  {masteredIndices.length}/{cards.length} mastered
                </span>
                <button
                  type="button"
                  onClick={shuffleDeck}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#DCEBE2] px-2.5 py-1 text-xs font-medium text-[#252B2A] hover:bg-[#F7F8F5] dark:border-[#344B40] dark:text-[#F1F4F2] dark:hover:bg-[#344B40]/40"
                >
                  <Shuffle className="h-3 w-3" />
                  Shuffle
                </button>
              </div>

              {/* Interactive Flip Card */}
              <div
                onClick={() => setIsFlipped((prev) => !prev)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setIsFlipped((prev) => !prev);
                  }
                }}
                className={`flex min-h-[240px] cursor-pointer flex-col justify-between rounded-xl border p-6 transition-colors ${
                  isFlipped
                    ? "border-[#16866A]/40 bg-[#DCEBE2]/55 dark:border-[#42C99A]/40 dark:bg-[#344B40]/60"
                    : "border-[#DCEBE2] bg-[#F7F8F5] hover:border-[#16866A]/40 dark:border-[#344B40] dark:bg-[#171C1B]"
                }`}
              >
                <div className="flex items-center justify-between text-xs text-[#5D6B67] tabular-nums dark:text-[#9DB0AA]">
                  <span className="font-semibold text-[#16866A] dark:text-[#42C99A]">
                    {isFlipped ? "Answer" : "Question / Concept"}
                  </span>
                  <span>
                    Card {cardIndex + 1} of {cards.length}
                  </span>
                </div>

                <div className="my-6 text-center">
                  <p className="text-base font-semibold leading-relaxed text-[#252B2A] sm:text-lg dark:text-[#F1F4F2]">
                    {isFlipped ? currentCard.back : currentCard.front}
                  </p>

                  {!isFlipped && showHint && (
                    <p className="mt-3 text-xs text-[#B08A38] dark:text-[#D5B46A]">
                      Hint: {currentCard.hint}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
                  <span>Click card to flip</span>
                  <RotateCw className="h-3.5 w-3.5" />
                </div>
              </div>

              {/* Deck Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCardIndex((prev) => Math.max(0, prev - 1));
                      setIsFlipped(false);
                      setShowHint(false);
                    }}
                    disabled={cardIndex === 0}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#DCEBE2] bg-white px-3 py-2 text-xs font-medium text-[#252B2A] hover:bg-[#F7F8F5] disabled:opacity-40 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:hover:bg-[#344B40]/50"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Prev
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setCardIndex((prev) =>
                        Math.min(cards.length - 1, prev + 1)
                      );
                      setIsFlipped(false);
                      setShowHint(false);
                    }}
                    disabled={cardIndex === cards.length - 1}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#DCEBE2] bg-white px-3 py-2 text-xs font-medium text-[#252B2A] hover:bg-[#F7F8F5] disabled:opacity-40 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:hover:bg-[#344B40]/50"
                  >
                    Next
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  {!isFlipped && (
                    <button
                      type="button"
                      onClick={() => setShowHint((prev) => !prev)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#D5B46A]/45 bg-[#D5B46A]/15 px-3 py-2 text-xs font-medium text-[#9C7A2F] hover:bg-[#D5B46A]/25 dark:border-[#D5B46A]/40 dark:bg-[#D5B46A]/15 dark:text-[#D5B46A]"
                    >
                      <HelpCircle className="h-3.5 w-3.5" />
                      {showHint ? "Hide Hint" : "Hint"}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => toggleMastered(cardIndex)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                      masteredIndices.includes(cardIndex)
                        ? "bg-[#16866A] text-white hover:bg-[#126F57] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589]"
                        : "border border-[#DCEBE2] bg-white text-[#252B2A] hover:border-[#16866A] hover:bg-[#DCEBE2]/50 hover:text-[#16866A] dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:hover:border-[#42C99A] dark:hover:bg-[#344B40]/60 dark:hover:text-[#42C99A]"
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" />
                    {masteredIndices.includes(cardIndex)
                      ? "Mastered"
                      : "Mark Mastered"}
                  </button>
                </div>
              </div>
            </div>
          )
        ) : generatingQuiz ? (
          <div className="flex min-h-[320px] flex-col items-center justify-center rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] p-8 text-center dark:border-[#344B40] dark:bg-[#171C1B]/60">
            <Loader2 className="mb-3 h-7 w-7 animate-spin text-[#16866A] dark:text-[#42C99A]" />
            <p className="text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
              Generating 5 practice quiz questions...
            </p>
          </div>
        ) : quizQuestions.length === 0 ? (
          <div className="flex min-h-[320px] flex-col items-center justify-center rounded-xl border border-dashed border-[#DCEBE2] bg-[#F7F8F5] px-6 py-10 text-center dark:border-[#344B40] dark:bg-[#171C1B]/50">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#DCEBE2] text-[#16866A] dark:bg-[#344B40] dark:text-[#42C99A]">
              <HelpCircle className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
              No practice quiz active
            </h3>
            <p className="mt-1 max-w-sm text-sm text-[#5D6B67] dark:text-[#9DB0AA]">
              Pick a study note on the left and click{" "}
              <strong className="font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                Practice Quiz
              </strong>{" "}
              to test yourself with multiple-choice questions.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5D6B67] tabular-nums dark:text-[#9DB0AA]">
              <span>
                Answered {answeredCount}/{quizQuestions.length} · Score:{" "}
                <strong className="text-[#252B2A] dark:text-[#F1F4F2]">
                  {correctCount}/{quizQuestions.length}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => setSelectedAnswers({})}
                className="inline-flex items-center gap-1 rounded-lg border border-[#DCEBE2] px-2.5 py-1 text-xs font-medium text-[#252B2A] hover:bg-[#F7F8F5] dark:border-[#344B40] dark:text-[#F1F4F2] dark:hover:bg-[#344B40]/40"
              >
                <RotateCcw className="h-3 w-3" />
                Reset Quiz
              </button>
            </div>

            <div className="divide-y divide-[#DCEBE2] dark:divide-[#344B40]">
              {quizQuestions.map((q, qIdx) => {
                const chosen = selectedAnswers[qIdx];
                const isAnswered = chosen !== undefined;

                return (
                  <div key={qIdx} className="py-5 first:pt-0 last:pb-0">
                    <p className="text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                      <span className="mr-1.5 font-mono text-[#16866A] dark:text-[#42C99A]">
                        {qIdx + 1}.
                      </span>
                      {q.question}
                    </p>

                    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {q.options.map((option, optIdx) => {
                        const isChosen = chosen === optIdx;
                        const isCorrect = optIdx === q.correctIndex;

                        let btnClass =
                          "border-[#DCEBE2] bg-white text-[#252B2A] hover:border-[#16866A] hover:bg-[#DCEBE2]/40 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:hover:border-[#42C99A]";
                        if (isAnswered) {
                          if (isCorrect) {
                            btnClass =
                              "border-[#16866A] bg-[#DCEBE2] text-[#16866A] dark:border-[#42C99A] dark:bg-[#344B40] dark:text-[#42C99A]";
                          } else if (isChosen) {
                            btnClass =
                              "border-red-400 bg-red-50 text-red-900 dark:border-red-600 dark:bg-red-950/50 dark:text-red-200";
                          } else {
                            btnClass =
                              "border-[#DCEBE2] bg-[#F7F8F5] text-[#8E9B97] dark:border-[#344B40]/80 dark:bg-[#222A28] dark:text-[#6E817B]";
                          }
                        }

                        return (
                          <button
                            key={optIdx}
                            type="button"
                            disabled={isAnswered}
                            onClick={() =>
                              setSelectedAnswers((prev) => ({
                                ...prev,
                                [qIdx]: optIdx,
                              }))
                            }
                            className={`rounded-lg border px-3.5 py-2.5 text-left text-xs font-medium transition-colors ${btnClass}`}
                          >
                            {option}
                          </button>
                        );
                      })}
                    </div>

                    {isAnswered && (
                      <p className="mt-2.5 text-xs leading-relaxed text-[#5D6B67] dark:text-[#9DB0AA]">
                        <span
                          className={`font-semibold ${
                            chosen === q.correctIndex
                              ? "text-[#16866A] dark:text-[#42C99A]"
                              : "text-red-600 dark:text-red-400"
                          }`}
                        >
                          {chosen === q.correctIndex
                            ? "Correct:"
                            : "Explanation:"}
                        </span>{" "}
                        {q.explanation}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
