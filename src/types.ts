export type Priority = "High" | "Medium" | "Low";

export type NavPage =
  | "Dashboard"
  | "My Tasks"
  | "Schedule"
  | "My Timetable"
  | "Attendance Tracker"
  | "Assignment Manager"
  | "Exam Preparation"
  | "Study Goals"
  | "Habit Tracker"
  | "Formula Vault"
  | "Study Sounds"
  | "Expense Tracker"
  | "Quick Links"
  | "Project Tracker"
  | "Revision Tracker"
  | "Citation Builder"
  | "Scientific Calc"
  | "Resource Hub"
  | "Reminder Center"
  | "Study Statistics"
  | "Student Community"
  | "AI Study Assistant"
  | "Notes & Cards"
  | "Grades & GPA"
  | "AI Tutor"
  | "AI Planner"
  | "Focus Mode"
  | "Library"
  | "Dictionary"
  | "Login / Account"
  | "Settings";

export type TaskFilter = "All" | "Pending" | "Completed";

export type TaskSort = "newest" | "dueDate" | "priority";

export type AccentThemeId =
  | "indigo"
  | "cyan"
  | "cyberpunk"
  | "forest"
  | "teal"
  | "gold";

export type FontSizePreference = "small" | "default" | "large";

export type LanguageCode = "en" | "hi" | "ta" | "es" | "fr";

export interface NotificationPreferences {
  enabled: boolean;
  studyReminders: boolean;
  taskDueAlerts: boolean;
  dailyStudy: boolean;
  emailNotifications: boolean;
}

export interface StudyPreferences {
  dailyStudyGoalMinutes: number;
  reminderTime: string;
  weeklyStudyTargetHours: number;
  defaultTaskFilter: TaskFilter;
  defaultTaskSort: TaskSort;
  showMotivationCard: boolean;
}

export interface UserPreferences {
  darkMode?: boolean;
  themeColor: AccentThemeId;
  fontSize: FontSizePreference;
  language: LanguageCode;
  notifications: NotificationPreferences;
  studyPreferences: StudyPreferences;
}

export interface LoginSessionInfo {
  id: string;
  deviceLabel: string;
  browser: string;
  os: string;
  ipAddress: string;
  createdAt: string;
  lastActiveAt: string;
  isCurrent: boolean;
}

export interface AccountProfileSnapshot {
  accountId: string;
  firebaseUid?: string;
  fullName: string;
  email: string;
  maskedRecoveryEmail: string;
  hasRecoveryEmail: boolean;
  recoveryEmailVerified: boolean;
  phone: string;
  maskedPhone: string;
  avatarUrl: string;
  twoStepEnabled: boolean;
  providerLabel: string;
  emailVerified: boolean;
  createdAt: string;
  updatedAt: string;
  emailConfigured: boolean;
  preferences: UserPreferences;
  sessions: LoginSessionInfo[];
}

export interface Subtask {
  id: string;
  text: string;
  done: boolean;
}

export interface Task {
  id: string;
  title: string;
  course: string;
  dueDate: string;
  priority: Priority;
  completed: boolean;
  createdAt: string;
  subtasks?: Subtask[];
}

export interface PlannedSubtask {
  title: string;
  course: string;
  dueDate: string;
  priority: Priority;
  estimatedMinutes: number;
  notes: string;
}

export interface StudyPlanResponse {
  summary: string;
  totalEstimatedMinutes: number;
  steps: PlannedSubtask[];
}

export interface SprintTimeBlock {
  window: string;
  action: string;
}

export interface SprintStrategy {
  goalDefinition: string;
  timeBlocks: SprintTimeBlock[];
  firstSixtySeconds: string;
  bottlenecks: Array<{ issue: string; quickFix: string }>;
  minimumViableOutput: string;
}

export interface FocusStats {
  totalSessions: number;
  totalMinutes: number;
  todayDate: string;
  todayMinutes: number;
  todaySessions: number;
}

export interface Flashcard {
  front: string;
  back: string;
  hint: string;
}

export interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface StudyNote {
  id: string;
  title: string;
  course: string;
  content: string;
  summary?: string;
  updatedAt: string;
}

export interface CourseGrade {
  id: string;
  code: string;
  name: string;
  credits: number;
  score: number;
}

export interface TutorDoubtResponse {
  directAnswer: string;
  stepByStep: string[];
  exampleOrAnalogy: string;
  followUpTip: string;
}

export interface TutorSummaryResponse {
  title: string;
  keyTakeaways: string[];
  formulasOrTerms: Array<{ term: string; detail: string }>;
  quickRecap: string;
}

export interface TutorThread {
  id: string;
  mode: "doubt" | "summary";
  course: string;
  prompt: string;
  answer: string;
  createdAt: string;
}

// --- New StudyFlow Ecosystem Types ---

export type DayOfWeek =
  | "Monday"
  | "Tuesday"
  | "Wednesday"
  | "Thursday"
  | "Friday"
  | "Saturday"
  | "Sunday";

export interface TimetableEntry {
  id: string;
  subject: string;
  day: DayOfWeek;
  startTime: string;
  endTime: string;
  room: string;
  instructor: string;
  reminderMinutes: number;
  color: string;
  createdAt: string;
  updatedAt: string;
}

export type AttendanceStatus = "Present" | "Absent" | "Late";

export interface AttendanceRecord {
  id: string;
  subject: string;
  date: string;
  status: AttendanceStatus;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface AssignmentItem {
  id: string;
  title: string;
  subject: string;
  dueDate: string;
  priority: Priority;
  completed: boolean;
  reminderEnabled: boolean;
  description: string;
  createdAt: string;
  updatedAt: string;
}

export interface SyllabusTopic {
  id: string;
  title: string;
  done: boolean;
}

export interface ExamPlan {
  id: string;
  subject: string;
  examDate: string;
  examTime: string;
  location: string;
  prepPlan: string;
  syllabus: SyllabusTopic[];
  createdAt: string;
  updatedAt: string;
}

export type GoalPeriod = "Daily" | "Weekly";

export interface StudyGoal {
  id: string;
  title: string;
  subject: string;
  period: GoalPeriod;
  targetValue: number;
  currentValue: number;
  unit: string;
  streak: number;
  completed: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ResourceType = "PDF" | "Link" | "Notes" | "Slides";

export interface StudyResource {
  id: string;
  title: string;
  subject: string;
  resourceType: ResourceType;
  fileName: string;
  url: string;
  textContent: string;
  sizeLabel: string;
  createdAt: string;
  updatedAt: string;
}

export type ReminderCategory = "Assignment" | "Exam" | "Class" | "Custom";

export interface StudyReminder {
  id: string;
  title: string;
  category: ReminderCategory;
  dueDate: string;
  dueTime: string;
  notes: string;
  completed: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FocusLog {
  id: string;
  date: string;
  minutes: number;
  subject: string;
  createdAt: string;
}

export type AssistantMode = "question" | "explain" | "plan" | "summarize";

export interface AssistantThread {
  id: string;
  mode: AssistantMode;
  subject: string;
  prompt: string;
  answer: string;
  createdAt: string;
}

export type CommunityCategory = "Resource" | "Discussion" | "Question" | "Tip";

export interface CommunityPost {
  id: string;
  authorId: string;
  authorName: string;
  subject: string;
  category: CommunityCategory;
  title: string;
  content: string;
  resourceUrl: string;
  createdAt: string;
  updatedAt: string;
}

export interface CommunityReply {
  id: string;
  authorId: string;
  authorName: string;
  content: string;
  createdAt: string;
}

export interface StudyGroup {
  id: string;
  ownerId: string;
  ownerName: string;
  name: string;
  subject: string;
  description: string;
  meetingSchedule: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudyGroupMember {
  memberId: string;
  displayName: string;
  role: "owner" | "member";
  joinedAt: string;
}

export interface StudyGroupMessage {
  id: string;
  authorId: string;
  authorName: string;
  text: string;
  createdAt: string;
}

export type HabitCategory = "Study" | "Wellness" | "Revision" | "Practice";

export interface StudyHabit {
  id: string;
  title: string;
  category: HabitCategory;
  targetDaysPerWeek: number;
  completedDates: string[];
  createdAt: string;
  updatedAt: string;
}

export type FormulaSubject =
  | "Mathematics"
  | "Physics"
  | "Chemistry"
  | "Computer Science"
  | "Statistics"
  | "Other";

export interface FormulaCard {
  id: string;
  title: string;
  subject: FormulaSubject;
  expression: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type ExpenseCategory =
  | "Books & Study"
  | "Food & Mess"
  | "Transport"
  | "Hostel & Rent"
  | "Tech & Supplies"
  | "Other";

export interface StudentExpense {
  id: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  date: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type BookmarkCategory =
  | "Course Portal"
  | "Research"
  | "Coding & Docs"
  | "University"
  | "Other";

export interface QuickBookmark {
  id: string;
  title: string;
  url: string;
  category: BookmarkCategory;
  subject: string;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ProjectStatus = "Planning" | "In Progress" | "Review" | "Completed";

export interface ProjectMilestone {
  id: string;
  title: string;
  done: boolean;
}

export interface AcademicProject {
  id: string;
  title: string;
  course: string;
  status: ProjectStatus;
  dueDate: string;
  description: string;
  milestones: ProjectMilestone[];
  createdAt: string;
  updatedAt: string;
}

export type RevisionMastery = "Needs Review" | "Practicing" | "Mastered";

export interface RevisionTopic {
  id: string;
  topic: string;
  subject: string;
  mastery: RevisionMastery;
  intervalDays: number;
  nextReviewDate: string;
  reviewCount: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type CitationSourceType = "Book" | "Journal" | "Website" | "PDF";
export type CitationStyle = "APA" | "MLA" | "IEEE" | "Chicago";

export interface CitationEntry {
  id: string;
  title: string;
  authors: string;
  year: string;
  publisherOrJournal: string;
  url: string;
  sourceType: CitationSourceType;
  style: CitationStyle;
  createdAt: string;
  updatedAt: string;
}

