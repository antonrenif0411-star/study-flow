import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Pencil,
  Plus,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import {
  deleteStudentExpense,
  fetchStudentExpenses,
  saveStudentExpense,
} from "../studyFlowCloud";
import type { ExpenseCategory, StudentExpense } from "../types";

interface ExpenseTrackerProps {
  cloudUid: string | null;
}

const LOCAL_EXPENSES_KEY = "studyflow_expenses_v1";
const LOCAL_BUDGET_KEY = "studyflow_monthly_budget_v1";

const CATEGORIES: ExpenseCategory[] = [
  "Books & Study",
  "Food & Mess",
  "Transport",
  "Hostel & Rent",
  "Tech & Supplies",
  "Other",
];

function getTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatMoney(val: number): string {
  return `$${val.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function ExpenseTracker({ cloudUid }: ExpenseTrackerProps) {
  const [expenses, setExpenses] = useState<StudentExpense[]>([]);
  const [monthlyBudget, setMonthlyBudget] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(LOCAL_BUDGET_KEY));
      return Number.isFinite(saved) && saved > 0 ? saved : 600;
    } catch {
      return 600;
    }
  });
  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState(String(monthlyBudget));

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"All" | ExpenseCategory>("All");

  const [showModal, setShowModal] = useState(false);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<ExpenseCategory>("Books & Study");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(getTodayIso());
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      if (!cloudUid) {
        try {
          const raw = localStorage.getItem(LOCAL_EXPENSES_KEY);
          if (raw) {
            const parsed = JSON.parse(raw) as StudentExpense[];
            if (active && Array.isArray(parsed)) setExpenses(parsed);
          }
        } catch {
          // ignore
        } finally {
          if (active) setLoading(false);
        }
        return;
      }

      try {
        const list = await fetchStudentExpenses(cloudUid);
        if (active) setExpenses(list);
      } catch (err) {
        console.error(err);
        if (active) setError("Could not load expense records.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [cloudUid]);

  function persistLocal(next: StudentExpense[]) {
    if (!cloudUid) {
      try {
        localStorage.setItem(LOCAL_EXPENSES_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
    }
  }

  const currentMonthPrefix = getTodayIso().slice(0, 7);

  const stats = useMemo(() => {
    const monthlyItems = expenses.filter((e) =>
      e.date.startsWith(currentMonthPrefix)
    );
    const monthlySpent = monthlyItems.reduce((sum, e) => sum + e.amount, 0);
    const remaining = monthlyBudget - monthlySpent;
    const byCat: Record<string, number> = {};
    for (const item of monthlyItems) {
      byCat[item.category] = (byCat[item.category] || 0) + item.amount;
    }
    const topCategory =
      Object.entries(byCat).sort((a, b) => b[1] - a[1])[0]?.[0] || "None";
    const usedPct = monthlyBudget
      ? Math.min(100, Math.round((monthlySpent / monthlyBudget) * 100))
      : 0;
    return {
      monthlySpent,
      remaining,
      topCategory,
      usedPct,
      totalCount: expenses.length,
    };
  }, [expenses, monthlyBudget, currentMonthPrefix]);

  const filtered = useMemo(
    () =>
      expenses.filter(
        (item) => categoryFilter === "All" || item.category === categoryFilter
      ),
    [expenses, categoryFilter]
  );

  function handleSaveBudget(e: FormEvent) {
    e.preventDefault();
    const parsed = Math.max(10, Math.min(1000000, Number(budgetDraft) || 600));
    setMonthlyBudget(parsed);
    try {
      localStorage.setItem(LOCAL_BUDGET_KEY, String(parsed));
    } catch {
      // ignore
    }
    setEditingBudget(false);
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!title.trim() || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      return;
    }
    setSaving(true);
    setError("");
    const now = new Date().toISOString();

    if (!cloudUid) {
      const localItem: StudentExpense = {
        id: `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: title.trim(),
        category,
        amount: Math.round(numericAmount * 100) / 100,
        date: date || getTodayIso(),
        notes: notes.trim(),
        createdAt: now,
        updatedAt: now,
      };
      const next = [localItem, ...expenses].sort((a, b) =>
        b.date.localeCompare(a.date)
      );
      setExpenses(next);
      persistLocal(next);
      setTitle("");
      setAmount("");
      setNotes("");
      setShowModal(false);
      setSaving(false);
      return;
    }

    try {
      const saved = await saveStudentExpense(cloudUid, {
        title: title.trim(),
        category,
        amount: numericAmount,
        date: date || getTodayIso(),
        notes: notes.trim(),
      });
      setExpenses((prev) =>
        [saved, ...prev].sort((a, b) => b.date.localeCompare(a.date))
      );
      setTitle("");
      setAmount("");
      setNotes("");
      setShowModal(false);
    } catch (err) {
      console.error(err);
      setError("Could not save expense.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!cloudUid) {
      const next = expenses.filter((e) => e.id !== id);
      setExpenses(next);
      persistLocal(next);
      return;
    }
    try {
      await deleteStudentExpense(cloudUid, id);
      setExpenses((prev) => prev.filter((e) => e.id !== id));
    } catch (err) {
      console.error(err);
      setError("Could not delete expense.");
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

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="frosted-panel rounded-3xl p-5">
          <p className="text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
            This Month Spent
          </p>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#252B2A] tabular-nums dark:text-[#F1F4F2]">
            {formatMoney(stats.monthlySpent)}
          </p>
        </div>

        <div className="frosted-panel rounded-3xl p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
              Monthly Budget
            </p>
            <button
              type="button"
              onClick={() => {
                setBudgetDraft(String(monthlyBudget));
                setEditingBudget((v) => !v);
              }}
              aria-label="Edit monthly budget"
              className="rounded-lg p-1 text-[#5D6B67] hover:bg-[#DCEBE2]/60 hover:text-[#16866A] dark:text-[#9DB0AA] dark:hover:bg-[#344B40] dark:hover:text-[#42C99A]"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          </div>
          {editingBudget ? (
            <form
              onSubmit={handleSaveBudget}
              className="mt-2 flex items-center gap-1.5"
            >
              <input
                type="number"
                min={10}
                step="10"
                value={budgetDraft}
                onChange={(e) => setBudgetDraft(e.target.value)}
                className="w-24 rounded-lg border border-[#DCEBE2] bg-[#F7F8F5] px-2 py-1 text-sm font-bold text-[#252B2A] tabular-nums dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]"
              />
              <button
                type="submit"
                className="rounded-lg bg-[#16866A] px-2.5 py-1 text-xs font-semibold text-white dark:bg-[#42C99A] dark:text-[#171C1B]"
              >
                Save
              </button>
            </form>
          ) : (
            <p className="mt-2 font-display text-3xl font-extrabold text-[#16866A] tabular-nums dark:text-[#42C99A]">
              {formatMoney(monthlyBudget)}
            </p>
          )}
        </div>

        <div className="frosted-panel rounded-3xl p-5">
          <p className="text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
            Remaining Allowance
          </p>
          <p
            className={`mt-2 font-display text-3xl font-extrabold tabular-nums ${
              stats.remaining >= 0
                ? "text-[#16866A] dark:text-[#42C99A]"
                : "text-rose-600 dark:text-rose-400"
            }`}
          >
            {formatMoney(stats.remaining)}
          </p>
        </div>

        <div className="frosted-panel rounded-3xl p-5">
          <p className="text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
            Top Category
          </p>
          <p className="mt-2 truncate font-display text-xl font-extrabold text-[#9C7A2F] dark:text-[#D5B46A]">
            {stats.topCategory}
          </p>
        </div>
      </div>

      {/* Budget Progress + Ledger */}
      <div className="frosted-panel rounded-3xl p-6">
        <div className="mb-5">
          <div className="mb-1.5 flex items-center justify-between text-xs font-semibold">
            <span className="text-[#5D6B67] dark:text-[#9DB0AA]">
              Monthly Budget Utilization
            </span>
            <span className="text-[#252B2A] tabular-nums dark:text-[#F1F4F2]">
              {stats.usedPct}%
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#DCEBE2] dark:bg-[#171C1B]">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                stats.remaining < 0
                  ? "bg-rose-500"
                  : stats.usedPct > 80
                    ? "bg-[#D5B46A]"
                    : "bg-[#16866A] dark:bg-[#42C99A]"
              }`}
              style={{ width: `${stats.usedPct}%` }}
            />
          </div>
        </div>

        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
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

          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[#16866A] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#126F58] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#5AD8AB] whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Log Expense
          </button>
        </div>

        {loading ? (
          <div className="space-y-2.5">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-14 animate-pulse rounded-2xl bg-[#DCEBE2]/55 dark:bg-[#344B40]/45"
              />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#DCEBE2] bg-[#F7F8F5] py-12 text-center dark:border-[#344B40] dark:bg-[#171C1B]/60">
            <Wallet className="mx-auto h-8 w-8 text-[#16866A] dark:text-[#42C99A]" />
            <p className="mt-2 text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
              No expenses recorded yet
            </p>
            <p className="mt-1 text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
              Log textbooks, hostel fees, mess meals, or daily commute spending to stay on budget.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] border-collapse">
              <thead>
                <tr className="border-b border-[#DCEBE2]/80 text-left text-[11px] font-semibold tracking-wide text-[#5D6B67] uppercase dark:border-[#344B40]/60 dark:text-[#9DB0AA]">
                  <th className="py-3 pr-4">Description</th>
                  <th className="py-3 pr-4">Category</th>
                  <th className="py-3 pr-4">Date</th>
                  <th className="py-3 text-right">Amount</th>
                  <th className="w-10 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCEBE2]/70 dark:divide-[#344B40]/50">
                {filtered.map((item) => (
                  <tr
                    key={item.id}
                    className="transition-colors hover:bg-[#F7F8F5]/80 dark:hover:bg-[#171C1B]/50"
                  >
                    <td className="py-3 pr-4">
                      <p className="text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                        {item.title}
                      </p>
                      {item.notes && (
                        <p className="mt-0.5 text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
                          {item.notes}
                        </p>
                      )}
                    </td>
                    <td className="py-3 pr-4 text-xs font-medium text-[#16866A] dark:text-[#42C99A]">
                      {item.category}
                    </td>
                    <td className="py-3 pr-4 text-xs text-[#5D6B67] tabular-nums dark:text-[#9DB0AA]">
                      {item.date}
                    </td>
                    <td className="py-3 text-right font-mono text-sm font-bold text-[#252B2A] tabular-nums dark:text-[#F1F4F2]">
                      {formatMoney(item.amount)}
                    </td>
                    <td className="py-3 pl-2 text-right">
                      <button
                        type="button"
                        onClick={() => void handleDelete(item.id)}
                        aria-label={`Delete ${item.title}`}
                        className="rounded-lg p-1.5 text-[#5D6B67] hover:bg-rose-50 hover:text-rose-600 dark:text-[#9DB0AA] dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Log Expense Modal */}
      {showModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="log-expense-title"
        >
          <div className="frosted-panel w-full max-w-md rounded-3xl p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2
                id="log-expense-title"
                className="text-lg font-bold text-[#252B2A] dark:text-[#F1F4F2]"
              >
                Log Student Expense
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
                  Expense Title
                </label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Linear Algebra Workbook"
                  className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
                    Amount ($)
                  </label>
                  <input
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="24.50"
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] tabular-nums focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
                    Date
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2.5 text-sm text-[#252B2A] tabular-nums focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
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
                  Notes (optional)
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Campus store receipt..."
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
                  {saving ? "Saving..." : "Save Expense"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
