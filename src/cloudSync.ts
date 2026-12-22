import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
  writeBatch,
} from "firebase/firestore";
import type { User } from "firebase/auth";
import { db, handleFirestoreError, OperationType } from "./firebase";
import type {
  CourseGrade,
  FocusStats,
  Priority,
  StudyNote,
  Subtask,
  Task,
  TutorThread,
} from "./types";

const MAX_ID_LEN = 128;

function sanitizeId(raw: string, fallbackPrefix: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_.-]/g, "_").slice(0, MAX_ID_LEN);
  return cleaned || `${fallbackPrefix}-${Date.now()}`;
}

function clampStr(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === "string") return val;
  return new Date().toISOString();
}

export async function ensureUserProfile(user: User): Promise<void> {
  const userId = user.uid;
  const path = `users/${userId}`;
  const ref = doc(db, "users", userId);
  try {
    const snap = await getDoc(ref);
    const displayName = clampStr(
      user.displayName || user.email?.split("@")[0] || "Student",
      100
    );
    const photoURL = user.photoURL ? clampStr(user.photoURL, 500) : undefined;

    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: userId,
        displayName,
        ...(photoURL ? { photoURL } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existing = snap.data();
      await setDoc(ref, {
        ownerId: userId,
        displayName,
        ...(photoURL ? { photoURL } : existing.photoURL ? { photoURL: existing.photoURL } : {}),
        createdAt: existing.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// --- TASKS ---

export async function fetchCloudTasks(uid: string): Promise<Task[]> {
  const path = `users/${uid}/tasks`;
  try {
    const q = query(
      collection(db, "users", uid, "tasks"),
      where("ownerId", "==", uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title || ""),
          course: String(data.course || "General"),
          dueDate: String(data.dueDate || ""),
          priority: (data.priority as Priority) || "Medium",
          completed: Boolean(data.completed),
          createdAt: toIsoString(data.createdAt),
          subtasks: Array.isArray(data.subtasks)
            ? (data.subtasks as Subtask[])
            : [],
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCloudTask(
  uid: string,
  input: {
    id?: string;
    title: string;
    course: string;
    dueDate: string;
    priority: Priority;
    completed?: boolean;
    subtasks?: Subtask[];
  }
): Promise<Task> {
  const taskId = sanitizeId(
    input.id || `task-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    "task"
  );
  const path = `users/${uid}/tasks/${taskId}`;
  const title = clampStr(input.title, 160) || "Untitled Task";
  const course = clampStr(input.course || "General", 80) || "General";
  const dueDate = clampStr(input.dueDate || "", 20);
  const subtasks = (input.subtasks ?? []).slice(0, 25).map((s, idx) => ({
    id: sanitizeId(s.id || `sub-${idx}`, "sub"),
    text: clampStr(s.text, 160),
    done: Boolean(s.done),
  }));

  try {
    await setDoc(doc(db, "users", uid, "tasks", taskId), {
      ownerId: uid,
      title,
      course,
      dueDate,
      priority: input.priority,
      completed: Boolean(input.completed),
      subtasks,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id: taskId,
      title,
      course,
      dueDate,
      priority: input.priority,
      completed: Boolean(input.completed),
      createdAt: new Date().toISOString(),
      subtasks,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCloudTask(
  uid: string,
  taskId: string,
  patch: Partial<Pick<Task, "title" | "course" | "dueDate" | "priority" | "completed" | "subtasks">>
): Promise<void> {
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    const ref = doc(db, "users", uid, "tasks", taskId);
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error("Task not found");
    const existing = snap.data();

    const title = patch.title !== undefined ? (clampStr(patch.title, 160) || "Untitled Task") : existing.title;
    const course = patch.course !== undefined ? (clampStr(patch.course || "General", 80) || "General") : existing.course;
    const dueDate = patch.dueDate !== undefined ? clampStr(patch.dueDate, 20) : existing.dueDate;
    const priority = patch.priority !== undefined ? patch.priority : existing.priority;
    const completed = patch.completed !== undefined ? Boolean(patch.completed) : existing.completed;
    const subtasks = patch.subtasks !== undefined
      ? patch.subtasks.slice(0, 25).map((s, idx) => ({
          id: sanitizeId(s.id || `sub-${idx}`, "sub"),
          text: clampStr(s.text, 160),
          done: Boolean(s.done),
        }))
      : existing.subtasks;

    await setDoc(ref, {
      ownerId: uid,
      title,
      course,
      dueDate,
      priority,
      completed,
      subtasks,
      createdAt: existing.createdAt,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudTask(uid: string, taskId: string): Promise<void> {
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await deleteDoc(doc(db, "users", uid, "tasks", taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearCompletedCloudTasks(
  uid: string,
  completedIds: string[]
): Promise<void> {
  if (completedIds.length === 0) return;
  const path = `users/${uid}/tasks`;
  try {
    const batch = writeBatch(db);
    completedIds.slice(0, 100).forEach((taskId) => {
      batch.delete(doc(db, "users", uid, "tasks", taskId));
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- FOCUS STATS ---

export async function fetchCloudFocusStats(
  uid: string,
  todayIso: string
): Promise<FocusStats> {
  const path = `users/${uid}/stats/focus`;
  try {
    const snap = await getDoc(doc(db, "users", uid, "stats", "focus"));
    if (!snap.exists()) {
      return {
        totalSessions: 0,
        totalMinutes: 0,
        todayDate: todayIso,
        todayMinutes: 0,
        todaySessions: 0,
      };
    }
    const data = snap.data();
    const isSameDay = data.todayDate === todayIso;
    return {
      totalSessions: Number(data.totalSessions || 0),
      totalMinutes: Number(data.totalMinutes || 0),
      todayDate: todayIso,
      todayMinutes: isSameDay ? Number(data.todayMinutes || 0) : 0,
      todaySessions: isSameDay ? Number(data.todaySessions || 0) : 0,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCloudFocusStats(
  uid: string,
  stats: FocusStats
): Promise<FocusStats> {
  const path = `users/${uid}/stats/focus`;
  const payload = {
    ownerId: uid,
    totalSessions: Math.max(0, Math.min(1000000, Math.round(stats.totalSessions))),
    totalMinutes: Math.max(0, Math.min(10000000, Math.round(stats.totalMinutes))),
    todayDate: clampStr(stats.todayDate, 20),
    todayMinutes: Math.max(0, Math.min(1440, Math.round(stats.todayMinutes))),
    todaySessions: Math.max(0, Math.min(500, Math.round(stats.todaySessions))),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, "users", uid, "stats", "focus"), payload);
    return stats;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// --- NOTES ---

export async function fetchCloudNotes(uid: string): Promise<StudyNote[]> {
  const path = `users/${uid}/notes`;
  try {
    const q = query(
      collection(db, "users", uid, "notes"),
      where("ownerId", "==", uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title || ""),
          course: String(data.course || "General"),
          content: String(data.content || ""),
          ...(typeof data.summary === "string"
            ? { summary: data.summary }
            : {}),
          updatedAt: toIsoString(data.updatedAt),
        };
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudNote(
  uid: string,
  input: {
    id?: string;
    title: string;
    course: string;
    content: string;
    summary?: string;
  }
): Promise<StudyNote> {
  const noteId = sanitizeId(
    input.id || `note-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    "note"
  );
  const path = `users/${uid}/notes/${noteId}`;
  const title = clampStr(input.title, 160) || "Untitled Note";
  const course = clampStr(input.course || "General", 80) || "General";
  const content = clampStr(input.content, 20000);
  const summary =
    typeof input.summary === "string" && input.summary.trim()
      ? clampStr(input.summary, 20000)
      : undefined;

  try {
    await setDoc(doc(db, "users", uid, "notes", noteId), {
      ownerId: uid,
      title,
      course,
      content,
      ...(summary ? { summary } : {}),
      updatedAt: serverTimestamp(),
    });
    return {
      id: noteId,
      title,
      course,
      content,
      ...(summary ? { summary } : {}),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudNote(uid: string, noteId: string): Promise<void> {
  const path = `users/${uid}/notes/${noteId}`;
  try {
    await deleteDoc(doc(db, "users", uid, "notes", noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- COURSES ---

export async function fetchCloudCourses(uid: string): Promise<CourseGrade[]> {
  const path = `users/${uid}/courses`;
  try {
    const q = query(
      collection(db, "users", uid, "courses"),
      where("ownerId", "==", uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        code: String(data.code || "GEN 101"),
        name: String(data.name || ""),
        credits: Number(data.credits || 3),
        score: Number(data.score ?? 85),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCloudCourse(
  uid: string,
  input: { id?: string; code: string; name: string; credits: number; score: number }
): Promise<CourseGrade> {
  const courseId = sanitizeId(
    input.id ||
      `course-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    "course"
  );
  const path = `users/${uid}/courses/${courseId}`;
  const code = clampStr(input.code || "GEN 101", 30) || "GEN 101";
  const name = clampStr(input.name, 120) || "Course";
  const credits = Math.max(0.5, Math.min(12, Number(input.credits) || 3));
  const score = Math.max(0, Math.min(100, Math.round(Number(input.score) * 10) / 10));

  try {
    await setDoc(doc(db, "users", uid, "courses", courseId), {
      ownerId: uid,
      code,
      name,
      credits,
      score,
      updatedAt: serverTimestamp(),
    });
    return { id: courseId, code, name, credits, score };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCloudCourseScore(
  uid: string,
  courseId: string,
  score: number
): Promise<void> {
  const path = `users/${uid}/courses/${courseId}`;
  const clamped = Math.max(0, Math.min(100, Math.round(score * 10) / 10));
  try {
    const ref = doc(db, "users", uid, "courses", courseId);
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error("Course not found");
    const existing = snap.data();

    await setDoc(ref, {
      ownerId: uid,
      code: existing.code,
      name: existing.name,
      credits: existing.credits,
      score: clamped,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCloudCourse(
  uid: string,
  course: CourseGrade
): Promise<void> {
  const path = `users/${uid}/courses/${course.id}`;
  const code = clampStr(course.code || "GEN 101", 30) || "GEN 101";
  const name = clampStr(course.name, 120) || "Course";
  const credits = Math.max(0.5, Math.min(12, Number(course.credits) || 3));
  const score = Math.max(
    0,
    Math.min(100, Math.round(Number(course.score) * 10) / 10)
  );
  try {
    const ref = doc(db, "users", uid, "courses", course.id);
    await setDoc(ref, {
      ownerId: uid,
      code,
      name,
      credits,
      score,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudCourse(
  uid: string,
  courseId: string
): Promise<void> {
  const path = `users/${uid}/courses/${courseId}`;
  try {
    await deleteDoc(doc(db, "users", uid, "courses", courseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- AI TUTOR THREADS ---

export async function fetchCloudTutorThreads(
  uid: string
): Promise<TutorThread[]> {
  const path = `users/${uid}/tutorThreads`;
  try {
    const q = query(
      collection(db, "users", uid, "tutorThreads"),
      where("ownerId", "==", uid),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          mode: (data.mode === "summary" ? "summary" : "doubt") as
            | "doubt"
            | "summary",
          course: String(data.course || "General"),
          prompt: String(data.prompt || ""),
          answer: String(data.answer || ""),
          createdAt: toIsoString(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCloudTutorThread(
  uid: string,
  input: {
    mode: "doubt" | "summary";
    course: string;
    prompt: string;
    answer: string;
  }
): Promise<TutorThread> {
  const threadId = sanitizeId(
    `tutor-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    "tutor"
  );
  const path = `users/${uid}/tutorThreads/${threadId}`;
  const course = clampStr(input.course || "General", 80);
  const prompt = clampStr(input.prompt, 20000);
  const answer = clampStr(input.answer, 30000);

  try {
    await setDoc(doc(db, "users", uid, "tutorThreads", threadId), {
      ownerId: uid,
      mode: input.mode,
      course,
      prompt,
      answer,
      createdAt: serverTimestamp(),
    });
    return {
      id: threadId,
      mode: input.mode,
      course,
      prompt,
      answer,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCloudTutorThread(
  uid: string,
  threadId: string
): Promise<void> {
  const path = `users/${uid}/tutorThreads/${threadId}`;
  try {
    await deleteDoc(doc(db, "users", uid, "tutorThreads", threadId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- EXPLICIT LOCAL-TO-CLOUD UPLOAD ---

export async function uploadLocalWorkspaceToCloud(
  uid: string,
  payload: {
    tasks: Task[];
    notes: StudyNote[];
    courses: CourseGrade[];
    focusStats?: FocusStats;
  }
): Promise<{ uploadedCount: number }> {
  let count = 0;
  for (const t of payload.tasks.slice(0, 20)) {
    await createCloudTask(uid, {
      id: t.id,
      title: t.title,
      course: t.course,
      dueDate: t.dueDate,
      priority: t.priority,
      completed: t.completed,
      subtasks: t.subtasks,
    });
    count += 1;
  }
  for (const n of payload.notes.slice(0, 20)) {
    await saveCloudNote(uid, {
      id: n.id,
      title: n.title,
      course: n.course,
      content: n.content,
      summary: n.summary,
    });
    count += 1;
  }
  for (const c of payload.courses.slice(0, 20)) {
    await createCloudCourse(uid, {
      id: c.id,
      code: c.code,
      name: c.name,
      credits: c.credits,
      score: c.score,
    });
    count += 1;
  }
  if (payload.focusStats) {
    await saveCloudFocusStats(uid, payload.focusStats);
  }
  return { uploadedCount: count };
}
