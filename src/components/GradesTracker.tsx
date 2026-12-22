import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Award,
  BookOpen,
  GraduationCap,
  Minus,
  Plus,
  Trash2,
  TrendingUp,
} from "lucide-react";
import {
  createCloudCourse,
  deleteCloudCourse,
  fetchCloudCourses,
  updateCloudCourseScore,
} from "../cloudSync";
import type { CourseGrade } from "../types";

interface GradesTrackerProps {
  cloudUid: string | null;
}

const GRADE_SCALE = [
  {
    letter: "F",
    gpaPoints: 0.0,
    minScore: 0,
    badgeClass:
      "border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300",
  },
  {
    letter: "D",
    gpaPoints: 1.0,
    minScore: 60,
    badgeClass:
      "border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300",
  },
  {
    letter: "C-",
    gpaPoints: 1.7,
    minScore: 70,
    badgeClass:
      "border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300",
  },
  {
    letter: "C",
    gpaPoints: 2.0,
    minScore: 73,
    badgeClass:
      "border-[#D5B46A]/45 bg-[#FAF3DF] text-[#9C7A2F] dark:border-[#D5B46A]/40 dark:bg-[#2F2A1D] dark:text-[#D5B46A]",
  },
  {
    letter: "C+",
    gpaPoints: 2.3,
    minScore: 77,
    badgeClass:
      "border-[#D5B46A]/45 bg-[#FAF3DF] text-[#9C7A2F] dark:border-[#D5B46A]/40 dark:bg-[#2F2A1D] dark:text-[#D5B46A]",
  },
  {
    letter: "B-",
    gpaPoints: 2.7,
    minScore: 80,
    badgeClass:
      "border-[#D5B46A]/45 bg-[#FAF3DF] text-[#9C7A2F] dark:border-[#D5B46A]/40 dark:bg-[#2F2A1D] dark:text-[#D5B46A]",
  },
  {
    letter: "B",
    gpaPoints: 3.0,
    minScore: 83,
    badgeClass:
      "border-[#DCEBE2] bg-[#DCEBE2]/75 text-[#16866A] dark:border-[#344B40] dark:bg-[#344B40] dark:text-[#42C99A]",
  },
  {
    letter: "B+",
    gpaPoints: 3.3,
    minScore: 87,
    badgeClass:
      "border-[#DCEBE2] bg-[#DCEBE2]/75 text-[#16866A] dark:border-[#344B40] dark:bg-[#344B40] dark:text-[#42C99A]",
  },
  {
    letter: "A-",
    gpaPoints: 3.7,
    minScore: 90,
    badgeClass:
      "border-[#16866A]/35 bg-[#DCEBE2] text-[#16866A] dark:border-[#42C99A]/35 dark:bg-[#344B40] dark:text-[#42C99A]",
  },
  {
    letter: "A",
    gpaPoints: 4.0,
    minScore: 93,
    badgeClass:
      "border-[#16866A]/35 bg-[#DCEBE2] text-[#16866A] dark:border-[#42C99A]/35 dark:bg-[#344B40] dark:text-[#42C99A]",
  },
] as const;

function scoreToGradeInfo(score: number) {
  for (let i = GRADE_SCALE.length - 1; i >= 0; i--) {
    if (score >= GRADE_SCALE[i].minScore) return GRADE_SCALE[i];
  }
  return GRADE_SCALE[0];
}

export default function GradesTracker({ cloudUid }: GradesTrackerProps) {
  const [courses, setCourses] = useState<CourseGrade[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Add course form
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [credits, setCredits] = useState("3");
  const [score, setScore] = useState("88");
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadCourses() {
      setLoading(true);
      setError("");
      try {
        const data = cloudUid
          ? await fetchCloudCourses(cloudUid)
          : await fetch("/api/courses").then(async (res) => {
              if (!res.ok) throw new Error("Failed to load courses.");
              return (await res.json()) as CourseGrade[];
            });
        if (active) setCourses(data);
      } catch (err: unknown) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Failed to load courses."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadCourses();
    return () => {
      active = false;
    };
  }, [cloudUid]);

  const { gpa, totalCredits, totalMarks, maxMarks, averageScore, overallGrade } =
    useMemo(() => {
      if (courses.length === 0) {
        return {
          gpa: "0.00",
          totalCredits: 0,
          totalMarks: 0,
          maxMarks: 0,
          averageScore: "0.0",
          overallGrade: scoreToGradeInfo(0),
        };
      }
      let weightedPoints = 0;
      let creditsSum = 0;
      let scoreSum = 0;

      courses.forEach((c) => {
        const info = scoreToGradeInfo(c.score);
        weightedPoints += info.gpaPoints * c.credits;
        creditsSum += c.credits;
        scoreSum += c.score;
      });

      const computedGpa = creditsSum > 0 ? weightedPoints / creditsSum : 0;
      const avg = scoreSum / courses.length;
      return {
        gpa: computedGpa.toFixed(2),
        totalCredits: Math.round(creditsSum * 10) / 10,
        totalMarks: Math.round(scoreSum * 10) / 10,
        maxMarks: courses.length * 100,
        averageScore: avg.toFixed(1),
        overallGrade: scoreToGradeInfo(avg),
      };
    }, [courses]);

  async function handleAddCourse(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;

    setAdding(true);
    setError("");
    const courseInput = {
      code: code.trim() || "GEN 101",
      name: name.trim(),
      credits: Math.max(0.5, Math.min(12, Number(credits) || 3)),
      score: Math.max(0, Math.min(100, Number(score) || 85)),
    };

    try {
      let created: CourseGrade;
      if (cloudUid) {
        created = await createCloudCourse(cloudUid, courseInput);
      } else {
        const res = await fetch("/api/courses", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(courseInput),
        });
        const raw = await res.text();
        const data = JSON.parse(raw) as CourseGrade & { error?: string };
        if (!res.ok) throw new Error(data.error || "Could not add course.");
        created = data;
      }

      setCourses((prev) => [...prev, created]);
      setCode("");
      setName("");
      setCredits("3");
      setScore("88");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not add course.");
    } finally {
      setAdding(false);
    }
  }

  async function handleScoreChange(courseId: string, nextScore: number) {
    const clamped = Math.max(
      0,
      Math.min(100, Math.round(nextScore * 10) / 10)
    );
    setCourses((prev) =>
      prev.map((c) => (c.id === courseId ? { ...c, score: clamped } : c))
    );

    try {
      if (cloudUid) {
        await updateCloudCourseScore(cloudUid, courseId, clamped);
      } else {
        await fetch(`/api/courses/${courseId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ score: clamped }),
        });
      }
    } catch (err) {
      console.error("Failed to save grade update:", err);
    }
  }

  async function handleDeleteCourse(courseId: string) {
    setError("");
    try {
      if (cloudUid) {
        await deleteCloudCourse(cloudUid, courseId);
      } else {
        const res = await fetch(`/api/courses/${courseId}`, {
          method: "DELETE",
        });
        if (!res.ok) throw new Error("Failed to remove course.");
      }
      setCourses((prev) => prev.filter((c) => c.id !== courseId));
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Failed to remove course."
      );
    }
  }

  return (
    <div className="space-y-6">
      {/* KPI Strip: Overall Grade & Cumulative GPA displayed separately */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="frosted-panel rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-[#5D6B67] dark:text-[#9DB0AA]">
              Overall Grade
            </span>
            <Award className="h-4 w-4 text-[#16866A] dark:text-[#42C99A]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#252B2A] tabular-nums dark:text-[#F1F4F2]">
            {courses.length > 0 ? overallGrade.letter : "—"}
          </p>
          <p className="mt-1 text-xs text-[#5D6B67] tabular-nums dark:text-[#9DB0AA]">
            {averageScore} / 100 avg marks
          </p>
        </div>

        <div className="frosted-panel rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-[#5D6B67] dark:text-[#9DB0AA]">
              Cumulative GPA
            </span>
            <GraduationCap className="h-4 w-4 text-[#16866A] dark:text-[#42C99A]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#16866A] tabular-nums dark:text-[#42C99A]">
            {gpa}
          </p>
          <p className="mt-1 text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
            4.00 scale
          </p>
        </div>

        <div className="frosted-panel rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-[#5D6B67] dark:text-[#9DB0AA]">
              Total Marks
            </span>
            <TrendingUp className="h-4 w-4 text-[#16866A] dark:text-[#42C99A]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#252B2A] tabular-nums dark:text-[#F1F4F2]">
            {courses.length > 0 ? `${totalMarks} / ${maxMarks}` : "0 / 0"}
          </p>
          <p className="mt-1 text-xs text-[#5D6B67] tabular-nums dark:text-[#9DB0AA]">
            Across {courses.length}{" "}
            {courses.length === 1 ? "course" : "courses"}
          </p>
        </div>

        <div className="frosted-panel rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-[#5D6B67] dark:text-[#9DB0AA]">
              Total Credits
            </span>
            <BookOpen className="h-4 w-4 text-[#B08A38] dark:text-[#D5B46A]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#B08A38] tabular-nums dark:text-[#D5B46A]">
            {totalCredits}
          </p>
          <p className="mt-1 text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
            Enrolled credits
          </p>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Course Grades & Marks */}
        <section className="frosted-panel rounded-2xl p-6 lg:col-span-8">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-[#DCEBE2]/70 pb-4 dark:border-[#344B40]">
            <div>
              <h2 className="text-lg font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                Course Grades & Marks
              </h2>
              <p className="mt-0.5 text-sm text-[#5D6B67] dark:text-[#9DB0AA]">
                Marks obtained out of 100 and letter grade for each course.
              </p>
            </div>
            <span className="font-mono text-xs text-[#5D6B67] tabular-nums dark:text-[#9DB0AA]">
              {courses.length} {courses.length === 1 ? "course" : "courses"}
            </span>
          </div>

          {loading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-16 animate-pulse rounded-xl bg-[#DCEBE2]/60 dark:bg-[#344B40]/50"
                />
              ))}
            </div>
          ) : courses.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#DCEBE2] bg-[#F7F8F5] p-10 text-center dark:border-[#344B40] dark:bg-[#171C1B]/60">
              <GraduationCap className="mx-auto mb-2 h-8 w-8 text-[#16866A] dark:text-[#42C99A]" />
              <p className="text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                No courses added yet
              </p>
              <p className="mt-1 text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
                Add your current semester courses on the right to see your marks
                and GPA.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#DCEBE2]/70 dark:divide-[#344B40]">
              {courses.map((course) => {
                const grade = scoreToGradeInfo(course.score);
                return (
                  <div
                    key={course.id}
                    className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#5D6B67] tabular-nums dark:text-[#9DB0AA]">
                        <span className="font-mono font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                          {course.code}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{course.credits} credits</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono font-semibold text-[#16866A] dark:text-[#42C99A]">
                          {course.score} / 100 marks
                        </span>
                      </div>
                      <h3 className="mt-0.5 truncate text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                        {course.name}
                      </h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 sm:shrink-0">
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={course.score}
                        aria-label={`Marks slider for ${course.name}`}
                        onChange={(e) =>
                          void handleScoreChange(
                            course.id,
                            Number(e.target.value)
                          )
                        }
                        className="h-1.5 w-24 cursor-pointer accent-[#16866A] dark:accent-[#42C99A] sm:w-28"
                      />

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            void handleScoreChange(course.id, course.score - 1)
                          }
                          disabled={course.score <= 0}
                          aria-label={`Decrease marks for ${course.name}`}
                          className="flex h-7 w-7 items-center justify-center rounded-md border border-[#DCEBE2] bg-[#F7F8F5] text-[#252B2A] transition-colors hover:border-[#16866A] hover:bg-[#DCEBE2]/60 hover:text-[#16866A] disabled:opacity-40 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:hover:border-[#42C99A] dark:hover:bg-[#344B40]"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>

                        <span className="w-16 text-center font-mono text-xs font-semibold text-[#252B2A] tabular-nums dark:text-[#F1F4F2]">
                          {course.score}/100
                        </span>

                        <button
                          type="button"
                          onClick={() =>
                            void handleScoreChange(course.id, course.score + 1)
                          }
                          disabled={course.score >= 100}
                          aria-label={`Increase marks for ${course.name}`}
                          className="flex h-7 w-7 items-center justify-center rounded-md border border-[#DCEBE2] bg-[#F7F8F5] text-[#252B2A] transition-colors hover:border-[#16866A] hover:bg-[#DCEBE2]/60 hover:text-[#16866A] disabled:opacity-40 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:hover:border-[#42C99A] dark:hover:bg-[#344B40]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <span
                        className={`inline-flex min-w-10 items-center justify-center rounded-md border px-2 py-0.5 font-mono text-xs font-bold ${grade.badgeClass}`}
                      >
                        {grade.letter}
                      </span>

                      <button
                        type="button"
                        onClick={() => handleDeleteCourse(course.id)}
                        aria-label={`Remove ${course.name}`}
                        className="rounded-md p-1.5 text-[#5D6B67] transition-colors hover:bg-rose-50 hover:text-rose-600 dark:text-[#9DB0AA] dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Add Course Form */}
        <section className="frosted-panel rounded-2xl p-6 lg:col-span-4">
          <h2 className="text-lg font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
            Add Course
          </h2>
          <p className="mt-1 text-sm text-[#5D6B67] dark:text-[#9DB0AA]">
            Include credit hours and marks obtained out of 100.
          </p>

          <form onSubmit={handleAddCourse} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="course-code"
                className="mb-1.5 block text-xs font-medium text-[#5D6B67] dark:text-[#9DB0AA]"
              >
                Course Code
              </label>
              <input
                id="course-code"
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="e.g., BIO 210"
                className="w-full rounded-xl border border-[#DCEBE2] bg-white px-3 py-2 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
              />
            </div>

            <div>
              <label
                htmlFor="course-name"
                className="mb-1.5 block text-xs font-medium text-[#5D6B67] dark:text-[#9DB0AA]"
              >
                Course Name
              </label>
              <input
                id="course-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Genetics & Cell Biology"
                required
                className="w-full rounded-xl border border-[#DCEBE2] bg-white px-3 py-2 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="course-credits"
                  className="mb-1.5 block text-xs font-medium text-[#5D6B67] dark:text-[#9DB0AA]"
                >
                  Credits
                </label>
                <input
                  id="course-credits"
                  type="number"
                  min={0.5}
                  max={12}
                  step={0.5}
                  value={credits}
                  onChange={(e) => setCredits(e.target.value)}
                  className="w-full rounded-xl border border-[#DCEBE2] bg-white px-3 py-2 font-mono text-sm text-[#252B2A] tabular-nums focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                />
              </div>

              <div>
                <label
                  htmlFor="course-score"
                  className="mb-1.5 block text-xs font-medium text-[#5D6B67] dark:text-[#9DB0AA]"
                >
                  Marks (/100)
                </label>
                <input
                  id="course-score"
                  type="number"
                  min={0}
                  max={100}
                  step={0.5}
                  value={score}
                  onChange={(e) => setScore(e.target.value)}
                  className="w-full rounded-xl border border-[#DCEBE2] bg-white px-3 py-2 font-mono text-sm text-[#252B2A] tabular-nums focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={adding || !name.trim()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#16866A] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#127058] disabled:opacity-60 dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589] whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              {adding ? "Adding..." : "Add Course"}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
