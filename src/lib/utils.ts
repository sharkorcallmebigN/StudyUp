import { addDays, format, parseISO, startOfWeek } from "date-fns";
import type { CalendarEvent, EventType, SessionMode, StudySession, Subject, Task, TaskType } from "./types";

export const PALETTE = [
  "#7a5cf5",
  "#5aa7ff",
  "#2fd68a",
  "#f5b84b",
  "#fb7185",
  "#22d3ee",
  "#f472b6",
  "#a3e635",
  "#fb923c",
  "#94a3b8",
];

export const TASK_TYPE_LABEL: Record<TaskType, string> = {
  assignment: "Assignment",
  homework: "Homework",
  revision: "Revision",
};

export const PRIORITY_LABEL = { low: "Low", medium: "Medium", high: "High" } as const;

export const SESSION_MODE_LABEL: Record<SessionMode, string> = {
  stopwatch: "Stopwatch",
  pomodoro: "Pomodoro",
  scheduled: "Planned session",
};

export const EVENT_TYPE_LABEL: Record<EventType, string> = {
  exam: "Exam",
  study: "Study session",
  deadline: "Deadline",
  other: "Other",
};

export const EVENT_COLORS: Record<EventType, string> = {
  exam: "#7a5cf5",
  study: "#5aa7ff",
  deadline: "#fb7185",
  other: "#94a3b8",
};

export function cn(...values: (string | false | null | undefined)[]) {
  return values.filter(Boolean).join(" ");
}

export function todayKey(date = new Date()) {
  return format(date, "yyyy-MM-dd");
}

export function keyToDate(key: string) {
  return parseISO(key);
}

export function shiftKey(key: string, days: number) {
  return format(addDays(keyToDate(key), days), "yyyy-MM-dd");
}

export function sessionDayKey(session: StudySession) {
  return format(new Date(session.endedAt), "yyyy-MM-dd");
}

export function formatDateKey(key: string, pattern = "MMM d") {
  return format(keyToDate(key), pattern);
}

export function relativeDay(key: string) {
  const today = todayKey();
  if (key === today) return "Today";
  if (key === shiftKey(today, 1)) return "Tomorrow";
  if (key === shiftKey(today, -1)) return "Yesterday";
  return formatDateKey(key, "MMM d");
}

export function formatDateTime(iso: string) {
  return format(new Date(iso), "MMM d, yyyy · h:mm a");
}

export function formatSessionDate(iso: string) {
  return format(new Date(iso), "MMM d, yyyy");
}

export function formatSessionTime(iso: string) {
  return format(new Date(iso), "h:mm a");
}

export function weekRange(base = new Date()) {
  const start = startOfWeek(base, { weekStartsOn: 1 });
  const end = addDays(start, 6);
  return { start, end, startKey: format(start, "yyyy-MM-dd"), endKey: format(end, "yyyy-MM-dd") };
}

export function weekDayKeys(base = new Date()) {
  const start = startOfWeek(base, { weekStartsOn: 1 });
  return Array.from({ length: 7 }, (_, i) => format(addDays(start, i), "yyyy-MM-dd"));
}

export function sumSeconds(sessions: StudySession[]) {
  return sessions.reduce((total, session) => total + session.durationSeconds, 0);
}

export function dailyTotals(sessions: StudySession[]) {
  const totals: Record<string, number> = {};
  for (const session of sessions) {
    const key = sessionDayKey(session);
    totals[key] = (totals[key] ?? 0) + session.durationSeconds;
  }
  return totals;
}

export function totalsBetween(totals: Record<string, number>, startKey: string, endKey: string) {
  let sum = 0;
  for (const [key, seconds] of Object.entries(totals)) {
    if (key >= startKey && key <= endKey) sum += seconds;
  }
  return sum;
}

export function getStreaks(sessions: StudySession[]) {
  const totals = dailyTotals(sessions);
  const days = Object.keys(totals)
    .filter((key) => totals[key] > 0)
    .sort();
  const active = new Set(days);
  const today = todayKey();
  const yesterday = shiftKey(today, -1);
  let cursor: string | null = active.has(today) ? today : active.has(yesterday) ? yesterday : null;
  let current = 0;
  while (cursor && active.has(cursor)) {
    current += 1;
    cursor = shiftKey(cursor, -1);
  }
  let longest = 0;
  let run = 0;
  let previous: string | null = null;
  for (const key of days) {
    run = previous && shiftKey(previous, 1) === key ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = key;
  }
  return { current, longest, activeDays: active, totals, totalActiveDays: days.length };
}

export function formatDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(totalSeconds));
  if (seconds === 0) return "0m";
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}

export function formatHours(totalSeconds: number): string {
  const hours = totalSeconds / 3600;
  if (hours <= 0) return "0h";
  if (hours >= 100) return `${Math.round(hours)}h`;
  return `${hours.toFixed(1).replace(/\.0$/, "")}h`;
}

export function formatNumber(value: number, digits = 1) {
  return value.toLocaleString(undefined, { maximumFractionDigits: digits });
}

export function formatClock(totalSeconds: number, alwaysHours = false): string {
  const whole = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = whole % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  if (h > 0 || alwaysHours) return `${pad(h)}:${pad(m)}:${pad(s)}`;
  return `${pad(m)}:${pad(s)}`;
}

export function percent(value: number, target: number) {
  if (!target || target <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((value / target) * 100)));
}

export function rawPercent(value: number, target: number) {
  if (!target || target <= 0) return 0;
  return Math.round((value / target) * 100);
}

export function goalMinutesLabel(totalMinutes: number) {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function subjectFor(subjectId: string | null, subjects: Subject[]) {
  return subjects.find((subject) => subject.id === subjectId) ?? null;
}

export function subjectName(subjectId: string | null, subjects: Subject[]) {
  return subjectFor(subjectId, subjects)?.name ?? "General";
}

export function subjectColor(subjectId: string | null, subjects: Subject[]) {
  return subjectFor(subjectId, subjects)?.color ?? "#94a3b8";
}

export function sortTasks(tasks: Task[]) {
  return [...tasks].sort((a, b) => Number(a.completed) - Number(b.completed) || a.createdAt.localeCompare(b.createdAt) * -1);
}

export function sortSessions(sessions: StudySession[]) {
  return [...sessions].sort((a, b) => b.endedAt.localeCompare(a.endedAt));
}

export function sortEvents(events: CalendarEvent[]) {
  return [...events].sort((a, b) => a.date.localeCompare(b.date) || (a.startTime ?? "99:99").localeCompare(b.startTime ?? "99:99"));
}

export function eventEndTime(event: Pick<CalendarEvent, "type" | "date" | "startTime" | "endTime" | "durationMinutes">) {
  if (event.endTime) return event.endTime;
  if (event.type === "study" && event.startTime && event.durationMinutes) {
    const [y, m, d] = event.date.split("-").map(Number);
    const [hh, mm] = event.startTime.split(":").map(Number);
    const end = new Date(y, m - 1, d, hh, mm + event.durationMinutes);
    return format(end, "HH:mm");
  }
  return null;
}

export function sessionAccent(mode: SessionMode) {
  if (mode === "pomodoro") return "#7a5cf5";
  if (mode === "scheduled") return "#5aa7ff";
  return "#2fd68a";
}

export function greeting(date = new Date()) {
  const hour = date.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}
