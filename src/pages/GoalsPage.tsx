import { useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  Award,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Flame,
  Lock,
  Pencil,
  Sparkles,
  Target,
  Timer,
  TrendingUp,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import { EmptyState, Modal, PageHeader, ProgressBar, ProgressRing, Spinner } from "../components/UI";
import { useCountUp, usePageMotion } from "../lib/motion";
import type { ReactNode } from "react";
import {
  dailyTotals,
  formatDateKey,
  formatDuration,
  formatHours,
  getStreaks,
  goalMinutesLabel,
  keyToDate,
  percent,
  rawPercent,
  todayKey,
  weekRange,
} from "../lib/utils";

interface Achievement {
  id: string;
  title: string;
  description: string;
  icon: LucideIcon;
  color: string;
  progress: number;
  progressLabel: string;
  unlocked: boolean;
}

export default function GoalsPage() {
  const { user, subjects, sessions, tasks, updateSettings } = useApp();
  const scope = usePageMotion<HTMLDivElement>();
  const [editOpen, setEditOpen] = useState(false);
  const [dailyHours, setDailyHours] = useState("2");
  const [weeklyHours, setWeeklyHours] = useState("14");
  const [monthlyHours, setMonthlyHours] = useState("60");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const now = useMemo(() => new Date(), []);
  const today = todayKey(now);
  const totals = useMemo(() => dailyTotals(sessions), [sessions]);
  const streaks = useMemo(() => getStreaks(sessions), [sessions]);
  const totalSeconds = sessions.reduce((sum, session) => sum + session.durationSeconds, 0);
  const totalHours = totalSeconds / 3600;
  const completedTasks = tasks.filter((task) => task.completed).length;

  const dailyGoalSeconds = (user?.dailyGoalMinutes ?? 0) * 60;
  const weeklyGoalSeconds = (user?.weeklyGoalMinutes ?? 0) * 60;
  const monthlyGoalSeconds = (user?.monthlyGoalMinutes ?? 0) * 60;

  const week = weekRange(now);
  const weekSeconds = Object.entries(totals).reduce((sum, [key, seconds]) => (key >= week.startKey && key <= week.endKey ? sum + seconds : sum), 0);
  const monthPrefix = today.slice(0, 7);
  const monthSeconds = Object.entries(totals).reduce((sum, [key, seconds]) => (key.startsWith(monthPrefix) ? sum + seconds : sum), 0);
  const todaySeconds = totals[today] ?? 0;

  const totalsHoursRef = useCountUp(totalHours, { decimals: 1, suffix: "h", duration: 1 });

  const records = useMemo(() => {
    const days = Object.entries(totals);
    const bestDay = days.reduce<{ key: string; seconds: number } | null>(
      (best, [key, seconds]) => (!best || seconds > best.seconds ? { key, seconds } : best),
      null,
    );
    const longestSession = sessions.reduce((max, session) => Math.max(max, session.durationSeconds), 0);

    const weekly = new Map<string, number>();
    for (const [key, seconds] of days) {
      const startKey = weekRange(keyToDate(key)).startKey;
      weekly.set(startKey, (weekly.get(startKey) ?? 0) + seconds);
    }
    let bestWeek = { startKey: "", seconds: 0 };
    for (const [startKey, seconds] of weekly) {
      if (seconds > bestWeek.seconds) bestWeek = { startKey, seconds };
    }

    const bySubject = new Map<string, number>();
    for (const session of sessions) {
      if (!session.subjectId) continue;
      bySubject.set(session.subjectId, (bySubject.get(session.subjectId) ?? 0) + session.durationSeconds);
    }
    let topSubjectId: string | null = null;
    let topSubjectSeconds = 0;
    for (const [subjectId, seconds] of bySubject) {
      if (seconds > topSubjectSeconds) {
        topSubjectSeconds = seconds;
        topSubjectId = subjectId;
      }
    }
    return {
      longestSession,
      bestDay,
      bestWeek,
      topSubject: subjects.find((subject) => subject.id === topSubjectId) ?? null,
      topSubjectSeconds,
    };
  }, [totals, sessions, subjects]);

  const bestWeekStartKey = records.bestWeek.startKey;
  const bestWeekHours = records.bestWeek.seconds / 3600;

  const goalDays = Object.values(totals).filter((seconds) => dailyGoalSeconds > 0 && seconds >= dailyGoalSeconds).length;
  const dailyGoalReached = dailyGoalSeconds > 0 && todaySeconds >= dailyGoalSeconds;

  const achievements: Achievement[] = [
    {
      id: "first-step",
      title: "First Step",
      description: "Complete your first tracked study session.",
      icon: Sparkles,
      color: "#7a5cf5",
      progress: sessions.length,
      progressLabel: `${sessions.length} / 1 session`,
      unlocked: sessions.length >= 1,
    },
    {
      id: "ten-hours",
      title: "Ten Hours In",
      description: "Build a foundation with 10 hours of focused study.",
      icon: Clock,
      color: "#5aa7ff",
      progress: totalSeconds / 36000,
      progressLabel: `${formatHours(totalSeconds)} / 10h`,
      unlocked: totalSeconds >= 36000,
    },
    {
      id: "fifty-hours",
      title: "Fifty Hours Deep",
      description: "Reach 50 total hours across all subjects.",
      icon: TrendingUp,
      color: "#7a5cf5",
      progress: totalSeconds / 180000,
      progressLabel: `${formatHours(totalSeconds)} / 50h`,
      unlocked: totalSeconds >= 180000,
    },
    {
      id: "hundred-hours",
      title: "The Century",
      description: "Log 100 hours of deliberate study.",
      icon: Trophy,
      color: "#f5b84b",
      progress: totalSeconds / 360000,
      progressLabel: `${formatHours(totalSeconds)} / 100h`,
      unlocked: totalSeconds >= 360000,
    },
    {
      id: "streak-three",
      title: "Momentum",
      description: "Study on three consecutive days.",
      icon: Flame,
      color: "#fb923c",
      progress: streaks.longest / 3,
      progressLabel: `${streaks.longest} / 3 day streak`,
      unlocked: streaks.longest >= 3,
    },
    {
      id: "streak-seven",
      title: "Full Week",
      description: "Keep a streak alive for seven days.",
      icon: CalendarCheck,
      color: "#f5b84b",
      progress: streaks.longest / 7,
      progressLabel: `${streaks.longest} / 7 day streak`,
      unlocked: streaks.longest >= 7,
    },
    {
      id: "streak-thirty",
      title: "Unbroken",
      description: "Reach a 30-day study streak.",
      icon: Award,
      color: "#7a5cf5",
      progress: streaks.longest / 30,
      progressLabel: `${streaks.longest} / 30 day streak`,
      unlocked: streaks.longest >= 30,
    },
    {
      id: "sessions-25",
      title: "Committed",
      description: "Finish 25 tracked study sessions.",
      icon: Timer,
      color: "#2fd68a",
      progress: sessions.length / 25,
      progressLabel: `${sessions.length} / 25 sessions`,
      unlocked: sessions.length >= 25,
    },
    {
      id: "tasks-10",
      title: "Getting Things Done",
      description: "Complete 10 tasks in your task list.",
      icon: CheckCircle2,
      color: "#2fd68a",
      progress: completedTasks / 10,
      progressLabel: `${completedTasks} / 10 tasks`,
      unlocked: completedTasks >= 10,
    },
    {
      id: "goal-five",
      title: "Goal Keeper",
      description: "Reach your daily study goal on five different days.",
      icon: Target,
      color: "#7a5cf5",
      progress: goalDays / 5,
      progressLabel: `${goalDays} / 5 days at goal`,
      unlocked: goalDays >= 5,
    },
    {
      id: "perfect-week",
      title: "Perfect Week",
      description: "Reach your weekly study goal in any week.",
      icon: CalendarCheck,
      color: "#5aa7ff",
      progress: weeklyGoalSeconds > 0 ? records.bestWeek.seconds / weeklyGoalSeconds : 0,
      progressLabel: `${formatHours(records.bestWeek.seconds)} / ${formatHours(weeklyGoalSeconds)} best week`,
      unlocked: weeklyGoalSeconds > 0 && records.bestWeek.seconds >= weeklyGoalSeconds,
    },
  ];
  const unlockedCount = achievements.filter((achievement) => achievement.unlocked).length;
  const unlockedUnlockedRef = useCountUp(unlockedCount, { decimals: 0, duration: 0.8 });

  const goalCards: { label: string; hint: string; seconds: number; target: number; color: string; icon: ReactNode }[] = [
    { label: "Daily goal", hint: "Today's focus target", seconds: todaySeconds, target: dailyGoalSeconds, color: "#7a5cf5", icon: <Clock size={18} /> },
    { label: "Weekly goal", hint: "Monday to Sunday", seconds: weekSeconds, target: weeklyGoalSeconds, color: "#5aa7ff", icon: <CalendarCheck size={18} /> },
    { label: "Monthly goal", hint: "This calendar month", seconds: monthSeconds, target: monthlyGoalSeconds, color: "#2fd68a", icon: <TrendingUp size={18} /> },
  ];

  const openEdit = () => {
    setDailyHours(String(Math.round((user!.dailyGoalMinutes / 60) * 100) / 100));
    setWeeklyHours(String(Math.round((user!.weeklyGoalMinutes / 60) * 100) / 100));
    setMonthlyHours(String(Math.round((user!.monthlyGoalMinutes / 60) * 100) / 100));
    setError(null);
    setEditOpen(true);
  };

  const handleSaveGoals = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const daily = Number(dailyHours);
    const weekly = Number(weeklyHours);
    const monthly = Number(monthlyHours);
    if (!Number.isFinite(daily) || daily < 0.25 || daily > 24) {
      setError("Daily goal must be between 0.25 and 24 hours.");
      return;
    }
    if (!Number.isFinite(weekly) || weekly < 0.5 || weekly > 168) {
      setError("Weekly goal must be between 0.5 and 168 hours.");
      return;
    }
    if (!Number.isFinite(monthly) || monthly < 1 || monthly > 744) {
      setError("Monthly goal must be between 1 and 744 hours.");
      return;
    }
    setBusy(true);
    try {
      await updateSettings({
        dailyGoalMinutes: Math.round(daily * 60),
        weeklyGoalMinutes: Math.round(weekly * 60),
        monthlyGoalMinutes: Math.round(monthly * 60),
      });
      setEditOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your goals.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div ref={scope} className="space-y-5">
      <PageHeader
        title="Goals & achievements"
        eyebrow="Keep building"
        subtitle="Set targets that stretch you without burning you out. StudyUp tracks your streaks, hours, and milestones from real study data."
        actions={
          <button type="button" className="btn-primary" onClick={openEdit}>
            <Pencil size={15} />
            Adjust goals
          </button>
        }
      />

      {/* Goals */}
      <section className="grid gap-5 md:grid-cols-3">
        {goalCards.map((goal) => {
          const pct = percent(goal.seconds, goal.target);
          const actual = rawPercent(goal.seconds, goal.target);
          const remaining = Math.max(0, goal.target - goal.seconds);
          const met = actual >= 100;
          return (
            <article key={goal.label} className="card card-hover p-5" data-motion="item">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="section-title">{goal.label}</h2>
                  <p className="mt-0.5 text-xs text-muted">{goal.hint}</p>
                </div>
                <span className="grid h-10 w-10 place-items-center rounded-2xl" style={{ backgroundColor: `${goal.color}1c`, color: goal.color }}>
                  {goal.icon}
                </span>
              </div>
              <div className="mt-4 flex items-center gap-5">
                <ProgressRing value={pct} size={112} stroke={9} color={goal.color} label={`${actual}%`} sublabel="complete" />
                <div className="min-w-0">
                  <p className="text-xl font-bold tracking-tight text-ink">{formatDuration(goal.seconds)}</p>
                  <p className="mt-0.5 text-xs text-muted">of {goalMinutesLabel(Math.round(goal.target / 60))} target</p>
                  <p className={`mt-2 inline-flex items-center gap-1.5 text-xs font-semibold ${met ? "text-good" : "text-muted"}`}>
                    {met ? (
                      <>
                        <CheckCircle2 size={13} />
                        Goal reached
                      </>
                    ) : (
                      `${formatDuration(remaining)} to go`
                    )}
                  </p>
                </div>
              </div>
              <ProgressBar value={pct} color={goal.color} height={7} className="mt-4" label={`${goal.label} progress`} />
            </article>
          );
        })}
      </section>

      {/* Lifetime stats */}
      <section className="card relative overflow-hidden p-5 sm:p-6" data-motion="item">
        <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-accent/15 blur-3xl" aria-hidden="true" />
        <div className="relative grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
          <div>
            <p className="eyebrow">Total focused time</p>
            <p className="mt-2 text-3xl font-bold tracking-tight text-ink">
              <span ref={totalsHoursRef} />
            </p>
            <p className="mt-1.5 text-xs text-muted">{sessions.length} session{sessions.length === 1 ? "" : "s"} on record</p>
          </div>
          <div className="sm:border-l sm:border-line/70 sm:pl-6">
            <p className="eyebrow">Current streak</p>
            <p className="mt-2 flex items-baseline gap-1.5 text-3xl font-bold tracking-tight text-ink">
              {streaks.current} <span className="text-sm font-medium text-muted">{streaks.current === 1 ? "day" : "days"}</span>
            </p>
            <p className="mt-1.5 text-xs text-muted">
              {streaks.current === 0 ? (dailyGoalReached ? "Goal reached today" : "Log a session today to begin") : "Keep one focus block going today"}
            </p>
          </div>
          <div className="xl:border-l xl:border-line/70 xl:pl-6">
            <p className="eyebrow">Milestones unlocked</p>
            <p className="mt-2 text-3xl font-bold tracking-tight text-ink">
              <span ref={unlockedUnlockedRef} />
              <span className="ml-1 text-sm font-medium text-muted">/ {achievements.length}</span>
            </p>
            <p className="mt-1.5 text-xs text-muted">Every milestone uses your real progress</p>
          </div>
          <div className="sm:border-l sm:border-line/70 sm:pl-6">
            <p className="eyebrow">Active study days</p>
            <p className="mt-2 text-3xl font-bold tracking-tight text-ink">{streaks.totalActiveDays}</p>
            <p className="mt-1.5 text-xs text-muted">Days with at least one saved session</p>
          </div>
        </div>
      </section>

      {/* Achievements */}
      <section aria-labelledby="milestones-heading">
        <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between" data-motion="item">
          <div>
            <h2 id="milestones-heading" className="text-lg font-semibold tracking-tight text-ink">
              Milestones
            </h2>
            <p className="mt-1 text-sm text-muted">Quiet rewards for consistent work. Nothing resets when a streak ends.</p>
          </div>
          <p className="text-xs font-medium text-muted">
            {unlockedCount} of {achievements.length} unlocked
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {achievements.map((achievement) => {
            const Icon = achievement.icon;
            const pct = Math.min(100, percent(achievement.progress, 1));
            return (
              <article
                key={achievement.id}
                className={`card relative overflow-hidden p-5 transition duration-200 ${
                  achievement.unlocked ? "border-accent/25 bg-gradient-to-br from-accent/[0.08] via-panel to-panel" : ""
                }`}
                data-motion="item"
              >
                <div className="flex items-start gap-3.5">
                  <span
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl"
                    style={{
                      backgroundColor: achievement.unlocked ? `${achievement.color}1f` : "rgb(var(--raised))",
                      color: achievement.unlocked ? achievement.color : "rgb(var(--muted))",
                    }}
                  >
                    <Icon size={20} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className={`text-sm font-semibold tracking-tight ${achievement.unlocked ? "text-ink" : "text-ink/80"}`}>{achievement.title}</h3>
                      {achievement.unlocked ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-good/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-good">
                          <CheckCircle2 size={11} />
                          Unlocked
                        </span>
                      ) : (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-raised px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted">
                          <Lock size={10} />
                          In progress
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-muted">{achievement.description}</p>
                  </div>
                </div>
                <div className="mt-4">
                  <div className="mb-1.5 flex items-center justify-between gap-3 text-[11px]">
                    <span className="text-muted">{achievement.progressLabel}</span>
                    <span className="font-semibold text-muted">{pct}%</span>
                  </div>
                  <ProgressBar value={pct} color={achievement.unlocked ? achievement.color : "rgba(148,156,174,0.55)"} height={6} label={`${achievement.title} progress`} />
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Personal records */}
      <section aria-labelledby="records-heading">
        <div className="mb-4" data-motion="item">
          <h2 id="records-heading" className="text-lg font-semibold tracking-tight text-ink">
            Personal records
          </h2>
          <p className="mt-1 text-sm text-muted">Your best marks so far. They update as soon as you set a new one.</p>
        </div>
        {sessions.length === 0 ? (
          <div className="card p-5" data-motion="item">
            <EmptyState
              compact
              icon={Trophy}
              title="No records yet"
              description="Complete your first study session and your longest session, best day, and best week will appear here."
              action={
                <Link to="/timer" className="btn-primary">
                  Start a session
                </Link>
              }
            />
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <article className="card card-hover p-5" data-motion="item">
              <p className="eyebrow">Longest session</p>
              <p className="mt-2 text-2xl font-bold tracking-tight text-ink">{formatDuration(records.longestSession)}</p>
              <p className="mt-1.5 text-xs text-muted">Your deepest single focus block</p>
            </article>
            <article className="card card-hover p-5" data-motion="item">
              <p className="eyebrow">Best study day</p>
              <p className="mt-2 text-2xl font-bold tracking-tight text-ink">{records.bestDay ? formatDuration(records.bestDay.seconds) : "—"}</p>
              <p className="mt-1.5 text-xs text-muted">{records.bestDay ? formatDateKey(records.bestDay.key, "EEEE, MMM d") : "Log a session to set this"}</p>
            </article>
            <article className="card card-hover p-5" data-motion="item">
              <p className="eyebrow">Best week</p>
              <p className="mt-2 text-2xl font-bold tracking-tight text-ink">{records.bestWeek.seconds > 0 ? formatDuration(records.bestWeek.seconds) : "—"}</p>
              <p className="mt-1.5 text-xs text-muted">
                {records.bestWeek.seconds > 0 && bestWeekStartKey ? `Week of ${formatDateKey(bestWeekStartKey, "MMM d")} · ${bestWeekHours.toFixed(1)}h` : "Log sessions to set this"}
              </p>
            </article>
            <article className="card card-hover p-5" data-motion="item">
              <p className="eyebrow">Most studied subject</p>
              <p className="mt-2 truncate text-2xl font-bold tracking-tight text-ink" style={{ color: records.topSubject?.color }}>
                {records.topSubject ? records.topSubject.name : "—"}
              </p>
              <p className="mt-1.5 text-xs text-muted">
                {records.topSubject ? `${formatDuration(records.topSubjectSeconds)} of focused time` : "Add subjects and study to see this"}
              </p>
            </article>
          </div>
        )}
      </section>

      <Modal
        open={editOpen}
        onClose={() => !busy && setEditOpen(false)}
        title="Adjust your study goals"
        description="Choose targets you can return to most weeks. You can change them at any time."
        size="sm"
      >
        <form onSubmit={handleSaveGoals} className="space-y-4">
          <div>
            <label htmlFor="goal-daily" className="label">
              Daily goal (hours)
            </label>
            <input id="goal-daily" type="number" className="input" min={0.25} max={24} step={0.25} value={dailyHours} onChange={(event) => setDailyHours(event.target.value)} inputMode="decimal" autoFocus />
          </div>
          <div>
            <label htmlFor="goal-weekly" className="label">
              Weekly goal (hours)
            </label>
            <input id="goal-weekly" type="number" className="input" min={0.5} max={168} step={0.5} value={weeklyHours} onChange={(event) => setWeeklyHours(event.target.value)} inputMode="decimal" />
          </div>
          <div>
            <label htmlFor="goal-monthly" className="label">
              Monthly goal (hours)
            </label>
            <input id="goal-monthly" type="number" className="input" min={1} max={744} step={1} value={monthlyHours} onChange={(event) => setMonthlyHours(event.target.value)} inputMode="decimal" />
          </div>
          {error && (
            <div role="alert" className="rounded-xl border border-bad/25 bg-bad/10 px-3.5 py-2.5 text-sm text-bad">
              {error}
            </div>
          )}
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" className="btn-secondary" onClick={() => setEditOpen(false)} disabled={busy}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={busy}>
              {busy && <Spinner size={15} />}
              {busy ? "Saving…" : "Save goals"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
