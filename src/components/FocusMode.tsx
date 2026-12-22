import React, { useEffect, useState } from "react";
import { Play, Pause, RotateCcw, Volume2, VolumeX, Sparkles, CheckCircle2, Clock, ShieldAlert } from "lucide-react";
import type { Task } from "../types";

interface FocusModeProps {
  tasks: Task[];
}

export default function FocusMode({ tasks }: FocusModeProps) {
  const [mode, setMode] = useState<"pomodoro" | "shortBreak" | "longBreak">("pomodoro");
  const [timeLeft, setTimeLeft] = useState<number>(25 * 60);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [selectedTaskId, setSelectedTaskId] = useState<string>("");
  const [ambientSound, setAmbientSound] = useState<"none" | "rain" | "lofi" | "forest">("rain");
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [sessionsCompleted, setSessionsCompleted] = useState<number>(0);

  const pendingTasks = tasks.filter((t) => !t.completed);

  const DURATIONS = {
    pomodoro: 25 * 60,
    shortBreak: 5 * 60,
    longBreak: 15 * 60,
  };

  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;
    if (isRunning && timeLeft > 0) {
      interval = setInterval(() => {
        setTimeLeft((prev) => prev - 1);
      }, 1000);
    } else if (timeLeft === 0 && isRunning) {
      setIsRunning(false);
      if (mode === "pomodoro") {
        setSessionsCompleted((prev) => prev + 1);
      }
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isRunning, timeLeft, mode]);

  function switchMode(newMode: "pomodoro" | "shortBreak" | "longBreak") {
    setMode(newMode);
    setIsRunning(false);
    setTimeLeft(DURATIONS[newMode]);
  }

  function formatTime(seconds: number): string {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  const progressPercent = ((DURATIONS[mode] - timeLeft) / DURATIONS[mode]) * 100;

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-[#DCEBE2] bg-white p-6 shadow-[0_12px_32px_-14px_rgba(22,134,106,0.12)] lg:p-8 dark:border-[#344B40] dark:bg-[#222A28] dark:shadow-[0_12px_32px_-14px_rgba(0,0,0,0.45)]">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#DCEBE2] bg-[#DCEBE2]/75 px-3 py-1 text-xs font-semibold text-[#16866A] dark:border-[#344B40] dark:bg-[#344B40] dark:text-[#42C99A]">
              <Clock className="h-3.5 w-3.5" /> Deep Focus Room
            </div>
            <h2 className="mt-2 text-2xl font-bold text-[#252B2A] dark:text-[#F1F4F2] font-display">Focus Timer</h2>
            <p className="text-sm text-[#252B2A]/65 dark:text-[#9DB0AA]">Eliminate distractions and enter flow state with ambient sounds and Pomodoro sprints.</p>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] p-1.5 dark:border-[#344B40] dark:bg-[#171C1B]">
            <button
              type="button"
              onClick={() => switchMode("pomodoro")}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-all ${
                mode === "pomodoro"
                  ? "bg-[#16866A] text-white shadow-sm dark:bg-[#42C99A] dark:text-[#171C1B]"
                  : "text-[#252B2A]/70 hover:text-[#252B2A] dark:text-[#9DB0AA] dark:hover:text-[#F1F4F2]"
              }`}
            >
              Pomodoro (25m)
            </button>
            <button
              type="button"
              onClick={() => switchMode("shortBreak")}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-all ${
                mode === "shortBreak"
                  ? "bg-[#D5B46A] text-[#171C1B] shadow-sm"
                  : "text-[#252B2A]/70 hover:text-[#252B2A] dark:text-[#9DB0AA] dark:hover:text-[#F1F4F2]"
              }`}
            >
              Short Break (5m)
            </button>
            <button
              type="button"
              onClick={() => switchMode("longBreak")}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-all ${
                mode === "longBreak"
                  ? "bg-[#344B40] text-[#F1F4F2] shadow-sm dark:bg-[#42C99A]/85 dark:text-[#171C1B]"
                  : "text-[#252B2A]/70 hover:text-[#252B2A] dark:text-[#9DB0AA] dark:hover:text-[#F1F4F2]"
              }`}
            >
              Long Break (15m)
            </button>
          </div>
        </div>

        <div className="my-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Main Timer Dial */}
          <div className="lg:col-span-7 flex flex-col items-center justify-center p-8 rounded-3xl border border-[#DCEBE2] bg-gradient-to-br from-[#F7F8F5] via-white to-[#DCEBE2]/45 relative overflow-hidden dark:border-[#344B40] dark:bg-[#171C1B] dark:bg-none">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(22,134,106,0.08)_0%,transparent_70%)] pointer-events-none" />

            <div className="relative flex items-center justify-center h-64 w-64 rounded-full border-4 border-[#DCEBE2] bg-white shadow-[0_12px_36px_-12px_rgba(22,134,106,0.2)] dark:border-[#344B40] dark:bg-[#222A28] dark:shadow-[0_0_40px_rgba(66,201,154,0.14)]">
              <svg className="absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 100 100">
                <circle
                  cx="50"
                  cy="50"
                  r="44"
                  className="stroke-[#DCEBE2] dark:stroke-[#344B40]"
                  strokeWidth="6"
                  fill="none"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="44"
                  className="stroke-[#16866A] dark:stroke-[#42C99A] transition-all duration-1000"
                  strokeWidth="6"
                  strokeDasharray={276}
                  strokeDashoffset={276 - (276 * progressPercent) / 100}
                  strokeLinecap="round"
                  fill="none"
                />
              </svg>

              <div className="text-center z-10">
                <span className="font-display text-5xl font-extrabold text-[#252B2A] dark:text-[#F1F4F2] tracking-wider tabular-nums">
                  {formatTime(timeLeft)}
                </span>
                <span className="block mt-1 text-xs uppercase tracking-widest text-[#16866A] dark:text-[#42C99A] font-semibold">
                  {mode === "pomodoro" ? "Focus Sprint" : "Relax Break"}
                </span>
              </div>
            </div>

            <div className="mt-8 flex items-center gap-4 z-10">
              <button
                type="button"
                onClick={() => setIsRunning(!isRunning)}
                className={`flex items-center gap-2 rounded-xl px-8 py-3.5 text-sm font-bold shadow-lg transition-all ${
                  isRunning
                    ? "bg-[#D5B46A] text-[#171C1B] hover:bg-[#C6A255]"
                    : "bg-[#16866A] text-white hover:bg-[#126D56] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#56D4A8]"
                }`}
              >
                {isRunning ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
                {isRunning ? "Pause Sprint" : "Start Focus"}
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsRunning(false);
                  setTimeLeft(DURATIONS[mode]);
                }}
                className="flex items-center gap-2 rounded-xl border border-[#DCEBE2] bg-white px-5 py-3.5 text-sm font-semibold text-[#252B2A] hover:bg-[#DCEBE2]/50 transition-all dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#F1F4F2] dark:hover:bg-[#344B40]"
              >
                <RotateCcw className="h-4 w-4" /> Reset
              </button>
            </div>
          </div>

          {/* Sidebar Controls & Ambient / Task Selection */}
          <div className="lg:col-span-5 space-y-6">
            <div className="rounded-2xl border border-[#DCEBE2] bg-[#F7F8F5] p-5 space-y-4 dark:border-[#344B40] dark:bg-[#171C1B]">
              <h3 className="text-sm font-bold text-[#252B2A] dark:text-[#F1F4F2] flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#D5B46A]" /> Active Focus Task
              </h3>
              <select
                value={selectedTaskId}
                onChange={(e) => setSelectedTaskId(e.target.value)}
                className="w-full rounded-xl border border-[#DCEBE2] bg-white px-3 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
              >
                <option value="">-- Select a task to focus on --</option>
                {pendingTasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.course}: {t.title}
                  </option>
                ))}
              </select>

              <div className="pt-2 flex items-center justify-between text-xs text-[#252B2A]/65 dark:text-[#9DB0AA] border-t border-[#DCEBE2] dark:border-[#344B40]">
                <span>Completed Sprints Today:</span>
                <span className="font-bold text-[#16866A] dark:text-[#42C99A] text-sm tabular-nums">{sessionsCompleted} Sprints</span>
              </div>
            </div>

            <div className="rounded-2xl border border-[#DCEBE2] bg-[#F7F8F5] p-5 space-y-4 dark:border-[#344B40] dark:bg-[#171C1B]">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#252B2A] dark:text-[#F1F4F2] flex items-center gap-2">
                  <Volume2 className="h-4 w-4 text-[#16866A] dark:text-[#42C99A]" /> Ambient Focus Sound
                </h3>
                <button
                  type="button"
                  onClick={() => setIsMuted(!isMuted)}
                  className="rounded-lg p-1.5 border border-[#DCEBE2] bg-white text-[#252B2A]/70 hover:text-[#252B2A] dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#9DB0AA] dark:hover:text-[#F1F4F2]"
                >
                  {isMuted ? <VolumeX className="h-4 w-4 text-rose-500 dark:text-rose-400" /> : <Volume2 className="h-4 w-4 text-[#16866A] dark:text-[#42C99A]" />}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {(["rain", "lofi", "forest", "none"] as const).map((sound) => (
                  <button
                    key={sound}
                    type="button"
                    onClick={() => {
                      setAmbientSound(sound);
                      setIsMuted(false);
                    }}
                    className={`rounded-xl border px-3 py-2.5 text-xs font-semibold capitalize transition-all ${
                      ambientSound === sound && !isMuted
                        ? "border-[#16866A] bg-[#DCEBE2] text-[#16866A] dark:border-[#42C99A] dark:bg-[#344B40] dark:text-[#42C99A]"
                        : "border-[#DCEBE2] bg-white text-[#252B2A]/75 hover:text-[#252B2A] dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#9DB0AA] dark:hover:text-[#F1F4F2]"
                    }`}
                  >
                    {sound === "none" ? "Muted / Off" : `${sound} Sound`}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-[#DCEBE2] bg-[#DCEBE2]/55 p-4 text-xs text-[#252B2A] flex items-start gap-3 dark:border-[#344B40] dark:bg-[#344B40]/50 dark:text-[#F1F4F2]">
              <ShieldAlert className="h-4 w-4 shrink-0 text-[#16866A] dark:text-[#42C99A] mt-0.5" />
              <p>
                <strong>Focus Shield Active:</strong> Notifications and social tabs are muted. Stay in your zone!
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
