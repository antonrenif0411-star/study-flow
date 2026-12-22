import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Bookmark,
  Check,
  Copy,
  ExternalLink,
  Pin,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  deleteQuickBookmark,
  fetchQuickBookmarks,
  saveQuickBookmark,
} from "../studyFlowCloud";
import type { BookmarkCategory, QuickBookmark } from "../types";

interface QuickLinksProps {
  cloudUid: string | null;
}

const LOCAL_STORAGE_KEY = "studyflow_bookmarks_v1";

const CATEGORIES: BookmarkCategory[] = [
  "Course Portal",
  "Research",
  "Coding & Docs",
  "University",
  "Other",
];

function normalizeSafeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const lower = trimmed.toLowerCase();
  if (lower.startsWith("javascript:") || lower.startsWith("data:") || lower.startsWith("vbscript:")) {
    return "";
  }
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function extractHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

const STARTER_LINKS: Array<Omit<QuickBookmark, "id" | "createdAt" | "updatedAt">> = [
  {
    title: "Google Scholar",
    url: "https://scholar.google.com",
    category: "Research",
    subject: "Literature Review",
    pinned: true,
  },
  {
    title: "MDN Web Docs",
    url: "https://developer.mozilla.org",
    category: "Coding & Docs",
    subject: "Computer Science",
    pinned: true,
  },
  {
    title: "Wolfram Alpha",
    url: "https://www.wolframalpha.com",
    category: "Research",
    subject: "Mathematics",
    pinned: false,
  },
  {
    title: "MIT OpenCourseWare",
    url: "https://ocw.mit.edu",
    category: "Course Portal",
    subject: "General Studies",
    pinned: false,
  },
];

export default function QuickLinks({ cloudUid }: QuickLinksProps) {
  const [bookmarks, setBookmarks] = useState<QuickBookmark[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"All" | BookmarkCategory>("All");
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [showModal, setShowModal] = useState(false);
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [category, setCategory] = useState<BookmarkCategory>("Course Portal");
  const [subject, setSubject] = useState("");
  const [pinned, setPinned] = useState(true);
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
            const parsed = JSON.parse(raw) as QuickBookmark[];
            if (active && Array.isArray(parsed)) setBookmarks(parsed);
          }
        } catch {
          // ignore corrupted storage
        } finally {
          if (active) setLoading(false);
        }
        return;
      }

      try {
        const list = await fetchQuickBookmarks(cloudUid);
        if (active) setBookmarks(list);
      } catch (err) {
        console.error(err);
        if (active) setError("Could not load quick links from Cloud.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [cloudUid]);

  function persistLocal(next: QuickBookmark[]) {
    if (!cloudUid) {
      try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
    }
  }

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bookmarks
      .filter((item) => {
        if (pinnedOnly && !item.pinned) return false;
        if (categoryFilter !== "All" && item.category !== categoryFilter) return false;
        if (!q) return true;
        return (
          item.title.toLowerCase().includes(q) ||
          item.subject.toLowerCase().includes(q) ||
          item.url.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt));
  }, [bookmarks, pinnedOnly, categoryFilter, searchQuery]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    const safeUrl = normalizeSafeUrl(url);
    if (!title.trim() || !safeUrl) {
      setError("Please provide a valid title and web link.");
      return;
    }
    setSaving(true);
    setError("");
    const now = new Date().toISOString();

    if (!cloudUid) {
      const localItem: QuickBookmark = {
        id: `bmk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: title.trim(),
        url: safeUrl,
        category,
        subject: subject.trim(),
        pinned,
        createdAt: now,
        updatedAt: now,
      };
      const next = [localItem, ...bookmarks];
      setBookmarks(next);
      persistLocal(next);
      setTitle("");
      setUrl("");
      setSubject("");
      setShowModal(false);
      setSaving(false);
      return;
    }

    try {
      const saved = await saveQuickBookmark(cloudUid, {
        title: title.trim(),
        url: safeUrl,
        category,
        subject: subject.trim(),
        pinned,
      });
      setBookmarks((prev) => [saved, ...prev]);
      setTitle("");
      setUrl("");
      setSubject("");
      setShowModal(false);
    } catch (err) {
      console.error(err);
      setError("Could not save quick link.");
    } finally {
      setSaving(false);
    }
  }

  async function handleAddStarterPack() {
    setSaving(true);
    setError("");
    const now = new Date().toISOString();
    if (!cloudUid) {
      const items: QuickBookmark[] = STARTER_LINKS.map((s, idx) => ({
        ...s,
        id: `bmk-${Date.now()}-${idx}`,
        createdAt: now,
        updatedAt: now,
      }));
      const next = [...items, ...bookmarks];
      setBookmarks(next);
      persistLocal(next);
      setSaving(false);
      return;
    }

    try {
      const savedList: QuickBookmark[] = [];
      for (const s of STARTER_LINKS) {
        const saved = await saveQuickBookmark(cloudUid, s);
        savedList.push(saved);
      }
      setBookmarks((prev) => [...savedList, ...prev]);
    } catch (err) {
      console.error(err);
      setError("Could not add starter links.");
    } finally {
      setSaving(false);
    }
  }

  async function handleTogglePin(item: QuickBookmark) {
    const nextPinned = !item.pinned;
    if (!cloudUid) {
      const next = bookmarks.map((b) =>
        b.id === item.id ? { ...b, pinned: nextPinned, updatedAt: new Date().toISOString() } : b
      );
      setBookmarks(next);
      persistLocal(next);
      return;
    }

    try {
      const saved = await saveQuickBookmark(cloudUid, {
        id: item.id,
        title: item.title,
        url: item.url,
        category: item.category,
        subject: item.subject,
        pinned: nextPinned,
      });
      setBookmarks((prev) => prev.map((b) => (b.id === item.id ? saved : b)));
    } catch (err) {
      console.error(err);
      setError("Could not update bookmark.");
    }
  }

  async function handleDelete(id: string) {
    if (!cloudUid) {
      const next = bookmarks.filter((b) => b.id !== id);
      setBookmarks(next);
      persistLocal(next);
      return;
    }
    try {
      await deleteQuickBookmark(cloudUid, id);
      setBookmarks((prev) => prev.filter((b) => b.id !== id));
    } catch (err) {
      console.error(err);
      setError("Could not delete bookmark.");
    }
  }

  async function handleCopyUrl(id: string, linkUrl: string) {
    try {
      await navigator.clipboard.writeText(linkUrl);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((curr) => (curr === id ? null : curr));
      }, 1500);
    } catch {
      // ignore clipboard errors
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

      {/* Search & Controls */}
      <div className="frosted-panel rounded-3xl p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#5D6B67] dark:text-[#9DB0AA]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search course portals, research sites, or subjects..."
              aria-label="Search quick links"
              className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] py-2.5 pr-4 pl-10 text-sm text-[#252B2A] placeholder:text-[#8E9B97] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#6E817B] dark:focus:border-[#42C99A]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setPinnedOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                pinnedOnly
                  ? "border-[#D5B46A] bg-[#D5B46A]/15 text-[#9C7A2F] dark:text-[#D5B46A]"
                  : "border-[#DCEBE2] bg-white text-[#5D6B67] hover:text-[#252B2A] dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#9DB0AA] dark:hover:text-[#F1F4F2]"
              }`}
            >
              <Pin className="h-3.5 w-3.5" />
              Pinned Only
            </button>

            <button
              type="button"
              onClick={() => setShowModal(true)}
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[#16866A] px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#126F58] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#5AD8AB] whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Add Quick Link
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-1.5">
          {(["All", ...CATEGORIES] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                categoryFilter === cat
                  ? "bg-[#DCEBE2] text-[#16866A] dark:bg-[#344B40] dark:text-[#42C99A]"
                  : "text-[#5D6B67] hover:bg-[#F7F8F5] hover:text-[#252B2A] dark:text-[#9DB0AA] dark:hover:bg-[#171C1B] dark:hover:text-[#F1F4F2]"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Bookmarks Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-36 animate-pulse rounded-3xl bg-[#DCEBE2]/55 dark:bg-[#344B40]/45"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="frosted-panel rounded-3xl py-12 text-center">
          <Bookmark className="mx-auto h-8 w-8 text-[#16866A] dark:text-[#42C99A]" />
          <p className="mt-2 text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
            No quick links saved yet
          </p>
          <p className="mx-auto mt-1 max-w-md text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
            Keep your LMS portals, university email, library databases, and coding docs one click away.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowModal(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#16866A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#126F58] dark:bg-[#42C99A] dark:text-[#171C1B] whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Save Link
            </button>
            {bookmarks.length === 0 && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleAddStarterPack()}
                className="inline-flex items-center gap-2 rounded-xl border border-[#DCEBE2] bg-white px-4 py-2 text-xs font-semibold text-[#252B2A] hover:bg-[#DCEBE2]/45 dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#F1F4F2] dark:hover:bg-[#344B40] whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#9C7A2F] dark:text-[#D5B46A]" />
                Load Starter Portals
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => {
            const safeHref = normalizeSafeUrl(item.url) || "#";
            return (
              <article
                key={item.id}
                className="frosted-panel flex flex-col justify-between rounded-3xl p-5 transition-all hover:border-[#16866A]/45 dark:hover:border-[#42C99A]/45"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#16866A] dark:text-[#42C99A]">
                        {item.category}
                        {item.subject ? ` · ${item.subject}` : ""}
                      </p>
                      <h3 className="mt-1 truncate text-base font-bold text-[#252B2A] dark:text-[#F1F4F2]">
                        {item.title}
                      </h3>
                      <p className="mt-0.5 truncate text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
                        {extractHost(item.url)}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleTogglePin(item)}
                      aria-label={item.pinned ? `Unpin ${item.title}` : `Pin ${item.title}`}
                      className={`rounded-xl p-1.5 transition-colors ${
                        item.pinned
                          ? "bg-[#D5B46A]/20 text-[#9C7A2F] dark:text-[#D5B46A]"
                          : "text-[#5D6B67] hover:bg-[#DCEBE2]/50 dark:text-[#9DB0AA] dark:hover:bg-[#344B40]"
                      }`}
                    >
                      <Pin className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#DCEBE2]/70 pt-3.5 dark:border-[#344B40]/60">
                  <div className="flex items-center gap-1.5">
                    <a
                      href={safeHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#16866A] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#126F58] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#5AD8AB] whitespace-nowrap"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open
                    </a>
                    <button
                      type="button"
                      onClick={() => void handleCopyUrl(item.id, item.url)}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-2.5 py-1.5 text-xs font-semibold text-[#252B2A] hover:border-[#16866A] dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] whitespace-nowrap"
                    >
                      {copiedId === item.id ? (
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
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleDelete(item.id)}
                    aria-label={`Delete ${item.title}`}
                    className="rounded-xl p-1.5 text-[#5D6B67] transition-colors hover:bg-rose-50 hover:text-rose-600 dark:text-[#9DB0AA] dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Add Bookmark Modal */}
      {showModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-bookmark-title"
        >
          <div className="frosted-panel w-full max-w-md rounded-3xl p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2
                id="add-bookmark-title"
                className="text-lg font-bold text-[#252B2A] dark:text-[#F1F4F2]"
              >
                Add Quick Link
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
                  Link Title
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., University LMS Portal"
                  className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
                  Website URL
                </label>
                <input
                  type="text"
                  required
                  maxLength={1000}
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://portal.university.edu"
                  className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as BookmarkCategory)}
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
                    Subject / Course
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Optional"
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]"
                  />
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 text-xs font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                <input
                  type="checkbox"
                  checked={pinned}
                  onChange={(e) => setPinned(e.target.checked)}
                  className="h-4 w-4 rounded border-[#DCEBE2] accent-[#16866A] dark:accent-[#42C99A]"
                />
                Pin to top of Quick Links
              </label>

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
                  {saving ? "Saving..." : "Save Link"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
