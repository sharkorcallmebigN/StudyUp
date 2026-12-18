import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock,
  Flame,
  GraduationCap,
  Play,
  Plus,
  Timer,
  TrendingUp,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import { EmptyState, ProgressBar, ProgressRing } from "../components/UI";
import { StudilyAvatar } from "../components/Studily";
import { useCountUp, usePageMotion, useReducedMotion } from "../lib/motion";
import {
  EVENT_TYPE_LABEL,
  TASK_TYPE_LABEL,
  dailyTotals,
  formatDateKey,
  formatDuration,
  formatHours,
  getStreaks,
  greeting,
  relativeDay,
  shiftKey,
  subjectName,
  todayKey,
  totalsBetween,
  weekDayKeys,
  weekRange,
} from "../lib/utils";

function timeLabel(time: string | null) {
  if (!time) return "";
  const [h, m] = time.split(":").map(Number);
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}

interface ChartTooltipProps {
  active?: boolean;
  payload?: { payload: { full: string; seconds: number } }[];
}

function ActivityTooltip({ active, payload }: ChartTooltipProps) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-xl border border-line bg-panel px-3 py-2 text-xs shadow-2xl">
      <p className="font-semibold text-ink">{point.full}</p>
      <p className="mt-0.5 text-muted">
        <span className="font-semibold text-accentSoft">{formatDuration(point.seconds)}</span> studied
      </p>
    </div>
  );
}

export default function Dashboard() {
  const { user, subjects, tasks, sessions, events } = useApp();
  const scope = usePageMotion<HTMLDivElement>();
  const reduced = useReducedMotion();

  const now = useMemo(() => new Date(), []);
  const today = todayKey(now);
  const week = weekRange(now);

  const totals = useMemo(() => dailyTotals(sessions), [sessions]);
  const todaySeconds = totals[today] ?? 0;
  const weekSeconds = totalsBetween(totals, week.startKey, week.endKey);
  const streaks = useMemo(() => getStreaks(sessions), [sessions]);

  const dailyGoalSeconds = (user?.dailyGoalMinutes ?? 0) * 60;
  const weeklyGoalSeconds = (user?.weeklyGoalMinutes ?? 0) * 60;
  const todayPct = dailyGoalSeconds > 0 ? Math.round((todaySeconds / dailyGoalSeconds) * 100) : 0;
  const weekPct = weeklyGoalSeconds > 0 ? Math.min(100, Math.round((weekSeconds / weeklyGoalSeconds) * 100)) : 0;
  const remainingToday = Math.max(0, dailyGoalSeconds - todaySeconds);

  const weekData = useMemo(
    () =>
      weekDayKeys(now).map((key) => ({
        key,
        label: formatDateKey(key, "EEE"),
        full: formatDateKey(key, "EEE, MMM d"),
        seconds: totals[key] ?? 0,
        isToday: key === today,
      })),
    [now, totals, today],
  );

  const completedTasks = tasks.filter((task) => task.completed).length;
  const openTasks = tasks.length - completedTasks;
  const overdueTasks = tasks.filter((task) => !task.completed && task.dueDate && task.dueDate < today);
  const completedRef = useCountUp(completedTasks, { duration: 0.8 });
  const streakRef = useCountUp(streaks.current, { duration: 0.8 });

  const upcoming = useMemo(() => {
    type Item = {
      id: string;
      kind: "task" | "event";
      eventType?: string;
      date: string;
      time: string | null;
      title: string;
      meta: string;
      overdue: boolean;
    };
    const taskItems: Item[] = tasks
      .filter((task) => !task.completed && task.dueDate)
      .map((task) => ({
        id: `task-${task.id}`,
        kind: "task" as const,
        date: task.dueDate!,
        time: null,
        title: task.title,
        meta: `${TASK_TYPE_LABEL[task.type]} · ${subjectName(task.subjectId, subjects)}`,
        overdue: task.dueDate! < today,
      }));
    const eventItems: Item[] = events
      .filter((event) => !event.completed && event.date >= today && event.type !== "other")
      .map((event) => ({
        id: `event-${event.id}`,
        kind: "event" as const,
        eventType: event.type,
        date: event.date,
        time: event.startTime,
        title: event.title,
        meta: `${EVENT_TYPE_LABEL[event.type]} · ${subjectName(event.subjectId, subjects)}`,
        overdue: false,
      }));
    return [...taskItems, ...eventItems]
      .sort((a, b) => Number(b.overdue) - Number(a.overdue) || a.date.localeCompare(b.date) || (a.time ?? "99:99").localeCompare(b.time ?? "99:99"))
      .slice(0, 6);
  }, [tasks, events, subjects, today]);

  let nudgeTitle = "Build your first focus block";
  let nudgeText = "Add a subject, then start the timer. StudyUp will turn your sessions into useful progress.";
  if (overdueTasks.length > 0) {
    nudgeTitle = `${overdueTasks.length} task${overdueTasks.length === 1 ? " is" : "s are"} overdue`;
    nudgeText = `Start with "${overdueTasks[0].title}". A short session is enough to get moving again.`;
  } else if (subjects.length === 0) {
    nudgeTitle = "Add your subjects first";
    nudgeText = "Subjects connect your sessions, tasks, and goals so every chart stays useful.";
  } else if (sessions.length === 0) {
    nudgeTitle = "Your first session is the hardest";
    nudgeText = "Run one 25-minute focus block today. Your dashboard will start to fill in right away.";
  } else if (remainingToday > 0) {
    nudgeTitle = `${formatDuration(remainingToday)} left for today's goal`;
    nudgeText = todaySeconds > 0 ? "You have already started. One more focused block could close the gap." : "Pick one subject and begin with a short block. Progress counts even when it is small.";
  } else {
    nudgeTitle = "Daily goal complete";
    nudgeText = "Protect your streak with a short review later, or ask Studily for a plan for tomorrow.";
  }

  const firstName = user?.name.split(" ")[0] ?? "there";

  return (
    <div ref={scope} className="space-y-5">
      {/* Greeting hero */}
      <section className="relative overflow-hidden rounded-3xl border border-line/80 bg-panel p-6 shadow-card sm:p-7" data-motion="header">
        <div className="pointer-events-none absolute inset-0 surface-grid opacity-40" aria-hidden="true" />
        <div className="pointer-events-none absolute -right-24 -top-32 h-80 w-80 rounded-full bg-accent/25 blur-3xl" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-36 left-1/3 h-64 w-64 rounded-full bg-sky/15 blur-3xl" aria-hidden="true" />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <p className="eyebrow mb-2 text-accentSoft">{formatDateKey(today, "EEEE, MMMM d")}</p>
            <h1 className="text-2xl font-bold leading-tight tracking-tight text-ink sm:text-3xl">
              {greeting(now)}, {firstName}.
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted sm:text-[15px]">
              {remainingToday > 0
                ? `You have studied ${formatDuration(todaySeconds)} today. ${formatDuration(remainingToday)} to go for your daily goal.`
                : `Daily goal reached with ${formatDuration(todaySeconds)} of focused study. Keep the momentum steady.`}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <Link to={subjects.length > 0 ? "/timer" : "/subjects"} className="btn-primary">
                {subjects.length > 0 ? <Play size={16} fill="currentColor" /> : <Plus size={16} />}
                {subjects.length > 0 ? "Quick start session" : "Add your first subject"}
              </Link>
              <Link to="/analytics" className="btn-secondary">
                <TrendingUp size={16} />
                View analytics
              </Link>
            </div>
          </div>
          <div className="flex items-center gap-5 self-start rounded-2xl border border-line/70 bg-canvas/55 p-4 backdrop-blur-sm lg:self-center">
            <ProgressRing
              value={Math.min(100, todayPct)}
              size={104}
              stroke={9}
              label={`${todayPct}%`}
              sublabel="daily goal"
            />
            <div className="pr-2">
              <p className="text-xs font-medium uppercase tracking-wider text-muted">Today</p>
              <p className="mt-1 text-2xl font-bold tracking-tight text-ink">{formatDuration(todaySeconds)}</p>
              <p className="mt-1 text-xs text-muted">of {formatDuration(dailyGoalSeconds)} goal</p>
            </div>
          </div>
        </div>
      </section>

      {/* Key stats */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Study summary">
        <article className="card card-hover p-5" data-motion="item">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">Studied today</p>
              <p className="mt-2 text-2xl font-bold tracking-tight text-ink">{formatDuration(todaySeconds)}</p>
            </div>
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-good/10 text-good">
              <Clock size={19} />
            </span>
          </div>
          <p className="mt-3 text-xs text-muted">{todayPct >= 100 ? "Daily goal complete" : `${Math.max(0, todayPct)}% of your daily goal`}</p>
        </article>

        <article className="card card-hover p-5" data-motion="item">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">This week</p>
              <p className="mt-2 text-2xl font-bold tracking-tight text-ink">{formatDuration(weekSeconds)}</p>
            </div>
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-sky/10 text-sky">
              <CalendarDays size={19} />
            </span>
          </div>
          <p className="mt-3 text-xs text-muted">{weekPct}% of a {formatDuration(weeklyGoalSeconds)} weekly goal</p>
        </article>

        <article className="card card-hover p-5" data-motion="item">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">Current streak</p>
              <p className="mt-2 flex items-baseline gap-1.5 text-2xl font-bold tracking-tight text-ink">
                <span ref={streakRef} />
                <span className="text-sm font-medium text-muted">{streaks.current === 1 ? "day" : "days"}</span>
              </p>
            </div>
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-warn/10 text-warn">
              <Flame size={19} />
            </span>
          </div>
          <p className="mt-3 text-xs text-muted">
            {streaks.current === 0 ? "Log a session today to start a streak" : `Personal best: ${streaks.longest} day${streaks.longest === 1 ? "" : "s"}`}
          </p>
        </article>

        <article className="card card-hover p-5" data-motion="item">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">Completed tasks</p>
              <p className="mt-2 text-2xl font-bold tracking-tight text-ink">
                <span ref={completedRef} />
                <span className="ml-1 text-sm font-medium text-muted">/ {tasks.length}</span>
              </p>
            </div>
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-accent/12 text-accent">
              <CheckCircle2 size={19} />
            </span>
          </div>
          <p className="mt-3 text-xs text-muted">
            {overdueTasks.length > 0 ? `${overdueTasks.length} overdue · ${openTasks} open` : `${openTasks} open task${openTasks === 1 ? "" : "s"} remaining`}
          </p>
        </article>
      </section>

      {/* Activity + daily goal */}
      <section className="grid gap-5 xl:grid-cols-3">
        <article className="card min-w-0 p-5 sm:p-6 xl:col-span-2" data-motion="chart">
          <div className="mb-5 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="section-title">Weekly study activity</h2>
              <p className="mt-1 text-sm text-muted">Focus time for each day this week.</p>
            </div>
            <p className="text-xs font-medium text-muted">
              Week total <span className="ml-1 font-semibold text-ink">{formatDuration(weekSeconds)}</span>
            </p>
          </div>

          {sessions.length === 0 ? (
            <EmptyState
              compact
              icon={Timer}
              title="No study sessions yet"
              description="Start the timer after adding a subject. Your daily focus time will appear here."
              action={
                <Link to={subjects.length > 0 ? "/timer" : "/subjects"} className="btn-primary">
                  <Play size={15} fill="currentColor" />
                  {subjects.length > 0 ? "Start studying" : "Add a subject"}
                </Link>
              }
            />
          ) : (
            <div className="h-[230px] w-full" aria-label="Bar chart of study minutes for each day this week" role="img">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weekData} margin={{ top: 6, right: 4, left: -18, bottom: 0 }} barCategoryGap="28%">
                  <defs>
                    <linearGradient id="todayBar" x1="0" y1="1" x2="0" y2="0">
                      <stop offset="0%" stopColor="#6f8ff8" />
                      <stop offset="100%" stopColor="#9b8cff" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="rgba(148,156,174,0.16)" strokeDasharray="4 6" />
                  <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "#8f97ab", fontSize: 12 }} dy={8} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: "#8f97ab", fontSize: 11 }} tickFormatter={(value: number) => formatHours(value)} width={50} />
                  <Tooltip content={<ActivityTooltip />} cursor={{ fill: "rgba(255,194,51,0.08)", radius: 10 }} />
                  <Bar dataKey="seconds" radius={[7, 7, 3, 3]} maxBarSize={40} isAnimationActive={!reduced} animationDuration={750} animationEasing="ease-out">
                    {weekData.map((entry) => (
                      <Cell key={entry.key} fill={entry.isToday ? "url(#todayBar)" : "rgba(255,194,51,0.34)"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </article>

        <article className="card flex flex-col p-5 sm:p-6" data-motion="item">
          <div className="mb-4">
            <h2 className="section-title">Today&apos;s goal</h2>
            <p className="mt-1 text-sm text-muted">Small, steady blocks add up.</p>
          </div>
          <div className="flex flex-1 flex-col items-center justify-center gap-4 py-2 text-center">
            <ProgressRing
              value={Math.min(100, todayPct)}
              size={156}
              stroke={11}
              label={`${todayPct}%`}
              sublabel="of daily goal"
            />
            <div>
              <p className="text-lg font-semibold tracking-tight text-ink">
                {formatDuration(todaySeconds)} <span className="text-sm font-normal text-muted">/ {formatDuration(dailyGoalSeconds)}</span>
              </p>
              <p className="mt-1 text-sm text-muted">
                {remainingToday > 0 ? `${formatDuration(remainingToday)} remaining today` : "You reached today's goal."}
              </p>
            </div>
          </div>
          <div className="mt-4 rounded-2xl border border-line/70 bg-raised/45 p-4">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-medium text-muted">Weekly goal</span>
              <span className="font-semibold text-ink">
                {formatDuration(weekSeconds)} / {formatDuration(weeklyGoalSeconds)}
              </span>
            </div>
            <ProgressBar value={weekPct} label="Weekly goal progress" />
          </div>
        </article>
      </section>

      {/* Upcoming + coach nudge */}
      <section className="grid gap-5 xl:grid-cols-3">
        <article className="card p-5 sm:p-6 xl:col-span-2" data-motion="item">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="section-title">Upcoming exams &amp; deadlines</h2>
              <p className="mt-1 text-sm text-muted">The next items that need your attention.</p>
            </div>
            <Link to="/calendar" className="btn-ghost hidden sm:inline-flex">
              Calendar
              <ArrowRight size={15} />
            </Link>
          </div>

          {upcoming.length === 0 ? (
            <EmptyState
              compact
              icon={CalendarClock}
              title="Nothing due right now"
              description="Add tasks with due dates or put exams on your calendar to see them here."
              action={
                <Link to="/tasks" className="btn-secondary">
                  <Plus size={15} />
                  Add a task
                </Link>
              }
            />
          ) : (
            <ul className="divide-y divide-line/60">
              {upcoming.map((item) => {
                const Icon = item.kind === "task" ? ClipboardList : item.eventType === "exam" ? GraduationCap : item.eventType === "study" ? Timer : CalendarClock;
                return (
                  <li key={item.id}>
                    <Link
                      to={item.kind === "task" ? "/tasks" : "/calendar"}
                      className="group flex items-center gap-3.5 rounded-xl px-2 py-3 transition-colors hover:bg-raised/55 sm:gap-4"
                    >
                      <div
                        className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl border text-center ${
                          item.overdue ? "border-bad/25 bg-bad/10 text-bad" : "border-line bg-raised/70 text-muted"
                        }`}
                      >
                        <div>
                          <div className="text-[9px] font-semibold uppercase tracking-wider leading-none">{formatDateKey(item.date, "MMM")}</div>
                          <div className="mt-0.5 text-sm font-bold leading-none">{formatDateKey(item.date, "d")}</div>
                        </div>
                      </div>
                      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${item.overdue ? "bg-bad/10 text-bad" : "bg-accent/10 text-accent"}`}>
                        <Icon size={17} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-ink">{item.title}</p>
                        <p className="mt-0.5 truncate text-xs text-muted">
                          {item.meta}
                          {item.time ? ` · ${timeLabel(item.time)}` : ""}
                        </p>
                      </div>
                      <span
                        className={`hidden shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold sm:inline-flex ${
                          item.overdue ? "bg-bad/10 text-bad" : "bg-raised text-muted"
                        }`}
                      >
                        {item.overdue ? "Overdue" : relativeDay(item.date)}
                      </span>
                      <ArrowRight size={15} className="hidden shrink-0 text-muted/50 transition group-hover:translate-x-0.5 group-hover:text-ink sm:block" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </article>

        <aside className="flex flex-col gap-5">
          <article className="relative flex-1 overflow-hidden rounded-2xl border border-accent/25 bg-gradient-to-br from-accent/15 via-panel to-panel p-5 shadow-card sm:p-6" data-motion="item">
            <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-accent/20 blur-3xl" aria-hidden="true" />
            <div className="relative">
              <div className="flex items-center gap-3">
                <StudilyAvatar size={46} />
                <div>
                  <p className="eyebrow text-accentSoft">Studily&apos;s tip</p>
                  <p className="mt-0.5 text-xs font-medium text-muted">Your study buddy</p>
                </div>
              </div>
              <h2 className="mt-4 text-lg font-semibold leading-snug tracking-tight text-ink">{nudgeTitle}</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">{nudgeText}</p>
              <Link to="/assistant" className="btn-secondary mt-5 border-accent/25 bg-panel/60">
                Ask Studily
                <ArrowRight size={15} />
              </Link>
            </div>
          </article>

          <article className="card p-5" data-motion="item">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="section-title">Task progress</h2>
                <p className="mt-1 text-xs text-muted">
                  {completedTasks} of {tasks.length || 0} task{tasks.length === 1 ? "" : "s"} done
                </p>
              </div>
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-good/10 text-good">
                <BookOpen size={17} />
              </span>
            </div>
            <ProgressBar value={tasks.length ? (completedTasks / tasks.length) * 100 : 0} color="#2fd68a" className="mt-4" label="Task completion" />
            <div className="mt-4 flex flex-wrap gap-2">
              <Link to="/tasks" className="btn-ghost px-2.5 text-xs">
                {openTasks > 0 ? `Review ${openTasks} open` : "Manage tasks"}
                <ArrowRight size={13} />
              </Link>
            </div>
          </article>
        </aside>
      </section>
    </div>
  );
}
