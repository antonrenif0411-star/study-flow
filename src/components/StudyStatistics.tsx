import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Plus,
  Target,
  TrendingUp,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fetchCloudCourses, fetchCloudFocusStats } from "../cloudSync";
import {
  createFocusLog,
  fetchAssignments,
  fetchAttendance,
  fetchFocusLogs,
  fetchStudyGoals,
} from "../studyFlowCloud";
import type {
  AssignmentItem,
  AttendanceRecord,
  CourseGrade,
  FocusLog,
  FocusStats,
  StudyGoal,
  Task,
} from "../types";

interface StudyStatisticsProps {
  cloudUid: string | null;
  tasks: Task[];
}

function formatDayShort(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", { weekday: "short" });
}

function isoDaysAgo(offset: number): string {
  const d = new Date();
  d.setDate(d.getDate() - offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

const CHART_COLORS = ["#16866A", "#42C99A", "#D5B46A", "#2C9B7C", "#E0C47F", "#65D3AD"];

export default function StudyStatistics({ cloudUid, tasks }: StudyStatisticsProps) {
  const [focusStats, setFocusStats] = useState<FocusStats | null>(null);
  const [focusLogs, setFocusLogs] = useState<FocusLog[]>([]);
  const [assignments, setAssignments] = useState<AssignmentItem[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [courses, setCourses] = useState<CourseGrade[]>([]);
  const [goals, setGoals] = useState<StudyGoal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Quick study log form
  const [logMinutes, setLogMinutes] = useState(45);
  const [logSubject, setLogSubject] = useState("");
  const [logDate, setLogDate] = useState(() => isoDaysAgo(0));
  const [savingLog, setSavingLog] = useState(false);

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
        const [fStats, fLogs, asgs, atts, crs, gls] = await Promise.all([
          fetchCloudFocusStats(cloudUid, isoDaysAgo(0)),
          fetchFocusLogs(cloudUid),
          fetchAssignments(cloudUid),
          fetchAttendance(cloudUid),
          fetchCloudCourses(cloudUid),
          fetchStudyGoals(cloudUid),
        ]);
        if (active) {
          setFocusStats(fStats);
          setFocusLogs(fLogs);
          setAssignments(asgs);
          setAttendance(atts);
          setCourses(crs);
          setGoals(gls);
        }
      } catch (err) {
        console.error(err);
        if (active) setError("Could not load full study analytics from Cloud.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [cloudUid]);

  const weeklyActivity = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const iso = isoDaysAgo(6 - i);
      const mins = focusLogs
        .filter((l) => l.date === iso)
        .reduce((acc, l) => acc + l.minutes, 0);
      return {
        date: iso,
        day: formatDayShort(iso),
        hours: Math.round((mins / 60) * 10) / 10,
        minutes: mins,
      };
    });
  }, [focusLogs]);

  const totalStudyMinutes = useMemo(() => {
    const loggedMins = focusLogs.reduce((acc, l) => acc + l.minutes, 0);
    return loggedMins + (focusStats?.totalMinutes || 0);
  }, [focusLogs, focusStats]);

  const subjectProgress = useMemo(() => {
    const map = new Map<string, { total: number; done: number; minutes: number }>();
    tasks.forEach((t) => {
      const key = t.course.trim() || "General";
      const cur = map.get(key) || { total: 0, done: 0, minutes: 0 };
      cur.total += 1;
      if (t.completed) cur.done += 1;
      map.set(key, cur);
    });
    assignments.forEach((a) => {
      const key = a.subject.trim() || "General";
      const cur = map.get(key) || { total: 0, done: 0, minutes: 0 };
      cur.total += 1;
      if (a.completed) cur.done += 1;
      map.set(key, cur);
    });
    focusLogs.forEach((l) => {
      const key = l.subject.trim() || "General";
      const cur = map.get(key) || { total: 0, done: 0, minutes: 0 };
      cur.minutes += l.minutes;
      map.set(key, cur);
    });
    return Array.from(map.entries())
      .map(([name, v]) => ({
        name: name.length > 16 ? `${name.slice(0, 14)}…` : name,
        fullName: name,
        completion: v.total ? Math.round((v.done / v.total) * 100) : 0,
        hours: Math.round((v.minutes / 60) * 10) / 10,
      }))
      .slice(0, 6);
  }, [tasks, assignments, focusLogs]);

  const completedAssignments = assignments.filter((a) => a.completed).length;
  const completedTasks = tasks.filter((t) => t.completed).length;
  const attendancePct = attendance.length
    ? Math.round(
        (attendance.filter((a) => a.status !== "Absent").length / attendance.length) * 100
      )
    : 0;
  const avgScore = courses.length
    ? Math.round(courses.reduce((acc, c) => acc + c.score, 0) / courses.length)
    : 0;
  const goalsDone = goals.filter((g) => g.completed).length;

  async function handleLogStudy(e: FormEvent) {
    e.preventDefault();
    if (!cloudUid || logMinutes < 1) return;
    setSavingLog(true);
    setError("");
    try {
      const saved = await createFocusLog(cloudUid, {
        date: logDate,
        minutes: Number(logMinutes),
        subject: logSubject.trim() || "General",
      });
      setFocusLogs((prev) => [saved, ...prev]);
      setLogSubject("");
    } catch (err) {
      console.error(err);
      setError("Could not log study session.");
    } finally {
      setSavingLog(false);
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

      {/* KPI Row */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="frosted-panel rounded-3xl p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-[#252B2A]/60 dark:text-[#9DB0AA]">Total Study Hours</p>
            <Clock className="h-4 w-4 text-[#16866A] dark:text-[#42C99A]" />
          </div>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#252B2A] tabular-nums dark:text-[#F1F4F2]">
            {(totalStudyMinutes / 60).toFixed(1)}h
          </p>
          <p className="mt-1 text-xs text-[#252B2A]/60 tabular-nums dark:text-[#9DB0AA]">
            {focusLogs.length} logged sessions
          </p>
        </div>

        <div className="frosted-panel rounded-3xl p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-[#252B2A]/60 dark:text-[#9DB0AA]">Assignments Done</p>
            <CheckCircle2 className="h-4 w-4 text-[#16866A] dark:text-[#42C99A]" />
          </div>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#16866A] tabular-nums dark:text-[#42C99A]">
            {completedAssignments}/{assignments.length}
          </p>
          <p className="mt-1 text-xs text-[#252B2A]/60 tabular-nums dark:text-[#9DB0AA]">
            +{completedTasks} tasks completed
          </p>
        </div>

        <div className="frosted-panel rounded-3xl p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-[#252B2A]/60 dark:text-[#9DB0AA]">Goals Achieved</p>
            <Target className="h-4 w-4 text-[#16866A] dark:text-[#42C99A]" />
          </div>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#16866A] tabular-nums dark:text-[#42C99A]">
            {goalsDone}/{goals.length}
          </p>
          <p className="mt-1 text-xs text-[#252B2A]/60 tabular-nums dark:text-[#9DB0AA]">
            Attendance: {attendancePct}%
          </p>
        </div>

        <div className="frosted-panel rounded-3xl p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-[#252B2A]/60 dark:text-[#9DB0AA]">Avg Course Score</p>
            <TrendingUp className="h-4 w-4 text-[#D5B46A]" />
          </div>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#9A7B36] tabular-nums dark:text-[#D5B46A]">
            {avgScore}%
          </p>
          <p className="mt-1 text-xs text-[#252B2A]/60 tabular-nums dark:text-[#9DB0AA]">
            Across {courses.length} courses
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="frosted-panel rounded-3xl p-6 lg:col-span-7">
          <h2 className="text-lg font-bold text-[#252B2A] dark:text-[#F1F4F2]">
            Weekly Learning Activity
          </h2>
          <p className="mt-0.5 text-xs text-[#252B2A]/65 dark:text-[#9DB0AA]">
            Real study hours logged over the last 7 days
          </p>
          {loading ? (
            <div className="mt-5 h-64 animate-pulse rounded-2xl bg-[#DCEBE2]/60 dark:bg-[#344B40]/50" />
          ) : (
            <div className="mt-5 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={weeklyActivity} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="studyAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#16866A" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#D5B46A" stopOpacity={0.04} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--sf-chart-grid)" />
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: "var(--sf-chart-tick)" }} />
                  <YAxis tick={{ fontSize: 11, fill: "var(--sf-chart-tick)" }} unit="h" />
                  <Tooltip
                    formatter={(val) => [`${String(val ?? 0)} hrs`, "Study Time"]}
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
                  <Area
                    type="monotone"
                    dataKey="hours"
                    stroke="var(--sf-primary)"
                    strokeWidth={2.5}
                    fill="url(#studyAreaGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Log Session Card */}
        <div className="frosted-panel rounded-3xl p-6 lg:col-span-5">
          <h2 className="text-lg font-bold text-[#252B2A] dark:text-[#F1F4F2]">Log Study Session</h2>
          <p className="mt-0.5 text-xs text-[#252B2A]/65 dark:text-[#9DB0AA]">
            Track focused study time to update your weekly chart instantly.
          </p>
          <form onSubmit={handleLogStudy} className="mt-5 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                Subject
              </label>
              <input
                value={logSubject}
                onChange={(e) => setLogSubject(e.target.value)}
                placeholder="e.g. Data Structures"
                className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:bg-white focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                  Duration (mins)
                </label>
                <input
                  type="number"
                  min={5}
                  max={480}
                  required
                  value={logMinutes}
                  onChange={(e) => setLogMinutes(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:bg-white focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                  Date
                </label>
                <input
                  type="date"
                  required
                  value={logDate}
                  onChange={(e) => setLogDate(e.target.value)}
                  className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:bg-white focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={savingLog}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#16866A] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#126D56] disabled:opacity-60 dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#56D4A8]"
            >
              <Plus className="h-4 w-4" />
              {savingLog ? "Saving..." : "Log Session"}
            </button>
          </form>
        </div>
      </div>

      {/* Subject-Wise Progress */}
      <div className="frosted-panel rounded-3xl p-6">
        <h2 className="text-lg font-bold text-[#252B2A] dark:text-[#F1F4F2]">
          Subject-Wise Completion Progress
        </h2>
        <p className="mt-0.5 text-xs text-[#252B2A]/65 dark:text-[#9DB0AA]">
          Combined completion across tasks and college assignments
        </p>

        {subjectProgress.length === 0 ? (
          <p className="py-12 text-center text-sm text-[#252B2A]/65 dark:text-[#9DB0AA]">
            Add tasks, assignments, or study logs to see subject-wise analytics.
          </p>
        ) : (
          <div className="mt-5 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={subjectProgress} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--sf-chart-grid)" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: "var(--sf-chart-tick)" }} />
                <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: "var(--sf-chart-tick)" }} />
                <Tooltip
                  formatter={(val) => [`${String(val ?? 0)}%`, "Completed"]}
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
                <Bar dataKey="completion" radius={[8, 8, 0, 0]} maxBarSize={48}>
                  {subjectProgress.map((item, idx) => (
                    <Cell key={item.fullName} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}
