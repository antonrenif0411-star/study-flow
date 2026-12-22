import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Calendar,
  Check,
  FolderKanban,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import {
  deleteAcademicProject,
  fetchAcademicProjects,
  saveAcademicProject,
} from "../studyFlowCloud";
import type { AcademicProject, ProjectMilestone, ProjectStatus } from "../types";

interface ProjectTrackerProps {
  cloudUid: string | null;
}

const LOCAL_STORAGE_KEY = "studyflow_projects_v1";

const STATUSES: ProjectStatus[] = ["Planning", "In Progress", "Review", "Completed"];

export default function ProjectTracker({ cloudUid }: ProjectTrackerProps) {
  const [projects, setProjects] = useState<AcademicProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusFilter, setStatusFilter] = useState<"All" | ProjectStatus>("All");
  const [milestoneInputs, setMilestoneInputs] = useState<Record<string, string>>({});

  const [showModal, setShowModal] = useState(false);
  const [title, setTitle] = useState("");
  const [course, setCourse] = useState("");
  const [status, setStatus] = useState<ProjectStatus>("In Progress");
  const [dueDate, setDueDate] = useState("");
  const [description, setDescription] = useState("");
  const [initialMilestones, setInitialMilestones] = useState(
    "Research & outline\nCore implementation\nFinal slides & report"
  );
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
            const parsed = JSON.parse(raw) as AcademicProject[];
            if (active && Array.isArray(parsed)) setProjects(parsed);
          }
        } catch {
          // ignore corrupted storage
        } finally {
          if (active) setLoading(false);
        }
        return;
      }

      try {
        const list = await fetchAcademicProjects(cloudUid);
        if (active) setProjects(list);
      } catch (err) {
        console.error(err);
        if (active) setError("Could not load projects from Cloud.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [cloudUid]);

  function persistLocal(next: AcademicProject[]) {
    if (!cloudUid) {
      try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
    }
  }

  const filtered = useMemo(
    () =>
      projects.filter((p) => statusFilter === "All" || p.status === statusFilter),
    [projects, statusFilter]
  );

  const metrics = useMemo(() => {
    const activeCount = projects.filter(
      (p) => p.status === "In Progress" || p.status === "Review"
    ).length;
    const completedCount = projects.filter((p) => p.status === "Completed").length;
    const allMilestones = projects.flatMap((p) => p.milestones);
    const doneMilestones = allMilestones.filter((m) => m.done).length;
    const milestonePct = allMilestones.length
      ? Math.round((doneMilestones / allMilestones.length) * 100)
      : 0;
    return {
      total: projects.length,
      activeCount,
      completedCount,
      milestonePct,
    };
  }, [projects]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    setError("");
    const parsedMilestones: ProjectMilestone[] = initialMilestones
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 20)
      .map((line, idx) => ({
        id: `ms-${Date.now()}-${idx}`,
        title: line.slice(0, 140),
        done: false,
      }));
    const now = new Date().toISOString();

    if (!cloudUid) {
      const localItem: AcademicProject = {
        id: `prj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: title.trim(),
        course: course.trim() || "General",
        status,
        dueDate,
        description: description.trim(),
        milestones: parsedMilestones,
        createdAt: now,
        updatedAt: now,
      };
      const next = [localItem, ...projects];
      setProjects(next);
      persistLocal(next);
      setTitle("");
      setCourse("");
      setDueDate("");
      setDescription("");
      setShowModal(false);
      setSaving(false);
      return;
    }

    try {
      const saved = await saveAcademicProject(cloudUid, {
        title: title.trim(),
        course: course.trim() || "General",
        status,
        dueDate,
        description: description.trim(),
        milestones: parsedMilestones,
      });
      setProjects((prev) => [saved, ...prev]);
      setTitle("");
      setCourse("");
      setDueDate("");
      setDescription("");
      setShowModal(false);
    } catch (err) {
      console.error(err);
      setError("Could not create project.");
    } finally {
      setSaving(false);
    }
  }

  async function updateProject(updated: AcademicProject) {
    if (!cloudUid) {
      const next = projects.map((p) =>
        p.id === updated.id ? { ...updated, updatedAt: new Date().toISOString() } : p
      );
      setProjects(next);
      persistLocal(next);
      return;
    }
    try {
      const saved = await saveAcademicProject(cloudUid, {
        id: updated.id,
        title: updated.title,
        course: updated.course,
        status: updated.status,
        dueDate: updated.dueDate,
        description: updated.description,
        milestones: updated.milestones,
      });
      setProjects((prev) => prev.map((p) => (p.id === updated.id ? saved : p)));
    } catch (err) {
      console.error(err);
      setError("Could not update project.");
    }
  }

  async function handleToggleMilestone(project: AcademicProject, milestoneId: string) {
    const nextMilestones = project.milestones.map((m) =>
      m.id === milestoneId ? { ...m, done: !m.done } : m
    );
    await updateProject({ ...project, milestones: nextMilestones });
  }

  async function handleAddMilestone(project: AcademicProject) {
    const draft = (milestoneInputs[project.id] || "").trim();
    if (!draft || project.milestones.length >= 20) return;
    const nextMilestones: ProjectMilestone[] = [
      ...project.milestones,
      { id: `ms-${Date.now()}`, title: draft.slice(0, 140), done: false },
    ];
    setMilestoneInputs((prev) => ({ ...prev, [project.id]: "" }));
    await updateProject({ ...project, milestones: nextMilestones });
  }

  async function handleDelete(id: string) {
    if (!cloudUid) {
      const next = projects.filter((p) => p.id !== id);
      setProjects(next);
      persistLocal(next);
      return;
    }
    try {
      await deleteAcademicProject(cloudUid, id);
      setProjects((prev) => prev.filter((p) => p.id !== id));
    } catch (err) {
      console.error(err);
      setError("Could not delete project.");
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

      {/* KPI Metrics */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="frosted-panel rounded-3xl p-5">
          <p className="text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
            Total Projects
          </p>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#252B2A] tabular-nums dark:text-[#F1F4F2]">
            {metrics.total}
          </p>
        </div>
        <div className="frosted-panel rounded-3xl p-5">
          <p className="text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
            Active Builds
          </p>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#16866A] tabular-nums dark:text-[#42C99A]">
            {metrics.activeCount}
          </p>
        </div>
        <div className="frosted-panel rounded-3xl p-5">
          <p className="text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
            Milestone Progress
          </p>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#16866A] tabular-nums dark:text-[#42C99A]">
            {metrics.milestonePct}%
          </p>
        </div>
        <div className="frosted-panel rounded-3xl p-5">
          <p className="text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
            Completed
          </p>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#9C7A2F] tabular-nums dark:text-[#D5B46A]">
            {metrics.completedCount}
          </p>
        </div>
      </div>

      {/* Filter & Create Header */}
      <div className="frosted-panel rounded-3xl p-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap rounded-2xl bg-[#DCEBE2]/75 p-1 dark:bg-[#171C1B]">
            {(["All", ...STATUSES] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap ${
                  statusFilter === tab
                    ? "bg-white text-[#16866A] shadow-xs dark:bg-[#344B40] dark:text-[#42C99A]"
                    : "text-[#5D6B67] hover:text-[#252B2A] dark:text-[#9DB0AA] dark:hover:text-[#F1F4F2]"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[#16866A] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#126F58] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#5AD8AB] whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            New Project
          </button>
        </div>

        {loading ? (
          <div className="space-y-4">
            {[0, 1].map((i) => (
              <div
                key={i}
                className="h-44 animate-pulse rounded-2xl bg-[#DCEBE2]/55 dark:bg-[#344B40]/45"
              />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#DCEBE2] bg-[#F7F8F5] py-12 text-center dark:border-[#344B40] dark:bg-[#171C1B]/60">
            <FolderKanban className="mx-auto h-8 w-8 text-[#16866A] dark:text-[#42C99A]" />
            <p className="mt-2 text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
              No academic projects tracked yet
            </p>
            <p className="mx-auto mt-1 max-w-md text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
              Break lab projects, capstone builds, and group presentations into clear milestones.
            </p>
            <button
              type="button"
              onClick={() => setShowModal(true)}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#16866A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#126F58] dark:bg-[#42C99A] dark:text-[#171C1B] whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Create First Project
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {filtered.map((project) => {
              const totalMs = project.milestones.length;
              const doneMs = project.milestones.filter((m) => m.done).length;
              const pct = totalMs ? Math.round((doneMs / totalMs) * 100) : 0;

              return (
                <article
                  key={project.id}
                  className="flex flex-col justify-between rounded-2xl border border-[#DCEBE2] bg-[#F7F8F5]/75 p-5 dark:border-[#344B40] dark:bg-[#171C1B]/75"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#16866A] dark:text-[#42C99A]">
                          {project.course || "Course Project"}
                          {project.dueDate ? ` · Due ${project.dueDate}` : ""}
                        </p>
                        <h3 className="mt-1 text-base font-bold text-[#252B2A] dark:text-[#F1F4F2]">
                          {project.title}
                        </h3>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <select
                          aria-label={`Status for ${project.title}`}
                          value={project.status}
                          onChange={(e) =>
                            void updateProject({
                              ...project,
                              status: e.target.value as ProjectStatus,
                            })
                          }
                          className="rounded-xl border border-[#DCEBE2] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#F1F4F2]"
                        >
                          {STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => void handleDelete(project.id)}
                          aria-label={`Delete ${project.title}`}
                          className="rounded-xl p-1.5 text-[#5D6B67] hover:bg-rose-50 hover:text-rose-600 dark:text-[#9DB0AA] dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {project.description && (
                      <p className="mt-2 text-xs leading-relaxed text-[#5D6B67] dark:text-[#9DB0AA]">
                        {project.description}
                      </p>
                    )}

                    {/* Progress Bar */}
                    <div className="mt-4">
                      <div className="mb-1.5 flex items-center justify-between text-xs font-semibold tabular-nums">
                        <span className="text-[#5D6B67] dark:text-[#9DB0AA]">
                          Milestones ({doneMs}/{totalMs})
                        </span>
                        <span className="text-[#16866A] dark:text-[#42C99A]">{pct}%</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-[#DCEBE2] dark:bg-[#344B40]">
                        <div
                          className="h-full rounded-full bg-[#16866A] transition-all duration-300 dark:bg-[#42C99A]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    {/* Milestone Checklist */}
                    <ul className="mt-4 space-y-2">
                      {project.milestones.map((ms) => (
                        <li key={ms.id}>
                          <button
                            type="button"
                            onClick={() => void handleToggleMilestone(project, ms.id)}
                            className="flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left text-xs transition-colors hover:bg-white/70 dark:hover:bg-[#222A28]"
                          >
                            <span
                              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                ms.done
                                  ? "border-[#16866A] bg-[#16866A] text-white dark:border-[#42C99A] dark:bg-[#42C99A] dark:text-[#171C1B]"
                                  : "border-[#DCEBE2] bg-white dark:border-[#344B40] dark:bg-[#222A28]"
                              }`}
                            >
                              {ms.done && <Check className="h-3 w-3 stroke-[3]" />}
                            </span>
                            <span
                              className={
                                ms.done
                                  ? "text-[#5D6B67] line-through dark:text-[#9DB0AA]"
                                  : "font-medium text-[#252B2A] dark:text-[#F1F4F2]"
                              }
                            >
                              {ms.title}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {project.milestones.length < 20 && (
                    <div className="mt-4 flex items-center gap-2 border-t border-[#DCEBE2]/70 pt-3 dark:border-[#344B40]/60">
                      <input
                        type="text"
                        maxLength={140}
                        value={milestoneInputs[project.id] || ""}
                        onChange={(e) =>
                          setMilestoneInputs((prev) => ({
                            ...prev,
                            [project.id]: e.target.value,
                          }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void handleAddMilestone(project);
                          }
                        }}
                        placeholder="Add milestone..."
                        className="flex-1 rounded-xl border border-[#DCEBE2] bg-white px-3 py-1.5 text-xs text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#F1F4F2]"
                      />
                      <button
                        type="button"
                        onClick={() => void handleAddMilestone(project)}
                        className="rounded-xl bg-[#DCEBE2] px-3 py-1.5 text-xs font-semibold text-[#16866A] hover:bg-[#16866A] hover:text-white dark:bg-[#344B40] dark:text-[#42C99A] dark:hover:bg-[#42C99A] dark:hover:text-[#171C1B] whitespace-nowrap"
                      >
                        Add
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Create Project Modal */}
      {showModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-project-title"
        >
          <div className="frosted-panel w-full max-w-lg rounded-3xl p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2
                id="create-project-title"
                className="text-lg font-bold text-[#252B2A] dark:text-[#F1F4F2]"
              >
                New Academic Project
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
                    Project Title
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={140}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Robotics Vision Pipeline"
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
                    Course / Subject
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={course}
                    onChange={(e) => setCourse(e.target.value)}
                    placeholder="e.g., CS 402"
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
                    Stage
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]"
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 flex items-center gap-1 text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
                    <Calendar className="h-3.5 w-3.5" />
                    Target Deadline
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
                  Brief Overview
                </label>
                <input
                  type="text"
                  maxLength={1000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Optional scope or deliverable summary..."
                  className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
                  Initial Milestones (one per line)
                </label>
                <textarea
                  rows={3}
                  value={initialMilestones}
                  onChange={(e) => setInitialMilestones(e.target.value)}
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
                  {saving ? "Saving..." : "Create Project"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
