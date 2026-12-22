import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Bell,
  Bookmark,
  BookMarked,
  BookOpen,
  BookOpenCheck,
  Bot,
  Calculator,
  Calendar,
  CalendarClock,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Cloud,
  Download,
  Flame,
  FolderKanban,
  FolderOpen,
  GraduationCap,
  Headphones,
  Layers,
  LayoutDashboard,
  Library as LibraryIcon,
  ListChecks,
  LogIn,
  LogOut,
  Maximize2,
  Menu,
  MessageSquare,
  Minimize2,
  Minus,
  Moon,
  NotebookPen,
  Pencil,
  Plus,
  Quote,
  Search,
  Settings as SettingsIcon,
  Sigma,
  Sparkles,
  Sun,
  Target,
  Timer,
  Trash2,
  TrendingUp,
  UploadCloud,
  UserCog,
  Users,
  Wallet,
  X,
} from "lucide-react";
import {
  clearCompletedCloudTasks,
  createCloudTask,
  deleteCloudTask,
  ensureUserProfile,
  fetchCloudNotes,
  fetchCloudTasks,
  saveCloudNote,
  updateCloudTask,
  uploadLocalWorkspaceToCloud,
} from "./cloudSync";
import AIPlanner from "./components/AIPlanner";
import AIStudyAssistant from "./components/AIStudyAssistant";
import AITutor from "./components/AITutor";
import AssignmentManager from "./components/AssignmentManager";
import AttendanceTracker from "./components/AttendanceTracker";
import CitationBuilder from "./components/CitationBuilder";
import CompactDatePicker from "./components/CompactDatePicker";
import ConfirmLeaveModal from "./components/ConfirmLeaveModal";
import ConfirmSignOutModal from "./components/ConfirmSignOutModal";
import DashboardLowerSection from "./components/DashboardLowerSection";
import Dictionary from "./components/Dictionary";
import ExamPrep from "./components/ExamPrep";
import ExpenseTracker from "./components/ExpenseTracker";
import FocusMode from "./components/FocusMode";
import FormulaVault from "./components/FormulaVault";
import GradesTracker from "./components/GradesTracker";
import HabitTracker from "./components/HabitTracker";
import Library from "./components/Library";
import LoginPage from "./components/LoginPage";
import NotesFlashcards from "./components/NotesFlashcards";
import ProjectTracker from "./components/ProjectTracker";
import QuickLinks from "./components/QuickLinks";
import ReminderCenter from "./components/ReminderCenter";
import ResourceHub from "./components/ResourceHub";
import RevisionTracker from "./components/RevisionTracker";
import ScheduleView from "./components/ScheduleView";
import ScientificCalculator from "./components/ScientificCalculator";
import SettingsPage from "./components/SettingsPage";
import StudentCommunity from "./components/StudentCommunity";
import StudyGoals from "./components/StudyGoals";
import StudySounds from "./components/StudySounds";
import StudyStatistics from "./components/StudyStatistics";
import TimetableView from "./components/TimetableView";
import { auth, signInWithApplePopup, signInWithEmail, signInWithGooglePopup, signInWithGoogleRedirect, signOutUser, signUpWithEmail } from "./firebase";
import { getStrings } from "./i18n/translations";
import homeHero3D from "./assets/images/home_hero_3d_workspace_1797695119530.jpg";
import homeProductivity3D from "./assets/images/home_productivity_3d_art_1797695120454.jpg";
import type {
  AccentThemeId,
  AccountProfileSnapshot,
  CourseGrade,
  NavPage,
  Priority,
  StudyNote,
  StudyResource,
  Subtask,
  Task,
  TaskFilter,
  TaskSort,
  UserPreferences,
} from "./types";

const API_URL = "/api/tasks";
const THEME_STORAGE_KEY = "studyflow_theme_v5";
const ACCENT_STORAGE_KEY = "studyflow_accent_v4";
const PREFS_STORAGE_KEY = "studyflow_user_prefs_v1";
const DEVICE_ID_STORAGE_KEY = "studyflow_device_id_v1";

const DEFAULT_PREFERENCES: UserPreferences = {
  themeColor: "forest",
  fontSize: "default",
  language: "en",
  notifications: {
    enabled: true,
    studyReminders: true,
    taskDueAlerts: true,
    dailyStudy: true,
    emailNotifications: true,
  },
  studyPreferences: {
    dailyStudyGoalMinutes: 120,
    reminderTime: "18:00",
    weeklyStudyTargetHours: 15,
    defaultTaskFilter: "All",
    defaultTaskSort: "dueDate",
    showMotivationCard: true,
  },
};

const ACCENT_THEMES = [
  { id: "forest", label: "Emerald Sage", swatch: "#16866A" },
  { id: "gold", label: "Champagne Gold", swatch: "#D5B46A" },
  { id: "teal", label: "Calm Teal", swatch: "#14b8a6" },
  { id: "cyan", label: "Sky Blue", swatch: "#0ea5e9" },
  { id: "indigo", label: "Soft Lavender", swatch: "#7c3aed" },
  { id: "cyberpunk", label: "Iris Violet", swatch: "#a855f7" },
] as const;

type SidebarSectionId =
  | "Workspace"
  | "Academic Management"
  | "Study Tools"
  | "AI Tools"
  | "Settings";

const SIDEBAR_SECTIONS: Array<{
  id: SidebarSectionId;
  label: SidebarSectionId;
  titleColor: string;
  iconAccent: string;
  items: Array<{ label: NavPage; icon: typeof LayoutDashboard }>;
}> = [
  {
    id: "Workspace",
    label: "Workspace",
    titleColor:
      "text-brand-700/80 hover:bg-brand-50/80 hover:text-brand-800 dark:text-brand-300/85 dark:hover:bg-brand-950/50 dark:hover:text-brand-200",
    iconAccent: "text-brand-600 dark:text-brand-400",
    items: [
      { label: "Dashboard", icon: LayoutDashboard },
      { label: "My Tasks", icon: ListChecks },
      { label: "Schedule", icon: CalendarDays },
      { label: "Reminder Center", icon: Bell },
      { label: "Study Statistics", icon: BarChart3 },
      { label: "Expense Tracker", icon: Wallet },
      { label: "Quick Links", icon: Bookmark },
    ],
  },
  {
    id: "Academic Management",
    label: "Academic Management",
    titleColor:
      "text-brand-700/80 hover:bg-brand-50/80 hover:text-brand-800 dark:text-brand-300/85 dark:hover:bg-brand-950/50 dark:hover:text-brand-200",
    iconAccent: "text-brand-600 dark:text-brand-400",
    items: [
      { label: "My Timetable", icon: CalendarClock },
      { label: "Attendance Tracker", icon: ClipboardCheck },
      { label: "Assignment Manager", icon: ClipboardList },
      { label: "Exam Preparation", icon: BookOpenCheck },
      { label: "Project Tracker", icon: FolderKanban },
      { label: "Revision Tracker", icon: Layers },
      { label: "Study Goals", icon: Target },
      { label: "Grades & GPA", icon: GraduationCap },
    ],
  },
  {
    id: "Study Tools",
    label: "Study Tools",
    titleColor:
      "text-highlight-600/90 hover:bg-brand-50/80 hover:text-highlight-600 dark:text-highlight-400/90 dark:hover:bg-brand-950/50 dark:hover:text-highlight-400",
    iconAccent: "text-highlight-600 dark:text-highlight-400",
    items: [
      { label: "Focus Mode", icon: Timer },
      { label: "Study Sounds", icon: Headphones },
      { label: "Habit Tracker", icon: Flame },
      { label: "Formula Vault", icon: Sigma },
      { label: "Citation Builder", icon: Quote },
      { label: "Scientific Calc", icon: Calculator },
      { label: "Resource Hub", icon: FolderOpen },
      { label: "Library", icon: LibraryIcon },
      { label: "Notes & Cards", icon: NotebookPen },
      { label: "Dictionary", icon: BookMarked },
      { label: "Student Community", icon: Users },
    ],
  },
  {
    id: "AI Tools",
    label: "AI Tools",
    titleColor:
      "text-brand-700/80 hover:bg-brand-50/80 hover:text-brand-800 dark:text-brand-300/85 dark:hover:bg-brand-950/50 dark:hover:text-brand-200",
    iconAccent: "text-brand-600 dark:text-brand-400",
    items: [
      { label: "AI Study Assistant", icon: Bot },
      { label: "AI Tutor", icon: MessageSquare },
      { label: "AI Planner", icon: Sparkles },
    ],
  },
  {
    id: "Settings",
    label: "Settings",
    titleColor:
      "text-[#5D6B67] hover:bg-brand-50/80 hover:text-[#252B2A] dark:text-[#9DB0AA] dark:hover:bg-brand-950/50 dark:hover:text-[#F1F4F2]",
    iconAccent: "text-[#5D6B67] dark:text-[#9DB0AA]",
    items: [
      { label: "Settings", icon: SettingsIcon },
      { label: "Login / Account", icon: UserCog },
    ],
  },
];

const PRIORITY_RANK: Record<Priority, number> = {
  High: 0,
  Medium: 1,
  Low: 2,
};

function getTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatDate(date: string): string {
  if (!date) return "No due date";
  const parsed = new Date(`${date}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
}

function priorityTextClass(priority: Priority): string {
  if (priority === "High") return "text-red-600 dark:text-red-400";
  if (priority === "Medium") return "text-amber-600 dark:text-amber-400";
  return "text-emerald-600 dark:text-emerald-400";
}

function priorityDotClass(priority: Priority): string {
  if (priority === "High") return "bg-red-600 dark:bg-red-400";
  if (priority === "Medium") return "bg-amber-500 dark:bg-amber-400";
  return "bg-emerald-600 dark:bg-emerald-400";
}

export default function App() {
  const [deviceId] = useState<string>(() => {
    try {
      const existing = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
      if (existing) return existing;
      const generated =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `dev-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      localStorage.setItem(DEVICE_ID_STORAGE_KEY, generated);
      return generated;
    } catch {
      return `dev-${Date.now()}`;
    }
  });

  const [userPreferences, setUserPreferences] = useState<UserPreferences>(() => {
    try {
      const raw = localStorage.getItem(PREFS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<UserPreferences>;
        return {
          ...DEFAULT_PREFERENCES,
          ...parsed,
          notifications: {
            ...DEFAULT_PREFERENCES.notifications,
            ...(parsed.notifications || {}),
          },
          studyPreferences: {
            ...DEFAULT_PREFERENCES.studyPreferences,
            ...(parsed.studyPreferences || {}),
          },
        };
      }
    } catch {
      // Ignore storage read errors
    }
    return DEFAULT_PREFERENCES;
  });

  const [tasks, setTasks] = useState<Task[]>([]);
  const [activePage, setActivePage] = useState<NavPage>("Dashboard");
  const [pageHistory, setPageHistory] = useState<NavPage[]>([]);
  const [search, setSearch] = useState("");
  const [taskFilter, setTaskFilter] = useState<TaskFilter>(
    () => userPreferences.studyPreferences.defaultTaskFilter
  );
  const [courseFilter, setCourseFilter] = useState<string>("All");
  const [taskSort, setTaskSort] = useState<TaskSort>(
    () => userPreferences.studyPreferences.defaultTaskSort
  );

  // Theme state (defaults to Pearl Light Theme, persisted across refresh/logout)
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === "dark") return true;
      return false;
    } catch {
      return false;
    }
  });
  const [accentTheme, setAccentTheme] = useState<AccentThemeId>(() => {
    try {
      const saved = localStorage.getItem(ACCENT_STORAGE_KEY);
      if (
        saved === "indigo" ||
        saved === "cyan" ||
        saved === "cyberpunk" ||
        saved === "forest" ||
        saved === "teal" ||
        saved === "gold"
      ) {
        return saved as AccentThemeId;
      }
    } catch {
      // Ignore storage errors
    }
    return "forest";
  });

  const [customFullName, setCustomFullName] = useState<string>("");
  const [customAvatarUrl, setCustomAvatarUrl] = useState<string>("");
  const strings = useMemo(
    () => getStrings(userPreferences.language),
    [userPreferences.language]
  );

  // Modal state for Add / Edit
  const [showForm, setShowForm] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [course, setCourse] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [priority, setPriority] = useState<Priority>("Medium");
  const [subtasks, setSubtasks] = useState<Subtask[]>([]);
  const [newSubtaskText, setNewSubtaskText] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Subtasks expand
  const [expandedTaskIds, setExpandedTaskIds] = useState<string[]>([]);

  // Delete & clear completed state
  const [deleteTarget, setDeleteTarget] = useState<Task | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [clearingCompleted, setClearingCompleted] = useState(false);

  // Mobile sidebar & window controls
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [windowMode, setWindowMode] = useState<"normal" | "minimized">(
    "normal"
  );
  const [isMaximized, setIsMaximized] = useState(false);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [leaveIntent, setLeaveIntent] = useState<"close" | "navigate_back">(
    "close"
  );
  const allowUnloadRef = useRef(false);
  const bypassPopGuardRef = useRef(false);

  const [notes, setNotes] = useState<StudyNote[]>([]);
  const [prefillResource, setPrefillResource] = useState<StudyResource | null>(
    null
  );
  const [openSections, setOpenSections] = useState<
    Record<SidebarSectionId, boolean>
  >({
    Workspace: true,
    "Academic Management": true,
    "Study Tools": true,
    "AI Tools": true,
    Settings: true,
  });
  const [sidebarSearch, setSidebarSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState("");
  const [syncNotice, setSyncNotice] = useState("");

  // Firebase Auth & Cloud Sync state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [syncingLocal, setSyncingLocal] = useState(false);
  const [authNotice, setAuthNotice] = useState("");
  const [signOutModalOpen, setSignOutModalOpen] = useState(false);
  const [displayEmail, setDisplayEmail] = useState<string | null>(null);
  const [serverSessionToken, setServerSessionToken] = useState<string | null>(null);
  const [showLoginScreen, setShowLoginScreen] = useState<boolean>(() => {
    try {
      localStorage.removeItem("studyflow_demo_mode");
      if (typeof window !== "undefined" && window.location.pathname === "/dashboard") {
        return false;
      }
      return true;
    } catch {
      return true;
    }
  });

  function openLoginPage() {
    setApiError("");
    setAuthNotice("");
    setMobileNavOpen(false);
    try {
      if (typeof window !== "undefined" && window.location.pathname !== "/login") {
        window.history.pushState(null, "", "/login");
      }
    } catch {
      // Ignore history errors
    }
    setShowLoginScreen(true);
  }

  function closeLoginPage() {
    allowUnloadRef.current = false;
    try {
      if (typeof window !== "undefined" && window.location.pathname !== "/dashboard") {
        window.history.pushState({ studyflowGuard: true }, "", "/dashboard");
      }
    } catch {
      // Ignore history errors
    }
    setShowLoginScreen(false);
    if (activePage === "Login / Account") {
      setActivePage("Dashboard");
    }
  }

  const isWorkspaceActiveRef = useRef(false);
  isWorkspaceActiveRef.current = Boolean(user && !showLoginScreen);

  useEffect(() => {
    function handlePopState() {
      if (bypassPopGuardRef.current) {
        bypassPopGuardRef.current = false;
        setShowLoginScreen(window.location.pathname !== "/dashboard");
        return;
      }
      if (isWorkspaceActiveRef.current) {
        try {
          window.history.pushState({ studyflowGuard: true }, "", "/dashboard");
        } catch {
          // Ignore history errors
        }
        setLeaveIntent("navigate_back");
        setLeaveConfirmOpen(true);
        return;
      }
      setShowLoginScreen(window.location.pathname !== "/dashboard");
    }
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  useEffect(() => {
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      if (allowUnloadRef.current) return;
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setShowLoginScreen(true);
      try {
        if (typeof window !== "undefined" && window.location.pathname === "/dashboard") {
          window.history.replaceState(null, "", "/login");
        }
      } catch {
        // Ignore history errors
      }
      return;
    }
    if (typeof window !== "undefined" && window.location.pathname !== "/login") {
      setShowLoginScreen(false);
      if (window.location.pathname !== "/dashboard") {
        try {
          window.history.replaceState(null, "", "/dashboard");
        } catch {
          // Ignore history errors
        }
      }
    }
  }, [authReady, user]);

  async function getAuthToken(): Promise<string | null> {
    if (auth.currentUser) {
      try {
        return await auth.currentUser.getIdToken();
      } catch {
        // Fall through to in-memory server session token
      }
    }
    return serverSessionToken;
  }

  // Keep server-side account security profile & preferences synced whenever a user signs in
  useEffect(() => {
    if (!user) {
      setDisplayEmail(null);
      setCustomFullName("");
      setCustomAvatarUrl("");
      return;
    }
    let active = true;
    user
      .getIdToken()
      .then(async (token) => {
        const syncRes = await fetch("/api/auth/sync-profile", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
            "X-StudyFlow-Device-Id": deviceId,
          },
          body: JSON.stringify({
            email: user.email || "",
            fullName: user.displayName || "",
          }),
        });
        if (syncRes.ok) {
          const syncData = (await syncRes.json()) as {
            email?: string;
            fullName?: string;
            avatarUrl?: string;
          };
          if (active) {
            if (syncData.email) setDisplayEmail(syncData.email);
            if (syncData.fullName) setCustomFullName(syncData.fullName);
            if (syncData.avatarUrl) setCustomAvatarUrl(syncData.avatarUrl);
          }
        }
        const profileRes = await fetch("/api/account/profile", {
          headers: {
            Authorization: `Bearer ${token}`,
            "X-StudyFlow-Device-Id": deviceId,
          },
        });
        if (profileRes.ok && active) {
          const snap = (await profileRes.json()) as AccountProfileSnapshot;
          if (snap.fullName) setCustomFullName(snap.fullName);
          if (snap.avatarUrl !== undefined) setCustomAvatarUrl(snap.avatarUrl);
          if (snap.preferences) {
            setUserPreferences(snap.preferences);
            if (snap.preferences.themeColor) {
              setAccentTheme(snap.preferences.themeColor);
            }
            try {
              const savedLocalTheme = localStorage.getItem(THEME_STORAGE_KEY);
              if (!savedLocalTheme && typeof snap.preferences.darkMode === "boolean") {
                setDarkMode(snap.preferences.darkMode);
              }
            } catch {
              if (typeof snap.preferences.darkMode === "boolean") {
                setDarkMode(snap.preferences.darkMode);
              }
            }
            setTaskFilter(snap.preferences.studyPreferences.defaultTaskFilter);
            setTaskSort(snap.preferences.studyPreferences.defaultTaskSort);
            try {
              localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(snap.preferences));
            } catch {
              // Ignore storage errors
            }
          }
        }
      })
      .catch(() => {
        // Non-fatal background sync error
      });
    return () => {
      active = false;
    };
  }, [user, deviceId]);

  const todayIso = useMemo(() => getTodayIso(), []);
  const cloudUid = user?.uid ?? null;

  const sidebarRef = useRef<HTMLElement>(null);
  const sidebarMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sidebar = sidebarRef.current;
    const menu = sidebarMenuRef.current;
    if (!sidebar || !menu) return;

    const onWheel = (e: WheelEvent) => {
      const { scrollTop, scrollHeight, clientHeight } = menu;
      const canScroll = scrollHeight > clientHeight;

      if (!canScroll) {
        // Prevent scrolling the main window when cursor is over the sidebar
        e.preventDefault();
        return;
      }

      // If wheel event happened on header or footer, scroll the menu
      if (!menu.contains(e.target as Node)) {
        menu.scrollTop += e.deltaY;
        e.preventDefault();
        return;
      }

      const delta = e.deltaY;
      const isUp = delta < 0;
      const isDown = delta > 0;

      // Prevent scroll chaining to the main page when at top or bottom boundary
      if (
        (isUp && scrollTop <= 0) ||
        (isDown && scrollTop + clientHeight >= scrollHeight - 1)
      ) {
        e.preventDefault();
      }
    };

    sidebar.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      sidebar.removeEventListener("wheel", onWheel);
    };
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, darkMode ? "dark" : "light");
    } catch {
      // Ignore storage errors
    }
  }, [darkMode]);

  useEffect(() => {
    document.documentElement.dataset.accent = accentTheme;
    try {
      localStorage.setItem(ACCENT_STORAGE_KEY, accentTheme);
    } catch {
      // Ignore storage errors
    }
  }, [accentTheme]);

  useEffect(() => {
    document.documentElement.style.fontSize =
      userPreferences.fontSize === "small"
        ? "14px"
        : userPreferences.fontSize === "large"
          ? "17.5px"
          : "16px";
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(userPreferences));
    } catch {
      // Ignore storage errors
    }
  }, [userPreferences]);

  // Daily study reminder alert based on Study Preferences & Notification toggles
  useEffect(() => {
    if (
      !userPreferences.notifications.enabled ||
      !userPreferences.notifications.studyReminders
    ) {
      return;
    }
    const checkReminder = () => {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(
        now.getMinutes()
      ).padStart(2, "0")}`;
      if (hhmm !== userPreferences.studyPreferences.reminderTime) return;
      const dayKey = `studyflow_reminded_${now.toISOString().slice(0, 10)}_${hhmm}`;
      try {
        if (localStorage.getItem(dayKey)) return;
        localStorage.setItem(dayKey, "1");
      } catch {
        // Ignore storage error
      }
      setSyncNotice(
        `Study Reminder: Time for your ${Math.round(
          (userPreferences.studyPreferences.dailyStudyGoalMinutes / 60) * 10
        ) / 10}h daily study session.`
      );
      if (
        typeof window !== "undefined" &&
        "Notification" in window &&
        window.Notification.permission === "granted"
      ) {
        try {
          new window.Notification("Study Flow Study Reminder", {
            body: "It's your scheduled study time. Open a Focus Sprint or review today's tasks.",
          });
        } catch {
          // Ignore notification constructor error inside restricted iframe
        }
      }
    };
    checkReminder();
    const timer = window.setInterval(checkReminder, 30_000);
    return () => window.clearInterval(timer);
  }, [
    userPreferences.notifications.enabled,
    userPreferences.notifications.studyReminders,
    userPreferences.studyPreferences.reminderTime,
    userPreferences.studyPreferences.dailyStudyGoalMinutes,
  ]);

  async function handleUpdatePreferences(nextPrefs: UserPreferences) {
    setUserPreferences(nextPrefs);
    setAccentTheme(nextPrefs.themeColor);
    setTaskFilter(nextPrefs.studyPreferences.defaultTaskFilter);
    setTaskSort(nextPrefs.studyPreferences.defaultTaskSort);
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(nextPrefs));
    } catch {
      // Ignore storage error
    }
    const token = await getAuthToken();
    if (!token) return;
    const res = await fetch("/api/account/preferences", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        "X-StudyFlow-Device-Id": deviceId,
      },
      body: JSON.stringify(nextPrefs),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(data.error || "Could not sync preferences to server.");
    }
  }

  function handleDarkModeChange(nextDark: boolean) {
    setDarkMode(nextDark);
    void handleUpdatePreferences({ ...userPreferences, darkMode: nextDark }).catch(() => {});
  }

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!authReady) return;
    let active = true;

    async function loadWorkspaceData() {
      setLoading(true);
      try {
        if (user) {
          try {
            await ensureUserProfile(user);
          } catch (profileErr) {
            console.warn("Could not ensure profile document:", profileErr);
          }

          const [cloudTasks, cloudNotes] = await Promise.all([
            fetchCloudTasks(user.uid),
            fetchCloudNotes(user.uid),
          ]);
          if (!active) return;

          if (cloudTasks.length === 0) {
            try {
              const tasksRes = await fetch(API_URL);
              const localTasks = tasksRes.ok ? ((await tasksRes.json()) as Task[]) : [];
              if (localTasks.length > 0) {
                await uploadLocalWorkspaceToCloud(user.uid, {
                  tasks: localTasks,
                  notes: [],
                  courses: [],
                });
                const syncedTasks = await fetchCloudTasks(user.uid);
                setTasks(syncedTasks.length > 0 ? syncedTasks : localTasks);
              } else {
                setTasks([]);
              }
            } catch {
              setTasks([]);
            }
          } else {
            setTasks(cloudTasks);
          }

          setNotes(cloudNotes);
        } else {
          const [tasksRes, notesRes] = await Promise.all([
            fetch(API_URL),
            fetch("/api/notes"),
          ]);

          if (!tasksRes.ok) {
            throw new Error("Could not load tasks");
          }
          const tasksData = (await tasksRes.json()) as Task[];
          if (!active) return;
          setTasks(tasksData);

          if (notesRes.ok) {
            const notesData = (await notesRes.json()) as StudyNote[];
            if (active) setNotes(notesData);
          }
        }
        if (active) setApiError("");
      } catch (error) {
        console.error("Workspace sync error:", error);
        if (active) {
          setApiError(
            user
              ? "Could not sync workspace data from Cloud. Retrying or refreshing may resolve connection issues."
              : "Could not load workspace data from the server."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadWorkspaceData();
    return () => {
      active = false;
    };
  }, [authReady, user, todayIso]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setShowForm(false);
        setDeleteTarget(null);
        setMobileNavOpen(false);
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  const completedCount = useMemo(
    () => tasks.filter((task) => task.completed).length,
    [tasks]
  );
  const pendingCount = tasks.length - completedCount;
  const progress = tasks.length
    ? Math.round((completedCount / tasks.length) * 100)
    : 0;

  const uniqueCourses = useMemo(() => {
    const set = new Set<string>();
    tasks.forEach((task) => {
      if (task.course.trim()) set.add(task.course.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [tasks]);

  const courseBreakdown = useMemo(() => {
    const map = new Map<string, { total: number; done: number }>();
    tasks.forEach((task) => {
      const name = task.course.trim() || "General";
      const prev = map.get(name) || { total: 0, done: 0 };
      map.set(name, {
        total: prev.total + 1,
        done: prev.done + (task.completed ? 1 : 0),
      });
    });
    return Array.from(map.entries())
      .map(([name, stats]) => ({
        name,
        total: stats.total,
        done: stats.done,
        pct: Math.round((stats.done / stats.total) * 100),
      }))
      .slice(0, 5);
  }, [tasks]);

  const visibleTasks = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = tasks.filter((task) => {
      const matchesSearch =
        !query || `${task.title} ${task.course}`.toLowerCase().includes(query);
      if (!matchesSearch) return false;
      if (courseFilter !== "All" && task.course.trim() !== courseFilter) {
        return false;
      }
      if (taskFilter === "Pending") return !task.completed;
      if (taskFilter === "Completed") return task.completed;
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (taskSort === "priority") {
        return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      }
      if (taskSort === "dueDate") {
        if (!a.dueDate && !b.dueDate) return 0;
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        return a.dueDate.localeCompare(b.dueDate);
      }
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [tasks, search, courseFilter, taskFilter, taskSort]);

  function handleExportCsv() {
    const headers = ["Title", "Course", "Due Date", "Priority", "Status"];
    const escapeCell = (val: string) =>
      `"${String(val).replace(/"/g, '""')}"`;

    const rows = visibleTasks.map((t) => [
      escapeCell(t.title),
      escapeCell(t.course),
      escapeCell(t.dueDate || "None"),
      escapeCell(t.priority),
      escapeCell(t.completed ? "Completed" : "Pending"),
    ]);

    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `studyflow-tasks-${todayIso}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function formatAuthError(error: unknown, fallback: string): string {
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String((error as { code?: string }).code)
        : "";
    switch (code) {
      case "auth/invalid-credential":
      case "auth/wrong-password":
      case "auth/user-not-found":
        return "Invalid email or password. Please check your credentials or create an account.";
      case "auth/email-already-in-use":
        return "An account with this email already exists. Try signing in instead.";
      case "auth/weak-password":
        return "Password is too weak. Please use at least 6 characters.";
      case "auth/invalid-email":
        return "Please enter a valid email address.";
      case "auth/operation-not-allowed":
        return "Email/Password sign-in is not enabled in Firebase Console yet. Enable it under Authentication -> Sign-in method, or use Google Sign-In.";
      case "auth/too-many-requests":
        return "Too many attempts. Please wait a moment and try again.";
      default:
        return error instanceof Error ? error.message : fallback;
    }
  }

  async function handleSignIn() {
    if (authBusy) return;
    setAuthBusy(true);
    setApiError("");
    setSyncNotice("");
    try {
      await signInWithGooglePopup();
      closeLoginPage();
    } catch (error: unknown) {
      const code =
        typeof error === "object" && error !== null && "code" in error
          ? String((error as { code?: string }).code)
          : "";
      if (code === "auth/popup-blocked") {
        try {
          await signInWithGoogleRedirect();
          return;
        } catch (redirectErr) {
          console.error("Google Redirect failed:", redirectErr);
        }
      }
      if (code !== "auth/popup-closed-by-user" && code !== "auth/cancelled-popup-request") {
        console.error("Google Sign-In failed:", error);
        setApiError("Google Sign-In popup was blocked by your browser or environment. Please allow popups for this site, or sign in using Email and Password below.");
      }
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleAppleSignIn() {
    if (authBusy) return;
    setAuthBusy(true);
    setApiError("");
    setSyncNotice("");
    try {
      await signInWithApplePopup();
      closeLoginPage();
    } catch (error: unknown) {
      const code =
        typeof error === "object" && error !== null && "code" in error
          ? String((error as { code?: string }).code)
          : "";
      if (code !== "auth/popup-closed-by-user" && code !== "auth/cancelled-popup-request") {
        console.error("Apple Sign-In failed:", error);
        setApiError("Apple Sign-In failed. Please enable the Apple provider in Firebase Console, or sign in with Google or Email/Password.");
      }
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleSignOut() {
    if (authBusy) return;
    setAuthBusy(true);
    setApiError("");
    setSyncNotice("");
    try {
      await signOutUser();
      setSignOutModalOpen(false);
      setServerSessionToken(null);
      setDisplayEmail(null);
      try {
        localStorage.removeItem("studyflow_skip_login");
      } catch {
        // Ignore storage errors
      }
      openLoginPage();
    } catch (error) {
      console.error("Sign out failed:", error);
      setApiError("Could not sign out right now.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleSyncLocalToCloud() {
    if (!cloudUid || syncingLocal) return;
    setSyncingLocal(true);
    setApiError("");
    setSyncNotice("");
    try {
      const [tasksRes, notesRes, coursesRes] = await Promise.all([
        fetch(API_URL),
        fetch("/api/notes"),
        fetch("/api/courses"),
      ]);
      const localTasks = tasksRes.ok ? ((await tasksRes.json()) as Task[]) : [];
      const localNotes = notesRes.ok ? ((await notesRes.json()) as StudyNote[]) : [];
      const localCourses = coursesRes.ok ? ((await coursesRes.json()) as CourseGrade[]) : [];

      await uploadLocalWorkspaceToCloud(cloudUid, {
        tasks: localTasks,
        notes: localNotes,
        courses: localCourses,
      });

      const [cloudTasks, cloudNotes] = await Promise.all([
        fetchCloudTasks(cloudUid),
        fetchCloudNotes(cloudUid),
      ]);
      setTasks(cloudTasks);
      setNotes(cloudNotes);
      setSyncNotice("Local tasks, notes, and grades synced to your cloud account!");
    } catch (error) {
      console.error("Sync local workspace error:", error);
      setApiError("Could not upload local data to Cloud.");
    } finally {
      setSyncingLocal(false);
    }
  }

  async function toggleTask(id: string) {
    const task = tasks.find((item) => item.id === id);
    if (!task) return;
    const nextCompleted = !task.completed;

    try {
      setApiError("");
      if (cloudUid) {
        await updateCloudTask(cloudUid, id, { completed: nextCompleted });
        setTasks((current) =>
          current.map((item) =>
            item.id === id ? { ...item, completed: nextCompleted } : item
          )
        );
      } else {
        const response = await fetch(`${API_URL}/${id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...task,
            completed: nextCompleted,
          }),
        });

        if (!response.ok) {
          throw new Error("Could not update task");
        }

        const updatedTask = (await response.json()) as Task;
        setTasks((current) =>
          current.map((item) => (item.id === id ? updatedTask : item))
        );
      }
    } catch (error) {
      console.error(error);
      setApiError("Could not update task status. Please try again.");
    }
  }

  async function updateTaskDueDate(id: string, nextDueDate: string) {
    const task = tasks.find((item) => item.id === id);
    if (!task || task.dueDate === nextDueDate) return;

    try {
      setApiError("");
      if (cloudUid) {
        await updateCloudTask(cloudUid, id, { dueDate: nextDueDate });
        setTasks((current) =>
          current.map((item) =>
            item.id === id ? { ...item, dueDate: nextDueDate } : item
          )
        );
      } else {
        const response = await fetch(`${API_URL}/${id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...task,
            dueDate: nextDueDate,
          }),
        });

        if (!response.ok) {
          throw new Error("Could not update due date");
        }

        const updatedTask = (await response.json()) as Task;
        setTasks((current) =>
          current.map((item) => (item.id === id ? updatedTask : item))
        );
      }
      setSyncNotice(
        nextDueDate
          ? `Rescheduled "${task.title}" to ${formatDate(nextDueDate)}.`
          : `Removed due date from "${task.title}".`
      );
    } catch (error) {
      console.error(error);
      setApiError("Could not update task due date. Please try again.");
    }
  }

  function toggleExpandedTask(taskId: string) {
    setExpandedTaskIds((prev) =>
      prev.includes(taskId)
        ? prev.filter((id) => id !== taskId)
        : [...prev, taskId]
    );
  }

  async function toggleSubtask(taskId: string, subtaskId: string) {
    const task = tasks.find((item) => item.id === taskId);
    if (!task || !task.subtasks) return;

    const updatedSubtasks = task.subtasks.map((sub) =>
      sub.id === subtaskId ? { ...sub, done: !sub.done } : sub
    );

    try {
      setApiError("");
      if (cloudUid) {
        await updateCloudTask(cloudUid, taskId, { subtasks: updatedSubtasks });
        setTasks((current) =>
          current.map((item) =>
            item.id === taskId ? { ...item, subtasks: updatedSubtasks } : item
          )
        );
      } else {
        const response = await fetch(`${API_URL}/${taskId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...task,
            subtasks: updatedSubtasks,
          }),
        });
        if (!response.ok) {
          throw new Error("Could not update subtask");
        }
        const updatedTask = (await response.json()) as Task;
        setTasks((current) =>
          current.map((item) => (item.id === taskId ? updatedTask : item))
        );
      }
    } catch (error) {
      console.error(error);
      setApiError("Could not update subtask. Please try again.");
    }
  }


  async function confirmDeleteTask() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      setApiError("");
      if (cloudUid) {
        await deleteCloudTask(cloudUid, deleteTarget.id);
      } else {
        const response = await fetch(`${API_URL}/${deleteTarget.id}`, {
          method: "DELETE",
        });
        if (!response.ok) {
          throw new Error("Could not delete task");
        }
      }
      setTasks((current) =>
        current.filter((task) => task.id !== deleteTarget.id)
      );
      setDeleteTarget(null);
    } catch (error) {
      console.error(error);
      setApiError("Could not delete task. Please try again.");
    } finally {
      setDeleting(false);
    }
  }

  async function handleClearCompleted() {
    if (completedCount === 0 || clearingCompleted) return;
    setClearingCompleted(true);
    try {
      setApiError("");
      if (cloudUid) {
        const completedIds = tasks.filter((t) => t.completed).map((t) => t.id);
        await clearCompletedCloudTasks(cloudUid, completedIds);
        setTasks((current) => current.filter((task) => !task.completed));
      } else {
        const response = await fetch(`${API_URL}/completed/clear`, {
          method: "DELETE",
        });
        if (!response.ok) {
          throw new Error("Could not clear completed tasks");
        }
        const data = (await response.json()) as { remaining: Task[] };
        if (Array.isArray(data.remaining)) {
          setTasks(data.remaining);
        } else {
          setTasks((current) => current.filter((task) => !task.completed));
        }
      }
    } catch (error) {
      console.error(error);
      setApiError("Could not clear completed tasks. Please try again.");
    } finally {
      setClearingCompleted(false);
    }
  }


  function openNewTaskForm(prefilledDate = "") {
    setTitle("");
    setCourse("");
    setDueDate(prefilledDate);
    setPriority("Medium");
    setSubtasks([]);
    setNewSubtaskText("");
    setEditingTaskId(null);
    setShowForm(true);
  }

  function openEditTaskForm(task: Task) {
    setTitle(task.title);
    setCourse(task.course);
    setDueDate(task.dueDate);
    setPriority(task.priority);
    setSubtasks(task.subtasks ? [...task.subtasks] : []);
    setNewSubtaskText("");
    setEditingTaskId(task.id);
    setShowForm(true);
  }

  function closeForm() {
    setTitle("");
    setCourse("");
    setDueDate("");
    setPriority("Medium");
    setSubtasks([]);
    setNewSubtaskText("");
    setEditingTaskId(null);
    setShowForm(false);
  }

  function handleAddSubtaskInModal() {
    const trimmed = newSubtaskText.trim();
    if (!trimmed) return;
    setSubtasks((prev) => [
      ...prev,
      {
        id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        text: trimmed,
        done: false,
      },
    ]);
    setNewSubtaskText("");
  }

  function handleToggleSubtaskInModal(subId: string) {
    setSubtasks((prev) =>
      prev.map((sub) =>
        sub.id === subId ? { ...sub, done: !sub.done } : sub
      )
    );
  }

  function handleRemoveSubtaskInModal(subId: string) {
    setSubtasks((prev) => prev.filter((sub) => sub.id !== subId));
  }

  async function handleSaveTask(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) return;

    const pendingSubtask = newSubtaskText.trim()
      ? [
          ...subtasks,
          {
            id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            text: newSubtaskText.trim(),
            done: false,
          },
        ]
      : subtasks;

    const taskDetails = {
      title: title.trim(),
      course: course.trim() || "General",
      dueDate,
      priority,
      subtasks: pendingSubtask,
    };

    setSubmitting(true);
    try {
      setApiError("");
      if (cloudUid) {
        if (editingTaskId !== null) {
          await updateCloudTask(cloudUid, editingTaskId, taskDetails);
          setTasks((current) =>
            current.map((task) =>
              task.id === editingTaskId ? { ...task, ...taskDetails } : task
            )
          );
        } else {
          const newTask = await createCloudTask(cloudUid, taskDetails);
          setTasks((current) => [newTask, ...current]);
        }
      } else if (editingTaskId !== null) {
        const response = await fetch(`${API_URL}/${editingTaskId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(taskDetails),
        });
        if (!response.ok) {
          throw new Error("Could not update task");
        }
        const updatedTask = (await response.json()) as Task;
        setTasks((current) =>
          current.map((task) => (task.id === editingTaskId ? updatedTask : task))
        );
      } else {
        const response = await fetch(API_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(taskDetails),
        });
        if (!response.ok) {
          throw new Error("Could not create task");
        }
        const newTask = (await response.json()) as Task;
        setTasks((current) => [newTask, ...current]);
      }
      closeForm();
    } catch (error) {
      console.error(error);
      setApiError("Could not save task. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveSummaryToNotes(input: {
    title: string;
    course: string;
    content: string;
  }) {
    if (cloudUid) {
      const saved = await saveCloudNote(cloudUid, input);
      setNotes((prev) => [saved, ...prev]);
      return;
    }

    const res = await fetch("/api/notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    const raw = await res.text();
    const data = JSON.parse(raw) as StudyNote & { error?: string };
    if (!res.ok) throw new Error(data.error || "Could not save note.");
    setNotes((prev) => [data, ...prev]);
  }

  function handleTasksAddedFromAI(newTasks: Task[]) {
    setTasks((current) => [...newTasks, ...current]);
  }

  function switchPage(page: NavPage) {
    if (page === "Login / Account") {
      openLoginPage();
      return;
    }
    if (page !== activePage) {
      setPageHistory((prev) => [...prev.slice(-19), activePage]);
      setActivePage(page);
    }
    setMobileNavOpen(false);
  }

  const canGoBack = pageHistory.length > 0 || activePage !== "Dashboard";

  function handleBack() {
    if (pageHistory.length > 0) {
      const previousPage = pageHistory[pageHistory.length - 1];
      setPageHistory((prev) => prev.slice(0, -1));
      setActivePage(previousPage);
      setMobileNavOpen(false);
      return;
    }
    if (activePage !== "Dashboard") {
      setActivePage("Dashboard");
      setMobileNavOpen(false);
    }
  }

  function toggleSidebarSection(sectionId: SidebarSectionId) {
    setOpenSections((prev) => ({ ...prev, [sectionId]: !prev[sectionId] }));
  }

  const pageSubtitle: Record<NavPage, string> = {
    Dashboard: "Organize your studies, manage your schedule, and stay focused.",
    "My Tasks": "Filter by subject, export CSV, and keep coursework moving.",
    Schedule: "See your upcoming 7 days and catch overdue items early.",
    "Reminder Center":
      "Track assignment deadlines, exam countdowns, class notifications, and custom study reminders.",
    "Study Statistics":
      "Analyze total study hours, weekly learning activity, assignments, and subject-wise progress.",
    "My Timetable":
      "Organize daily and weekly class schedules with subject tags and class reminders.",
    "Attendance Tracker":
      "Log daily attendance, monitor subject-wise percentages, and visualize your consistency.",
    "Assignment Manager":
      "Manage college assignments, set submission deadlines, priorities, and reminders.",
    "Exam Preparation":
      "Plan upcoming exam dates, subject-wise strategies, and track syllabus completion.",
    "Study Goals":
      "Set daily and weekly learning targets, track completion bars, and keep your streak alive.",
    "Habit Tracker":
      "Build consistent study routines with a 7-day check-in matrix and streak tracker.",
    "Formula Vault":
      "Store key math, physics, chemistry, and computer science formulas ready for one-click copy.",
    "Study Sounds":
      "Mix ambient rain, warm brown noise, and calm alpha waves for distraction-free study sessions.",
    "Expense Tracker":
      "Monitor monthly student budgets, textbooks, hostel fees, and daily spending.",
    "Quick Links":
      "Pin and organize course portals, research libraries, and reference websites.",
    "Project Tracker":
      "Break capstone and lab projects into clear milestones and track stage progress.",
    "Revision Tracker":
      "Review tough concepts with spaced-repetition intervals and mastery tracking.",
    "Citation Builder":
      "Format APA, MLA, IEEE, and Chicago citations and export your BibTeX bibliography.",
    "Scientific Calc":
      "Evaluate scientific math expressions with calculation tape and instant unit conversions.",
    "Focus Mode":
      "Enter deep work sessions with Pomodoro sprints and ambient focus sounds.",
    "Resource Hub":
      "Upload PDFs and study materials, organize by subject, search, and summarize with AI.",
    Library:
      "Browse recommended textbooks, research papers, and study resources.",
    Dictionary: "Instantly lookup academic terms, formulas, and definitions.",
    "Notes & Cards":
      "Capture study notes, flip flashcards, and test yourself with AI quizzes.",
    "Student Community":
      "Share study resources, discuss academic topics, and collaborate in subject study groups.",
    "Grades & GPA":
      "Track course scores, simulate what-if grades, and monitor your cumulative GPA.",
    "AI Study Assistant":
      "Ask academic questions, get simple explanations, build study plans, and summarize documents.",
    "AI Tutor":
      "Solve study doubts step-by-step or summarize lecture notes into key takeaways.",
    "AI Planner":
      "Turn big assignments and exams into manageable daily study milestones.",
    "Login / Account":
      "Sign in, create an account, or manage your synced cloud profile.",
    Settings: strings.settingsSubtitle,
  };

  function handleMinimizeWindow() {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    }
    setIsMaximized(false);
    setWindowMode("minimized");
  }

  function handleToggleMaximize() {
    if (windowMode !== "normal") {
      setWindowMode("normal");
      return;
    }
    const next = !isMaximized;
    setIsMaximized(next);
    if (next) {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    } else if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    }
  }

  function handleCloseWindow() {
    setLeaveIntent("close");
    setLeaveConfirmOpen(true);
  }

  function handleCancelLeave() {
    setLeaveConfirmOpen(false);
  }

  function handleConfirmLeave() {
    allowUnloadRef.current = true;
    setLeaveConfirmOpen(false);
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    }
    setIsMaximized(false);
    setWindowMode("normal");

    if (leaveIntent === "navigate_back") {
      bypassPopGuardRef.current = true;
      try {
        window.history.back();
      } catch {
        // Ignore history errors
      }
      return;
    }

    try {
      window.close();
    } catch {
      // Ignored by browsers when window was not script-opened
    }

    if (!window.closed) {
      if (user && !showLoginScreen) {
        openLoginPage();
      } else if (window.history.length > 1) {
        bypassPopGuardRef.current = true;
        try {
          window.history.back();
        } catch {
          // Ignore history errors
        }
      }
    }
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F7F8F5] text-[#252B2A] dark:bg-[#171C1B] dark:text-[#F1F4F2] flex items-center justify-center p-6 transition-colors duration-300">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-tr from-[#16866A] via-[#269D7E] to-[#D5B46A] font-display text-lg font-bold text-white shadow-[0_12px_28px_-8px_rgba(22,134,106,0.45)] dark:from-[#42C99A] dark:to-[#D5B46A] dark:text-[#171C1B]">
            SF
          </div>
          <p className="text-xs font-medium text-[#252B2A]/65 dark:text-[#9DB0AA] tracking-wide">Loading Study Flow...</p>
        </div>
      </div>
    );
  }

  if (windowMode === "minimized") {
    return (
      <div className="min-h-screen bg-[#F7F8F5] text-[#252B2A] dark:bg-[#171C1B] dark:text-[#F1F4F2] transition-colors duration-300">
        <div className="fixed right-5 bottom-5 z-50 flex items-center gap-3 rounded-2xl border border-[#DCEBE2] bg-white px-4 py-2.5 shadow-[0_16px_40px_-12px_rgba(22,134,106,0.22)] backdrop-blur-xl dark:border-[#344B40] dark:bg-[#222A28]">
          <button
            type="button"
            onClick={() => setWindowMode("normal")}
            className="flex items-center gap-2.5 text-left"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-tr from-[#16866A] to-[#D5B46A] font-display text-xs font-bold text-white dark:from-[#42C99A] dark:to-[#D5B46A] dark:text-[#171C1B]">
              SF
            </span>
            <span>
              <span className="block text-sm font-bold text-[#252B2A] dark:text-[#F1F4F2]">
                Study Flow
              </span>
              <span className="block text-xs text-[#252B2A]/60 dark:text-[#9DB0AA]">
                {!user || showLoginScreen ? "Home" : activePage} · Minimized
              </span>
            </span>
          </button>

          <div className="ml-2 flex items-center gap-1 border-l border-[#DCEBE2] pl-2.5 dark:border-[#344B40]">
            <button
              type="button"
              onClick={() => setWindowMode("normal")}
              aria-label="Restore Study Flow"
              title="Restore"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#DCEBE2] bg-[#F7F8F5] text-[#252B2A]/75 transition-colors hover:border-[#16866A] hover:bg-[#DCEBE2]/70 hover:text-[#16866A] dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]/80 dark:hover:border-[#42C99A] dark:hover:text-[#42C99A]"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleCloseWindow}
              aria-label="Close Study Flow"
              title="Close"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#DCEBE2] bg-[#F7F8F5] text-[#252B2A]/75 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]/80 dark:hover:border-rose-500/40 dark:hover:text-rose-400"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
        <ConfirmLeaveModal
          open={leaveConfirmOpen}
          onConfirm={handleConfirmLeave}
          onCancel={handleCancelLeave}
        />
      </div>
    );
  }

  if (!user || showLoginScreen) {
    return (
      <div className="min-h-screen w-full bg-[#F7F8F5] text-[#252B2A] dark:bg-[#171C1B] dark:text-[#F1F4F2] transition-colors duration-300">
        <LoginPage
          user={user}
          displayEmail={displayEmail}
          authBusy={authBusy}
          apiError={apiError}
          setApiError={setApiError}
          authNotice={authNotice}
          setAuthNotice={setAuthNotice}
          onSignInWithGoogle={handleSignIn}
          onSignInWithApple={handleAppleSignIn}
          onEmailAuth={async (mode, em, pass, recoveryMeta) => {
            setAuthBusy(true);
            setApiError("");
            setAuthNotice("");
            try {
              if (mode === "signup") {
                const createdUser = await signUpWithEmail(em, pass);
                const idToken = await createdUser.getIdToken();
                const syncRes = await fetch("/api/auth/sync-profile", {
                  method: "POST",
                  headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${idToken}`,
                  },
                  body: JSON.stringify({
                    email: em,
                    password: pass,
                    recoveryEmail: recoveryMeta?.recoveryEmail || "",
                  }),
                });
                const syncData = (await syncRes.json().catch(() => ({}))) as {
                  error?: string;
                  email?: string;
                };
                if (!syncRes.ok) {
                  setAuthNotice(
                    syncData.error ||
                      "Account created! You can add a recovery email anytime in Account Settings."
                  );
                } else if (syncData.email) {
                  setDisplayEmail(syncData.email);
                }
              } else {
                try {
                  const fbUser = await signInWithEmail(em, pass);
                  const idToken = await fbUser.getIdToken();
                  void fetch("/api/auth/sync-profile", {
                    method: "POST",
                    headers: {
                      "Content-Type": "application/json",
                      Authorization: `Bearer ${idToken}`,
                    },
                    body: JSON.stringify({ email: em, password: pass }),
                  }).catch(() => {});
                } catch (fbErr) {
                  // Verify against server password store in case user reset password via Email OTP
                  const serverRes = await fetch("/api/auth/login", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ email: em, password: pass }),
                  });
                  if (serverRes.ok) {
                    const serverData = (await serverRes.json()) as {
                      token: string;
                      account?: { email?: string };
                    };
                    setServerSessionToken(serverData.token);
                    setAuthNotice(
                      "Your updated Email OTP password is verified! If your cloud session used an older password, sign in with Google or update your password in Account Settings."
                    );
                    return;
                  }
                  throw fbErr;
                }
              }
              closeLoginPage();
            } catch (err) {
              setApiError(formatAuthError(err, "Authentication failed."));
            } finally {
              setAuthBusy(false);
            }
          }}
          onSignOut={() => setSignOutModalOpen(true)}
          onForceSignOut={handleSignOut}
          onGoToDashboard={closeLoginPage}
          getAuthToken={getAuthToken}
          onEmailUpdated={(newEmail) => setDisplayEmail(newEmail)}
          isMaximized={isMaximized}
          darkMode={darkMode}
          onToggleTheme={() => handleDarkModeChange(!darkMode)}
          onMinimizeWindow={handleMinimizeWindow}
          onToggleMaximize={handleToggleMaximize}
          onCloseWindow={handleCloseWindow}
        />
        <ConfirmSignOutModal
          open={signOutModalOpen}
          busy={authBusy}
          onConfirm={handleSignOut}
          onCancel={() => setSignOutModalOpen(false)}
        />
        <ConfirmLeaveModal
          open={leaveConfirmOpen}
          onConfirm={handleConfirmLeave}
          onCancel={handleCancelLeave}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen home-canvas-light text-[#252B2A] dark:bg-[#171C1B] dark:text-[#F1F4F2] lg:flex transition-colors duration-300">
      {/* Mobile / Maximized Sidebar Backdrop */}
      {mobileNavOpen && (
        <div
          className={`fixed inset-0 z-40 bg-[#252B2A]/25 backdrop-blur-[2px] dark:bg-black/65 ${
            isMaximized ? "" : "lg:hidden"
          }`}
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar — Dual-Theme Editorial Surface */}
      <aside
        ref={sidebarRef}
        className={`fixed inset-y-0 left-0 z-50 flex h-screen max-h-screen w-64 shrink-0 flex-col overflow-hidden border-r border-[#DCEBE2] bg-white/95 backdrop-blur-xl transition-all duration-200 dark:border-[#344B40]/70 dark:bg-[#222A28]/95 ${
          isMaximized ? "" : "lg:sticky lg:top-0 lg:z-30 lg:translate-x-0"
        } ${mobileNavOpen ? "translate-x-0" : "-translate-x-full"}`}
        style={{
          height: "100vh",
          maxHeight: "100vh",
          overscrollBehavior: "contain",
        }}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[#DCEBE2]/80 px-5 py-5 dark:border-[#344B40]/60">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#16866A] to-[#D5B46A] font-display text-sm font-extrabold text-white shadow-[0_6px_18px_-4px_rgba(22,134,106,0.45)] dark:from-[#42C99A] dark:to-[#D5B46A] dark:text-[#171C1B]">
              SF
            </div>
            <div>
              <h2 className="text-[15px] font-bold tracking-tight text-[#252B2A] dark:text-[#F1F4F2]">
                StudyFlow
              </h2>
              <p className="text-[11px] font-medium text-[#252B2A]/60 dark:text-[#9DB0AA]">
                Student Ecosystem
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation"
            className={`rounded-lg p-1.5 text-[#252B2A]/60 hover:bg-[#DCEBE2]/70 dark:text-[#9DB0AA] dark:hover:bg-[#344B40]/60 ${
              isMaximized ? "" : "lg:hidden"
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Logged-in User Profile directly below brand logo (appears once in sidebar) */}
        <div className="flex shrink-0 items-center gap-3 border-b border-[#DCEBE2]/80 px-5 py-3.5 dark:border-[#344B40]/60">
          {(user?.photoURL || customAvatarUrl) ? (
            <img
              src={user?.photoURL || customAvatarUrl || ""}
              alt={user?.displayName || customFullName || "User avatar"}
              className="h-9 w-9 shrink-0 rounded-full object-cover ring-2 ring-[#DCEBE2] dark:ring-[#344B40]"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#16866A] text-xs font-bold text-white ring-2 ring-[#DCEBE2] dark:bg-[#42C99A] dark:text-[#171C1B] dark:ring-[#344B40]">
              {((user?.displayName || customFullName || user?.email)?.[0] || "S").toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
              {user?.displayName || customFullName || user?.email?.split("@")[0] || "Guest Student"}
            </p>
          </div>
        </div>

        <div
          ref={sidebarMenuRef}
          className="sidebar-menu-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-4"
          style={{
            overflowY: "auto",
            overscrollBehavior: "contain",
            WebkitOverflowScrolling: "touch",
            touchAction: "pan-y",
          }}
        >
          {/* Quick Menu Search Filter */}
          <div className="relative mb-3.5">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#5D6B67] dark:text-[#9DB0AA]" />
            <input
              type="text"
              value={sidebarSearch}
              onChange={(e) => setSidebarSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && sidebarSearch.trim()) {
                  const q = sidebarSearch.trim().toLowerCase();
                  const firstMatch = SIDEBAR_SECTIONS.flatMap((s) => s.items).find((item) =>
                    item.label.toLowerCase().includes(q)
                  );
                  if (firstMatch) {
                    switchPage(firstMatch.label);
                    setSidebarSearch("");
                  }
                } else if (e.key === "Escape") {
                  setSidebarSearch("");
                }
              }}
              placeholder="Jump to menu tool..."
              aria-label="Filter menu items"
              className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] py-1.5 pr-7 pl-8 text-xs text-[#252B2A] placeholder:text-[#8E9B97] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#6E817B] dark:focus:border-[#42C99A]"
            />
            {sidebarSearch && (
              <button
                type="button"
                onClick={() => setSidebarSearch("")}
                aria-label="Clear menu filter"
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-[#5D6B67] hover:text-[#252B2A] dark:text-[#9DB0AA] dark:hover:text-[#F1F4F2]"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <nav className="space-y-4" aria-label="Primary navigation">
            {(() => {
              const query = sidebarSearch.trim().toLowerCase();
              const visibleSections = SIDEBAR_SECTIONS.map((section) => ({
                ...section,
                items: query
                  ? section.items.filter((item) =>
                      item.label.toLowerCase().includes(query)
                    )
                  : section.items,
              })).filter((section) => section.items.length > 0);

              if (visibleSections.length === 0) {
                return (
                  <p className="px-2 py-4 text-center text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
                    No matching menu tools
                  </p>
                );
              }

              return visibleSections.map((section) => {
                const isOpen = query ? true : openSections[section.id];
                return (
                  <div key={section.id} className="space-y-1">
                    <button
                      type="button"
                      onClick={() => toggleSidebarSection(section.id)}
                      aria-expanded={isOpen}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[11px] font-bold tracking-wider uppercase transition-colors ${section.titleColor}`}
                    >
                      <span>{section.label}</span>
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform duration-200 ${
                          isOpen ? "rotate-0" : "-rotate-90"
                        }`}
                      />
                    </button>

                    {isOpen && (
                      <div className="space-y-0.5 pl-0.5">
                        {section.items.map((item) => {
                          const Icon = item.icon;
                          const isActive = activePage === item.label;
                          const navButton = (
                            <button
                              type="button"
                              onClick={() => switchPage(item.label)}
                              className={`group flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] transition-all duration-150 whitespace-nowrap ${
                                isActive
                                  ? "bg-brand-100/85 text-brand-700 font-semibold shadow-[0_2px_10px_-4px_rgba(22,134,106,0.2)] ring-1 ring-brand-600/20 dark:bg-brand-900/55 dark:text-brand-300 dark:ring-brand-400/30"
                                  : "font-medium text-[#252B2A]/80 hover:translate-x-0.5 hover:bg-brand-50/80 hover:text-brand-700 dark:text-[#F1F4F2]/80 dark:hover:bg-brand-950/50 dark:hover:text-brand-300"
                              }`}
                            >
                              <Icon
                                className={`h-4 w-4 shrink-0 transition-transform duration-150 ${
                                  isActive
                                    ? "scale-105 text-brand-600 dark:text-brand-400"
                                    : `${section.iconAccent} opacity-85 group-hover:scale-105 group-hover:opacity-100`
                                }`}
                              />
                              <span className="truncate">{item.label}</span>
                            </button>
                          );

                          if (item.label === "Dashboard") {
                            return (
                              <div
                                key={item.label}
                                className="flex items-center gap-1.5"
                              >
                                <div className="min-w-0 flex-1">{navButton}</div>
                                <button
                                  type="button"
                                  onClick={handleBack}
                                  disabled={!canGoBack}
                                  aria-label={
                                    pageHistory.length > 0
                                      ? `Go back to ${pageHistory[pageHistory.length - 1]}`
                                      : "Back to Dashboard"
                                  }
                                  title={
                                    pageHistory.length > 0
                                      ? `Back to ${pageHistory[pageHistory.length - 1]}`
                                      : activePage !== "Dashboard"
                                        ? "Back to Dashboard"
                                        : "Back"
                                  }
                                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#DCEBE2] bg-[#F7F8F5] text-[#252B2A]/75 transition-colors hover:border-[#16866A] hover:bg-[#DCEBE2]/70 hover:text-[#16866A] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]/80 dark:hover:border-[#42C99A] dark:hover:bg-[#344B40]/60 dark:hover:text-[#42C99A]"
                                >
                                  <ArrowLeft className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            );
                          }

                          return <div key={item.label}>{navButton}</div>;
                        })}
                      </div>
                    )}
                  </div>
                );
              });
            })()}
          </nav>
        </div>

        <div className="shrink-0 border-t border-[#DCEBE2]/80 p-4 dark:border-[#344B40]/60">
          <div className="flex items-center justify-between gap-2 px-1">
            <span className="text-xs font-medium text-[#252B2A]/60 dark:text-[#9DB0AA]">
              Accent
            </span>
            <div className="flex items-center gap-1.5" role="group" aria-label="Color theme">
              {ACCENT_THEMES.map((themeOption) => {
                const isSelected = accentTheme === themeOption.id;
                return (
                  <button
                    key={themeOption.id}
                    type="button"
                    onClick={() => setAccentTheme(themeOption.id)}
                    aria-label={themeOption.label}
                    aria-pressed={isSelected}
                    title={themeOption.label}
                    className={`h-5 w-5 rounded-full border transition-transform ${
                      isSelected
                        ? "scale-110 border-[#252B2A] ring-2 ring-[#16866A]/35 dark:border-[#F1F4F2] dark:ring-[#42C99A]/40"
                        : "border-black/15 hover:scale-105 dark:border-white/20"
                    }`}
                    style={{ backgroundColor: themeOption.swatch }}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[#DCEBE2] bg-[#F7F8F5]/85 px-4 backdrop-blur-xl transition-colors duration-300 dark:border-[#344B40]/70 dark:bg-[#171C1B]/90 sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className={`rounded-xl border border-[#DCEBE2] bg-white p-2 text-[#252B2A]/80 hover:bg-[#DCEBE2]/60 dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#F1F4F2] dark:hover:bg-[#344B40] ${
                isMaximized ? "" : "lg:hidden"
              }`}
            >
              <Menu className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={handleBack}
              disabled={!canGoBack}
              aria-label={
                pageHistory.length > 0
                  ? `Go back to ${pageHistory[pageHistory.length - 1]}`
                  : "Back to Dashboard"
              }
              title={
                pageHistory.length > 0
                  ? `Back to ${pageHistory[pageHistory.length - 1]}`
                  : activePage !== "Dashboard"
                    ? "Back to Dashboard"
                    : "Back"
              }
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#DCEBE2] bg-white text-[#252B2A]/80 transition-colors hover:border-[#16866A] hover:bg-[#DCEBE2]/60 hover:text-[#16866A] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#F1F4F2]/80 dark:hover:border-[#42C99A] dark:hover:bg-[#344B40] dark:hover:text-[#42C99A]"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-2 truncate text-sm text-[#252B2A]/60 dark:text-[#9DB0AA]">
              <button
                type="button"
                onClick={() => switchPage("Dashboard")}
                className="transition-colors hover:text-[#16866A] dark:hover:text-[#42C99A]"
              >
                Workspace
              </button>
              <span aria-hidden="true">/</span>
              <span className="truncate font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                {activePage}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <div className="relative hidden sm:block">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#252B2A]/45 dark:text-[#9DB0AA]" />
              <input
                type="search"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  if (
                    activePage !== "Dashboard" &&
                    activePage !== "My Tasks" &&
                    event.target.value.trim()
                  ) {
                    switchPage("My Tasks");
                  }
                }}
                placeholder="Search tasks..."
                aria-label="Search tasks"
                className="w-52 rounded-xl border border-[#DCEBE2] bg-white py-1.5 pr-3 pl-9 text-sm text-[#252B2A] placeholder:text-[#252B2A]/45 focus:border-[#16866A] focus:outline-none focus:ring-2 focus:ring-[#16866A]/20 dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#F1F4F2] dark:placeholder:text-[#9DB0AA] dark:focus:border-[#42C99A] dark:focus:ring-[#42C99A]/25 md:w-60"
              />
            </div>

            <button
              type="button"
              onClick={() => handleDarkModeChange(!darkMode)}
              aria-label={
                darkMode ? "Switch to light mode" : "Switch to dark mode"
              }
              title={darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#D5B46A]/50 bg-[#D5B46A]/15 text-[#252B2A] transition-all hover:bg-[#D5B46A]/25 dark:border-[#D5B46A]/40 dark:bg-[#222A28] dark:text-[#D5B46A] dark:hover:bg-[#344B40]"
            >
              {darkMode ? (
                <Sun className="h-4 w-4 text-[#D5B46A]" />
              ) : (
                <Moon className="h-4 w-4 text-[#16866A]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => switchPage("Settings")}
              aria-label="Open Settings"
              title="Settings"
              className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-all ${
                activePage === "Settings"
                  ? "border-[#16866A] bg-[#DCEBE2] text-[#16866A] shadow-xs dark:border-[#42C99A] dark:bg-[#344B40] dark:text-[#42C99A]"
                  : "border-[#DCEBE2] bg-white text-[#252B2A] hover:bg-[#DCEBE2]/60 dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#F1F4F2] dark:hover:bg-[#344B40]"
              }`}
            >
              <SettingsIcon className="h-4 w-4" />
            </button>

            {user ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSignOutModalOpen(true)}
                  disabled={authBusy}
                  className="hidden h-9 items-center gap-1.5 rounded-xl border border-[#DCEBE2] bg-white px-3 text-xs font-semibold text-[#252B2A] transition-colors hover:border-[#D5B46A] hover:bg-[#D5B46A]/15 disabled:opacity-60 dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#F1F4F2] dark:hover:bg-[#344B40] md:inline-flex whitespace-nowrap"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign out
                </button>
                {(customAvatarUrl || user.photoURL) ? (
                  <button
                    type="button"
                    onClick={() => switchPage("Settings")}
                    title={displayEmail || user.email || customFullName || user.displayName || "Open Settings"}
                    className="rounded-xl transition-transform hover:scale-105"
                  >
                    <img
                      src={customAvatarUrl || user.photoURL || ""}
                      alt={customFullName || user.displayName || "Profile"}
                      className="h-9 w-9 rounded-xl border border-[#DCEBE2] object-cover dark:border-[#344B40]"
                      referrerPolicy="no-referrer"
                    />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => switchPage("Settings")}
                    title={displayEmail || user.email || customFullName || user.displayName || "Open Settings"}
                    className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#16866A] to-[#D5B46A] text-xs font-bold text-white shadow-xs transition-transform hover:scale-105 dark:from-[#42C99A] dark:to-[#D5B46A] dark:text-[#171C1B]"
                  >
                    {((customFullName || user.displayName)?.[0] || "S").toUpperCase()}
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => switchPage("Login / Account")}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#16866A] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#126F58] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#5AD8AB] whitespace-nowrap shadow-sm"
              >
                <LogIn className="h-3.5 w-3.5" />
                Login / Account
              </button>
            )}

            {/* Simple Corner Window Controls: Minimize, Maximize, Close */}
            <div
              className="ml-1 flex items-center gap-1 border-l border-[#DCEBE2] pl-2.5 dark:border-[#344B40]"
              role="group"
              aria-label="Window controls"
            >
              <button
                type="button"
                onClick={handleMinimizeWindow}
                aria-label="Minimize workspace"
                title="Minimize"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#DCEBE2] bg-white text-[#252B2A]/75 transition-colors hover:bg-[#DCEBE2]/50 hover:text-[#252B2A] dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#F1F4F2]/80 dark:hover:bg-[#344B40]"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleToggleMaximize}
                aria-label={
                  isMaximized ? "Restore window size" : "Maximize workspace"
                }
                title={isMaximized ? "Restore size" : "Maximize"}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#DCEBE2] bg-white text-[#252B2A]/75 transition-colors hover:border-[#16866A] hover:bg-[#DCEBE2]/60 hover:text-[#16866A] dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#F1F4F2]/80 dark:hover:border-[#42C99A] dark:hover:bg-[#344B40] dark:hover:text-[#42C99A]"
              >
                {isMaximized ? (
                  <Minimize2 className="h-3.5 w-3.5" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={handleCloseWindow}
                aria-label="Close workspace"
                title="Close"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#DCEBE2] bg-white text-[#252B2A]/75 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-600 dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#F1F4F2]/80 dark:hover:border-red-800 dark:hover:bg-red-950/60 dark:hover:text-red-400"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </header>

        {/* Main Viewport */}
        <main
          className={`mx-auto w-full flex-1 px-4 py-7 sm:px-8 ${
            isMaximized ? "max-w-none" : "max-w-[1240px]"
          }`}
        >
          {/* Page Header (non-Dashboard pages keep standard header) */}
          {activePage !== "Dashboard" && (
            <section className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="text-xs font-semibold tracking-wide text-[#16866A] dark:text-[#42C99A]">
                  StudyFlow Workspace
                </p>
                <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#252B2A] sm:text-3xl dark:text-[#F1F4F2]">
                  {activePage}
                </h1>
                <p className="mt-1 text-sm text-[#252B2A]/65 dark:text-[#9DB0AA]">
                  {pageSubtitle[activePage]}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {activePage === "My Tasks" && visibleTasks.length > 0 && (
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-[#DCEBE2] bg-white px-3.5 py-2.5 text-sm font-medium text-[#252B2A] shadow-xs transition-colors hover:bg-[#DCEBE2]/50 dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#F1F4F2] dark:hover:bg-[#344B40] whitespace-nowrap"
                  >
                    <Download className="h-4 w-4" />
                    Export CSV
                  </button>
                )}

                {(activePage === "My Tasks" || activePage === "Schedule") && (
                  <button
                    type="button"
                    onClick={() => openNewTaskForm("")}
                    className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#16866A] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_8px_20px_-6px_rgba(22,134,106,0.45)] transition-all hover:bg-[#126F58] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#5AD8AB] whitespace-nowrap"
                  >
                    <Plus className="h-4 w-4" />
                    Add New Task
                  </button>
                )}
              </div>
            </section>
          )}

          {/* Mobile Search Input */}
          {(activePage === "Dashboard" || activePage === "My Tasks") && (
            <div className="relative mb-6 sm:hidden">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#5D6B67] dark:text-[#9DB0AA]" />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search tasks..."
                aria-label="Search tasks"
                className="w-full rounded-xl border border-[#DCEBE2] bg-white py-2 pr-3 pl-9 text-sm text-[#252B2A] placeholder:text-[#8E9B97] focus:border-[#16866A] focus:outline-none focus:ring-2 focus:ring-[#16866A]/15 dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#F1F4F2] dark:placeholder:text-[#6E817B] dark:focus:border-[#42C99A]"
              />
            </div>
          )}

          {syncNotice && (
            <div className="mb-6 flex items-center justify-between gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{syncNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setSyncNotice("")}
                aria-label="Dismiss notice"
                className="rounded p-1 hover:bg-emerald-100 dark:hover:bg-emerald-900"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {apiError && (
            <div
              role="alert"
              className="mb-6 flex items-center gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{apiError}</span>
            </div>
          )}

          {activePage === "AI Planner" ? (
            <AIPlanner
              pendingTasks={tasks.filter((task) => !task.completed)}
              cloudUid={cloudUid}
              onTasksAdded={handleTasksAddedFromAI}
              onViewTasks={() => switchPage("My Tasks")}
            />
          ) : activePage === "AI Study Assistant" ? (
            <AIStudyAssistant
              cloudUid={cloudUid}
              notes={notes}
              prefillResource={prefillResource}
              onClearPrefill={() => setPrefillResource(null)}
            />
          ) : activePage === "AI Tutor" ? (
            <AITutor
              notes={notes}
              cloudUid={cloudUid}
              onSaveSummaryToNotes={handleSaveSummaryToNotes}
            />
          ) : activePage === "My Timetable" ? (
            <TimetableView cloudUid={cloudUid} />
          ) : activePage === "Attendance Tracker" ? (
            <AttendanceTracker cloudUid={cloudUid} />
          ) : activePage === "Assignment Manager" ? (
            <AssignmentManager cloudUid={cloudUid} />
          ) : activePage === "Exam Preparation" ? (
            <ExamPrep cloudUid={cloudUid} />
          ) : activePage === "Study Goals" ? (
            <StudyGoals cloudUid={cloudUid} />
          ) : activePage === "Habit Tracker" ? (
            <HabitTracker cloudUid={cloudUid} />
          ) : activePage === "Formula Vault" ? (
            <FormulaVault cloudUid={cloudUid} />
          ) : activePage === "Study Sounds" ? (
            <StudySounds />
          ) : activePage === "Expense Tracker" ? (
            <ExpenseTracker cloudUid={cloudUid} />
          ) : activePage === "Quick Links" ? (
            <QuickLinks cloudUid={cloudUid} />
          ) : activePage === "Project Tracker" ? (
            <ProjectTracker cloudUid={cloudUid} />
          ) : activePage === "Revision Tracker" ? (
            <RevisionTracker cloudUid={cloudUid} />
          ) : activePage === "Citation Builder" ? (
            <CitationBuilder cloudUid={cloudUid} />
          ) : activePage === "Scientific Calc" ? (
            <ScientificCalculator />
          ) : activePage === "Resource Hub" ? (
            <ResourceHub
              cloudUid={cloudUid}
              onSummarizeResource={(resource) => {
                setPrefillResource(resource);
                switchPage("AI Study Assistant");
              }}
            />
          ) : activePage === "Reminder Center" ? (
            <ReminderCenter cloudUid={cloudUid} />
          ) : activePage === "Study Statistics" ? (
            <StudyStatistics cloudUid={cloudUid} tasks={tasks} />
          ) : activePage === "Student Community" ? (
            <StudentCommunity
              cloudUid={cloudUid}
              displayName={
                user?.displayName || user?.email?.split("@")[0] || "Student"
              }
            />
          ) : activePage === "Focus Mode" ? (
            <FocusMode tasks={tasks} />
          ) : activePage === "Library" ? (
            <Library />
          ) : activePage === "Dictionary" ? (
            <Dictionary />
          ) : activePage === "Schedule" ? (
            <ScheduleView
              tasks={tasks}
              onToggleTask={toggleTask}
              onEditTask={openEditTaskForm}
              onAddTaskForDate={(date) => openNewTaskForm(date)}
            />
          ) : activePage === "Notes & Cards" ? (
            <NotesFlashcards
              cloudUid={cloudUid}
              onNotesChange={setNotes}
            />
          ) : activePage === "Grades & GPA" ? (
            <GradesTracker cloudUid={cloudUid} />
          ) : activePage === "Settings" ? (
            <SettingsPage
              user={user}
              displayEmail={displayEmail}
              customAvatarUrl={customAvatarUrl}
              customFullName={customFullName}
              darkMode={darkMode}
              onToggleDarkMode={handleDarkModeChange}
              accentTheme={accentTheme}
              accentThemes={ACCENT_THEMES}
              onChangeAccentTheme={(nextAccent) => setAccentTheme(nextAccent)}
              preferences={userPreferences}
              onUpdatePreferences={handleUpdatePreferences}
              getAuthToken={getAuthToken}
              deviceId={deviceId}
              onProfileUpdated={(updates) => {
                if (typeof updates.fullName === "string") {
                  setCustomFullName(updates.fullName);
                }
                if (typeof updates.avatarUrl === "string") {
                  setCustomAvatarUrl(updates.avatarUrl);
                }
              }}
              onEmailUpdated={(nextEmail) => setDisplayEmail(nextEmail)}
              onOpenLoginPage={openLoginPage}
              onForceSignOut={handleSignOut}
            />
          ) : (
            <div className="space-y-5">
              {/* Dual-Theme Welcome Hero Section */}
              {activePage === "Dashboard" && (
                <section
                  aria-label="Welcome"
                  className="relative overflow-hidden rounded-3xl border border-[#DCEBE2] bg-gradient-to-br from-white via-[#F7F8F5] to-[#DCEBE2]/75 shadow-[0_22px_54px_-24px_rgba(22,134,106,0.16)] dark:border-[#344B40] dark:from-[#222A28] dark:via-[#1D2523] dark:to-[#171C1B] dark:shadow-[0_20px_50px_-24px_rgba(0,0,0,0.55)]"
                >
                  <div className="pointer-events-none absolute -top-20 -left-16 h-60 w-60 rounded-full bg-[#DCEBE2]/80 blur-3xl dark:bg-[#42C99A]/10" />
                  <div className="pointer-events-none absolute -bottom-24 right-1/4 h-64 w-64 rounded-full bg-[#D5B46A]/20 blur-3xl dark:bg-[#D5B46A]/10" />
                  <div className="pointer-events-none absolute top-4 right-8 h-48 w-48 rounded-full bg-[#DCEBE2]/60 blur-3xl dark:bg-[#344B40]/30" />

                  <div className="relative grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12">
                    {/* Left Welcome Copy */}
                    <div className="flex flex-col justify-center p-6 sm:p-7 lg:col-span-7">
                      <p className="text-xs font-semibold tracking-wide text-[#16866A] dark:text-[#42C99A]">
                        {new Date().toLocaleDateString("en-IN", {
                          weekday: "long",
                          day: "numeric",
                          month: "long",
                        })}
                        <span aria-hidden="true" className="mx-2 text-[#252B2A]/25 dark:text-[#9DB0AA]/40">
                          ·
                        </span>
                        <span className="text-[#252B2A]/65 dark:text-[#9DB0AA]">
                          StudyFlow Workspace
                        </span>
                      </p>

                      <h1 className="mt-2.5 text-3xl font-extrabold leading-[1.12] tracking-tight text-[#252B2A] text-balance sm:text-4xl lg:text-[2.35rem] dark:text-[#F1F4F2] font-display">
                        {strings.heroHeadlineStart}{" "}
                        <span className="bg-gradient-to-r from-[#16866A] via-[#269D7E] to-[#D5B46A] bg-clip-text text-transparent dark:from-[#42C99A] dark:via-[#6EE7B7] dark:to-[#D5B46A]">
                          {strings.heroHeadlineAccent}
                        </span>
                      </h1>

                      <p className="mt-2.5 max-w-lg text-sm leading-relaxed text-[#252B2A]/75 sm:text-[15px] dark:text-[#F1F4F2]/75">
                        {strings.heroGreetingPrefix}
                        {(customFullName || user?.displayName)
                          ? `, ${(customFullName || user?.displayName || "").split(" ")[0]}`
                          : ""}
                        . Plan your day with clarity, keep your priorities in flow, and turn small steps into meaningful progress.
                      </p>

                      <div className="mt-5 flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => openNewTaskForm("")}
                          className="inline-flex items-center gap-2 rounded-2xl bg-[#16866A] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_12px_26px_-10px_rgba(22,134,106,0.45)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#126F58] active:translate-y-0 dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#5AD8AB] whitespace-nowrap"
                        >
                          <Plus className="h-4 w-4" />
                          {strings.newTask}
                        </button>
                        <button
                          type="button"
                          onClick={() => switchPage("Focus Mode")}
                          className="inline-flex items-center gap-2 rounded-2xl border border-[#DCEBE2] bg-white px-5 py-2.5 text-sm font-semibold text-[#252B2A] shadow-xs backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:border-[#16866A] hover:bg-[#DCEBE2]/50 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:hover:border-[#42C99A] whitespace-nowrap"
                        >
                          <Clock className="h-4 w-4 text-[#16866A] dark:text-[#42C99A]" />
                          {strings.startFocusSprint}
                        </button>
                        {!user && (
                          <button
                            type="button"
                            onClick={() => switchPage("Login / Account")}
                            className="inline-flex items-center gap-2 rounded-2xl border border-[#D5B46A]/45 bg-[#D5B46A]/15 px-4 py-2.5 text-sm font-semibold text-[#252B2A] transition-colors hover:bg-[#D5B46A]/25 dark:border-[#D5B46A]/40 dark:bg-[#D5B46A]/15 dark:text-[#D5B46A] whitespace-nowrap"
                          >
                            <LogIn className="h-4 w-4" />
                            Sign In
                          </button>
                        )}
                      </div>

                      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-[#252B2A]/65 tabular-nums dark:text-[#9DB0AA]">
                        <span>
                          <strong className="font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                            {tasks.filter((t) => !t.completed && t.dueDate === todayIso).length}
                          </strong>{" "}
                          due today
                        </span>
                        <span aria-hidden="true" className="text-[#252B2A]/25 dark:text-[#9DB0AA]/40">·</span>
                        <span>
                          <strong className="font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                            {pendingCount}
                          </strong>{" "}
                          in progress
                        </span>
                        <span aria-hidden="true" className="text-[#252B2A]/25 dark:text-[#9DB0AA]/40">·</span>
                        <span>
                          <strong className="font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                            {progress}%
                          </strong>{" "}
                          overall completion
                        </span>
                      </div>
                    </div>

                    {/* Right Large Creative 3D Illustration */}
                    <div className="relative flex min-h-[200px] items-center justify-center overflow-hidden p-4 sm:p-5 lg:col-span-5 lg:min-h-[240px]">
                      <div className="relative h-full w-full overflow-hidden rounded-2xl bg-[#F7F8F5] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_16px_40px_-20px_rgba(37,43,42,0.18)] ring-1 ring-[#DCEBE2] dark:bg-[#171C1B] dark:ring-[#344B40]">
                        <img
                          src={homeHero3D}
                          alt="Modern workspace illustration"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover object-center transition-transform duration-700 hover:scale-105 animate-gentle-float dark:brightness-90 dark:contrast-105"
                        />
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-[#DCEBE2]/20 via-transparent to-[#D5B46A]/15 dark:from-[#171C1B]/45 dark:to-[#42C99A]/15" />
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {/* Dual-Theme KPI Cards */}
              {activePage === "Dashboard" && (
                <section
                  className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
                  aria-label="Task summary metrics"
                >
                  {/* Total Tasks */}
                  <div className="frosted-card-hover group rounded-2xl border border-[#DCEBE2] bg-white p-4 shadow-[0_12px_30px_-16px_rgba(22,134,106,0.12)] sm:p-5 dark:border-[#344B40] dark:bg-[#222A28] dark:shadow-none">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#252B2A]/70 dark:text-[#9DB0AA]">
                        Total Tasks
                      </span>
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#DCEBE2] text-[#16866A] shadow-2xs transition-transform duration-200 group-hover:scale-105 dark:bg-[#344B40] dark:text-[#42C99A]">
                        <ListChecks className="h-4 w-4" />
                      </div>
                    </div>
                    <p className="mt-2.5 font-display text-2xl font-extrabold tracking-tight text-[#252B2A] tabular-nums sm:text-3xl dark:text-[#F1F4F2]">
                      {tasks.length}
                    </p>
                    <p className="mt-1 text-xs text-[#252B2A]/60 tabular-nums dark:text-[#9DB0AA]">
                      Across {uniqueCourses.length}{" "}
                      {uniqueCourses.length === 1 ? "category" : "categories"}
                    </p>
                  </div>

                  {/* Pending Tasks */}
                  <div className="frosted-card-hover group rounded-2xl border border-[#DCEBE2] bg-white p-4 shadow-[0_12px_30px_-16px_rgba(213,180,106,0.2)] sm:p-5 dark:border-[#344B40] dark:bg-[#222A28] dark:shadow-none">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#252B2A]/70 dark:text-[#9DB0AA]">
                        Pending
                      </span>
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#D5B46A]/20 text-[#99772E] shadow-2xs transition-transform duration-200 group-hover:scale-105 dark:bg-[#D5B46A]/20 dark:text-[#D5B46A]">
                        <Clock className="h-4 w-4" />
                      </div>
                    </div>
                    <p className="mt-2.5 font-display text-2xl font-extrabold tracking-tight text-[#252B2A] tabular-nums sm:text-3xl dark:text-[#F1F4F2]">
                      {pendingCount}
                    </p>
                    <p className="mt-1 text-xs text-[#252B2A]/60 tabular-nums dark:text-[#9DB0AA]">
                      {tasks.filter((t) => !t.completed && t.dueDate === todayIso).length} due today
                    </p>
                  </div>

                  {/* Completed Tasks */}
                  <div className="frosted-card-hover group rounded-2xl border border-[#DCEBE2] bg-white p-4 shadow-[0_12px_30px_-16px_rgba(22,134,106,0.16)] sm:p-5 dark:border-[#344B40] dark:bg-[#222A28] dark:shadow-none">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#252B2A]/70 dark:text-[#9DB0AA]">
                        Completed
                      </span>
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#DCEBE2] text-[#16866A] shadow-2xs transition-transform duration-200 group-hover:scale-105 dark:bg-[#344B40] dark:text-[#42C99A]">
                        <CheckCircle2 className="h-4 w-4" />
                      </div>
                    </div>
                    <p className="mt-2.5 font-display text-2xl font-extrabold tracking-tight text-[#252B2A] tabular-nums sm:text-3xl dark:text-[#F1F4F2]">
                      {completedCount}
                    </p>
                    <p className="mt-1 text-xs text-[#252B2A]/60 dark:text-[#9DB0AA]">
                      {completedCount > 0 ? "Steady momentum" : "Ready when you are"}
                    </p>
                  </div>

                  {/* Completion Rate */}
                  <div className="frosted-card-hover group rounded-2xl border border-[#DCEBE2] bg-white p-4 shadow-[0_12px_30px_-16px_rgba(22,134,106,0.16)] sm:p-5 dark:border-[#344B40] dark:bg-[#222A28] dark:shadow-none">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#252B2A]/70 dark:text-[#9DB0AA]">
                        Progress
                      </span>
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#DCEBE2] text-[#16866A] shadow-2xs transition-transform duration-200 group-hover:scale-105 dark:bg-[#344B40] dark:text-[#42C99A]">
                        <TrendingUp className="h-4 w-4" />
                      </div>
                    </div>
                    <p className="mt-2.5 font-display text-2xl font-extrabold tracking-tight text-[#252B2A] tabular-nums sm:text-3xl dark:text-[#F1F4F2]">
                      {progress}%
                    </p>
                    <div
                      className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#DCEBE2] dark:bg-[#171C1B]"
                      role="progressbar"
                      aria-valuenow={progress}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#16866A] to-[#D5B46A] transition-all duration-500 dark:from-[#42C99A] dark:to-[#D5B46A]"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>
                </section>
              )}

              {/* Main Workspace Grid */}
              <section className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
                {/* Upcoming Tasks Panel */}
                <div className="frosted-panel self-start rounded-3xl p-5 sm:p-6 lg:col-span-8">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-xl font-bold tracking-tight text-[#252B2A] dark:text-[#F1F4F2]">
                        {activePage === "Dashboard"
                          ? strings.upcomingTasks
                          : strings.allMyTasks}
                      </h2>
                      <p className="mt-0.5 text-sm text-[#252B2A]/65 dark:text-[#9DB0AA]">
                        Clean focus on what matters next.
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      {completedCount > 0 && (
                        <button
                          type="button"
                          onClick={handleClearCompleted}
                          disabled={clearingCompleted}
                          className="text-xs font-medium text-[#252B2A]/60 transition-colors hover:text-rose-600 disabled:opacity-50 dark:text-[#9DB0AA] dark:hover:text-rose-400 whitespace-nowrap"
                        >
                          {clearingCompleted
                            ? "Clearing..."
                            : `Clear completed (${completedCount})`}
                        </button>
                      )}
                      <span className="font-mono text-xs font-medium text-[#252B2A]/55 tabular-nums dark:text-[#9DB0AA]">
                        {visibleTasks.length}{" "}
                        {visibleTasks.length === 1 ? "task" : "tasks"}
                      </span>
                    </div>
                  </div>

                  {/* Filter & Sort Controls */}
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="inline-flex items-center gap-1 rounded-2xl bg-[#DCEBE2]/55 p-1 dark:bg-[#171C1B] dark:ring-1 dark:ring-[#344B40]">
                      {(["All", "Pending", "Completed"] as TaskFilter[]).map(
                        (filter) => (
                          <button
                            key={filter}
                            type="button"
                            onClick={() => setTaskFilter(filter)}
                            className={`rounded-xl px-4 py-1.5 text-xs font-semibold transition-all whitespace-nowrap ${
                              taskFilter === filter
                                ? "bg-white text-[#16866A] shadow-xs dark:bg-[#344B40] dark:text-[#42C99A]"
                                : "text-[#252B2A]/70 hover:text-[#252B2A] dark:text-[#9DB0AA] dark:hover:text-[#F1F4F2]"
                            }`}
                          >
                            {filter === "All" ? "All" : filter}
                          </button>
                        )
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label="Filter by course"
                        value={courseFilter}
                        onChange={(e) => setCourseFilter(e.target.value)}
                        className="rounded-xl border border-[#DCEBE2] bg-white px-3 py-1.5 text-xs font-medium text-[#252B2A] shadow-2xs focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                      >
                        <option value="All">All Courses</option>
                        {uniqueCourses.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>

                      <select
                        aria-label="Sort tasks"
                        value={taskSort}
                        onChange={(e) =>
                          setTaskSort(e.target.value as TaskSort)
                        }
                        className="rounded-xl border border-[#DCEBE2] bg-white px-3 py-1.5 text-xs font-medium text-[#252B2A] shadow-2xs focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                      >
                        <option value="dueDate">Sort: Due Date</option>
                        <option value="priority">Sort: Priority</option>
                        <option value="newest">Sort: Newest</option>
                      </select>
                    </div>
                  </div>

                  {/* Task Rows */}
                  {loading ? (
                    <div className="divide-y divide-[#DCEBE2]/70 border-t border-[#DCEBE2]/70 dark:divide-[#344B40]/60 dark:border-[#344B40]/60">
                      {[0, 1, 2, 3].map((row) => (
                        <div
                          key={row}
                          className="flex items-center justify-between py-4"
                        >
                          <div className="flex items-center gap-3">
                            <div className="h-5 w-5 animate-pulse rounded-md bg-[#DCEBE2] dark:bg-[#344B40]" />
                            <div className="space-y-2">
                              <div className="h-4 w-48 animate-pulse rounded bg-[#DCEBE2] dark:bg-[#344B40]" />
                              <div className="h-3 w-32 animate-pulse rounded bg-[#DCEBE2]/60 dark:bg-[#344B40]/60" />
                            </div>
                          </div>
                          <div className="h-4 w-24 animate-pulse rounded bg-[#D5B46A]/30 dark:bg-[#344B40]" />
                        </div>
                      ))}
                    </div>
                  ) : visibleTasks.length === 0 ? (
                    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#DCEBE2] bg-[#F7F8F5] px-6 py-8 text-center dark:border-[#344B40] dark:bg-[#171C1B]/60">
                      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#DCEBE2] text-[#16866A] dark:bg-[#344B40] dark:text-[#42C99A]">
                        <ListChecks className="h-6 w-6" />
                      </div>
                      <p className="text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                        No tasks here yet
                      </p>
                      <p className="mt-1 max-w-xs text-sm text-[#252B2A]/65 dark:text-[#9DB0AA]">
                        {search ||
                        taskFilter !== "All" ||
                        courseFilter !== "All"
                          ? "Try adjusting your search query or filters."
                          : "Add your first task or goal to start building momentum."}
                      </p>
                      {!search &&
                        taskFilter === "All" &&
                        courseFilter === "All" && (
                          <button
                            type="button"
                            onClick={() => openNewTaskForm("")}
                            className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-[#16866A] px-4 py-2.5 text-xs font-semibold text-white shadow-[0_8px_20px_-6px_rgba(22,134,106,0.35)] transition-all hover:-translate-y-0.5 hover:bg-[#126F58] dark:bg-[#42C99A] dark:text-[#171C1B]"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Add First Task
                          </button>
                        )}
                    </div>
                  ) : (
                    <div className="divide-y divide-[#DCEBE2]/70 border-t border-[#DCEBE2]/70 dark:divide-[#344B40]/60 dark:border-[#344B40]/60">
                      {visibleTasks.map((task) => {
                        const isOverdue =
                          !task.completed &&
                          Boolean(task.dueDate) &&
                          task.dueDate < todayIso;
                        const isDueToday =
                          !task.completed && task.dueDate === todayIso;

                        const taskSubtasks = task.subtasks ?? [];
                        const doneSubtasks = taskSubtasks.filter(
                          (sub) => sub.done
                        ).length;
                        const isExpanded = expandedTaskIds.includes(task.id);

                        return (
                          <div
                            key={task.id}
                            className="group rounded-2xl px-2 py-3 transition-colors hover:bg-[#DCEBE2]/30 dark:hover:bg-[#344B40]/30"
                          >
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                              <div className="flex min-w-0 items-start gap-3.5 sm:items-center">
                                <button
                                  type="button"
                                  onClick={() => toggleTask(task.id)}
                                  aria-label={
                                    task.completed
                                      ? `Mark "${task.title}" as pending`
                                      : `Mark "${task.title}" as completed`
                                  }
                                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-all sm:mt-0 ${
                                    task.completed
                                      ? "border-[#16866A] bg-[#16866A] text-white shadow-[0_4px_10px_-2px_rgba(22,134,106,0.4)] dark:border-[#42C99A] dark:bg-[#42C99A] dark:text-[#171C1B]"
                                      : "border-[#DCEBE2] bg-white hover:border-[#16866A] dark:border-[#344B40] dark:bg-[#171C1B] dark:hover:border-[#42C99A]"
                                  }`}
                                >
                                  {task.completed && (
                                    <Check
                                      className="h-3.5 w-3.5"
                                      strokeWidth={2.5}
                                    />
                                  )}
                                </button>

                                <div className="min-w-0">
                                  <h3
                                    className={`truncate text-sm font-semibold ${
                                      task.completed
                                        ? "text-[#252B2A]/45 line-through dark:text-[#9DB0AA]/60"
                                        : "text-[#252B2A] dark:text-[#F1F4F2]"
                                    }`}
                                  >
                                    {task.title}
                                  </h3>
                                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#252B2A]/60 dark:text-[#9DB0AA]">
                                    <span className="truncate">{task.course}</span>
                                    {taskSubtasks.length > 0 && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            toggleExpandedTask(task.id)
                                          }
                                          className="inline-flex items-center gap-1 font-mono text-xs font-medium text-[#16866A] transition-colors hover:text-[#126F58] tabular-nums dark:text-[#42C99A] dark:hover:text-[#5AD8AB] whitespace-nowrap"
                                        >
                                          {doneSubtasks}/{taskSubtasks.length}{" "}
                                          steps
                                          {isExpanded ? (
                                            <ChevronUp className="h-3 w-3" />
                                          ) : (
                                            <ChevronDown className="h-3 w-3" />
                                          )}
                                        </button>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-4 pl-8 sm:shrink-0 sm:justify-end sm:pl-0">
                                <div className="flex items-center gap-3 text-xs text-[#252B2A]/60 tabular-nums dark:text-[#9DB0AA]">
                                  <CompactDatePicker
                                    value={task.dueDate}
                                    onChange={(nextIso) =>
                                      updateTaskDueDate(task.id, nextIso)
                                    }
                                    todayIso={todayIso}
                                    variant="inline"
                                    displayLabel={`${
                                      isDueToday
                                        ? "Today"
                                        : task.dueDate
                                          ? formatDate(task.dueDate)
                                          : "No date"
                                    }${isOverdue ? " (Overdue)" : ""}`}
                                    ariaLabel={`Change due date for ${task.title}`}
                                    isOverdue={isOverdue}
                                    isDueToday={isDueToday}
                                  />
                                  <span aria-hidden="true">·</span>
                                  <span
                                    className={`font-medium whitespace-nowrap ${
                                      task.priority === "High"
                                        ? "text-rose-600 dark:text-rose-400"
                                        : task.priority === "Medium"
                                        ? "text-[#99772E] dark:text-[#D5B46A]"
                                        : "text-[#16866A] dark:text-[#42C99A]"
                                    }`}
                                  >
                                    {task.priority}
                                  </span>
                                </div>

                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => openEditTaskForm(task)}
                                    className="inline-flex items-center gap-1 rounded-xl border border-[#DCEBE2] bg-white px-2.5 py-1.5 text-xs font-medium text-[#252B2A] transition-colors hover:border-[#16866A] hover:bg-[#DCEBE2]/55 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:hover:border-[#42C99A] dark:hover:bg-[#344B40] whitespace-nowrap"
                                  >
                                    <Pencil className="h-3 w-3" />
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeleteTarget(task)}
                                    className="inline-flex items-center gap-1 rounded-xl border border-[#DCEBE2] bg-white px-2.5 py-1.5 text-xs font-medium text-[#252B2A]/80 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]/80 dark:hover:border-rose-500/40 dark:hover:bg-rose-950/40 dark:hover:text-rose-300 whitespace-nowrap"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                    Delete
                                  </button>
                                </div>
                              </div>
                            </div>

                            {isExpanded && taskSubtasks.length > 0 && (
                              <div className="mt-3 space-y-1.5 pl-8">
                                {taskSubtasks.map((sub) => (
                                  <button
                                    key={sub.id}
                                    type="button"
                                    onClick={() =>
                                      toggleSubtask(task.id, sub.id)
                                    }
                                    className="flex w-full items-center gap-2 text-left text-xs text-[#252B2A]/75 transition-colors hover:text-[#252B2A] dark:text-[#F1F4F2]/80 dark:hover:text-[#F1F4F2]"
                                  >
                                    <span
                                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                        sub.done
                                          ? "border-[#16866A] bg-[#16866A] text-white dark:border-[#42C99A] dark:bg-[#42C99A] dark:text-[#171C1B]"
                                          : "border-[#DCEBE2] bg-white dark:border-[#344B40] dark:bg-[#171C1B]"
                                      }`}
                                    >
                                      {sub.done && (
                                        <Check
                                          className="h-2.5 w-2.5"
                                          strokeWidth={2.5}
                                        />
                                      )}
                                    </span>
                                    <span
                                      className={
                                        sub.done
                                          ? "text-[#252B2A]/45 line-through dark:text-[#9DB0AA]/60"
                                          : ""
                                      }
                                    >
                                      {sub.text}
                                    </span>
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Right Column — Compact Smart Planning Card */}
                <aside className="lg:col-span-4 lg:sticky lg:top-20">
                  <div className="frosted-panel overflow-hidden rounded-3xl">
                    <div className="relative h-36 w-full overflow-hidden bg-gradient-to-br from-[#DCEBE2]/70 via-[#F7F8F5] to-[#D5B46A]/20 dark:from-[#171C1B] dark:to-[#222A28]">
                      <img
                        src={homeProductivity3D}
                        alt="Minimal 3D productivity and momentum sculpture"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover object-center transition-transform duration-700 hover:scale-105 dark:brightness-90 dark:contrast-105"
                      />
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-white to-transparent dark:from-[#222A28]" />
                    </div>
                    <div className="p-5 pt-2.5">
                      <p className="text-xs font-semibold text-[#16866A] dark:text-[#42C99A]">
                        Smart Planning
                      </p>
                      <h2 className="mt-1 text-base font-bold tracking-tight text-[#252B2A] dark:text-[#F1F4F2]">
                        Turn big goals into calm daily steps.
                      </h2>
                      <p className="mt-1 text-xs leading-relaxed text-[#252B2A]/70 dark:text-[#9DB0AA]">
                        Break complex projects into realistic checklists and get instant guidance when you need it.
                      </p>
                      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
                        <button
                          type="button"
                          onClick={() => switchPage("AI Planner")}
                          className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#16866A] px-4 py-2 text-xs font-semibold text-white shadow-[0_10px_22px_-10px_rgba(22,134,106,0.45)] transition-all hover:-translate-y-0.5 hover:bg-[#126F58] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#5AD8AB] whitespace-nowrap"
                        >
                          Open AI Planner
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => switchPage("AI Tutor")}
                          className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-[#DCEBE2] bg-[#F7F8F5] px-4 py-2 text-xs font-semibold text-[#252B2A] transition-colors hover:border-[#16866A] hover:bg-[#DCEBE2]/60 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:hover:border-[#42C99A] whitespace-nowrap"
                        >
                          <MessageSquare className="h-3.5 w-3.5 text-[#16866A] dark:text-[#42C99A]" />
                          Open AI Tutor
                        </button>
                      </div>
                    </div>
                  </div>
                </aside>

                {/* Balanced Secondary Row — Progress Overview & Quick Shortcuts */}
                <aside className="grid grid-cols-1 gap-5 lg:col-span-12 lg:grid-cols-12">
                  {/* Course Breakdown */}
                  <div className="frosted-panel flex flex-col justify-between rounded-3xl p-5 lg:col-span-7">
                    <div>
                      <h3 className="text-base font-bold text-[#252B2A] dark:text-[#F1F4F2]">
                        Progress Overview
                      </h3>
                      <p className="mt-0.5 text-xs text-[#252B2A]/60 dark:text-[#9DB0AA]">
                        Completion across your workspace
                      </p>

                      <div
                        className="mt-3.5 h-2.5 w-full overflow-hidden rounded-full bg-[#DCEBE2] dark:bg-[#171C1B]"
                        role="progressbar"
                        aria-valuenow={progress}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#16866A] to-[#D5B46A] transition-all duration-300 dark:from-[#42C99A] dark:to-[#D5B46A]"
                          style={{ width: `${progress}%` }}
                        />
                      </div>

                      <div className="mt-2.5 flex items-center justify-between text-xs tabular-nums">
                        <strong className="font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                          {progress}% completed
                        </strong>
                        <span className="text-[#252B2A]/60 dark:text-[#9DB0AA]">
                          {pendingCount} remaining
                        </span>
                      </div>
                    </div>

                    {courseBreakdown.length > 0 && (
                      <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[#DCEBE2]/70 pt-3.5 dark:border-[#344B40]/60 sm:grid-cols-2">
                        {courseBreakdown.map((item) => (
                          <div key={item.name} className="space-y-1">
                            <div className="flex items-center justify-between text-xs tabular-nums">
                              <span className="truncate pr-2 text-[#252B2A]/80 dark:text-[#F1F4F2]/85">
                                {item.name}
                              </span>
                              <span className="shrink-0 font-mono text-[#252B2A]/60 dark:text-[#9DB0AA]">
                                {item.done}/{item.total}
                              </span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#DCEBE2] dark:bg-[#171C1B]">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-[#16866A] to-[#D5B46A] transition-all duration-300 dark:from-[#42C99A] dark:to-[#D5B46A]"
                                style={{ width: `${item.pct}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Quick Shortcuts — Dual-Theme Quartet */}
                  <div className="frosted-panel flex flex-col justify-between rounded-3xl p-5 lg:col-span-5">
                    <div>
                      <p className="text-base font-bold text-[#252B2A] dark:text-[#F1F4F2]">
                        Quick Shortcuts
                      </p>
                      <p className="mt-0.5 text-xs text-[#252B2A]/60 dark:text-[#9DB0AA]">
                        Jump straight to your study tools
                      </p>
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => switchPage("Focus Mode")}
                        className="flex items-center gap-2.5 rounded-2xl border border-[#DCEBE2] bg-[#DCEBE2]/45 p-3 text-left text-xs font-semibold text-[#252B2A] transition-all hover:-translate-y-0.5 hover:bg-[#DCEBE2]/80 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:hover:border-[#42C99A]"
                      >
                        <Clock className="h-4 w-4 shrink-0 text-[#16866A] dark:text-[#42C99A]" />
                        <span className="truncate">Focus Timer</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => switchPage("Schedule")}
                        className="flex items-center gap-2.5 rounded-2xl border border-[#DCEBE2] bg-[#F7F8F5] p-3 text-left text-xs font-semibold text-[#252B2A] transition-all hover:-translate-y-0.5 hover:border-[#D5B46A] hover:bg-[#D5B46A]/15 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:hover:border-[#D5B46A]"
                      >
                        <CalendarDays className="h-4 w-4 shrink-0 text-[#99772E] dark:text-[#D5B46A]" />
                        <span className="truncate">Schedule</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => switchPage("Notes & Cards")}
                        className="flex items-center gap-2.5 rounded-2xl border border-[#DCEBE2] bg-[#DCEBE2]/45 p-3 text-left text-xs font-semibold text-[#252B2A] transition-all hover:-translate-y-0.5 hover:bg-[#DCEBE2]/80 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:hover:border-[#42C99A]"
                      >
                        <BookOpen className="h-4 w-4 shrink-0 text-[#16866A] dark:text-[#42C99A]" />
                        <span className="truncate">Notes</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => switchPage("Grades & GPA")}
                        className="flex items-center gap-2.5 rounded-2xl border border-[#DCEBE2] bg-[#F7F8F5] p-3 text-left text-xs font-semibold text-[#252B2A] transition-all hover:-translate-y-0.5 hover:border-[#D5B46A] hover:bg-[#D5B46A]/15 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:hover:border-[#D5B46A]"
                      >
                        <GraduationCap className="h-4 w-4 shrink-0 text-[#99772E] dark:text-[#D5B46A]" />
                        <span className="truncate">Grades</span>
                      </button>
                    </div>
                  </div>
                </aside>
              </section>
              {activePage === "Dashboard" && (
                <DashboardLowerSection
                  tasks={tasks}
                  todayIso={todayIso}
                  darkMode={darkMode}
                  showMotivationCard={userPreferences.studyPreferences.showMotivationCard}
                  weeklyStudyTargetHours={userPreferences.studyPreferences.weeklyStudyTargetHours}
                  dailyStudyGoalMinutes={userPreferences.studyPreferences.dailyStudyGoalMinutes}
                  onEditTask={openEditTaskForm}
                  onToggleTask={(task) => toggleTask(task.id)}
                  onAddTask={() => openNewTaskForm()}
                  onOpenAnalytics={() => switchPage("Study Statistics")}
                />
              )}
            </div>
          )}
        </main>
      </div>

      {/* Add / Edit Task Modal */}
      {showForm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#252B2A]/45 p-4 backdrop-blur-xs dark:bg-black/70"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeForm();
          }}
        >
          <form
            onSubmit={handleSaveTask}
            role="dialog"
            aria-modal="true"
            aria-labelledby="task-modal-title"
            className="w-full max-w-md rounded-2xl border border-[#DCEBE2] bg-white p-6 shadow-xl dark:border-[#344B40] dark:bg-[#222A28]"
          >
            <div className="mb-5 flex items-center justify-between">
              <h2
                id="task-modal-title"
                className="text-lg font-semibold text-[#252B2A] dark:text-[#F1F4F2]"
              >
                {editingTaskId !== null ? "Edit Task" : "Add a New Task"}
              </h2>
              <button
                type="button"
                onClick={closeForm}
                aria-label="Close modal"
                className="rounded-md p-1.5 text-[#252B2A]/55 hover:bg-[#DCEBE2]/50 hover:text-[#252B2A] dark:text-[#9DB0AA] dark:hover:bg-[#344B40] dark:hover:text-[#F1F4F2]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label
                  htmlFor="task-title"
                  className="mb-1.5 block text-sm font-medium text-[#252B2A] dark:text-[#F1F4F2]/90"
                >
                  Task Name
                </label>
                <input
                  id="task-title"
                  type="text"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="Enter task name"
                  required
                  autoFocus
                  className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2 text-sm text-[#252B2A] placeholder:text-[#252B2A]/45 focus:border-[#16866A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16866A]/20 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#9DB0AA]"
                />
              </div>

              <div>
                <label
                  htmlFor="task-course"
                  className="mb-1.5 block text-sm font-medium text-[#252B2A] dark:text-[#F1F4F2]/90"
                >
                  Subject / Course
                </label>
                <input
                  id="task-course"
                  type="text"
                  value={course}
                  onChange={(event) => setCourse(event.target.value)}
                  placeholder="Enter subject"
                  className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2 text-sm text-[#252B2A] placeholder:text-[#252B2A]/45 focus:border-[#16866A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16866A]/20 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#9DB0AA]"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="task-due-date"
                    className="mb-1.5 block text-sm font-medium text-[#252B2A] dark:text-[#F1F4F2]/90"
                  >
                    Due Date
                  </label>
                  <CompactDatePicker
                    id="task-due-date"
                    value={dueDate}
                    onChange={setDueDate}
                    todayIso={todayIso}
                    variant="field"
                    placeholder="Select due date"
                    ariaLabel="Select due date"
                  />
                </div>

                <div>
                  <label
                    htmlFor="task-priority"
                    className="mb-1.5 block text-sm font-medium text-[#252B2A] dark:text-[#F1F4F2]/90"
                  >
                    Priority
                  </label>
                  <select
                    id="task-priority"
                    value={priority}
                    onChange={(event) =>
                      setPriority(event.target.value as Priority)
                    }
                    className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2 text-sm text-[#252B2A] focus:border-[#16866A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16866A]/20 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]"
                  >
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
              </div>

              {/* Subtasks Checklist */}
              <div>
                <label
                  htmlFor="task-new-subtask"
                  className="mb-1.5 block text-sm font-medium text-[#252B2A] dark:text-[#F1F4F2]/90"
                >
                  Subtasks Checklist (Optional)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="task-new-subtask"
                    type="text"
                    value={newSubtaskText}
                    onChange={(event) => setNewSubtaskText(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        handleAddSubtaskInModal();
                      }
                    }}
                    placeholder="Add a step (e.g. Read chapter 3)"
                    className="min-w-0 flex-1 rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-1.5 text-sm text-[#252B2A] placeholder:text-[#252B2A]/45 focus:border-[#16866A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16866A]/20 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#9DB0AA]"
                  />
                  <button
                    type="button"
                    onClick={handleAddSubtaskInModal}
                    disabled={!newSubtaskText.trim()}
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-1.5 text-xs font-semibold text-[#252B2A] hover:bg-[#DCEBE2]/60 disabled:opacity-50 dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:hover:bg-[#344B40] whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </button>
                </div>

                {subtasks.length > 0 && (
                  <ul className="mt-2.5 max-h-36 space-y-1.5 overflow-y-auto pr-1">
                    {subtasks.map((sub) => (
                      <li
                        key={sub.id}
                        className="flex items-center justify-between gap-2 rounded-lg bg-[#F7F8F5] px-2.5 py-1.5 text-xs dark:bg-[#171C1B]"
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleSubtaskInModal(sub.id)}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left text-[#252B2A] dark:text-[#F1F4F2]"
                        >
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                              sub.done
                                ? "border-[#16866A] bg-[#16866A] text-white dark:border-[#42C99A] dark:bg-[#42C99A] dark:text-[#171C1B]"
                                : "border-[#DCEBE2] bg-white dark:border-[#344B40] dark:bg-[#222A28]"
                            }`}
                          >
                            {sub.done && (
                              <Check className="h-2.5 w-2.5" strokeWidth={2.5} />
                            )}
                          </span>
                          <span
                            className={`truncate ${
                              sub.done
                                ? "text-[#252B2A]/45 line-through dark:text-[#9DB0AA]/60"
                                : ""
                            }`}
                          >
                            {sub.text}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveSubtaskInModal(sub.id)}
                          aria-label={`Remove step ${sub.text}`}
                          className="rounded p-1 text-[#252B2A]/50 hover:bg-red-50 hover:text-red-600 dark:text-[#9DB0AA] dark:hover:bg-red-950/60 dark:hover:text-red-400"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={closeForm}
                className="rounded-xl border border-[#DCEBE2] bg-white px-4 py-2 text-sm font-medium text-[#252B2A] hover:bg-[#F7F8F5] dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:hover:bg-[#344B40]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || !title.trim()}
                className="rounded-xl bg-[#16866A] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#126F58] disabled:opacity-60 dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#5AD8AB]"
              >
                {submitting
                  ? "Saving..."
                  : editingTaskId !== null
                  ? "Update Task"
                  : "Save Task"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#252B2A]/45 p-4 backdrop-blur-xs dark:bg-black/70"
          onClick={(e) => {
            if (e.target === e.currentTarget && !deleting) {
              setDeleteTarget(null);
            }
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-modal-title"
            className="w-full max-w-sm rounded-2xl border border-[#DCEBE2] bg-white p-6 shadow-xl dark:border-[#344B40] dark:bg-[#222A28]"
          >
            <h2
              id="delete-modal-title"
              className="text-base font-semibold text-[#252B2A] dark:text-[#F1F4F2]"
            >
              Delete task?
            </h2>
            <p className="mt-2 text-sm text-[#252B2A]/70 dark:text-[#9DB0AA]">
              Are you sure you want to remove{" "}
              <span className="font-medium text-[#252B2A] dark:text-[#F1F4F2]">
                "{deleteTarget.title}"
              </span>
              ? This action cannot be undone.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-[#DCEBE2] bg-white px-3.5 py-2 text-sm font-medium text-[#252B2A] hover:bg-[#F7F8F5] dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:hover:bg-[#344B40]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={confirmDeleteTask}
                className="rounded-xl bg-red-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {deleting ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmSignOutModal
        open={signOutModalOpen}
        busy={authBusy}
        onConfirm={handleSignOut}
        onCancel={() => setSignOutModalOpen(false)}
      />

      <ConfirmLeaveModal
        open={leaveConfirmOpen}
        onConfirm={handleConfirmLeave}
        onCancel={handleCancelLeave}
      />
    </div>
  );
}
