import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  Plus,
  Quote,
  Trash2,
} from "lucide-react";
import {
  deleteCitationEntry,
  fetchCitations,
  saveCitationEntry,
} from "../studyFlowCloud";
import type {
  CitationEntry,
  CitationSourceType,
  CitationStyle,
} from "../types";

interface CitationBuilderProps {
  cloudUid: string | null;
}

const LOCAL_STORAGE_KEY = "studyflow_citations_v1";

const STYLES: CitationStyle[] = ["APA", "MLA", "IEEE", "Chicago"];
const SOURCE_TYPES: CitationSourceType[] = ["Journal", "Book", "Website", "PDF"];

function formatCitation(entry: {
  title: string;
  authors: string;
  year: string;
  publisherOrJournal: string;
  url: string;
  sourceType: CitationSourceType;
  style: CitationStyle;
}): string {
  const authors = entry.authors.trim() || "Unknown Author";
  const year = entry.year.trim() || "n.d.";
  const title = entry.title.trim() || "Untitled Source";
  const venue = entry.publisherOrJournal.trim();
  const url = entry.url.trim();

  switch (entry.style) {
    case "APA":
      return `${authors} (${year}). ${title}.${venue ? ` ${venue}.` : ""}${url ? ` ${url}` : ""}`;
    case "MLA":
      return `${authors}. "${title}."${venue ? ` ${venue},` : ""} ${year}${url ? `, ${url}` : ""}.`;
    case "IEEE":
      return `${authors}, "${title},"${venue ? ` ${venue},` : ""} ${year}.${url ? ` Available: ${url}` : ""}`;
    case "Chicago":
      return `${authors}. ${year}. "${title}."${venue ? ` ${venue}.` : ""}${url ? ` ${url}.` : ""}`;
  }
}

function toBibtexKey(entry: CitationEntry, idx: number): string {
  const authorPart = (entry.authors.split(/[\s,]+/)[0] || "source")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  const yearPart = entry.year.replace(/[^0-9]/g, "") || "nd";
  return `${authorPart}${yearPart}_${idx + 1}`;
}

export default function CitationBuilder({ cloudUid }: CitationBuilderProps) {
  const [citations, setCitations] = useState<CitationEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [authors, setAuthors] = useState("");
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [publisherOrJournal, setPublisherOrJournal] = useState("");
  const [url, setUrl] = useState("");
  const [sourceType, setSourceType] = useState<CitationSourceType>("Journal");
  const [style, setStyle] = useState<CitationStyle>("APA");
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
            const parsed = JSON.parse(raw) as CitationEntry[];
            if (active && Array.isArray(parsed)) setCitations(parsed);
          }
        } catch {
          // ignore
        } finally {
          if (active) setLoading(false);
        }
        return;
      }

      try {
        const list = await fetchCitations(cloudUid);
        if (active) setCitations(list);
      } catch (err) {
        console.error(err);
        if (active) setError("Could not load saved citations.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [cloudUid]);

  function persistLocal(next: CitationEntry[]) {
    if (!cloudUid) {
      try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
    }
  }

  const livePreview = useMemo(
    () =>
      formatCitation({
        title: title || "Attention Is All You Need",
        authors: authors || "Vaswani, A., et al.",
        year: year || "2017",
        publisherOrJournal: publisherOrJournal || "Advances in Neural Information Processing Systems",
        url,
        sourceType,
        style,
      }),
    [title, authors, year, publisherOrJournal, url, sourceType, style]
  );

  async function handleCopy(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((curr) => (curr === id ? null : curr));
      }, 1500);
    } catch {
      // ignore
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    setError("");
    const now = new Date().toISOString();

    if (!cloudUid) {
      const localItem: CitationEntry = {
        id: `cit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: title.trim(),
        authors: authors.trim(),
        year: year.trim(),
        publisherOrJournal: publisherOrJournal.trim(),
        url: url.trim(),
        sourceType,
        style,
        createdAt: now,
        updatedAt: now,
      };
      const next = [localItem, ...citations];
      setCitations(next);
      persistLocal(next);
      setTitle("");
      setAuthors("");
      setPublisherOrJournal("");
      setUrl("");
      setSaving(false);
      return;
    }

    try {
      const saved = await saveCitationEntry(cloudUid, {
        title: title.trim(),
        authors: authors.trim(),
        year: year.trim(),
        publisherOrJournal: publisherOrJournal.trim(),
        url: url.trim(),
        sourceType,
        style,
      });
      setCitations((prev) => [saved, ...prev]);
      setTitle("");
      setAuthors("");
      setPublisherOrJournal("");
      setUrl("");
    } catch (err) {
      console.error(err);
      setError("Could not save citation.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!cloudUid) {
      const next = citations.filter((c) => c.id !== id);
      setCitations(next);
      persistLocal(next);
      return;
    }
    try {
      await deleteCitationEntry(cloudUid, id);
      setCitations((prev) => prev.filter((c) => c.id !== id));
    } catch (err) {
      console.error(err);
      setError("Could not delete citation.");
    }
  }

  function handleExportBibtex() {
    if (citations.length === 0) return;
    const content = citations
      .map((c, idx) => {
        const type = c.sourceType === "Book" ? "book" : c.sourceType === "Journal" ? "article" : "misc";
        return `@${type}{${toBibtexKey(c, idx)},\n  author = {${c.authors || "Unknown"}},\n  title = {${c.title}},\n  year = {${c.year || "n.d."}},\n  publisher = {${c.publisherOrJournal || ""}},\n  url = {${c.url || ""}}\n}`;
      })
      .join("\n\n");
    const blob = new Blob([content], { type: "text/plain;charset=utf-8;" });
    const dlUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = dlUrl;
    link.download = "studyflow-references.bib";
    link.click();
    URL.revokeObjectURL(dlUrl);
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

      {/* Generator Form & Live Preview */}
      <div className="frosted-panel rounded-3xl p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-2xl bg-[#DCEBE2]/75 p-1 dark:bg-[#171C1B]">
            {STYLES.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStyle(st)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap ${
                  style === st
                    ? "bg-white text-[#16866A] shadow-xs dark:bg-[#344B40] dark:text-[#42C99A]"
                    : "text-[#5D6B67] hover:text-[#252B2A] dark:text-[#9DB0AA] dark:hover:text-[#F1F4F2]"
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void handleCopy("preview", livePreview)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2 text-xs font-semibold text-[#252B2A] hover:border-[#16866A] dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] whitespace-nowrap"
          >
            {copiedId === "preview" ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#16866A] dark:text-[#42C99A]" />
                Copied Preview
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy Preview
              </>
            )}
          </button>
        </div>

        <div className="mb-5 rounded-2xl border border-[#DCEBE2] bg-[#F7F8F5] px-4 py-3.5 text-sm leading-relaxed text-[#252B2A] dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]">
          <p className="mb-1 text-[11px] font-semibold tracking-wide text-[#16866A] uppercase dark:text-[#42C99A]">
            Live {style} Preview
          </p>
          <p>{livePreview}</p>
        </div>

        <form onSubmit={(e) => void handleSave(e)} className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
              Source Title
            </label>
            <input
              type="text"
              required
              maxLength={240}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Deep Learning for Computer Vision"
              className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
              Author(s)
            </label>
            <input
              type="text"
              maxLength={200}
              value={authors}
              onChange={(e) => setAuthors(e.target.value)}
              placeholder="e.g., LeCun, Y., Bengio, Y., & Hinton, G."
              className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
                Source Type
              </label>
              <select
                value={sourceType}
                onChange={(e) => setSourceType(e.target.value as CitationSourceType)}
                className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]"
              >
                {SOURCE_TYPES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
                Year
              </label>
              <input
                type="text"
                maxLength={16}
                value={year}
                onChange={(e) => setYear(e.target.value)}
                placeholder="2025"
                className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] tabular-nums focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
              Journal / Publisher / Site Name
            </label>
            <input
              type="text"
              maxLength={160}
              value={publisherOrJournal}
              onChange={(e) => setPublisherOrJournal(e.target.value)}
              placeholder="e.g., Nature, IEEE Access, MIT Press"
              className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]"
            />
          </div>

          <div className="md:col-span-2 flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label className="mb-1.5 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
                DOI or URL (Optional)
              </label>
              <input
                type="text"
                maxLength={1000}
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://doi.org/..."
                className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#16866A] px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#126F58] disabled:opacity-50 dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#5AD8AB] whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              {saving ? "Saving..." : "Save to Bibliography"}
            </button>
          </div>
        </form>
      </div>

      {/* Saved Bibliography */}
      <div className="frosted-panel rounded-3xl p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#252B2A] dark:text-[#F1F4F2]">
              Saved Bibliography ({citations.length})
            </h2>
            <p className="text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
              Copy individual references or export your entire list as BibTeX.
            </p>
          </div>

          {citations.length > 0 && (
            <button
              type="button"
              onClick={handleExportBibtex}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCEBE2] bg-white px-3.5 py-2 text-xs font-semibold text-[#252B2A] hover:border-[#16866A] dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Export .bib
            </button>
          )}
        </div>

        {loading ? (
          <div className="space-y-3">
            {[0, 1].map((i) => (
              <div
                key={i}
                className="h-20 animate-pulse rounded-2xl bg-[#DCEBE2]/55 dark:bg-[#344B40]/45"
              />
            ))}
          </div>
        ) : citations.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#DCEBE2] bg-[#F7F8F5] py-10 text-center dark:border-[#344B40] dark:bg-[#171C1B]/60">
            <Quote className="mx-auto h-7 w-7 text-[#16866A] dark:text-[#42C99A]" />
            <p className="mt-2 text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
              Your bibliography is empty
            </p>
            <p className="mt-1 text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
              Fill out the citation builder above and save sources for your essays and lab reports.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {citations.map((c) => {
              const formatted = formatCitation(c);
              return (
                <article
                  key={c.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-[#DCEBE2] bg-[#F7F8F5]/75 p-4 sm:flex-row sm:items-center dark:border-[#344B40] dark:bg-[#171C1B]/75"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-[#16866A] dark:text-[#42C99A]">
                      {c.style} &middot; {c.sourceType}
                    </p>
                    <p className="mt-1 text-sm leading-relaxed text-[#252B2A] dark:text-[#F1F4F2]">
                      {formatted}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleCopy(c.id, formatted)}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#DCEBE2] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#252B2A] hover:border-[#16866A] dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#F1F4F2] whitespace-nowrap"
                    >
                      {copiedId === c.id ? (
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
                    <button
                      type="button"
                      onClick={() => void handleDelete(c.id)}
                      aria-label={`Delete citation ${c.title}`}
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
    </div>
  );
}
