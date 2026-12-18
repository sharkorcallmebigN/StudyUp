import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BookOpen, Coffee, History, Pause, Play, Plus, RotateCcw, Square, Timer as TimerIcon } from "lucide-react";
import { useApp } from "../context/AppContext";
import { EmptyState, PageHeader, ProgressRing, Spinner } from "../components/UI";
import { usePageMotion } from "../lib/motion";
import type { StudySession } from "../lib/types";
import {
  SESSION_MODE_LABEL,
  clamp,
  formatClock,
  formatDateTime,
  formatDuration,
  percent,
  sessionAccent,
  subjectColor,
  subjectName,
  todayKey,
  dailyTotals,
} from "../lib/utils";

type TimerMode = "stopwatch" | "pomodoro";
type TimerStatus = "idle" | "running" | "paused";
type Phase = "focus" | "break";

interface TimerState {
  mode: TimerMode;
  subjectId: string;
  status: TimerStatus;
  accumulatedMs: number;
  activeSince: number | null;
  sessionStartedAt: string | null;
  phase: Phase;
  focusMinutes: number;
  breakMinutes: number;
  cycle: number;
}

const DEFAULT_TIMER: TimerState = {
  mode: "stopwatch",
  subjectId: "",
  status: "idle",
  accumulatedMs: 0,
  activeSince: null,
  sessionStartedAt: null,
  phase: "focus",
  focusMinutes: 25,
  breakMinutes: 5,
  cycle: 0,
};

function loadTimer(key: string): TimerState {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return DEFAULT_TIMER;
    const parsed = JSON.parse(raw) as Partial<TimerState>;
    const mode: TimerMode = parsed.mode === "pomodoro" ? "pomodoro" : "stopwatch";
    const status: TimerStatus = parsed.status === "running" || parsed.status === "paused" ? parsed.status : "idle";
    const running = status === "running" && typeof parsed.activeSince === "number";
    return {
      mode,
      subjectId: typeof parsed.subjectId === "string" ? parsed.subjectId : "",
      status: status === "running" && !running ? "paused" : status,
      accumulatedMs: typeof parsed.accumulatedMs === "number" && parsed.accumulatedMs >= 0 ? parsed.accumulatedMs : 0,
      activeSince: running ? (parsed.activeSince as number) : null,
      sessionStartedAt: typeof parsed.sessionStartedAt === "string" ? parsed.sessionStartedAt : null,
      phase: parsed.phase === "break" ? "break" : "focus",
      focusMinutes: typeof parsed.focusMinutes === "number" ? clamp(Math.round(parsed.focusMinutes), 1, 180) : 25,
      breakMinutes: typeof parsed.breakMinutes === "number" ? clamp(Math.round(parsed.breakMinutes), 1, 60) : 5,
      cycle: typeof parsed.cycle === "number" ? parsed.cycle : 0,
    };
  } catch {
    return DEFAULT_TIMER;
  }
}

function elapsedOf(state: TimerState, now: number) {
  return Math.max(0, state.accumulatedMs + (state.status === "running" && state.activeSince ? now - state.activeSince : 0));
}

function phaseTargetMs(state: TimerState) {
  return (state.phase === "focus" ? state.focusMinutes : state.breakMinutes) * 60 * 1000;
}

function SessionRow({ session, subjects }: { session: StudySession; subjects: ReturnType<typeof useApp>["subjects"] }) {
  const color = subjectColor(session.subjectId, subjects);
  return (
    <li className="flex items-start gap-3 py-3">
      <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-ink">{subjectName(session.subjectId, subjects)}</p>
        <p className="mt-0.5 text-xs text-muted">{formatDateTime(session.endedAt)}</p>
        <p className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-muted">
          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: sessionAccent(session.mode) }} />
          {SESSION_MODE_LABEL[session.mode]}
        </p>
      </div>
      <span className="shrink-0 rounded-lg bg-raised px-2.5 py-1 text-xs font-semibold text-ink">{formatDuration(session.durationSeconds)}</span>
    </li>
  );
}

export default function TimerPage() {
  const { user, subjects, sessions, addSession, toast } = useApp();
  const scope = usePageMotion<HTMLDivElement>();
  const storageKey = `lockd_timer_${user?.id ?? "guest"}`;
  const [timer, setTimer] = useState<TimerState>(() => loadTimer(storageKey));
  const timerRef = useRef(timer);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [saving, setSaving] = useState(false);
  const phaseLock = useRef(false);

  const applyTimer = useCallback((updater: (prev: TimerState) => TimerState) => {
    const next = updater(timerRef.current);
    timerRef.current = next;
    setTimer(next);
  }, []);

  // Keep the ref in sync after React commits and persist every change.
  useEffect(() => {
    timerRef.current = timer;
    try {
      localStorage.setItem(storageKey, JSON.stringify(timer));
    } catch {
      // The timer still works for this visit if storage is blocked.
    }
  }, [timer, storageKey]);

  // Make sure the selected subject still exists. An active timer for a deleted subject is reset.
  useEffect(() => {
    const current = timerRef.current;
    if (subjects.length === 0) {
      if (current.subjectId) {
        applyTimer((prev) => ({ ...DEFAULT_TIMER, focusMinutes: prev.focusMinutes, breakMinutes: prev.breakMinutes }));
      }
      return;
    }
    if (!subjects.some((subject) => subject.id === current.subjectId)) {
      const firstId = subjects[0].id;
      if (current.status !== "idle") {
        applyTimer((prev) => ({ ...DEFAULT_TIMER, focusMinutes: prev.focusMinutes, breakMinutes: prev.breakMinutes, subjectId: firstId }));
        toast("info", "The subject for your last timer is no longer available. Start a new session with an available subject.");
      } else {
        applyTimer((prev) => ({ ...prev, subjectId: firstId }));
      }
    }
  }, [subjects, applyTimer, toast]);

  const completePhase = useCallback(
    async (at: number) => {
      if (phaseLock.current) return;
      const current = timerRef.current;
      if (current.mode !== "pomodoro" || current.status !== "running") return;
      phaseLock.current = true;
      try {
        if (current.phase === "focus") {
          const seconds = current.focusMinutes * 60;
          const startedAt = current.sessionStartedAt ?? new Date(at - seconds * 1000).toISOString();
          const endedAt = new Date(at).toISOString();
          applyTimer((prev) => ({
            ...prev,
            status: "running",
            phase: "break",
            accumulatedMs: 0,
            activeSince: Date.now(),
            sessionStartedAt: null,
            cycle: prev.cycle + 1,
          }));
          try {
            await addSession({ subjectId: current.subjectId, startedAt, endedAt, durationSeconds: seconds, mode: "pomodoro" });
            toast("success", `Focus block saved: ${formatDuration(seconds)}. Take a ${current.breakMinutes}-minute break.`);
          } catch {
            // addSession already showed the error. The break still starts so the cycle is not stuck.
          }
        } else {
          applyTimer((prev) => ({
            ...prev,
            status: "running",
            phase: "focus",
            accumulatedMs: 0,
            activeSince: Date.now(),
            sessionStartedAt: new Date().toISOString(),
          }));
          toast("info", "Break finished. A new focus block has started.");
        }
      } finally {
        phaseLock.current = false;
      }
    },
    [addSession, applyTimer, toast],
  );

  // One interval drives both the display and automatic Pomodoro phase changes.
  useEffect(() => {
    if (timer.status !== "running") return;
    const tick = () => {
      const at = Date.now();
      setNowMs(at);
      const current = timerRef.current;
      if (current.status !== "running" || current.mode !== "pomodoro") return;
      if (elapsedOf(current, at) >= phaseTargetMs(current)) void completePhase(at);
    };
    tick();
    const id = window.setInterval(tick, 200);
    return () => window.clearInterval(id);
  }, [timer.status, completePhase]);

  const elapsedMs = elapsedOf(timer, nowMs);
  const isActive = timer.status !== "idle";
  const isBreak = timer.mode === "pomodoro" && timer.phase === "break";
  const targetMs = phaseTargetMs(timer);
  const remainingMs = timer.mode === "pomodoro" ? Math.max(0, targetMs - elapsedMs) : 0;

  const today = todayKey();
  const totals = useMemo(() => dailyTotals(sessions), [sessions]);
  const todaySeconds = totals[today] ?? 0;
  const dailyGoalSeconds = (user?.dailyGoalMinutes ?? 0) * 60;
  const dailyGoalMs = Math.max(1, dailyGoalSeconds * 1000);
  const currentDayMs = todaySeconds * 1000 + (timer.mode === "stopwatch" ? elapsedMs : 0);

  const display =
    timer.mode === "stopwatch"
      ? formatClock(elapsedMs / 1000, true)
      : formatClock(remainingMs / 1000, false);

  const ringValue =
    timer.mode === "pomodoro"
      ? Math.min(100, percent(elapsedMs, targetMs))
      : Math.min(100, percent(currentDayMs, dailyGoalMs));
  const ringColor = timer.mode === "pomodoro" ? (isBreak ? "#2fd68a" : "#FFC233") : "#FFC233";
  const ringSublabel =
    timer.mode === "pomodoro"
      ? `${isBreak ? "Break" : "Focus"} · ${isBreak ? timer.breakMinutes : timer.focusMinutes} min`
      : `${Math.min(999, percent(currentDayMs, dailyGoalMs))}% of daily goal`;

  const statusLabel = timer.status === "idle" ? "Ready" : timer.status === "paused" ? "Paused" : isBreak ? "On break" : "Focusing";

  const switchMode = (mode: TimerMode) => {
    if (timer.mode === mode) return;
    if (isActive) {
      toast("info", "End the current session before you switch modes.");
      return;
    }
    applyTimer((prev) => ({ ...prev, mode, phase: "focus", accumulatedMs: 0, activeSince: null, sessionStartedAt: null, cycle: 0 }));
  };

  const start = () => {
    const current = timerRef.current;
    if (current.status === "running") return;
    if (!current.subjectId || !subjects.some((subject) => subject.id === current.subjectId)) {
      toast("info", "Choose a subject before you start.");
      return;
    }
    const now = Date.now();
    setNowMs(now);
    if (current.status === "paused") {
      applyTimer((prev) => ({ ...prev, status: "running", activeSince: now }));
      return;
    }
    applyTimer((prev) => ({
      ...prev,
      status: "running",
      accumulatedMs: 0,
      activeSince: now,
      phase: "focus",
      sessionStartedAt: new Date(now).toISOString(),
      cycle: prev.mode === "pomodoro" ? 0 : prev.cycle,
    }));
  };

  const pause = () => {
    const current = timerRef.current;
    if (current.status !== "running") return;
    const now = Date.now();
    setNowMs(now);
    applyTimer((prev) => ({
      ...prev,
      status: "paused",
      accumulatedMs: elapsedOf(prev, now),
      activeSince: null,
    }));
  };

  const finish = useCallback(async () => {
    const current = timerRef.current;
    if (current.status === "idle" || saving) return;
    const now = Date.now();
    const elapsed = elapsedOf(current, now);
    const prefs = { focusMinutes: current.focusMinutes, breakMinutes: current.breakMinutes, subjectId: current.subjectId };
    const shouldSave = current.mode === "stopwatch" ? elapsed >= 1000 : current.phase === "focus" && elapsed >= 5000;
    if (!shouldSave) {
      const wasBreak = current.mode === "pomodoro" && current.phase === "break";
      applyTimer(() => ({ ...DEFAULT_TIMER, ...prefs, mode: current.mode }));
      setNowMs(now);
      toast("info", wasBreak ? "Break ended. Start a focus block when you are ready." : "That session was too short to save.");
      return;
    }
    const seconds = Math.max(1, Math.round(elapsed / 1000));
    setSaving(true);
    try {
      await addSession({
        subjectId: current.subjectId,
        startedAt: current.sessionStartedAt ?? new Date(now - elapsed).toISOString(),
        endedAt: new Date(now).toISOString(),
        durationSeconds: seconds,
        mode: current.mode,
      });
      applyTimer(() => ({ ...DEFAULT_TIMER, ...prefs, mode: current.mode }));
      setNowMs(Date.now());
      toast("success", `Saved ${formatDuration(seconds)} of ${current.mode === "pomodoro" ? "Pomodoro focus" : "study time"}.`);
    } catch {
      // Keep the elapsed time on screen so the student can try to save it again.
      applyTimer((prev) => ({ ...prev, status: "paused", accumulatedMs: elapsed, activeSince: null }));
      setNowMs(now);
    } finally {
      setSaving(false);
    }
  }, [addSession, applyTimer, saving, toast]);

  const reset = () => {
    const current = timerRef.current;
    applyTimer((prev) => ({ ...DEFAULT_TIMER, mode: prev.mode, focusMinutes: prev.focusMinutes, breakMinutes: prev.breakMinutes, subjectId: current.subjectId }));
    setNowMs(Date.now());
  };

  const applyPreset = (focus: number, pauseMinutes: number) => {
    if (isActive) return;
    applyTimer((prev) => ({ ...prev, focusMinutes: focus, breakMinutes: pauseMinutes }));
  };

  const recentSessions = sessions.slice(0, 6);

  return (
    <div ref={scope} className="space-y-5">
      <PageHeader
        title="Study timer"
        eyebrow="Deep focus"
        subtitle="Use a simple stopwatch or a Pomodoro cycle. Every finished session is saved to your subject and updates your stats."
        actions={
          <Link to="/analytics" className="btn-secondary">
            <History size={16} />
            Full history
          </Link>
        }
      />

      <div className="grid gap-5 xl:grid-cols-3">
        <section className="card relative overflow-hidden p-5 sm:p-7 xl:col-span-2" data-motion="item">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-gradient-to-b from-accent/10 to-transparent" aria-hidden="true" />

          <div className="relative flex flex-col items-center gap-6">
            {/* Mode switch */}
            <div className="grid w-full max-w-sm grid-cols-2 rounded-2xl border border-line bg-raised/70 p-1.5" role="tablist" aria-label="Timer mode">
              <button
                type="button"
                role="tab"
                aria-selected={timer.mode === "stopwatch"}
                onClick={() => switchMode("stopwatch")}
                className={`inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition duration-200 ${
                  timer.mode === "stopwatch" ? "bg-panel text-ink shadow-sm" : "text-muted hover:text-ink"
                }`}
              >
                <TimerIcon size={16} />
                Stopwatch
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={timer.mode === "pomodoro"}
                onClick={() => switchMode("pomodoro")}
                className={`inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition duration-200 ${
                  timer.mode === "pomodoro" ? "bg-panel text-ink shadow-sm" : "text-muted hover:text-ink"
                }`}
              >
                <Coffee size={16} />
                Pomodoro
              </button>
            </div>

            {/* Subject picker */}
            <div className="w-full max-w-sm">
              <label htmlFor="timer-subject" className="label text-center">
                Studying
              </label>
              {subjects.length === 0 ? (
                <div className="rounded-xl border border-dashed border-line bg-raised/50 p-3.5 text-center">
                  <p className="text-sm text-muted">Add a subject before you start a session.</p>
                  <Link to="/subjects" className="btn-primary mt-3">
                    <Plus size={15} />
                    Add a subject
                  </Link>
                </div>
              ) : (
                <div className="relative">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full" style={{ backgroundColor: subjectColor(timer.subjectId, subjects) }} />
                  <select
                    id="timer-subject"
                    className="input appearance-none pl-8 text-center font-medium"
                    value={timer.subjectId}
                    onChange={(event) => applyTimer((prev) => ({ ...prev, subjectId: event.target.value }))}
                    disabled={isActive}
                  >
                    {subjects.map((subject) => (
                      <option key={subject.id} value={subject.id}>
                        {subject.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {isActive && <p className="mt-1.5 text-center text-xs text-muted">Subject stays locked until you end the session.</p>}
            </div>

            {/* Timer ring */}
            <div className="relative my-1">
              <div className="absolute inset-6 rounded-full bg-accent/10 blur-2xl" aria-hidden="true" />
              <div className="relative">
                <ProgressRing
                  value={ringValue}
                  size={276}
                  stroke={8}
                  color={ringColor}
                  label={<span className="font-mono text-[2.35rem] font-semibold tracking-tight text-ink sm:text-[2.75rem]">{display}</span>}
                  sublabel={ringSublabel}
                />
              </div>
            </div>

            <div className="flex flex-col items-center gap-1.5 text-center">
              <span
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold ${
                  timer.status === "running"
                    ? isBreak
                      ? "border-good/25 bg-good/10 text-good"
                      : "border-accent/25 bg-accent/10 text-accentSoft"
                    : timer.status === "paused"
                      ? "border-warn/25 bg-warn/10 text-warn"
                      : "border-line bg-raised/60 text-muted"
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${timer.status === "running" ? "animate-pulse bg-current" : "bg-current opacity-60"}`} />
                {statusLabel}
                {timer.mode === "pomodoro" && timer.cycle > 0 && !isBreak ? ` · Cycle ${timer.cycle + 1}` : ""}
              </span>
              {timer.mode === "pomodoro" && !isBreak && isActive && timer.status === "running" && (
                <p className="text-xs text-muted">When the focus block ends, it saves automatically and your break starts.</p>
              )}
              {timer.mode === "pomodoro" && isBreak && (
                <p className="text-xs text-muted">Step away from the screen. The next focus block starts when the break ends.</p>
              )}
            </div>

            {/* Controls */}
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {timer.status === "running" ? (
                <button type="button" className="btn-secondary min-w-[7.5rem]" onClick={pause} disabled={saving}>
                  <Pause size={16} fill="currentColor" />
                  Pause
                </button>
              ) : (
                <button type="button" className="btn-primary min-w-[7.5rem]" onClick={start} disabled={saving || subjects.length === 0}>
                  <Play size={16} fill="currentColor" />
                  {timer.status === "paused" ? "Resume" : timer.mode === "pomodoro" ? "Start focus" : "Start session"}
                </button>
              )}
              <button type="button" className="btn-secondary min-w-[7.5rem] border-bad/25 text-bad hover:border-bad/50 hover:bg-bad/10" onClick={() => void finish()} disabled={!isActive || saving}>
                {saving ? <Spinner size={15} /> : <Square size={15} fill="currentColor" />}
                {saving ? "Saving…" : "End session"}
              </button>
              {timer.status === "paused" && (
                <button type="button" className="icon-btn" onClick={reset} disabled={saving} aria-label="Discard and reset timer" title="Discard timer">
                  <RotateCcw size={17} />
                </button>
              )}
            </div>
            <p className="max-w-md text-center text-xs leading-relaxed text-muted">
              {timer.mode === "stopwatch"
                ? "The stopwatch counts up until you press End session. Only you can pause or finish it."
                : "Pomodoro saves each focus block when the countdown reaches zero. Ending early saves the focus time you have already completed."}
            </p>
          </div>

          {/* Pomodoro settings */}
          {timer.mode === "pomodoro" && (
            <div className="relative mt-7 border-t border-line/70 pt-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h2 className="section-title">Cycle lengths</h2>
                  <p className="mt-1 text-xs text-muted">{isActive ? "End or discard the current session to change these." : "Set your own focus and break lengths."}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { label: "Classic 25 / 5", focus: 25, pause: 5 },
                    { label: "Deep 50 / 10", focus: 50, pause: 10 },
                    { label: "Sprint 15 / 3", focus: 15, pause: 3 },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      className="rounded-lg border border-line bg-raised/60 px-2.5 py-1.5 text-xs font-medium text-muted transition hover:border-accent/40 hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
                      onClick={() => applyPreset(preset.focus, preset.pause)}
                      disabled={isActive}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="focus-minutes" className="label">
                    Focus length (minutes)
                  </label>
                  <input
                    id="focus-minutes"
                    type="number"
                    className="input"
                    min={1}
                    max={180}
                    step={1}
                    value={timer.focusMinutes}
                    disabled={isActive}
                    onChange={(event) =>
                      applyTimer((prev) => ({ ...prev, focusMinutes: clamp(Number(event.target.value) || 1, 1, 180) }))
                    }
                    inputMode="numeric"
                  />
                </div>
                <div>
                  <label htmlFor="break-minutes" className="label">
                    Break length (minutes)
                  </label>
                  <input
                    id="break-minutes"
                    type="number"
                    className="input"
                    min={1}
                    max={60}
                    step={1}
                    value={timer.breakMinutes}
                    disabled={isActive}
                    onChange={(event) =>
                      applyTimer((prev) => ({ ...prev, breakMinutes: clamp(Number(event.target.value) || 1, 1, 60) }))
                    }
                    inputMode="numeric"
                  />
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Session history */}
        <aside className="card flex min-h-[24rem] flex-col p-5 sm:p-6" data-motion="item">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="section-title">Recent sessions</h2>
              <p className="mt-1 text-sm text-muted">
                {sessions.length > 0 ? `${sessions.length} session${sessions.length === 1 ? "" : "s"} tracked` : "Your tracked study time appears here."}
              </p>
            </div>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-accent/10 text-accent">
              <History size={18} />
            </span>
          </div>

          {recentSessions.length === 0 ? (
            <div className="mt-5 flex-1">
              <EmptyState
                compact
                icon={BookOpen}
                title="No sessions yet"
                description="Choose a subject and start a focus block. Finished sessions will show up here with their date, duration, and subject."
              />
            </div>
          ) : (
            <>
              <ul className="mt-3 flex-1 divide-y divide-line/60">
                {recentSessions.map((session) => (
                  <SessionRow key={session.id} session={session} subjects={subjects} />
                ))}
              </ul>
              <Link to="/analytics" className="btn-ghost mt-3 w-full border border-line/70">
                View full history
                <ArrowRight size={15} />
              </Link>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
