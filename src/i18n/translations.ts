import type { LanguageCode } from "../types";

export const LANGUAGE_OPTIONS: Array<{
  code: LanguageCode;
  label: string;
  nativeLabel: string;
}> = [
  { code: "en", label: "English", nativeLabel: "English" },
  { code: "hi", label: "Hindi", nativeLabel: "हिन्दी" },
  { code: "ta", label: "Tamil", nativeLabel: "தமிழ்" },
  { code: "es", label: "Spanish", nativeLabel: "Español" },
  { code: "fr", label: "French", nativeLabel: "Français" },
];

export interface AppStrings {
  settingsTitle: string;
  settingsSubtitle: string;
  searchSettingsPlaceholder: string;
  sectionAccount: string;
  sectionPersonalization: string;
  sectionNotifications: string;
  sectionStudyPreferences: string;
  sectionPrivacySecurity: string;
  sectionAppSettings: string;
  heroGreetingPrefix: string;
  heroHeadlineStart: string;
  heroHeadlineAccent: string;
  newTask: string;
  startFocusSprint: string;
  upcomingTasks: string;
  allMyTasks: string;
  progressOverview: string;
  quickShortcuts: string;
}

const STRINGS: Record<LanguageCode, AppStrings> = {
  en: {
    settingsTitle: "Settings",
    settingsSubtitle: "Manage your account, appearance, notifications, study goals, and security.",
    searchSettingsPlaceholder: "Search settings",
    sectionAccount: "MY ACCOUNT",
    sectionPersonalization: "PERSONALIZATION",
    sectionNotifications: "NOTIFICATIONS",
    sectionStudyPreferences: "STUDY PREFERENCES",
    sectionPrivacySecurity: "PRIVACY & SECURITY",
    sectionAppSettings: "APP SETTINGS",
    heroGreetingPrefix: "Hello",
    heroHeadlineStart: "Make every moment",
    heroHeadlineAccent: "count today.",
    newTask: "New Task",
    startFocusSprint: "Start Focus Sprint",
    upcomingTasks: "Upcoming Tasks",
    allMyTasks: "All My Tasks",
    progressOverview: "Progress Overview",
    quickShortcuts: "Quick Shortcuts",
  },
  hi: {
    settingsTitle: "सेटिंग्स",
    settingsSubtitle: "अपना खाता, थीम, सूचनाएं, अध्ययन लक्ष्य और सुरक्षा प्रबंधित करें।",
    searchSettingsPlaceholder: "सेटिंग्स खोजें",
    sectionAccount: "मेरा खाता",
    sectionPersonalization: "पर्सनलाइज़ेशन",
    sectionNotifications: "सूचनाएं",
    sectionStudyPreferences: "अध्ययन प्राथमिकताएं",
    sectionPrivacySecurity: "गोपनीयता और सुरक्षा",
    sectionAppSettings: "ऐप सेटिंग्स",
    heroGreetingPrefix: "नमस्ते",
    heroHeadlineStart: "हर पल को",
    heroHeadlineAccent: "सार्थक बनाएं।",
    newTask: "नया कार्य",
    startFocusSprint: "फ़ोकस सत्र शुरू करें",
    upcomingTasks: "आगामी कार्य",
    allMyTasks: "मेरे सभी कार्य",
    progressOverview: "प्रगति विवरण",
    quickShortcuts: "त्वरित शॉर्टकट",
  },
  ta: {
    settingsTitle: "அமைப்புகள்",
    settingsSubtitle: "உங்கள் கணக்கு, தோற்றம், அறிவிப்புகள், படிப்பு இலக்குகள் மற்றும் பாதுகாப்பை நிர்வகிக்கவும்.",
    searchSettingsPlaceholder: "அமைப்புகளைத் தேடு",
    sectionAccount: "என் கணக்கு",
    sectionPersonalization: "தனிப்பயனாக்கம்",
    sectionNotifications: "அறிவிப்புகள்",
    sectionStudyPreferences: "படிப்பு விருப்பங்கள்",
    sectionPrivacySecurity: "தனியுரிமை & பாதுகாப்பு",
    sectionAppSettings: "ஆப் அமைப்புகள்",
    heroGreetingPrefix: "வணக்கம்",
    heroHeadlineStart: "இன்றைய ஒவ்வொரு",
    heroHeadlineAccent: "நிமிடமும் மதிப்புடையது.",
    newTask: "புதிய பணி",
    startFocusSprint: "கவன அமர்வைத் தொடங்கு",
    upcomingTasks: "வரவிருக்கும் பணிகள்",
    allMyTasks: "எனது பணிகள்",
    progressOverview: "முன்னேற்ற சுருக்கம்",
    quickShortcuts: "விரைவு இணைப்புகள்",
  },
  es: {
    settingsTitle: "Configuración",
    settingsSubtitle: "Administra tu cuenta, apariencia, notificaciones, metas de estudio y seguridad.",
    searchSettingsPlaceholder: "Buscar configuración",
    sectionAccount: "MI CUENTA",
    sectionPersonalization: "PERSONALIZACIÓN",
    sectionNotifications: "NOTIFICACIONES",
    sectionStudyPreferences: "PREFERENCIAS DE ESTUDIO",
    sectionPrivacySecurity: "PRIVACIDAD Y SEGURIDAD",
    sectionAppSettings: "CONFIGURACIÓN DE LA APP",
    heroGreetingPrefix: "Hola",
    heroHeadlineStart: "Haz que cada momento",
    heroHeadlineAccent: "cuente hoy.",
    newTask: "Nueva tarea",
    startFocusSprint: "Iniciar enfoque",
    upcomingTasks: "Próximas tareas",
    allMyTasks: "Todas mis tareas",
    progressOverview: "Resumen de progreso",
    quickShortcuts: "Accesos rápidos",
  },
  fr: {
    settingsTitle: "Paramètres",
    settingsSubtitle: "Gérez votre compte, apparence, notifications, objectifs d'étude et sécurité.",
    searchSettingsPlaceholder: "Rechercher dans les paramètres",
    sectionAccount: "MON COMPTE",
    sectionPersonalization: "PERSONNALISATION",
    sectionNotifications: "NOTIFICATIONS",
    sectionStudyPreferences: "PRÉFÉRENCES D'ÉTUDE",
    sectionPrivacySecurity: "CONFIDENTIALITÉ ET SÉCURITÉ",
    sectionAppSettings: "PARAMÈTRES DE L'APP",
    heroGreetingPrefix: "Bonjour",
    heroHeadlineStart: "Faites que chaque instant",
    heroHeadlineAccent: "compte aujourd'hui.",
    newTask: "Nouvelle tâche",
    startFocusSprint: "Démarrer la concentration",
    upcomingTasks: "Tâches à venir",
    allMyTasks: "Toutes mes tâches",
    progressOverview: "Aperçu des progrès",
    quickShortcuts: "Raccourcis rapides",
  },
};

export function getStrings(lang: LanguageCode): AppStrings {
  return STRINGS[lang] || STRINGS.en;
}
