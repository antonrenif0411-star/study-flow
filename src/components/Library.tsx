import React, { useState } from "react";
import { BookOpen, Search, Bookmark, ExternalLink, Plus, Sparkles, FileText, Check } from "lucide-react";

interface LibraryResource {
  id: string;
  title: string;
  author: string;
  subject: string;
  type: "Textbook" | "Research Paper" | "Online Course" | "Lecture Notes";
  link: string;
  bookmarked: boolean;
  description: string;
}

const INITIAL_RESOURCES: LibraryResource[] = [
  {
    id: "lib-1",
    title: "University Physics with Modern Physics",
    author: "Young & Freedman",
    subject: "Physics",
    type: "Textbook",
    link: "https://openstax.org",
    bookmarked: true,
    description: "Comprehensive textbook covering mechanics, thermodynamics, electromagnetism, and modern quantum physics.",
  },
  {
    id: "lib-2",
    title: "Introduction to Algorithms (CLRS)",
    author: "Cormen, Leiserson, Rivest, Stein",
    subject: "Computer Science",
    type: "Textbook",
    link: "https://mitpress.mit.edu",
    bookmarked: true,
    description: "The definitive guide to data structures, sorting algorithms, graph theory, and dynamic programming.",
  },
  {
    id: "lib-3",
    title: "Linear Algebra and Its Applications",
    author: "Gilbert Strang",
    subject: "Mathematics",
    type: "Textbook",
    link: "https://ocw.mit.edu",
    bookmarked: false,
    description: "Master matrices, vector spaces, eigenvalues, eigenvectors, and singular value decomposition.",
  },
  {
    id: "lib-4",
    title: "Organic Chemistry Mechanism Guide",
    author: "Dr. A. Vance",
    subject: "Chemistry",
    type: "Lecture Notes",
    link: "https://chemistry.org",
    bookmarked: false,
    description: "Summary of reaction pathways, nucleophilic substitution, elimination, and spectroscopic identification.",
  },
];

export default function Library() {
  const [resources, setResources] = useState<LibraryResource[]>(INITIAL_RESOURCES);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSubject, setSelectedSubject] = useState("All");
  const [showAddModal, setShowAddModal] = useState(false);

  // New resource form state
  const [newTitle, setNewTitle] = useState("");
  const [newAuthor, setNewAuthor] = useState("");
  const [newSubject, setNewSubject] = useState("");
  const [newType, setNewType] = useState<LibraryResource["type"]>("Textbook");
  const [newLink, setNewLink] = useState("");
  const [newDesc, setNewDesc] = useState("");

  const subjects = ["All", ...Array.from(new Set(resources.map((r) => r.subject)))];

  const filteredResources = resources.filter((res) => {
    const matchesSearch = `${res.title} ${res.author} ${res.description}`.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesSubject = selectedSubject === "All" || res.subject === selectedSubject;
    return matchesSearch && matchesSubject;
  });

  function toggleBookmark(id: string) {
    setResources((prev) =>
      prev.map((r) => (r.id === id ? { ...r, bookmarked: !r.bookmarked } : r))
    );
  }

  function handleAddResource(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const newItem: LibraryResource = {
      id: `lib-${Date.now()}`,
      title: newTitle.trim(),
      author: newAuthor.trim() || "Unknown Author",
      subject: newSubject.trim() || "General",
      type: newType,
      link: newLink.trim() || "#",
      bookmarked: false,
      description: newDesc.trim() || "Custom added study resource.",
    };
    setResources([newItem, ...resources]);
    setShowAddModal(false);
    setNewTitle("");
    setNewAuthor("");
    setNewSubject("");
    setNewLink("");
    setNewDesc("");
  }

  return (
    <div className="space-y-6">
      <div className="frosted-panel rounded-3xl p-6 lg:p-8">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#DCEBE2] bg-[#DCEBE2]/70 px-3 py-1 text-xs font-semibold text-[#16866A] dark:border-[#344B40] dark:bg-[#344B40]/80 dark:text-[#42C99A]">
              <BookOpen className="h-3.5 w-3.5" /> Study Resource Library
            </div>
            <h2 className="mt-2 text-2xl font-bold text-[#252B2A] dark:text-[#F1F4F2] font-display">Academic Library & Textbooks</h2>
            <p className="text-sm text-[#5D6B67] dark:text-[#9DB0AA]">Access recommended textbooks, research papers, and curated study materials.</p>
          </div>

          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#16866A] px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#126F57] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589]"
          >
            <Plus className="h-4 w-4" /> Add Resource
          </button>
        </div>

        {/* Search & Filters */}
        <div className="my-6 grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="relative md:col-span-8">
            <Search className="absolute left-3.5 top-3.5 h-4 w-4 text-[#5D6B67] dark:text-[#9DB0AA]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search textbooks, authors, or topics..."
              className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] pl-10 pr-4 py-3 text-sm text-[#252B2A] placeholder:text-[#8E9B97] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#6E817B] dark:focus:border-[#42C99A]"
            />
          </div>

          <div className="md:col-span-4 flex items-center gap-2 overflow-x-auto pb-2">
            {subjects.map((sub) => (
              <button
                key={sub}
                type="button"
                onClick={() => setSelectedSubject(sub)}
                className={`rounded-xl border px-3.5 py-3 text-xs font-semibold whitespace-nowrap transition-all ${
                  selectedSubject === sub
                    ? "border-[#16866A] bg-[#DCEBE2] text-[#16866A] dark:border-[#42C99A] dark:bg-[#344B40] dark:text-[#42C99A]"
                    : "border-[#DCEBE2] bg-[#F7F8F5] text-[#5D6B67] hover:text-[#252B2A] dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#9DB0AA] dark:hover:text-[#F1F4F2]"
                }`}
              >
                {sub}
              </button>
            ))}
          </div>
        </div>

        {/* Resources Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filteredResources.map((res) => (
            <div
              key={res.id}
              className="group relative flex flex-col justify-between rounded-2xl border border-[#DCEBE2] bg-[#F7F8F5] p-6 transition-all hover:border-[#16866A]/50 dark:border-[#344B40] dark:bg-[#171C1B] dark:hover:border-[#42C99A]/50"
            >
              <div>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <span className="inline-block rounded-md bg-[#DCEBE2] px-2.5 py-1 text-[10px] font-bold text-[#16866A] border border-[#16866A]/20 uppercase tracking-wider mb-2 dark:bg-[#344B40] dark:text-[#42C99A] dark:border-[#42C99A]/25">
                      {res.type} · {res.subject}
                    </span>
                    <h3 className="text-lg font-bold text-[#252B2A] font-display group-hover:text-[#16866A] dark:text-[#F1F4F2] dark:group-hover:text-[#42C99A] transition-colors">
                      {res.title}
                    </h3>
                    <p className="text-xs text-[#5D6B67] dark:text-[#9DB0AA] mt-1">By {res.author}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleBookmark(res.id)}
                    aria-label="Bookmark resource"
                    className={`rounded-xl p-2 border transition-all ${
                      res.bookmarked
                        ? "border-[#D5B46A] bg-[#D5B46A]/15 text-[#9C7A2F] dark:border-[#D5B46A]/60 dark:bg-[#D5B46A]/15 dark:text-[#D5B46A]"
                        : "border-[#DCEBE2] bg-white text-[#5D6B67] hover:text-[#252B2A] dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#9DB0AA] dark:hover:text-[#F1F4F2]"
                    }`}
                  >
                    <Bookmark className={`h-4 w-4 ${res.bookmarked ? "fill-current" : ""}`} />
                  </button>
                </div>

                <p className="text-xs leading-relaxed text-[#5D6B67] dark:text-[#9DB0AA] mt-3">{res.description}</p>
              </div>

              <div className="mt-6 pt-4 border-t border-[#DCEBE2] dark:border-[#344B40] flex items-center justify-between">
                <span className="text-[11px] text-[#5D6B67] dark:text-[#9DB0AA]">Verified Study Material</span>
                <a
                  href={res.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-[#DCEBE2] px-3 py-1.5 text-xs font-semibold text-[#16866A] hover:bg-[#DCEBE2]/50 dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#42C99A] dark:hover:bg-[#344B40]/70 transition-colors"
                >
                  Access <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Add Resource Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#252B2A]/50 backdrop-blur-xs p-4 dark:bg-black/75">
          <div className="w-full max-w-lg rounded-2xl border border-[#DCEBE2] bg-white p-6 shadow-2xl dark:border-[#344B40] dark:bg-[#222A28]">
            <h3 className="text-xl font-bold text-[#252B2A] dark:text-[#F1F4F2] font-display">Add New Library Resource</h3>
            <p className="text-xs text-[#5D6B67] dark:text-[#9DB0AA] mt-1">Save a textbook link or research paper to your digital library.</p>

            <form onSubmit={handleAddResource} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#252B2A] dark:text-[#F1F4F2] mb-1">Resource Title</label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Advanced Calculus"
                  className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2.5 text-sm text-[#252B2A] placeholder:text-[#8E9B97] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#6E817B] dark:focus:border-[#42C99A]"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#252B2A] dark:text-[#F1F4F2] mb-1">Author / Source</label>
                  <input
                    type="text"
                    value={newAuthor}
                    onChange={(e) => setNewAuthor(e.target.value)}
                    placeholder="e.g. James Stewart"
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2.5 text-sm text-[#252B2A] placeholder:text-[#8E9B97] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#6E817B] dark:focus:border-[#42C99A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#252B2A] dark:text-[#F1F4F2] mb-1">Subject</label>
                  <input
                    type="text"
                    value={newSubject}
                    onChange={(e) => setNewSubject(e.target.value)}
                    placeholder="e.g. Mathematics"
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2.5 text-sm text-[#252B2A] placeholder:text-[#8E9B97] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#6E817B] dark:focus:border-[#42C99A]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#252B2A] dark:text-[#F1F4F2] mb-1">Resource Type</label>
                  <select
                    value={newType}
                    onChange={(e) => setNewType(e.target.value as LibraryResource["type"])}
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                  >
                    <option value="Textbook">Textbook</option>
                    <option value="Research Paper">Research Paper</option>
                    <option value="Online Course">Online Course</option>
                    <option value="Lecture Notes">Lecture Notes</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#252B2A] dark:text-[#F1F4F2] mb-1">URL / Link</label>
                  <input
                    type="url"
                    value={newLink}
                    onChange={(e) => setNewLink(e.target.value)}
                    placeholder="https://..."
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2.5 text-sm text-[#252B2A] placeholder:text-[#8E9B97] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#6E817B] dark:focus:border-[#42C99A]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#252B2A] dark:text-[#F1F4F2] mb-1">Description</label>
                <textarea
                  rows={3}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Brief summary of what this resource covers..."
                  className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2.5 text-sm text-[#252B2A] placeholder:text-[#8E9B97] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#6E817B] dark:focus:border-[#42C99A]"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#DCEBE2] dark:border-[#344B40]">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-[#5D6B67] hover:bg-[#F7F8F5] dark:text-[#9DB0AA] dark:hover:bg-[#171C1B] dark:hover:text-[#F1F4F2]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#16866A] px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-[#126F57] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589]"
                >
                  Save Resource
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
