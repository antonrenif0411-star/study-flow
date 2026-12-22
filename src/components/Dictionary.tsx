import React, { useState } from "react";
import { BookMarked, Search, Sparkles, Check, Plus, BookOpen } from "lucide-react";

interface DictionaryTerm {
  id: string;
  term: string;
  subject: string;
  definition: string;
  formulaOrExample: string;
}

const INITIAL_TERMS: DictionaryTerm[] = [
  {
    id: "term-1",
    term: "Algorithm",
    subject: "Computer Science",
    definition: "A finite sequence of well-defined instructions, typically used to solve a class of specific problems or perform a computation.",
    formulaOrExample: "Example: Binary Search, Merge Sort, Dijkstra's shortest path.",
  },
  {
    id: "term-2",
    term: "Derivative",
    subject: "Mathematics",
    definition: "The instantaneous rate of change of a function with respect to one of its variables, representing the slope of the tangent line.",
    formulaOrExample: "Formula: df/dx = lim(h->0) [f(x+h) - f(x)] / h",
  },
  {
    id: "term-3",
    term: "Entanglement",
    subject: "Physics",
    definition: "A quantum phenomenon where two or more particles become interconnected such that the state of one instantaneously dictates the state of the other.",
    formulaOrExample: "Example: EPR Paradox, Quantum Cryptography and Teleportation.",
  },
  {
    id: "term-4",
    term: "Photosynthesis",
    subject: "Biology",
    definition: "The biochemical process by which plants and other organisms use sunlight to synthesize foods from carbon dioxide and water.",
    formulaOrExample: "Equation: 6CO2 + 6H2O + Light -> C6H12O6 + 6O2",
  },
  {
    id: "term-5",
    term: "Inflation",
    subject: "Economics",
    definition: "The general increase in prices and fall in the purchasing value of money over an economy-wide period.",
    formulaOrExample: "Formula: [(CPI in year 2 - CPI in year 1) / CPI in year 1] * 100",
  },
];

export default function Dictionary() {
  const [terms, setTerms] = useState<DictionaryTerm[]>(INITIAL_TERMS);
  const [search, setSearch] = useState("");
  const [selectedSubject, setSelectedSubject] = useState("All");
  const [showAddModal, setShowAddModal] = useState(false);

  // New term form
  const [newTerm, setNewTerm] = useState("");
  const [newSubject, setNewSubject] = useState("");
  const [newDef, setNewDef] = useState("");
  const [newExample, setNewExample] = useState("");

  const subjects = ["All", ...Array.from(new Set(terms.map((t) => t.subject)))];

  const filteredTerms = terms.filter((item) => {
    const matchesSearch = `${item.term} ${item.definition} ${item.formulaOrExample}`.toLowerCase().includes(search.toLowerCase());
    const matchesSubject = selectedSubject === "All" || item.subject === selectedSubject;
    return matchesSearch && matchesSubject;
  });

  function handleAddTerm(e: React.FormEvent) {
    e.preventDefault();
    if (!newTerm.trim() || !newDef.trim()) return;
    const newItem: DictionaryTerm = {
      id: `term-${Date.now()}`,
      term: newTerm.trim(),
      subject: newSubject.trim() || "General",
      definition: newDef.trim(),
      formulaOrExample: newExample.trim() || "Custom study term.",
    };
    setTerms([newItem, ...terms]);
    setShowAddModal(false);
    setNewTerm("");
    setNewSubject("");
    setNewDef("");
    setNewExample("");
  }

  return (
    <div className="space-y-6">
      <div className="frosted-panel rounded-3xl p-6 lg:p-8">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#DCEBE2] bg-[#DCEBE2]/70 px-3 py-1 text-xs font-semibold text-[#16866A] dark:border-[#344B40] dark:bg-[#344B40]/80 dark:text-[#42C99A]">
              <BookMarked className="h-3.5 w-3.5" /> Academic Glossary & Dictionary
            </div>
            <h2 className="mt-2 text-2xl font-bold text-[#252B2A] dark:text-[#F1F4F2] font-display">Study Dictionary & Terminology</h2>
            <p className="text-sm text-[#5D6B67] dark:text-[#9DB0AA]">Instantly lookup scientific terms, mathematical formulas, and academic definitions.</p>
          </div>

          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#16866A] px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#126F57] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589]"
          >
            <Plus className="h-4 w-4" /> Add Term
          </button>
        </div>

        {/* Search & Subject filter */}
        <div className="my-6 grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="relative md:col-span-8">
            <Search className="absolute left-3.5 top-3.5 h-4 w-4 text-[#5D6B67] dark:text-[#9DB0AA]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search terms, definitions, or formulas..."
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

        {/* Dictionary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filteredTerms.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl border border-[#DCEBE2] bg-[#F7F8F5] p-6 transition-all hover:border-[#16866A]/50 dark:border-[#344B40] dark:bg-[#171C1B] dark:hover:border-[#42C99A]/50 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-4">
                  <h3 className="text-xl font-bold font-display text-[#16866A] dark:text-[#42C99A]">{item.term}</h3>
                  <span className="rounded-md bg-[#DCEBE2] px-2.5 py-1 text-[10px] font-bold text-[#16866A] border border-[#16866A]/20 uppercase tracking-wider dark:bg-[#344B40] dark:text-[#42C99A] dark:border-[#42C99A]/25">
                    {item.subject}
                  </span>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-[#5D6B67] dark:text-[#9DB0AA]">{item.definition}</p>
              </div>

              <div className="mt-5 pt-3 border-t border-[#DCEBE2] dark:border-[#344B40] text-xs text-[#9C7A2F] dark:text-[#D5B46A] font-mono">
                {item.formulaOrExample}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Add Term Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#252B2A]/50 backdrop-blur-xs p-4 dark:bg-black/75">
          <div className="w-full max-w-lg rounded-2xl border border-[#DCEBE2] bg-white p-6 shadow-2xl dark:border-[#344B40] dark:bg-[#222A28]">
            <h3 className="text-xl font-bold text-[#252B2A] dark:text-[#F1F4F2] font-display">Add Academic Term</h3>
            <p className="text-xs text-[#5D6B67] dark:text-[#9DB0AA] mt-1">Save a new word or formula to your study dictionary.</p>

            <form onSubmit={handleAddTerm} className="mt-5 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#252B2A] dark:text-[#F1F4F2] mb-1">Term / Keyword</label>
                  <input
                    type="text"
                    required
                    value={newTerm}
                    onChange={(e) => setNewTerm(e.target.value)}
                    placeholder="e.g. Entropy"
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2.5 text-sm text-[#252B2A] placeholder:text-[#8E9B97] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#6E817B] dark:focus:border-[#42C99A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#252B2A] dark:text-[#F1F4F2] mb-1">Subject</label>
                  <input
                    type="text"
                    value={newSubject}
                    onChange={(e) => setNewSubject(e.target.value)}
                    placeholder="e.g. Physics"
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2.5 text-sm text-[#252B2A] placeholder:text-[#8E9B97] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#6E817B] dark:focus:border-[#42C99A]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#252B2A] dark:text-[#F1F4F2] mb-1">Definition</label>
                <textarea
                  rows={3}
                  required
                  value={newDef}
                  onChange={(e) => setNewDef(e.target.value)}
                  placeholder="Clear academic definition..."
                  className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2.5 text-sm text-[#252B2A] placeholder:text-[#8E9B97] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#6E817B] dark:focus:border-[#42C99A]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#252B2A] dark:text-[#F1F4F2] mb-1">Formula or Example</label>
                <input
                  type="text"
                  value={newExample}
                  onChange={(e) => setNewExample(e.target.value)}
                  placeholder="e.g. S = k ln W"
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
                  Save Term
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
