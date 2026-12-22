import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import {
  AlertCircle,
  ExternalLink,
  FileText,
  FolderOpen,
  Link2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  deleteStudyResource,
  fetchStudyResources,
  saveStudyResource,
} from "../studyFlowCloud";
import type { ResourceType, StudyResource } from "../types";

interface ResourceHubProps {
  cloudUid: string | null;
  onSummarizeResource?: (resource: StudyResource) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function ResourceHub({
  cloudUid,
  onSummarizeResource,
}: ResourceHubProps) {
  const [resources, setResources] = useState<StudyResource[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("All");
  const [typeFilter, setTypeFilter] = useState<"All" | ResourceType>("All");

  const [showModal, setShowModal] = useState(false);
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const [resourceType, setResourceType] = useState<ResourceType>("PDF");
  const [url, setUrl] = useState("");
  const [fileName, setFileName] = useState("");
  const [sizeLabel, setSizeLabel] = useState("");
  const [textContent, setTextContent] = useState("");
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
        const list = await fetchStudyResources(cloudUid);
        if (active) setResources(list);
      } catch (err) {
        console.error(err);
        if (active) setError("Could not load resources from Cloud.");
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
    () => ["All", ...Array.from(new Set(resources.map((r) => r.subject))).sort()],
    [resources]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return resources.filter((r) => {
      if (subjectFilter !== "All" && r.subject !== subjectFilter) return false;
      if (typeFilter !== "All" && r.resourceType !== typeFilter) return false;
      if (q && !`${r.title} ${r.subject} ${r.fileName} ${r.textContent}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [resources, search, subjectFilter, typeFilter]);

  function handleFilePick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setSizeLabel(formatBytes(file.size));
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, ""));
    }
    if (file.name.toLowerCase().endsWith(".pdf")) {
      setResourceType("PDF");
    } else if (file.name.toLowerCase().match(/\.(ppt|pptx)$/)) {
      setResourceType("Slides");
    } else {
      setResourceType("Notes");
    }

    if (
      file.type.startsWith("text/") ||
      file.name.toLowerCase().endsWith(".md") ||
      file.name.toLowerCase().endsWith(".txt")
    ) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          setTextContent(reader.result.slice(0, 29000));
        }
      };
      reader.readAsText(file);
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!cloudUid || !title.trim()) return;
    setSaving(true);
    setError("");
    try {
      const saved = await saveStudyResource(cloudUid, {
        title: title.trim(),
        subject: subject.trim() || "General",
        resourceType,
        fileName: fileName.trim(),
        url: url.trim(),
        textContent: textContent.trim(),
        sizeLabel: sizeLabel.trim() || (url.trim() ? "Web Link" : "Saved Note"),
      });
      setResources((prev) => [saved, ...prev]);
      setTitle("");
      setSubject("");
      setResourceType("PDF");
      setUrl("");
      setFileName("");
      setSizeLabel("");
      setTextContent("");
      setShowModal(false);
    } catch (err) {
      console.error(err);
      setError("Could not save resource to Cloud.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!cloudUid) return;
    try {
      await deleteStudyResource(cloudUid, id);
      setResources((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      console.error(err);
      setError("Could not delete resource.");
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

      {/* Search & Filters */}
      <div className="frosted-panel rounded-3xl p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#5D6B67] dark:text-[#9DB0AA]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search PDFs, notes, links..."
                className="w-56 rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] py-2 pr-3 pl-9 text-xs text-[#252B2A] placeholder:text-[#8E9B97] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#6E817B] dark:focus:border-[#42C99A]"
              />
            </div>

            <select
              aria-label="Filter by subject"
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              className="rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2 text-xs font-medium text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
            >
              {subjects.map((sub) => (
                <option key={sub} value={sub}>{sub === "All" ? "All Subjects" : sub}</option>
              ))}
            </select>

            <div className="inline-flex rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] p-1 dark:border-[#344B40] dark:bg-[#171C1B]">
              {(["All", "PDF", "Notes", "Slides", "Link"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold transition-all whitespace-nowrap ${
                    typeFilter === t
                      ? "bg-white text-[#16866A] shadow-xs dark:bg-[#222A28] dark:text-[#42C99A]"
                      : "text-[#5D6B67] hover:text-[#252B2A] dark:text-[#9DB0AA] dark:hover:text-[#F1F4F2]"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#16866A] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#126F57] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589] whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Add Material
          </button>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-40 animate-pulse rounded-2xl bg-[#DCEBE2]/60 dark:bg-[#344B40]/40" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#DCEBE2] bg-[#F7F8F5] py-12 text-center dark:border-[#344B40] dark:bg-[#171C1B]/50">
            <FolderOpen className="mx-auto h-8 w-8 text-[#16866A] dark:text-[#42C99A]" />
            <p className="mt-2 text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
              No saved study materials yet
            </p>
            <p className="mt-1 text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
              Save PDF links, lecture notes, slides, and study handouts organized by subject.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map((res) => (
              <div
                key={res.id}
                className="flex flex-col justify-between rounded-2xl border border-[#DCEBE2] bg-[#F7F8F5] p-5 transition-all hover:-translate-y-0.5 hover:border-[#16866A]/45 hover:shadow-md dark:border-[#344B40] dark:bg-[#171C1B] dark:hover:border-[#42C99A]/45"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold text-[#16866A] dark:text-[#42C99A]">
                      {res.resourceType} · {res.subject}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDelete(res.id)}
                      aria-label={`Delete ${res.title}`}
                      className="rounded-lg p-1 text-[#5D6B67] hover:bg-rose-50 hover:text-rose-600 dark:text-[#9DB0AA] dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <h3 className="mt-1.5 text-base font-bold text-[#252B2A] dark:text-[#F1F4F2]">
                    {res.title}
                  </h3>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
                    {res.resourceType === "Link" ? (
                      <Link2 className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <FileText className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span className="truncate">{res.fileName || res.sizeLabel || "Saved resource"}</span>
                  </p>
                  {res.textContent && (
                    <p className="mt-2 line-clamp-3 rounded-xl bg-white p-2.5 text-xs leading-relaxed text-[#5D6B67] dark:bg-[#222A28] dark:text-[#9DB0AA]">
                      {res.textContent}
                    </p>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#DCEBE2] pt-3 dark:border-[#344B40]">
                  {res.url && /^https?:\/\//i.test(res.url) && (
                    <a
                      href={res.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCEBE2] bg-white px-3 py-1.5 text-xs font-semibold text-[#252B2A] hover:bg-[#DCEBE2]/40 dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#F1F4F2] dark:hover:bg-[#344B40]/60"
                    >
                      <ExternalLink className="h-3 w-3" /> Open Link
                    </a>
                  )}
                  {onSummarizeResource && (res.textContent || res.title) && (
                    <button
                      type="button"
                      onClick={() => onSummarizeResource(res)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#DCEBE2] px-3 py-1.5 text-xs font-semibold text-[#16866A] hover:bg-[#CFE3D7] dark:bg-[#344B40] dark:text-[#42C99A] dark:hover:bg-[#3E584B]"
                    >
                      <Sparkles className="h-3 w-3" /> Summarize with AI
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add Material Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#252B2A]/45 p-4 backdrop-blur-xs dark:bg-black/75">
          <div className="w-full max-w-lg rounded-3xl border border-[#DCEBE2] bg-white p-6 shadow-2xl dark:border-[#344B40] dark:bg-[#222A28]">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#252B2A] dark:text-[#F1F4F2]">Save Study Material</h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-[#5D6B67] hover:bg-[#F7F8F5] dark:text-[#9DB0AA] dark:hover:bg-[#171C1B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-4">
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-[#16866A]/45 bg-[#DCEBE2]/35 p-4 text-center transition-colors hover:bg-[#DCEBE2]/60 dark:border-[#42C99A]/45 dark:bg-[#344B40]/35 dark:hover:bg-[#344B40]/55">
                <Upload className="h-5 w-5 text-[#16866A] dark:text-[#42C99A]" />
                <span className="mt-1.5 text-xs font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                  {fileName ? `${fileName} (${sizeLabel})` : "Select a PDF, TXT, Markdown, or Slide file"}
                </span>
                <span className="mt-0.5 text-[11px] text-[#5D6B67] dark:text-[#9DB0AA]">
                  Text/Markdown files extract content automatically for AI summarization.
                </span>
                <input
                  type="file"
                  accept=".pdf,.txt,.md,.ppt,.pptx,.doc,.docx"
                  onChange={handleFilePick}
                  className="hidden"
                />
              </label>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#252B2A] dark:text-[#F1F4F2]">Title</label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Unit 3 Neural Networks PDF"
                  className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] placeholder:text-[#8E9B97] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#6E817B] dark:focus:border-[#42C99A]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#252B2A] dark:text-[#F1F4F2]">Subject</label>
                  <input
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Machine Learning"
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] placeholder:text-[#8E9B97] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#6E817B] dark:focus:border-[#42C99A]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#252B2A] dark:text-[#F1F4F2]">Type</label>
                  <select
                    value={resourceType}
                    onChange={(e) => setResourceType(e.target.value as ResourceType)}
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                  >
                    <option value="PDF">PDF</option>
                    <option value="Notes">Notes</option>
                    <option value="Slides">Slides</option>
                    <option value="Link">Link</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                  Document / Drive / PDF URL (Optional)
                </label>
                <input
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://drive.google.com/..."
                  className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] placeholder:text-[#8E9B97] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#6E817B] dark:focus:border-[#42C99A]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                  Key Notes / Excerpt (Optional)
                </label>
                <textarea
                  rows={3}
                  value={textContent}
                  onChange={(e) => setTextContent(e.target.value)}
                  placeholder="Paste study excerpts or summary points for search and AI review..."
                  className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] placeholder:text-[#8E9B97] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#6E817B] dark:focus:border-[#42C99A]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-xl border border-[#DCEBE2] px-4 py-2 text-xs font-semibold text-[#5D6B67] hover:bg-[#F7F8F5] dark:border-[#344B40] dark:text-[#9DB0AA] dark:hover:bg-[#171C1B]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#16866A] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#126F57] disabled:opacity-60 dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589]"
                >
                  {saving ? "Saving..." : "Save Resource"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
