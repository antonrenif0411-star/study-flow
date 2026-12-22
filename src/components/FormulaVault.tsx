import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  Plus,
  Search,
  Sigma,
  Trash2,
  X,
} from "lucide-react";
import {
  deleteFormulaCard,
  fetchFormulas,
  saveFormulaCard,
} from "../studyFlowCloud";
import type { FormulaCard, FormulaSubject } from "../types";

interface FormulaVaultProps {
  cloudUid: string | null;
}

const LOCAL_STORAGE_KEY = "studyflow_formulas_v1";

const SUBJECTS: FormulaSubject[] = [
  "Mathematics",
  "Physics",
  "Chemistry",
  "Computer Science",
  "Statistics",
  "Other",
];

const BUILTIN_FORMULAS: Array<
  Omit<FormulaCard, "createdAt" | "updatedAt"> & { isPreset: true }
> = [
  {
    id: "preset-quadratic",
    title: "Quadratic Formula",
    subject: "Mathematics",
    expression: "x = (-b ± √(b² - 4ac)) / (2a)",
    notes: "Roots of ax² + bx + c = 0 where a ≠ 0. Discriminant Δ = b² - 4ac determines root nature.",
    isPreset: true,
  },
  {
    id: "preset-integration-parts",
    title: "Integration by Parts",
    subject: "Mathematics",
    expression: "∫ u dv = uv - ∫ v du",
    notes: "Use LIATE rule (Logarithmic, Inverse trig, Algebraic, Trigonometric, Exponential) to pick u.",
    isPreset: true,
  },
  {
    id: "preset-kinematics",
    title: "Uniform Acceleration Displacement",
    subject: "Physics",
    expression: "s = ut + ½at²   |   v² = u² + 2as",
    notes: "Valid for constant linear acceleration a with initial velocity u and time t.",
    isPreset: true,
  },
  {
    id: "preset-kinetic-energy",
    title: "Work-Energy & Kinetic Energy",
    subject: "Physics",
    expression: "KE = ½mv²   |   W = ΔKE = F·d·cos(θ)",
    notes: "Relates net mechanical work done to the change in translational kinetic energy.",
    isPreset: true,
  },
  {
    id: "preset-ideal-gas",
    title: "Ideal Gas Law",
    subject: "Chemistry",
    expression: "PV = nRT",
    notes: "P pressure (atm or Pa), V volume, n moles, R = 8.314 J/(mol·K), T absolute temperature (K).",
    isPreset: true,
  },
  {
    id: "preset-bayes",
    title: "Bayes' Theorem",
    subject: "Statistics",
    expression: "P(A|B) = [ P(B|A) · P(A) ] / P(B)",
    notes: "Updates prior probability P(A) using likelihood P(B|A) and marginal evidence P(B).",
    isPreset: true,
  },
  {
    id: "preset-master-theorem",
    title: "Time Complexity — Divide & Conquer",
    subject: "Computer Science",
    expression: "T(n) = aT(n/b) + f(n)   |   Binary Search: O(log n)",
    notes: "Compare f(n) against n^(log_b a) to classify polynomial vs log-linear asymptotic growth.",
    isPreset: true,
  },
];

export default function FormulaVault({ cloudUid }: FormulaVaultProps) {
  const [customFormulas, setCustomFormulas] = useState<FormulaCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [subjectFilter, setSubjectFilter] = useState<"All" | FormulaSubject>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [showModal, setShowModal] = useState(false);
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState<FormulaSubject>("Mathematics");
  const [expression, setExpression] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      if (!cloudUid) {
        try {
          const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
          if (raw) {
            const parsed = JSON.parse(raw) as FormulaCard[];
            if (active && Array.isArray(parsed)) setCustomFormulas(parsed);
          }
        } catch {
          // ignore
        } finally {
          if (active) setLoading(false);
        }
        return;
      }

      try {
        const list = await fetchFormulas(cloudUid);
        if (active) setCustomFormulas(list);
      } catch (err) {
        console.error(err);
        if (active) setError("Could not load saved formulas.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [cloudUid]);

  function persistLocal(next: FormulaCard[]) {
    if (!cloudUid) {
      try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
    }
  }

  const allFormulas = useMemo(() => {
    const customMarked = customFormulas.map((f) => ({ ...f, isPreset: false as const }));
    const presetMarked = BUILTIN_FORMULAS.map((f) => ({
      ...f,
      createdAt: "",
      updatedAt: "",
    }));
    return [...customMarked, ...presetMarked];
  }, [customFormulas]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allFormulas.filter((item) => {
      if (subjectFilter !== "All" && item.subject !== subjectFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.expression.toLowerCase().includes(q) ||
        item.notes.toLowerCase().includes(q) ||
        item.subject.toLowerCase().includes(q)
      );
    });
  }, [allFormulas, subjectFilter, searchQuery]);

  async function handleCopy(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((curr) => (curr === id ? null : curr));
      }, 1600);
    } catch {
      // ignore clipboard errors
    }
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() || !expression.trim()) return;
    setSaving(true);
    setError("");
    const now = new Date().toISOString();

    if (!cloudUid) {
      const localCard: FormulaCard = {
        id: `frm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: title.trim(),
        subject,
        expression: expression.trim(),
        notes: notes.trim(),
        createdAt: now,
        updatedAt: now,
      };
      const next = [localCard, ...customFormulas];
      setCustomFormulas(next);
      persistLocal(next);
      setTitle("");
      setExpression("");
      setNotes("");
      setShowModal(false);
      setSaving(false);
      return;
    }

    try {
      const saved = await saveFormulaCard(cloudUid, {
        title: title.trim(),
        subject,
        expression: expression.trim(),
        notes: notes.trim(),
      });
      setCustomFormulas((prev) => [saved, ...prev]);
      setTitle("");
      setExpression("");
      setNotes("");
      setShowModal(false);
    } catch (err) {
      console.error(err);
      setError("Could not save formula.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!cloudUid) {
      const next = customFormulas.filter((f) => f.id !== id);
      setCustomFormulas(next);
      persistLocal(next);
      return;
    }
    try {
      await deleteFormulaCard(cloudUid, id);
      setCustomFormulas((prev) => prev.filter((f) => f.id !== id));
    } catch (err) {
      console.error(err);
      setError("Could not delete formula.");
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

      {/* Search + Filters */}
      <div className="frosted-panel rounded-3xl p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#5D6B67] dark:text-[#9DB0AA]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search formulas, laws, or variables..."
              aria-label="Search formulas"
              className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] py-2.5 pr-4 pl-10 text-sm text-[#252B2A] placeholder:text-[#8E9B97] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#6E817B] dark:focus:border-[#42C99A]"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#16866A] px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#126F58] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#5AD8AB] whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Add Formula
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-1.5">
          {(["All", ...SUBJECTS] as const).map((subj) => (
            <button
              key={subj}
              type="button"
              onClick={() => setSubjectFilter(subj)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                subjectFilter === subj
                  ? "bg-[#DCEBE2] text-[#16866A] dark:bg-[#344B40] dark:text-[#42C99A]"
                  : "text-[#5D6B67] hover:bg-[#F7F8F5] hover:text-[#252B2A] dark:text-[#9DB0AA] dark:hover:bg-[#171C1B] dark:hover:text-[#F1F4F2]"
              }`}
            >
              {subj}
            </button>
          ))}
        </div>
      </div>

      {/* Formula Cards */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-40 animate-pulse rounded-3xl bg-[#DCEBE2]/55 dark:bg-[#344B40]/45"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="frosted-panel rounded-3xl py-12 text-center">
          <Sigma className="mx-auto h-8 w-8 text-[#16866A] dark:text-[#42C99A]" />
          <p className="mt-2 text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
            No matching formulas found
          </p>
          <p className="mt-1 text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
            Clear your search filter or save a custom formula sheet entry.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((card) => (
            <article
              key={card.id}
              className="frosted-panel flex flex-col justify-between rounded-3xl p-5 transition-all hover:border-[#16866A]/40 dark:hover:border-[#42C99A]/40"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-[#16866A] dark:text-[#42C99A]">
                      {card.subject} &middot; {card.isPreset ? "Reference" : "Saved"}
                    </p>
                    <h3 className="mt-1 text-base font-bold text-[#252B2A] dark:text-[#F1F4F2]">
                      {card.title}
                    </h3>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void handleCopy(card.id, card.expression)}
                      aria-label={`Copy ${card.title}`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-2.5 py-1.5 text-xs font-semibold text-[#252B2A] transition-colors hover:border-[#16866A] hover:text-[#16866A] dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:hover:border-[#42C99A] dark:hover:text-[#42C99A] whitespace-nowrap"
                    >
                      {copiedId === card.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[#16866A] dark:text-[#42C99A]" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy
                        </>
                      )}
                    </button>
                    {!card.isPreset && (
                      <button
                        type="button"
                        onClick={() => void handleDelete(card.id)}
                        aria-label={`Delete ${card.title}`}
                        className="rounded-xl p-1.5 text-[#5D6B67] hover:bg-rose-50 hover:text-rose-600 dark:text-[#9DB0AA] dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-3 overflow-x-auto rounded-2xl border border-[#DCEBE2] bg-[#F7F8F5] px-4 py-3 font-mono text-sm font-semibold text-[#252B2A] dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#42C99A]">
                  {card.expression}
                </div>

                {card.notes && (
                  <p className="mt-3 text-xs leading-relaxed text-[#5D6B67] dark:text-[#9DB0AA]">
                    {card.notes}
                  </p>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Add Formula Modal */}
      {showModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-formula-title"
        >
          <div className="frosted-panel w-full max-w-lg rounded-3xl p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2
                id="add-formula-title"
                className="text-lg font-bold text-[#252B2A] dark:text-[#F1F4F2]"
              >
                Save Formula Card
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
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
                    Formula Name
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={140}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Euler's Identity"
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
                    Subject
                  </label>
                  <select
                    value={subject}
                    onChange={(e) => setSubject(e.target.value as FormulaSubject)}
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]"
                  >
                    {SUBJECTS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
                  Equation / Expression
                </label>
                <input
                  type="text"
                  required
                  maxLength={500}
                  value={expression}
                  onChange={(e) => setExpression(e.target.value)}
                  placeholder="e.g., e^(iπ) + 1 = 0"
                  className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 font-mono text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
                  Variable Notes & Usage
                </label>
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional conditions, units, or exam tip..."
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
                  {saving ? "Saving..." : "Save Formula"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
