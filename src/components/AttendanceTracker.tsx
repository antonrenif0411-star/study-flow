import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Plus,
  Trash2,
  XCircle,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  deleteAttendanceRecord,
  fetchAttendance,
  saveAttendanceRecord,
} from "../studyFlowCloud";
import type { AttendanceRecord, AttendanceStatus } from "../types";

interface AttendanceTrackerProps {
  cloudUid: string | null;
}

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

export default function AttendanceTracker({ cloudUid }: AttendanceTrackerProps) {
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [subject, setSubject] = useState("");
  const [date, setDate] = useState(todayIso);
  const [status, setStatus] = useState<AttendanceStatus>("Present");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [filterSubject, setFilterSubject] = useState("All");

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
        const list = await fetchAttendance(cloudUid);
        if (active) setRecords(list);
      } catch (err) {
        console.error(err);
        if (active) setError("Could not load attendance records from Cloud.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [cloudUid]);

  const subjectStats = useMemo(() => {
    const map = new Map<string, { present: number; absent: number; late: number; total: number }>();
    records.forEach((r) => {
      const key = r.subject.trim() || "General";
      const cur = map.get(key) || { present: 0, absent: 0, late: 0, total: 0 };
      cur.total += 1;
      if (r.status === "Present") cur.present += 1;
      else if (r.status === "Absent") cur.absent += 1;
      else cur.late += 1;
      map.set(key, cur);
    });
    return Array.from(map.entries())
      .map(([name, s]) => ({
        name,
        ...s,
        percentage: s.total ? Math.round(((s.present + s.late * 0.5) / s.total) * 100) : 0,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [records]);

  const overall = useMemo(() => {
    const total = records.length;
    const present = records.filter((r) => r.status === "Present").length;
    const late = records.filter((r) => r.status === "Late").length;
    const absent = records.filter((r) => r.status === "Absent").length;
    const pct = total ? Math.round(((present + late * 0.5) / total) * 100) : 0;
    return { total, present, late, absent, pct };
  }, [records]);

  const filteredRecords = useMemo(
    () =>
      records.filter(
        (r) => filterSubject === "All" || r.subject === filterSubject
      ),
    [records, filterSubject]
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!cloudUid || !subject.trim()) return;
    setSaving(true);
    setError("");
    try {
      const saved = await saveAttendanceRecord(cloudUid, {
        subject: subject.trim(),
        date,
        status,
        note: note.trim(),
      });
      setRecords((prev) => [saved, ...prev]);
      setNote("");
    } catch (err) {
      console.error(err);
      setError("Could not save attendance record.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!cloudUid) return;
    setError("");
    try {
      await deleteAttendanceRecord(cloudUid, id);
      setRecords((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      console.error(err);
      setError("Could not delete attendance record.");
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

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="frosted-panel rounded-3xl p-5">
          <p className="text-xs font-semibold text-[#252B2A]/60 dark:text-[#9DB0AA]">Overall Attendance</p>
          <p className={`mt-2 font-display text-3xl font-extrabold tabular-nums ${overall.pct >= 75 ? "text-[#16866A] dark:text-[#42C99A]" : overall.total === 0 ? "text-[#252B2A] dark:text-[#F1F4F2]" : "text-rose-600 dark:text-rose-400"}`}>
            {overall.pct}%
          </p>
          <p className="mt-1 text-xs text-[#252B2A]/60 dark:text-[#9DB0AA]">
            {overall.total === 0 ? "Log your first class" : overall.pct >= 75 ? "Above 75% target" : "Below 75% target"}
          </p>
        </div>
        <div className="frosted-panel rounded-3xl p-5">
          <p className="text-xs font-semibold text-[#252B2A]/60 dark:text-[#9DB0AA]">Present</p>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#16866A] tabular-nums dark:text-[#42C99A]">
            {overall.present}
          </p>
          <p className="mt-1 text-xs text-[#252B2A]/60 dark:text-[#9DB0AA]">Classes attended</p>
        </div>
        <div className="frosted-panel rounded-3xl p-5">
          <p className="text-xs font-semibold text-[#252B2A]/60 dark:text-[#9DB0AA]">Absent</p>
          <p className="mt-2 font-display text-3xl font-extrabold text-rose-600 tabular-nums dark:text-rose-400">
            {overall.absent}
          </p>
          <p className="mt-1 text-xs text-[#252B2A]/60 dark:text-[#9DB0AA]">Classes missed</p>
        </div>
        <div className="frosted-panel rounded-3xl p-5">
          <p className="text-xs font-semibold text-[#252B2A]/60 dark:text-[#9DB0AA]">Late</p>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#9A7B36] tabular-nums dark:text-[#D5B46A]">
            {overall.late}
          </p>
          <p className="mt-1 text-xs text-[#252B2A]/60 dark:text-[#9DB0AA]">Counted as 50% credit</p>
        </div>
      </div>

      {/* Add Form + Visualization */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="frosted-panel rounded-3xl p-6 lg:col-span-5">
          <h2 className="text-lg font-bold text-[#252B2A] dark:text-[#F1F4F2]">Mark Daily Attendance</h2>
          <p className="mt-0.5 text-xs text-[#252B2A]/65 dark:text-[#9DB0AA]">
            Record today&apos;s lecture attendance to update subject stats automatically.
          </p>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                Subject
              </label>
              <input
                required
                list="attendance-subjects"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. Calculus II"
                className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:bg-white focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
              />
              <datalist id="attendance-subjects">
                {subjectStats.map((s) => (
                  <option key={s.name} value={s.name} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                Date
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:bg-white focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                Status
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(["Present", "Absent", "Late"] as AttendanceStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatus(st)}
                    className={`rounded-xl border py-2 text-xs font-semibold transition-all ${
                      status === st
                        ? st === "Present"
                          ? "border-[#16866A] bg-[#DCEBE2] text-[#16866A] dark:border-[#42C99A] dark:bg-[#344B40] dark:text-[#42C99A]"
                          : st === "Absent"
                          ? "border-rose-400 bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                          : "border-[#D5B46A] bg-[#D5B46A]/20 text-[#9A7B36] dark:text-[#D5B46A]"
                        : "border-[#DCEBE2] bg-[#F7F8F5] text-[#252B2A]/75 hover:bg-white dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#9DB0AA]"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                Note (Optional)
              </label>
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Lab session"
                className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:bg-white focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#16866A] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#126D56] disabled:opacity-60 dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#56D4A8]"
            >
              <Plus className="h-4 w-4" />
              {saving ? "Saving..." : "Record Attendance"}
            </button>
          </form>
        </div>

        <div className="frosted-panel rounded-3xl p-6 lg:col-span-7">
          <h2 className="text-lg font-bold text-[#252B2A] dark:text-[#F1F4F2]">Subject-Wise Attendance</h2>
          <p className="mt-0.5 text-xs text-[#252B2A]/65 dark:text-[#9DB0AA]">
            Aim to keep every subject above 75%.
          </p>

          {loading ? (
            <div className="mt-6 h-56 animate-pulse rounded-2xl bg-[#DCEBE2]/60 dark:bg-[#344B40]/50" />
          ) : subjectStats.length === 0 ? (
            <div className="mt-6 flex h-56 flex-col items-center justify-center rounded-2xl border border-dashed border-[#DCEBE2] bg-[#F7F8F5] text-center dark:border-[#344B40] dark:bg-[#171C1B]/50">
              <CheckCircle2 className="h-7 w-7 text-[#16866A] dark:text-[#42C99A]" />
              <p className="mt-2 text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                No attendance data yet
              </p>
              <p className="mt-1 text-xs text-[#252B2A]/60 dark:text-[#9DB0AA]">
                Record your first class on the left to see charts and progress bars.
              </p>
            </div>
          ) : (
            <div className="mt-5 space-y-6">
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={subjectStats} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--sf-chart-grid)" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: "var(--sf-chart-tick)" }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "var(--sf-chart-tick)" }} unit="%" />
                    <Tooltip
                      formatter={(value) => [`${String(value ?? 0)}%`, "Attendance"]}
                      contentStyle={{
                        borderRadius: "12px",
                        border: "1px solid var(--sf-border)",
                        backgroundColor: "var(--sf-card)",
                        color: "var(--sf-text)",
                        fontSize: "12px",
                      }}
                      itemStyle={{ color: "var(--sf-text)" }}
                      labelStyle={{ color: "var(--sf-text-muted)", fontWeight: 600 }}
                    />
                    <Bar dataKey="percentage" radius={[8, 8, 0, 0]} maxBarSize={44}>
                      {subjectStats.map((entry) => (
                        <Cell
                          key={entry.name}
                          fill={entry.percentage >= 75 ? "#16866A" : entry.percentage >= 60 ? "#D5B46A" : "#fb7185"}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-3 border-t border-[#DCEBE2] pt-4 dark:border-[#344B40]">
                {subjectStats.map((item) => (
                  <div key={item.name} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs tabular-nums">
                      <span className="font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                        {item.name}
                      </span>
                      <span className="text-[#252B2A]/65 dark:text-[#9DB0AA]">
                        {item.present}P · {item.absent}A · {item.late}L ·{" "}
                        <strong className={item.percentage >= 75 ? "text-[#16866A] dark:text-[#42C99A]" : "text-rose-600 dark:text-rose-400"}>
                          {item.percentage}%
                        </strong>
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#DCEBE2] dark:bg-[#344B40]/60">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          item.percentage >= 75
                            ? "bg-gradient-to-r from-[#16866A] to-[#42C99A]"
                            : item.percentage >= 60
                            ? "bg-[#D5B46A]"
                            : "bg-gradient-to-r from-rose-400 to-pink-500"
                        }`}
                        style={{ width: `${item.percentage}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* History Log */}
      <div className="frosted-panel rounded-3xl p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-[#252B2A] dark:text-[#F1F4F2]">Attendance History</h2>
          <select
            aria-label="Filter history by subject"
            value={filterSubject}
            onChange={(e) => setFilterSubject(e.target.value)}
            className="rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-1.5 text-xs font-medium text-[#252B2A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]"
          >
            <option value="All">All Subjects</option>
            {subjectStats.map((s) => (
              <option key={s.name} value={s.name}>{s.name}</option>
            ))}
          </select>
        </div>

        {filteredRecords.length === 0 ? (
          <p className="py-8 text-center text-sm text-[#252B2A]/65 dark:text-[#9DB0AA]">
            No attendance entries match the current filter.
          </p>
        ) : (
          <div className="divide-y divide-[#DCEBE2]/70 border-t border-[#DCEBE2]/70 dark:divide-[#344B40] dark:border-[#344B40]">
            {filteredRecords.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                <div className="flex items-center gap-3 min-w-0">
                  {r.status === "Present" ? (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-[#16866A] dark:text-[#42C99A]" />
                  ) : r.status === "Absent" ? (
                    <XCircle className="h-5 w-5 shrink-0 text-rose-500" />
                  ) : (
                    <Clock className="h-5 w-5 shrink-0 text-[#D5B46A]" />
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                      {r.subject}
                    </p>
                    <p className="text-xs text-[#252B2A]/60 tabular-nums dark:text-[#9DB0AA]">
                      {r.date} · {r.status}
                      {r.note ? ` · ${r.note}` : ""}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(r.id)}
                  aria-label={`Delete ${r.subject} record`}
                  className="rounded-lg p-1.5 text-[#252B2A]/45 hover:bg-rose-50 hover:text-rose-600 dark:text-[#9DB0AA] dark:hover:bg-rose-950/40"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
