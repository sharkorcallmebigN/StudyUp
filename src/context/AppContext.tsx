import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ApiError, api } from "../lib/api";
import type {
  AIStatus,
  AssistantMessage,
  BootstrapData,
  CalendarEvent,
  ChatResponse,
  EventInput,
  EventWithLink,
  SessionInput,
  StudySession,
  Subject,
  SubjectInput,
  Task,
  TaskInput,
  User,
} from "../lib/types";
import { sortEvents, sortSessions, sortTasks } from "../lib/utils";

type ToastType = "success" | "error" | "info";
interface Toast {
  id: string;
  type: ToastType;
  message: string;
}

type Theme = "dark" | "light";

interface AppContextValue {
  user: User | null;
  subjects: Subject[];
  tasks: Task[];
  sessions: StudySession[];
  events: CalendarEvent[];
  ai: AIStatus;
  authLoading: boolean;
  dataLoading: boolean;
  bootError: string | null;
  theme: Theme;
  toasts: Toast[];
  setTheme: (theme: Theme) => void;
  toast: (type: ToastType, message: string) => void;
  dismissToast: (id: string) => void;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  reload: () => Promise<void>;
  updateSettings: (patch: { name?: string; dailyGoalMinutes?: number; weeklyGoalMinutes?: number; monthlyGoalMinutes?: number }) => Promise<void>;
  createSubject: (input: SubjectInput) => Promise<Subject>;
  updateSubject: (id: string, input: SubjectInput) => Promise<void>;
  deleteSubject: (id: string) => Promise<void>;
  createTask: (input: TaskInput) => Promise<Task>;
  updateTask: (id: string, patch: Partial<TaskInput> & { completed?: boolean }) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  addSession: (input: SessionInput) => Promise<StudySession>;
  deleteSession: (id: string) => Promise<void>;
  createEvent: (input: EventInput & { completed?: boolean }) => Promise<void>;
  updateEvent: (id: string, patch: Partial<EventInput> & { completed?: boolean }) => Promise<void>;
  deleteEvent: (id: string) => Promise<void>;
  sendAssistantMessage: (message: string, options?: { onToken?: (text: string) => void }) => Promise<ChatResponse>;
  clearAssistantHistory: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

const DEFAULT_AI: AIStatus = { configured: false, model: "gemini-3.1-flash-lite" };

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

function readTheme(): Theme {
  try {
    return localStorage.getItem("lockd_theme") === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<BootstrapData | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);
  const [theme, setThemeState] = useState<Theme>(readTheme);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastTimers = useRef<number[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    (type: ToastType, message: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
      const timer = window.setTimeout(() => dismissToast(id), 4500);
      toastTimers.current.push(timer);
    },
    [dismissToast],
  );

  useEffect(() => {
    return () => {
      toastTimers.current.forEach((timer) => window.clearTimeout(timer));
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", theme === "dark");
    try {
      localStorage.setItem("lockd_theme", theme);
    } catch {
      // Storage can be unavailable in private mode. The theme still applies for this visit.
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "dark" ? "#0a0b12" : "#f7f8fd");
  }, [theme]);

  const setTheme = useCallback((next: Theme) => setThemeState(next), []);

  const handleRequestError = useCallback(
    (error: unknown, fallback: string, showToast = true) => {
      if (error instanceof ApiError && error.status === 401) {
        setData(null);
      }
      if (showToast) toast("error", errorMessage(error, fallback));
    },
    [toast],
  );

  const reload = useCallback(async () => {
    setDataLoading(true);
    setBootError(null);
    try {
      const boot = await api<BootstrapData>("/api/auth/me");
      setData(boot);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) setData(null);
      else setBootError(errorMessage(error, "Could not load your workspace."));
    } finally {
      setDataLoading(false);
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const boot = await api<BootstrapData>("/api/auth/me");
        if (active) setData(boot);
      } catch (error) {
        if (active) {
          if (error instanceof ApiError && error.status === 401) setData(null);
          else setBootError(errorMessage(error, "Could not reach the StudyUp server."));
        }
      } finally {
        if (active) setAuthLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const boot = await api<BootstrapData>("/api/auth/login", { method: "POST", body: { email, password } });
    setBootError(null);
    setData(boot);
    toast("success", `Welcome back, ${boot.user.name.split(" ")[0]}.`);
  }, [toast]);

  const register = useCallback(async (name: string, email: string, password: string) => {
    const boot = await api<BootstrapData>("/api/auth/register", { method: "POST", body: { name, email, password } });
    setBootError(null);
    setData(boot);
    toast("success", "Your StudyUp account is ready. Start by adding a subject.");
  }, [toast]);

  const logout = useCallback(async () => {
    try {
      await api("/api/auth/logout", { method: "POST" });
    } catch {
      // The local session is cleared even if the server cannot be reached.
    }
    setData(null);
  }, []);

  const request = useCallback(
    async <T,>(path: string, options: { method?: "POST" | "PATCH" | "DELETE"; body?: unknown }, fallback: string, showToast = true): Promise<T> => {
      try {
        return await api<T>(path, options);
      } catch (error) {
        handleRequestError(error, fallback, showToast);
        throw error;
      }
    },
    [handleRequestError],
  );

  const updateSettings = useCallback(
    async (patch: { name?: string; dailyGoalMinutes?: number; weeklyGoalMinutes?: number; monthlyGoalMinutes?: number }) => {
      const res = await request<{ user: User }>("/api/settings", { method: "PATCH", body: patch }, "Could not save your settings.");
      setData((prev) => (prev ? { ...prev, user: res.user } : prev));
      toast("success", "Settings saved.");
    },
    [request, toast],
  );

  const createSubject = useCallback(
    async (input: SubjectInput) => {
      const subject = await request<Subject>("/api/subjects", { method: "POST", body: input }, "Could not add the subject.");
      setData((prev) => (prev ? { ...prev, subjects: [...prev.subjects, subject] } : prev));
      toast("success", `${subject.name} added.`);
      return subject;
    },
    [request, toast],
  );

  const updateSubject = useCallback(
    async (id: string, input: SubjectInput) => {
      const subject = await request<Subject>(`/api/subjects/${id}`, { method: "PATCH", body: input }, "Could not update the subject.");
      setData((prev) => (prev ? { ...prev, subjects: prev.subjects.map((s) => (s.id === id ? subject : s)) } : prev));
      toast("success", "Subject updated.");
    },
    [request, toast],
  );

  const deleteSubject = useCallback(
    async (id: string) => {
      await request(`/api/subjects/${id}`, { method: "DELETE" }, "Could not delete the subject.");
      setData((prev) =>
        prev
          ? {
              ...prev,
              subjects: prev.subjects.filter((s) => s.id !== id),
              tasks: prev.tasks.map((t) => (t.subjectId === id ? { ...t, subjectId: null } : t)),
              sessions: prev.sessions.map((s) => (s.subjectId === id ? { ...s, subjectId: null } : s)),
              events: prev.events.map((e) => (e.subjectId === id ? { ...e, subjectId: null } : e)),
            }
          : prev,
      );
      toast("success", "Subject deleted. Its tasks and sessions were kept as General.");
    },
    [request, toast],
  );

  const createTask = useCallback(
    async (input: TaskInput) => {
      const task = await request<Task>("/api/tasks", { method: "POST", body: input }, "Could not add the task.");
      setData((prev) => (prev ? { ...prev, tasks: sortTasks([task, ...prev.tasks]) } : prev));
      toast("success", "Task added.");
      return task;
    },
    [request, toast],
  );

  const updateTask = useCallback(
    async (id: string, patch: Partial<TaskInput> & { completed?: boolean }) => {
      const task = await request<Task>(`/api/tasks/${id}`, { method: "PATCH", body: patch }, "Could not update the task.");
      setData((prev) => (prev ? { ...prev, tasks: sortTasks(prev.tasks.map((t) => (t.id === id ? task : t))) } : prev));
      if (patch.completed === true) toast("success", "Task completed. Nice work.");
      else if (patch.completed === false) toast("info", "Task moved back to open.");
      else toast("success", "Task updated.");
    },
    [request, toast],
  );

  const deleteTask = useCallback(
    async (id: string) => {
      await request(`/api/tasks/${id}`, { method: "DELETE" }, "Could not delete the task.");
      setData((prev) => (prev ? { ...prev, tasks: prev.tasks.filter((t) => t.id !== id) } : prev));
      toast("success", "Task deleted.");
    },
    [request, toast],
  );

  const addSession = useCallback(
    async (input: SessionInput) => {
      const session = await request<StudySession>("/api/sessions", { method: "POST", body: input }, "Could not save the study session.");
      setData((prev) => (prev ? { ...prev, sessions: sortSessions([session, ...prev.sessions]) } : prev));
      return session;
    },
    [request],
  );

  const deleteSession = useCallback(
    async (id: string) => {
      await request(`/api/sessions/${id}`, { method: "DELETE" }, "Could not delete the study session.");
      setData((prev) => (prev ? { ...prev, sessions: prev.sessions.filter((s) => s.id !== id) } : prev));
      toast("success", "Study session removed.");
    },
    [request, toast],
  );

  const applyEventResult = useCallback((result: EventWithLink) => {
    setData((prev) => {
      if (!prev) return prev;
      const exists = prev.events.some((e) => e.id === result.event.id);
      const events = sortEvents(exists ? prev.events.map((e) => (e.id === result.event.id ? result.event : e)) : [...prev.events, result.event]);
      let sessions = prev.sessions.filter((s) => s.calendarEventId !== result.event.id);
      if (result.linkedSession) sessions = sortSessions([result.linkedSession, ...sessions]);
      return { ...prev, events, sessions };
    });
  }, []);

  const createEvent = useCallback(
    async (input: EventInput & { completed?: boolean }) => {
      const result = await request<EventWithLink>(
        "/api/events",
        { method: "POST", body: { ...input, timezoneOffsetMinutes: new Date().getTimezoneOffset() } },
        "Could not add the event.",
      );
      applyEventResult(result);
      toast("success", result.linkedSession ? "Study session scheduled and logged as complete." : "Event added to your calendar.");
    },
    [request, toast, applyEventResult],
  );

  const updateEvent = useCallback(
    async (id: string, patch: Partial<EventInput> & { completed?: boolean }) => {
      const result = await request<EventWithLink>(
        `/api/events/${id}`,
        { method: "PATCH", body: { ...patch, timezoneOffsetMinutes: new Date().getTimezoneOffset() } },
        "Could not update the event.",
      );
      applyEventResult(result);
      if (patch.completed === true) toast("success", "Study session completed and added to your study time.");
      else if (patch.completed === false) toast("info", "Study session marked as not complete.");
      else toast("success", "Event updated.");
    },
    [request, toast, applyEventResult],
  );

  const deleteEvent = useCallback(
    async (id: string) => {
      await request(`/api/events/${id}`, { method: "DELETE" }, "Could not delete the event.");
      setData((prev) =>
        prev
          ? {
              ...prev,
              events: prev.events.filter((e) => e.id !== id),
              sessions: prev.sessions.map((s) => (s.calendarEventId === id ? { ...s, calendarEventId: null } : s)),
            }
          : prev,
      );
      toast("success", "Event deleted. Any completed study time was kept.");
    },
    [request, toast],
  );

  const sendAssistantMessage = useCallback(
    async (message: string, options?: { onToken?: (text: string) => void }) => {
      let response: Response;
      try {
        response = await fetch("/api/assistant/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ message, timezoneOffsetMinutes: new Date().getTimezoneOffset() }),
        });
      } catch {
        throw new ApiError("Cannot reach the StudyUp server. Check that it is running and try again.", 0);
      }
      if (!response.ok) {
        let msg = `Request failed (${response.status}). Please try again.`;
        try {
          const payload = (await response.json()) as { error?: string } | null;
          if (payload && typeof payload.error === "string") msg = payload.error;
        } catch {
          // Response may not be JSON (e.g. an SSE stream that failed early).
        }
        throw new ApiError(msg, response.status);
      }
      const reader = response.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let userMessage: AssistantMessage | null = null;
      let assistantMessage: AssistantMessage | null = null;
      let mode: "ai" | "coach" = "coach";
      let notice: string | undefined;
      let aiStatus: AIStatus | undefined;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith("data:")) continue;
          const payload = trimmed.slice(5).trim();
          if (!payload) continue;
          let json: any;
          try {
            json = JSON.parse(payload);
          } catch {
            continue;
          }
          if (json.type === "user") userMessage = json.userMessage;
          else if (json.type === "token" && typeof json.text === "string") options?.onToken?.(json.text);
          else if (json.type === "done") {
            assistantMessage = json.assistantMessage;
            mode = json.mode;
            notice = json.notice;
            aiStatus = json.ai;
          }
        }
      }
      if (!assistantMessage || !aiStatus) {
        throw new ApiError("Studily did not finish replying. Please try again.", 0);
      }
      const res: ChatResponse = { userMessage: userMessage!, assistantMessage, mode, notice, ai: aiStatus };
      setData((prev) => (prev ? { ...prev, ai: res.ai } : prev));
      return res;
    },
    [setData],
  );

  const clearAssistantHistory = useCallback(async () => {
    await request("/api/assistant/messages", { method: "DELETE" }, "Could not clear the chat.");
    toast("success", "Chat history cleared.");
  }, [request, toast]);

  const value = useMemo<AppContextValue>(
    () => ({
      user: data?.user ?? null,
      subjects: data?.subjects ?? [],
      tasks: data?.tasks ?? [],
      sessions: data?.sessions ?? [],
      events: data?.events ?? [],
      ai: data?.ai ?? DEFAULT_AI,
      authLoading,
      dataLoading,
      bootError,
      theme,
      toasts,
      setTheme,
      toast,
      dismissToast,
      login,
      register,
      logout,
      reload,
      updateSettings,
      createSubject,
      updateSubject,
      deleteSubject,
      createTask,
      updateTask,
      deleteTask,
      addSession,
      deleteSession,
      createEvent,
      updateEvent,
      deleteEvent,
      sendAssistantMessage,
      clearAssistantHistory,
    }),
    [
      data,
      authLoading,
      dataLoading,
      bootError,
      theme,
      toasts,
      setTheme,
      toast,
      dismissToast,
      login,
      register,
      logout,
      reload,
      updateSettings,
      createSubject,
      updateSubject,
      deleteSubject,
      createTask,
      updateTask,
      deleteTask,
      addSession,
      deleteSession,
      createEvent,
      updateEvent,
      deleteEvent,
      sendAssistantMessage,
      clearAssistantHistory,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider.");
  return ctx;
}
