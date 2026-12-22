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
} from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "./firebase";
import type {
  AcademicProject,
  AssignmentItem,
  AssistantMode,
  AssistantThread,
  AttendanceRecord,
  AttendanceStatus,
  BookmarkCategory,
  CitationEntry,
  CitationSourceType,
  CitationStyle,
  CommunityCategory,
  CommunityPost,
  CommunityReply,
  DayOfWeek,
  ExamPlan,
  ExpenseCategory,
  FocusLog,
  FormulaCard,
  FormulaSubject,
  GoalPeriod,
  HabitCategory,
  Priority,
  ProjectMilestone,
  ProjectStatus,
  QuickBookmark,
  ResourceType,
  ReminderCategory,
  RevisionMastery,
  RevisionTopic,
  StudentExpense,
  StudyGoal,
  StudyGroup,
  StudyGroupMember,
  StudyGroupMessage,
  StudyHabit,
  StudyReminder,
  StudyResource,
  SyllabusTopic,
  TimetableEntry,
} from "./types";

const MAX_ID_LEN = 128;

function sanitizeId(raw: string, prefix: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_.-]/g, "_").slice(0, MAX_ID_LEN);
  return cleaned || `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function clamp(val: string | undefined | null, maxLen: number): string {
  return String(val ?? "").trim().slice(0, maxLen);
}

function toIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === "string") return val;
  return new Date().toISOString();
}

// --- 1. TIMETABLE ---

export async function fetchTimetable(uid: string): Promise<TimetableEntry[]> {
  const path = `users/${uid}/timetable`;
  try {
    const q = query(
      collection(db, "users", uid, "timetable"),
      where("ownerId", "==", uid),
      limit(120)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        subject: String(data.subject || ""),
        day: (data.day as DayOfWeek) || "Monday",
        startTime: String(data.startTime || "09:00"),
        endTime: String(data.endTime || "10:00"),
        room: String(data.room || ""),
        instructor: String(data.instructor || ""),
        reminderMinutes: Number(data.reminderMinutes ?? 10),
        color: String(data.color || "lavender"),
        createdAt: toIso(data.createdAt),
        updatedAt: toIso(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveTimetableEntry(
  uid: string,
  input: Omit<TimetableEntry, "id" | "createdAt" | "updatedAt"> & { id?: string }
): Promise<TimetableEntry> {
  const id = sanitizeId(input.id || makeId("tt"), "tt");
  const path = `users/${uid}/timetable/${id}`;
  const ref = doc(db, "users", uid, "timetable", id);
  const payload = {
    subject: clamp(input.subject, 100) || "Untitled Class",
    day: input.day,
    startTime: clamp(input.startTime, 10) || "09:00",
    endTime: clamp(input.endTime, 10) || "10:00",
    room: clamp(input.room, 60),
    instructor: clamp(input.instructor, 80),
    reminderMinutes: Math.max(0, Math.min(180, Math.round(Number(input.reminderMinutes) || 0))),
    color: clamp(input.color || "lavender", 24),
  };

  try {
    const existing = await getDoc(ref);
    await setDoc(ref, {
      ownerId: uid,
      ...payload,
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = new Date().toISOString();
    return {
      id,
      ...payload,
      createdAt: existing.exists() ? toIso(existing.data().createdAt) : now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteTimetableEntry(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/timetable/${id}`;
  try {
    await deleteDoc(doc(db, "users", uid, "timetable", id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- 2. ATTENDANCE ---

export async function fetchAttendance(uid: string): Promise<AttendanceRecord[]> {
  const path = `users/${uid}/attendance`;
  try {
    const q = query(
      collection(db, "users", uid, "attendance"),
      where("ownerId", "==", uid),
      limit(300)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          subject: String(data.subject || ""),
          date: String(data.date || ""),
          status: (data.status as AttendanceStatus) || "Present",
          note: String(data.note || ""),
          createdAt: toIso(data.createdAt),
          updatedAt: toIso(data.updatedAt),
        };
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveAttendanceRecord(
  uid: string,
  input: Omit<AttendanceRecord, "id" | "createdAt" | "updatedAt"> & { id?: string }
): Promise<AttendanceRecord> {
  const id = sanitizeId(input.id || makeId("att"), "att");
  const path = `users/${uid}/attendance/${id}`;
  const ref = doc(db, "users", uid, "attendance", id);
  const payload = {
    subject: clamp(input.subject, 100) || "General",
    date: clamp(input.date, 20),
    status: input.status,
    note: clamp(input.note, 240),
  };

  try {
    const existing = await getDoc(ref);
    await setDoc(ref, {
      ownerId: uid,
      ...payload,
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = new Date().toISOString();
    return {
      id,
      ...payload,
      createdAt: existing.exists() ? toIso(existing.data().createdAt) : now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteAttendanceRecord(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/attendance/${id}`;
  try {
    await deleteDoc(doc(db, "users", uid, "attendance", id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- 3. ASSIGNMENTS ---

export async function fetchAssignments(uid: string): Promise<AssignmentItem[]> {
  const path = `users/${uid}/assignments`;
  try {
    const q = query(
      collection(db, "users", uid, "assignments"),
      where("ownerId", "==", uid),
      limit(150)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title || ""),
          subject: String(data.subject || "General"),
          dueDate: String(data.dueDate || ""),
          priority: (data.priority as Priority) || "Medium",
          completed: Boolean(data.completed),
          reminderEnabled: Boolean(data.reminderEnabled),
          description: String(data.description || ""),
          createdAt: toIso(data.createdAt),
          updatedAt: toIso(data.updatedAt),
        };
      })
      .sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveAssignment(
  uid: string,
  input: Omit<AssignmentItem, "id" | "createdAt" | "updatedAt"> & { id?: string }
): Promise<AssignmentItem> {
  const id = sanitizeId(input.id || makeId("asg"), "asg");
  const path = `users/${uid}/assignments/${id}`;
  const ref = doc(db, "users", uid, "assignments", id);
  const payload = {
    title: clamp(input.title, 160) || "Untitled Assignment",
    subject: clamp(input.subject, 100) || "General",
    dueDate: clamp(input.dueDate, 20),
    priority: input.priority,
    completed: Boolean(input.completed),
    reminderEnabled: Boolean(input.reminderEnabled),
    description: clamp(input.description, 1000),
  };

  try {
    const existing = await getDoc(ref);
    await setDoc(ref, {
      ownerId: uid,
      ...payload,
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = new Date().toISOString();
    return {
      id,
      ...payload,
      createdAt: existing.exists() ? toIso(existing.data().createdAt) : now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function toggleAssignmentField(
  uid: string,
  id: string,
  patch: Partial<Pick<AssignmentItem, "completed" | "reminderEnabled">>
): Promise<void> {
  const path = `users/${uid}/assignments/${id}`;
  const ref = doc(db, "users", uid, "assignments", id);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error("Assignment not found");
    const e = snap.data();
    await setDoc(ref, {
      ownerId: uid,
      title: e.title,
      subject: e.subject,
      dueDate: e.dueDate,
      priority: e.priority,
      completed: patch.completed !== undefined ? Boolean(patch.completed) : Boolean(e.completed),
      reminderEnabled: patch.reminderEnabled !== undefined ? Boolean(patch.reminderEnabled) : Boolean(e.reminderEnabled),
      description: e.description,
      createdAt: e.createdAt,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAssignment(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/assignments/${id}`;
  try {
    await deleteDoc(doc(db, "users", uid, "assignments", id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- 4. EXAMS ---

export async function fetchExams(uid: string): Promise<ExamPlan[]> {
  const path = `users/${uid}/exams`;
  try {
    const q = query(
      collection(db, "users", uid, "exams"),
      where("ownerId", "==", uid),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          subject: String(data.subject || ""),
          examDate: String(data.examDate || ""),
          examTime: String(data.examTime || ""),
          location: String(data.location || ""),
          prepPlan: String(data.prepPlan || ""),
          syllabus: Array.isArray(data.syllabus) ? (data.syllabus as SyllabusTopic[]) : [],
          createdAt: toIso(data.createdAt),
          updatedAt: toIso(data.updatedAt),
        };
      })
      .sort((a, b) => (a.examDate || "9999").localeCompare(b.examDate || "9999"));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveExam(
  uid: string,
  input: Omit<ExamPlan, "id" | "createdAt" | "updatedAt"> & { id?: string }
): Promise<ExamPlan> {
  const id = sanitizeId(input.id || makeId("exam"), "exam");
  const path = `users/${uid}/exams/${id}`;
  const ref = doc(db, "users", uid, "exams", id);
  const syllabus = (input.syllabus ?? []).slice(0, 40).map((s, idx) => ({
    id: sanitizeId(s.id || `top-${idx}`, "top"),
    title: clamp(s.title, 160),
    done: Boolean(s.done),
  })).filter((s) => s.title.length > 0);
  const payload = {
    subject: clamp(input.subject, 120) || "Untitled Exam",
    examDate: clamp(input.examDate, 20),
    examTime: clamp(input.examTime, 20),
    location: clamp(input.location, 100),
    prepPlan: clamp(input.prepPlan, 2000),
    syllabus,
  };

  try {
    const existing = await getDoc(ref);
    await setDoc(ref, {
      ownerId: uid,
      ...payload,
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = new Date().toISOString();
    return {
      id,
      ...payload,
      createdAt: existing.exists() ? toIso(existing.data().createdAt) : now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteExam(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/exams/${id}`;
  try {
    await deleteDoc(doc(db, "users", uid, "exams", id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- 5. STUDY GOALS ---

export async function fetchStudyGoals(uid: string): Promise<StudyGoal[]> {
  const path = `users/${uid}/studyGoals`;
  try {
    const q = query(
      collection(db, "users", uid, "studyGoals"),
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
          subject: String(data.subject || ""),
          period: (data.period as GoalPeriod) || "Daily",
          targetValue: Number(data.targetValue || 1),
          currentValue: Number(data.currentValue || 0),
          unit: String(data.unit || "hrs"),
          streak: Number(data.streak || 0),
          completed: Boolean(data.completed),
          createdAt: toIso(data.createdAt),
          updatedAt: toIso(data.updatedAt),
        };
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveStudyGoal(
  uid: string,
  input: Omit<StudyGoal, "id" | "createdAt" | "updatedAt"> & { id?: string }
): Promise<StudyGoal> {
  const id = sanitizeId(input.id || makeId("goal"), "goal");
  const path = `users/${uid}/studyGoals/${id}`;
  const ref = doc(db, "users", uid, "studyGoals", id);
  const targetValue = Math.max(0.5, Math.min(10000, Number(input.targetValue) || 1));
  const currentValue = Math.max(0, Math.min(100000, Number(input.currentValue) || 0));
  const payload = {
    title: clamp(input.title, 160) || "Untitled Goal",
    subject: clamp(input.subject, 100),
    period: input.period,
    targetValue,
    currentValue,
    unit: clamp(input.unit || "hrs", 30),
    streak: Math.max(0, Math.min(10000, Math.round(Number(input.streak) || 0))),
    completed: Boolean(input.completed || currentValue >= targetValue),
  };

  try {
    const existing = await getDoc(ref);
    await setDoc(ref, {
      ownerId: uid,
      ...payload,
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = new Date().toISOString();
    return {
      id,
      ...payload,
      createdAt: existing.exists() ? toIso(existing.data().createdAt) : now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteStudyGoal(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/studyGoals/${id}`;
  try {
    await deleteDoc(doc(db, "users", uid, "studyGoals", id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- 6. RESOURCE HUB ---

export async function fetchStudyResources(uid: string): Promise<StudyResource[]> {
  const path = `users/${uid}/resources`;
  try {
    const q = query(
      collection(db, "users", uid, "resources"),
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
          subject: String(data.subject || "General"),
          resourceType: (data.resourceType as ResourceType) || "Notes",
          fileName: String(data.fileName || ""),
          url: String(data.url || ""),
          textContent: String(data.textContent || ""),
          sizeLabel: String(data.sizeLabel || ""),
          createdAt: toIso(data.createdAt),
          updatedAt: toIso(data.updatedAt),
        };
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveStudyResource(
  uid: string,
  input: Omit<StudyResource, "id" | "createdAt" | "updatedAt"> & { id?: string }
): Promise<StudyResource> {
  const id = sanitizeId(input.id || makeId("res"), "res");
  const path = `users/${uid}/resources/${id}`;
  const ref = doc(db, "users", uid, "resources", id);
  const payload = {
    title: clamp(input.title, 160) || "Untitled Resource",
    subject: clamp(input.subject, 100) || "General",
    resourceType: input.resourceType,
    fileName: clamp(input.fileName, 160),
    url: clamp(input.url, 1000),
    textContent: clamp(input.textContent, 30000),
    sizeLabel: clamp(input.sizeLabel, 40),
  };

  try {
    const existing = await getDoc(ref);
    await setDoc(ref, {
      ownerId: uid,
      ...payload,
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = new Date().toISOString();
    return {
      id,
      ...payload,
      createdAt: existing.exists() ? toIso(existing.data().createdAt) : now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteStudyResource(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/resources/${id}`;
  try {
    await deleteDoc(doc(db, "users", uid, "resources", id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- 7. REMINDER CENTER ---

export async function fetchReminders(uid: string): Promise<StudyReminder[]> {
  const path = `users/${uid}/reminders`;
  try {
    const q = query(
      collection(db, "users", uid, "reminders"),
      where("ownerId", "==", uid),
      limit(150)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title || ""),
          category: (data.category as ReminderCategory) || "Custom",
          dueDate: String(data.dueDate || ""),
          dueTime: String(data.dueTime || ""),
          notes: String(data.notes || ""),
          completed: Boolean(data.completed),
          createdAt: toIso(data.createdAt),
          updatedAt: toIso(data.updatedAt),
        };
      })
      .sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveReminder(
  uid: string,
  input: Omit<StudyReminder, "id" | "createdAt" | "updatedAt"> & { id?: string }
): Promise<StudyReminder> {
  const id = sanitizeId(input.id || makeId("rem"), "rem");
  const path = `users/${uid}/reminders/${id}`;
  const ref = doc(db, "users", uid, "reminders", id);
  const payload = {
    title: clamp(input.title, 160) || "Untitled Reminder",
    category: input.category,
    dueDate: clamp(input.dueDate, 20),
    dueTime: clamp(input.dueTime, 10),
    notes: clamp(input.notes, 400),
    completed: Boolean(input.completed),
  };

  try {
    const existing = await getDoc(ref);
    await setDoc(ref, {
      ownerId: uid,
      ...payload,
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = new Date().toISOString();
    return {
      id,
      ...payload,
      createdAt: existing.exists() ? toIso(existing.data().createdAt) : now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteReminder(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/reminders/${id}`;
  try {
    await deleteDoc(doc(db, "users", uid, "reminders", id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- 8. FOCUS LOGS (for real weekly learning activity charts) ---

export async function fetchFocusLogs(uid: string): Promise<FocusLog[]> {
  const path = `users/${uid}/focusLogs`;
  try {
    const q = query(
      collection(db, "users", uid, "focusLogs"),
      where("ownerId", "==", uid),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          date: String(data.date || ""),
          minutes: Number(data.minutes || 0),
          subject: String(data.subject || "General"),
          createdAt: toIso(data.createdAt),
        };
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createFocusLog(
  uid: string,
  input: { date: string; minutes: number; subject: string }
): Promise<FocusLog> {
  const id = makeId("flog");
  const path = `users/${uid}/focusLogs/${id}`;
  const minutes = Math.max(1, Math.min(480, Math.round(input.minutes)));
  const subject = clamp(input.subject || "General", 100) || "General";
  const date = clamp(input.date, 20);
  try {
    await setDoc(doc(db, "users", uid, "focusLogs", id), {
      ownerId: uid,
      date,
      minutes,
      subject,
      createdAt: serverTimestamp(),
    });
    return {
      id,
      date,
      minutes,
      subject,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteFocusLog(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/focusLogs/${id}`;
  try {
    await deleteDoc(doc(db, "users", uid, "focusLogs", id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- 9. AI STUDY ASSISTANT THREADS ---

export async function fetchAssistantThreads(uid: string): Promise<AssistantThread[]> {
  const path = `users/${uid}/assistantThreads`;
  try {
    const q = query(
      collection(db, "users", uid, "assistantThreads"),
      where("ownerId", "==", uid),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          mode: (data.mode as AssistantMode) || "question",
          subject: String(data.subject || "General"),
          prompt: String(data.prompt || ""),
          answer: String(data.answer || ""),
          createdAt: toIso(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createAssistantThread(
  uid: string,
  input: { mode: AssistantMode; subject: string; prompt: string; answer: string }
): Promise<AssistantThread> {
  const id = makeId("asst");
  const path = `users/${uid}/assistantThreads/${id}`;
  const subject = clamp(input.subject || "General", 100);
  const prompt = clamp(input.prompt, 20000);
  const answer = clamp(input.answer, 30000);
  try {
    await setDoc(doc(db, "users", uid, "assistantThreads", id), {
      ownerId: uid,
      mode: input.mode,
      subject,
      prompt,
      answer,
      createdAt: serverTimestamp(),
    });
    return {
      id,
      mode: input.mode,
      subject,
      prompt,
      answer,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteAssistantThread(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/assistantThreads/${id}`;
  try {
    await deleteDoc(doc(db, "users", uid, "assistantThreads", id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- 10. STUDENT COMMUNITY ---

export async function fetchCommunityPosts(): Promise<CommunityPost[]> {
  const path = "communityPosts";
  try {
    const q = query(
      collection(db, "communityPosts"),
      where("visibility", "==", "community"),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          authorId: String(data.authorId || ""),
          authorName: String(data.authorName || "Student"),
          subject: String(data.subject || "General"),
          category: (data.category as CommunityCategory) || "Discussion",
          title: String(data.title || ""),
          content: String(data.content || ""),
          resourceUrl: String(data.resourceUrl || ""),
          createdAt: toIso(data.createdAt),
          updatedAt: toIso(data.updatedAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCommunityPost(
  authorId: string,
  authorName: string,
  input: {
    subject: string;
    category: CommunityCategory;
    title: string;
    content: string;
    resourceUrl?: string;
  }
): Promise<CommunityPost> {
  const id = makeId("post");
  const path = `communityPosts/${id}`;
  const payload = {
    authorId,
    authorName: clamp(authorName || "Student", 100) || "Student",
    subject: clamp(input.subject, 100) || "General",
    category: input.category,
    title: clamp(input.title, 160) || "Untitled Post",
    content: clamp(input.content, 4000),
    resourceUrl: clamp(input.resourceUrl, 1000),
    visibility: "community" as const,
  };
  try {
    await setDoc(doc(db, "communityPosts", id), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = new Date().toISOString();
    return {
      id,
      ...payload,
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCommunityPost(id: string): Promise<void> {
  const path = `communityPosts/${id}`;
  try {
    await deleteDoc(doc(db, "communityPosts", id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchPostReplies(postId: string): Promise<CommunityReply[]> {
  const path = `communityPosts/${postId}/replies`;
  try {
    const q = query(
      collection(db, "communityPosts", postId, "replies"),
      where("visibility", "==", "community"),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          authorId: String(data.authorId || ""),
          authorName: String(data.authorName || "Student"),
          content: String(data.content || ""),
          createdAt: toIso(data.createdAt),
        };
      })
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createPostReply(
  postId: string,
  authorId: string,
  authorName: string,
  content: string
): Promise<CommunityReply> {
  const id = makeId("rep");
  const path = `communityPosts/${postId}/replies/${id}`;
  const cleanName = clamp(authorName || "Student", 100) || "Student";
  const cleanContent = clamp(content, 2000);
  try {
    await setDoc(doc(db, "communityPosts", postId, "replies", id), {
      authorId,
      authorName: cleanName,
      content: cleanContent,
      visibility: "community",
      createdAt: serverTimestamp(),
    });
    return {
      id,
      authorId,
      authorName: cleanName,
      content: cleanContent,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchPostLikes(postId: string): Promise<string[]> {
  const path = `communityPosts/${postId}/likes`;
  try {
    const snap = await getDocs(query(collection(db, "communityPosts", postId, "likes"), limit(200)));
    return snap.docs.map((d) => d.id);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function togglePostLike(
  postId: string,
  uid: string,
  currentlyLiked: boolean
): Promise<void> {
  const path = `communityPosts/${postId}/likes/${uid}`;
  try {
    const ref = doc(db, "communityPosts", postId, "likes", uid);
    if (currentlyLiked) {
      await deleteDoc(ref);
    } else {
      await setDoc(ref, { ownerId: uid, createdAt: serverTimestamp() });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// --- STUDY GROUPS ---

export async function fetchStudyGroups(): Promise<StudyGroup[]> {
  const path = "studyGroups";
  try {
    const q = query(
      collection(db, "studyGroups"),
      where("visibility", "==", "community"),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId || ""),
          ownerName: String(data.ownerName || "Student"),
          name: String(data.name || ""),
          subject: String(data.subject || "General"),
          description: String(data.description || ""),
          meetingSchedule: String(data.meetingSchedule || ""),
          createdAt: toIso(data.createdAt),
          updatedAt: toIso(data.updatedAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createStudyGroup(
  ownerId: string,
  ownerName: string,
  input: {
    name: string;
    subject: string;
    description: string;
    meetingSchedule: string;
  }
): Promise<StudyGroup> {
  const id = makeId("grp");
  const path = `studyGroups/${id}`;
  const cleanName = clamp(ownerName || "Student", 100) || "Student";
  const payload = {
    ownerId,
    ownerName: cleanName,
    name: clamp(input.name, 120) || "Study Group",
    subject: clamp(input.subject, 100) || "General",
    description: clamp(input.description, 1000),
    meetingSchedule: clamp(input.meetingSchedule, 120),
    visibility: "community" as const,
  };
  try {
    await setDoc(doc(db, "studyGroups", id), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    // Also register creator as owner member
    await setDoc(doc(db, "studyGroups", id, "members", ownerId), {
      memberId: ownerId,
      displayName: cleanName,
      role: "owner",
      joinedAt: serverTimestamp(),
    });
    const now = new Date().toISOString();
    return {
      id,
      ...payload,
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteStudyGroup(groupId: string): Promise<void> {
  const path = `studyGroups/${groupId}`;
  try {
    await deleteDoc(doc(db, "studyGroups", groupId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchGroupMembers(groupId: string): Promise<StudyGroupMember[]> {
  const path = `studyGroups/${groupId}/members`;
  try {
    const snap = await getDocs(query(collection(db, "studyGroups", groupId, "members"), limit(100)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        memberId: d.id,
        displayName: String(data.displayName || "Student"),
        role: (data.role === "owner" ? "owner" : "member") as "owner" | "member",
        joinedAt: toIso(data.joinedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function joinStudyGroup(
  groupId: string,
  uid: string,
  displayName: string
): Promise<void> {
  const path = `studyGroups/${groupId}/members/${uid}`;
  try {
    await setDoc(doc(db, "studyGroups", groupId, "members", uid), {
      memberId: uid,
      displayName: clamp(displayName || "Student", 100) || "Student",
      role: "member",
      joinedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function leaveStudyGroup(groupId: string, uid: string): Promise<void> {
  const path = `studyGroups/${groupId}/members/${uid}`;
  try {
    await deleteDoc(doc(db, "studyGroups", groupId, "members", uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchGroupMessages(groupId: string): Promise<StudyGroupMessage[]> {
  const path = `studyGroups/${groupId}/messages`;
  try {
    const q = query(
      collection(db, "studyGroups", groupId, "messages"),
      where("visibility", "==", "community"),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          authorId: String(data.authorId || ""),
          authorName: String(data.authorName || "Student"),
          text: String(data.text || ""),
          createdAt: toIso(data.createdAt),
        };
      })
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function sendGroupMessage(
  groupId: string,
  authorId: string,
  authorName: string,
  text: string
): Promise<StudyGroupMessage> {
  const id = makeId("msg");
  const path = `studyGroups/${groupId}/messages/${id}`;
  const cleanName = clamp(authorName || "Student", 100) || "Student";
  const cleanText = clamp(text, 1500);
  try {
    await setDoc(doc(db, "studyGroups", groupId, "messages", id), {
      authorId,
      authorName: cleanName,
      text: cleanText,
      visibility: "community",
      createdAt: serverTimestamp(),
    });
    return {
      id,
      authorId,
      authorName: cleanName,
      text: cleanText,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// --- HABIT TRACKER ---

export async function fetchStudyHabits(uid: string): Promise<StudyHabit[]> {
  const path = `users/${uid}/habits`;
  try {
    const q = query(
      collection(db, "users", uid, "habits"),
      where("ownerId", "==", uid),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title || ""),
          category: (data.category as HabitCategory) || "Study",
          targetDaysPerWeek: Number(data.targetDaysPerWeek ?? 5),
          completedDates: Array.isArray(data.completedDates)
            ? data.completedDates.map((item) => String(item)).slice(0, 365)
            : [],
          createdAt: toIso(data.createdAt),
          updatedAt: toIso(data.updatedAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveStudyHabit(
  uid: string,
  input: Omit<StudyHabit, "id" | "createdAt" | "updatedAt"> & { id?: string }
): Promise<StudyHabit> {
  const id = sanitizeId(input.id || makeId("hab"), "hab");
  const path = `users/${uid}/habits/${id}`;
  const ref = doc(db, "users", uid, "habits", id);
  const completedDates = Array.from(
    new Set(input.completedDates.map((d) => clamp(d, 20)).filter(Boolean))
  ).slice(-365);
  const payload = {
    ownerId: uid,
    title: clamp(input.title, 120) || "Daily Study Habit",
    category: input.category,
    targetDaysPerWeek: Math.min(7, Math.max(1, Math.round(input.targetDaysPerWeek || 5))),
    completedDates,
  };
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await setDoc(
        ref,
        {
          ...payload,
          createdAt: existingSnap.data().createdAt ?? serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      const now = new Date().toISOString();
      return {
        id,
        title: payload.title,
        category: payload.category,
        targetDaysPerWeek: payload.targetDaysPerWeek,
        completedDates: payload.completedDates,
        createdAt: toIso(existingSnap.data().createdAt),
        updatedAt: now,
      };
    }
    await setDoc(ref, {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = new Date().toISOString();
    return {
      id,
      title: payload.title,
      category: payload.category,
      targetDaysPerWeek: payload.targetDaysPerWeek,
      completedDates: payload.completedDates,
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteStudyHabit(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/habits/${id}`;
  try {
    await deleteDoc(doc(db, "users", uid, "habits", id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- FORMULA VAULT ---

export async function fetchFormulas(uid: string): Promise<FormulaCard[]> {
  const path = `users/${uid}/formulas`;
  try {
    const q = query(
      collection(db, "users", uid, "formulas"),
      where("ownerId", "==", uid),
      limit(120)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title || ""),
          subject: (data.subject as FormulaSubject) || "Mathematics",
          expression: String(data.expression || ""),
          notes: String(data.notes || ""),
          createdAt: toIso(data.createdAt),
          updatedAt: toIso(data.updatedAt),
        };
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveFormulaCard(
  uid: string,
  input: Omit<FormulaCard, "id" | "createdAt" | "updatedAt"> & { id?: string }
): Promise<FormulaCard> {
  const id = sanitizeId(input.id || makeId("frm"), "frm");
  const path = `users/${uid}/formulas/${id}`;
  const ref = doc(db, "users", uid, "formulas", id);
  const payload = {
    ownerId: uid,
    title: clamp(input.title, 140) || "Untitled Formula",
    subject: input.subject,
    expression: clamp(input.expression, 500) || "y = f(x)",
    notes: clamp(input.notes, 1000),
  };
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await setDoc(
        ref,
        {
          ...payload,
          createdAt: existingSnap.data().createdAt ?? serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      return {
        id,
        title: payload.title,
        subject: payload.subject,
        expression: payload.expression,
        notes: payload.notes,
        createdAt: toIso(existingSnap.data().createdAt),
        updatedAt: new Date().toISOString(),
      };
    }
    await setDoc(ref, {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = new Date().toISOString();
    return {
      id,
      title: payload.title,
      subject: payload.subject,
      expression: payload.expression,
      notes: payload.notes,
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteFormulaCard(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/formulas/${id}`;
  try {
    await deleteDoc(doc(db, "users", uid, "formulas", id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- EXPENSE TRACKER ---

export async function fetchStudentExpenses(uid: string): Promise<StudentExpense[]> {
  const path = `users/${uid}/expenses`;
  try {
    const q = query(
      collection(db, "users", uid, "expenses"),
      where("ownerId", "==", uid),
      limit(150)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title || ""),
          category: (data.category as ExpenseCategory) || "Other",
          amount: Number(data.amount ?? 0),
          date: String(data.date || ""),
          notes: String(data.notes || ""),
          createdAt: toIso(data.createdAt),
          updatedAt: toIso(data.updatedAt),
        };
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveStudentExpense(
  uid: string,
  input: Omit<StudentExpense, "id" | "createdAt" | "updatedAt"> & { id?: string }
): Promise<StudentExpense> {
  const id = sanitizeId(input.id || makeId("exp"), "exp");
  const path = `users/${uid}/expenses/${id}`;
  const ref = doc(db, "users", uid, "expenses", id);
  const amount = Math.min(1000000, Math.max(0.01, Math.round((Number(input.amount) || 1) * 100) / 100));
  const payload = {
    ownerId: uid,
    title: clamp(input.title, 140) || "Student Expense",
    category: input.category,
    amount,
    date: clamp(input.date, 20) || new Date().toISOString().slice(0, 10),
    notes: clamp(input.notes, 300),
  };
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await setDoc(
        ref,
        {
          ...payload,
          createdAt: existingSnap.data().createdAt ?? serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      return {
        id,
        title: payload.title,
        category: payload.category,
        amount: payload.amount,
        date: payload.date,
        notes: payload.notes,
        createdAt: toIso(existingSnap.data().createdAt),
        updatedAt: new Date().toISOString(),
      };
    }
    await setDoc(ref, {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = new Date().toISOString();
    return {
      id,
      title: payload.title,
      category: payload.category,
      amount: payload.amount,
      date: payload.date,
      notes: payload.notes,
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteStudentExpense(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/expenses/${id}`;
  try {
    await deleteDoc(doc(db, "users", uid, "expenses", id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- QUICK LINKS / BOOKMARKS ---

export async function fetchQuickBookmarks(uid: string): Promise<QuickBookmark[]> {
  const path = `users/${uid}/bookmarks`;
  try {
    const q = query(
      collection(db, "users", uid, "bookmarks"),
      where("ownerId", "==", uid),
      limit(120)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title || ""),
          url: String(data.url || ""),
          category: (data.category as BookmarkCategory) || "Other",
          subject: String(data.subject || ""),
          pinned: Boolean(data.pinned),
          createdAt: toIso(data.createdAt),
          updatedAt: toIso(data.updatedAt),
        };
      })
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveQuickBookmark(
  uid: string,
  input: Omit<QuickBookmark, "id" | "createdAt" | "updatedAt"> & { id?: string }
): Promise<QuickBookmark> {
  const id = sanitizeId(input.id || makeId("bmk"), "bmk");
  const path = `users/${uid}/bookmarks/${id}`;
  const ref = doc(db, "users", uid, "bookmarks", id);
  const payload = {
    ownerId: uid,
    title: clamp(input.title, 120) || "Untitled Link",
    url: clamp(input.url, 1000) || "https://",
    category: input.category,
    subject: clamp(input.subject, 100),
    pinned: Boolean(input.pinned),
  };
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await setDoc(
        ref,
        {
          ...payload,
          createdAt: existingSnap.data().createdAt ?? serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      return {
        id,
        title: payload.title,
        url: payload.url,
        category: payload.category,
        subject: payload.subject,
        pinned: payload.pinned,
        createdAt: toIso(existingSnap.data().createdAt),
        updatedAt: new Date().toISOString(),
      };
    }
    await setDoc(ref, {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = new Date().toISOString();
    return {
      id,
      title: payload.title,
      url: payload.url,
      category: payload.category,
      subject: payload.subject,
      pinned: payload.pinned,
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteQuickBookmark(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/bookmarks/${id}`;
  try {
    await deleteDoc(doc(db, "users", uid, "bookmarks", id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- ACADEMIC PROJECT TRACKER ---

export async function fetchAcademicProjects(uid: string): Promise<AcademicProject[]> {
  const path = `users/${uid}/projects`;
  try {
    const q = query(
      collection(db, "users", uid, "projects"),
      where("ownerId", "==", uid),
      limit(80)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title || ""),
          course: String(data.course || ""),
          status: (data.status as ProjectStatus) || "Planning",
          dueDate: String(data.dueDate || ""),
          description: String(data.description || ""),
          milestones: Array.isArray(data.milestones)
            ? (data.milestones as ProjectMilestone[]).slice(0, 20)
            : [],
          createdAt: toIso(data.createdAt),
          updatedAt: toIso(data.updatedAt),
        };
      })
      .sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveAcademicProject(
  uid: string,
  input: Omit<AcademicProject, "id" | "createdAt" | "updatedAt"> & { id?: string }
): Promise<AcademicProject> {
  const id = sanitizeId(input.id || makeId("prj"), "prj");
  const path = `users/${uid}/projects/${id}`;
  const ref = doc(db, "users", uid, "projects", id);
  const milestones = (input.milestones ?? [])
    .slice(0, 20)
    .map((m, idx) => ({
      id: sanitizeId(m.id || `ms-${idx}`, "ms"),
      title: clamp(m.title, 140),
      done: Boolean(m.done),
    }))
    .filter((m) => m.title.length > 0);
  const payload = {
    ownerId: uid,
    title: clamp(input.title, 140) || "Untitled Project",
    course: clamp(input.course, 100),
    status: input.status,
    dueDate: clamp(input.dueDate, 20),
    description: clamp(input.description, 1000),
    milestones,
  };
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await setDoc(
        ref,
        {
          ...payload,
          createdAt: existingSnap.data().createdAt ?? serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      return {
        id,
        title: payload.title,
        course: payload.course,
        status: payload.status,
        dueDate: payload.dueDate,
        description: payload.description,
        milestones: payload.milestones,
        createdAt: toIso(existingSnap.data().createdAt),
        updatedAt: new Date().toISOString(),
      };
    }
    await setDoc(ref, {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = new Date().toISOString();
    return {
      id,
      title: payload.title,
      course: payload.course,
      status: payload.status,
      dueDate: payload.dueDate,
      description: payload.description,
      milestones: payload.milestones,
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteAcademicProject(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/projects/${id}`;
  try {
    await deleteDoc(doc(db, "users", uid, "projects", id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- SPACED REPETITION REVISION TRACKER ---

export async function fetchRevisionTopics(uid: string): Promise<RevisionTopic[]> {
  const path = `users/${uid}/revisions`;
  try {
    const q = query(
      collection(db, "users", uid, "revisions"),
      where("ownerId", "==", uid),
      limit(150)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          topic: String(data.topic || ""),
          subject: String(data.subject || ""),
          mastery: (data.mastery as RevisionMastery) || "Needs Review",
          intervalDays: Number(data.intervalDays ?? 1),
          nextReviewDate: String(data.nextReviewDate || ""),
          reviewCount: Number(data.reviewCount ?? 0),
          notes: String(data.notes || ""),
          createdAt: toIso(data.createdAt),
          updatedAt: toIso(data.updatedAt),
        };
      })
      .sort((a, b) => a.nextReviewDate.localeCompare(b.nextReviewDate));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveRevisionTopic(
  uid: string,
  input: Omit<RevisionTopic, "id" | "createdAt" | "updatedAt"> & { id?: string }
): Promise<RevisionTopic> {
  const id = sanitizeId(input.id || makeId("rev"), "rev");
  const path = `users/${uid}/revisions/${id}`;
  const ref = doc(db, "users", uid, "revisions", id);
  const payload = {
    ownerId: uid,
    topic: clamp(input.topic, 140) || "Untitled Topic",
    subject: clamp(input.subject, 100),
    mastery: input.mastery,
    intervalDays: Math.min(365, Math.max(1, Math.round(Number(input.intervalDays) || 1))),
    nextReviewDate: clamp(input.nextReviewDate, 20) || new Date().toISOString().slice(0, 10),
    reviewCount: Math.min(10000, Math.max(0, Math.round(Number(input.reviewCount) || 0))),
    notes: clamp(input.notes, 500),
  };
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await setDoc(
        ref,
        {
          ...payload,
          createdAt: existingSnap.data().createdAt ?? serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      return {
        id,
        title: undefined,
        ...payload,
        createdAt: toIso(existingSnap.data().createdAt),
        updatedAt: new Date().toISOString(),
      } as RevisionTopic;
    }
    await setDoc(ref, {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = new Date().toISOString();
    return {
      id,
      topic: payload.topic,
      subject: payload.subject,
      mastery: payload.mastery,
      intervalDays: payload.intervalDays,
      nextReviewDate: payload.nextReviewDate,
      reviewCount: payload.reviewCount,
      notes: payload.notes,
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteRevisionTopic(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/revisions/${id}`;
  try {
    await deleteDoc(doc(db, "users", uid, "revisions", id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- CITATION BUILDER ---

export async function fetchCitations(uid: string): Promise<CitationEntry[]> {
  const path = `users/${uid}/citations`;
  try {
    const q = query(
      collection(db, "users", uid, "citations"),
      where("ownerId", "==", uid),
      limit(120)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title || ""),
          authors: String(data.authors || ""),
          year: String(data.year || ""),
          publisherOrJournal: String(data.publisherOrJournal || ""),
          url: String(data.url || ""),
          sourceType: (data.sourceType as CitationSourceType) || "Journal",
          style: (data.style as CitationStyle) || "APA",
          createdAt: toIso(data.createdAt),
          updatedAt: toIso(data.updatedAt),
        };
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCitationEntry(
  uid: string,
  input: Omit<CitationEntry, "id" | "createdAt" | "updatedAt"> & { id?: string }
): Promise<CitationEntry> {
  const id = sanitizeId(input.id || makeId("cit"), "cit");
  const path = `users/${uid}/citations/${id}`;
  const ref = doc(db, "users", uid, "citations", id);
  const payload = {
    ownerId: uid,
    title: clamp(input.title, 240) || "Untitled Source",
    authors: clamp(input.authors, 200),
    year: clamp(input.year, 16),
    publisherOrJournal: clamp(input.publisherOrJournal, 160),
    url: clamp(input.url, 1000),
    sourceType: input.sourceType,
    style: input.style,
  };
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await setDoc(
        ref,
        {
          ...payload,
          createdAt: existingSnap.data().createdAt ?? serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      return {
        id,
        title: payload.title,
        authors: payload.authors,
        year: payload.year,
        publisherOrJournal: payload.publisherOrJournal,
        url: payload.url,
        sourceType: payload.sourceType,
        style: payload.style,
        createdAt: toIso(existingSnap.data().createdAt),
        updatedAt: new Date().toISOString(),
      };
    }
    await setDoc(ref, {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = new Date().toISOString();
    return {
      id,
      title: payload.title,
      authors: payload.authors,
      year: payload.year,
      publisherOrJournal: payload.publisherOrJournal,
      url: payload.url,
      sourceType: payload.sourceType,
      style: payload.style,
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCitationEntry(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/citations/${id}`;
  try {
    await deleteDoc(doc(db, "users", uid, "citations", id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
