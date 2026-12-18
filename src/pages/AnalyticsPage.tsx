import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { addDays, format, startOfWeek, subDays } from "date-fns";
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  BarChart3,
  CalendarDays,
  CalendarRange,
  Clock,
  Flame,
  PieChart as PieChartIcon,
  Play,
  Target,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import { ConfirmDialog, EmptyState, PageHeader, ProgressBar } from "../components/UI";
import { usePageMotion, useReducedMotion } from "../lib/motion";
import type { StudySession } from "../lib/types";
import {
  SESSION_MODE_LABEL,
  formatDateKey,
  formatDateTime,
  formatDuration,
  formatHours,
  getStreaks,
  keyToDate,
  percent,
  rawPercent,
  sessionAccent,
  sessionDayKey,
  shiftKey,
  subjectColor,
  subjectName,
  todayKey,
  totalsBetween,
  weekDayKeys,
  weekRange,
} from "../lib/utils";

type Range = "week" | "month" | "6m" | "y";

const RANGE_TABS: { id: Range; label: string }[] = [
  { id: "week", label: "This week" },
  { id: "month", label: "30 days" },
  { id: "6m", label: "6 months" },
  { id: "y", label: "12 months" },
];

const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function ChartTooltip({ active, payload }: { active?: boolean; payload?: { payload: { full: string; seconds: number; label: string } }[] }) {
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

function SubjectTooltip({ active, payload }: { active?: boolean; payload?: { payload: { name: string; seconds: number; color: string } }[] }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-xl border border-line bg-panel px-3 py-2 text-xs shadow-2xl">
      <p className="flex items-center gap-1.5 font-semibold text-ink">
        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: point.color }} />
        {point.name}
      </p>
      <p className="mt-0.5 text-muted">
        <span className="font-semibold text-accentSoft">{formatDuration(point.seconds)}</span> studied
      </p>
    </div>
  );
}

export default function AnalyticsPage() {
  const { user, subjects, sessions, tasks, deleteSession } = useApp();
  const scope = usePageMotion<HTMLDivElement>();
  const reduced = useReducedMotion();
  const now = useMemo(() => new Date(), []);
  const today = todayKey(now);
  const week = weekRange(now);
  const [range, setRange] = useState<Range>("week");
  const [showAllSessions, setShowAllSessions] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<StudySession | null>(null);

  const totals = useMemo(() => {
    const map: Record<string, number> = {};
    for (const session of sessions) {
      const key = sessionDayKey(session);
      map[key] = (map[key] ?? 0) + session.durationSeconds;
    }
    return map;
  }, [sessions]);

  const streaks = useMemo(() => getStreaks(sessions), [sessions]);
  const todaySeconds = totals[today] ?? 0;
  const weekSeconds = totalsBetween(totals, week.startKey, week.endKey);
  const monthPrefix = today.slice(0, 7);
  const monthSeconds = Object.entries(totals).reduce((sum, [key, seconds]) => (key.startsWith(monthPrefix) ? sum + seconds : sum), 0);
  const last30Start = shiftKey(today, -29);
  const last30Seconds = totalsBetween(totals, last30Start, today);
  const avgDailySeconds = last30Seconds / 30;
  const totalSeconds = sessions.reduce((sum, session) => sum + session.durationSeconds, 0);
  const totalHours = totalSeconds / 3600;
  const goalDaily = (user?.dailyGoalMinutes ?? 0) * 60;
  const goalWeekly = (user?.weeklyGoalMinutes ?? 0) * 60;
  const goalMonthly = (user?.monthlyGoalMinutes ?? 0) * 60;
  const completedTasks = tasks.filter((task) => task.completed).length;

  const chartData = useMemo(() => {
    if (range === "week") {
      return weekDayKeys(now).map((key) => ({
        key,
        label: formatDateKey(key, "EEE"),
        full: formatDateKey(key, "EEE, MMM d"),
        seconds: totals[key] ?? 0,
      }));
    }
    if (range === "month") {
      return Array.from({ length: 30 }, (_, index) => shiftKey(last30Start, index)).map((key) => ({
        key,
        label: formatDateKey(key, "MMM d"),
        full: formatDateKey(key, "EEE, MMM d"),
        seconds: totals[key] ?? 0,
      }));
    }
    if (range === "6m") {
      const thisWeekStart = startOfWeek(now, { weekStartsOn: 1 });
      return Array.from({ length: 26 }, (_, index) => {
        const start = addDays(thisWeekStart, (index - 25) * 7);
        const startKey = format(start, "yyyy-MM-dd");
        const endKey = format(addDays(start, 6), "yyyy-MM-dd");
        return {
          key: startKey,
          label: format(start, "MMM d"),
          full: `Week of ${format(start, "MMM d, yyyy")}`,
          seconds: totalsBetween(totals, startKey, endKey),
        };
      });
    }
    return Array.from({ length: 12 }, (_, index) => {
      const monthDate = new Date(now.getFullYear(), now.getMonth() - (11 - index), 1);
      const prefix = format(monthDate, "yyyy-MM");
      const seconds = Object.entries(totals).reduce((sum, [key, value]) => (key.startsWith(prefix) ? sum + value : sum), 0);
      return {
        key: prefix,
        label: format(monthDate, "MMM"),
        full: format(monthDate, "MMMM yyyy"),
        seconds,
      };
    });
  }, [range, now, totals, last30Start]);

  const chartTotal = chartData.reduce((sum, point) => sum + point.seconds, 0);
  const rangeTitle = range === "week" ? "Daily study time this week" : range === "month" ? "Daily study time, last 30 days" : range === "6m" ? "Weekly study time, last 6 months" : "Monthly study time, last 12 months";
  const rangeAvgLabel =
    range === "week" ? "Daily avg this week" : range === "month" ? "Daily avg, 30 days" : range === "6m" ? "Weekly avg, 6 months" : "Monthly avg, 12 months";
  const rangeAvg = range === "week" ? chartTotal / 7 : range === "month" ? chartTotal / 30 : range === "6m" ? chartTotal / 26 : chartTotal / 12;

  const subjectStats = useMemo(() => {
    const list = subjects.map((subject) => {
      const subjectSessions = sessions.filter((session) => session.subjectId === subject.id);
      const seconds = subjectSessions.reduce((sum, session) => sum + session.durationSeconds, 0);
      return { id: subject.id, name: subject.name, color: subject.color, seconds };
    });
    const uncategorized = sessions.filter((session) => !session.subjectId).reduce((sum, session) => sum + session.durationSeconds, 0);
    if (uncategorized > 0) list.push({ id: "general", name: "General", color: "#94a3b8", seconds: uncategorized });
    return list.sort((a, b) => b.seconds - a.seconds);
  }, [subjects, sessions]);
  const breakdownTotal = subjectStats.reduce((sum, item) => sum + item.seconds, 0);
  const donutData = subjectStats.filter((item) => item.seconds > 0);

  const productiveDays = useMemo(() => {
    const sums = Array(7).fill(0) as number[];
    const counts = Array(7).fill(0) as number[];
    for (let i = 0; i < 84; i += 1) {
      const key = shiftKey(today, -i);
      const dayIndex = (keyToDate(key).getDay() + 6) % 7;
      sums[dayIndex] += totals[key] ?? 0;
      counts[dayIndex] += 1;
    }
    return WEEKDAY_LABELS.map((label, index) => ({
      label,
      seconds: counts[index] > 0 ? sums[index] / counts[index] : 0,
    })).sort((a, b) => b.seconds - a.seconds);
  }, [totals, today]);
  const productiveTotal = productiveDays.reduce((sum, day) => sum + day.seconds, 0);
  const bestWeekdaySeconds = productiveDays[0]?.seconds ?? 0;

  const heatmapWeeks = useMemo(() => {
    const start = startOfWeek(subDays(now, 77), { weekStartsOn: 1 });
    return Array.from({ length: 12 }, (_, weekIndex) =>
      Array.from({ length: 7 }, (_, dayIndex) => {
        const date = addDays(start, weekIndex * 7 + dayIndex);
        const key = format(date, "yyyy-MM-dd");
        return { key, seconds: totals[key] ?? 0, isFuture: key > today, isToday: key === today };
      }),
    );
  }, [now, totals, today]);

  const heatColor = (seconds: number, isFuture: boolean) => {
    if (isFuture) return "rgba(148,156,174,0.08)";
    if (seconds <= 0) return "rgba(148,156,174,0.16)";
    const ratio = seconds / Math.max(1, goalDaily);
    if (ratio < 0.5) return "rgba(122,92,245,0.34)";
    if (ratio < 1) return "rgba(122,92,245,0.58)";
    if (ratio <= 1.5) return "rgba(122,92,245,0.82)";
    return "#7a5cf5";
  };

  const attempts = tasks.length + sessions.length + completedTasks;

  const goalCards = [
    { label: "Daily goal", seconds: todaySeconds, target: goalDaily, color: "#7a5cf5" },
    { label: "Weekly goal", seconds: weekSeconds, target: goalWeekly, color: "#5aa7ff" },
    { label: "Monthly goal", seconds: monthSeconds, target: goalMonthly, color: "#2fd68a" },
  ];

  const visibleSessions = showAllSessions ? sessions : sessions.slice(0, 8);
  const hasData = sessions.length > 0;
  const hasBreakdown = breakdownTotal > 0;

  return (
    <div ref={scope} className="space-y-5">
      <PageHeader
        title="Study analytics"
        eyebrow="Know your patterns"
        subtitle="See when you focus best, where your time goes, and how close you are to your goals. Everything here comes from your saved sessions."
        actions={
          <Link to="/timer" className="btn-primary">
            <Play size={15} fill="currentColor" />
            Start a session
          </Link>
        }
      />

      {/* Summary cards */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Study totals">
        <article className="card card-hover p-5" data-motion="item">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">Today</p>
              <p className="mt-2 text-2xl font-bold tracking-tight text-ink">{formatDuration(todaySeconds)}</p>
            </div>
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-good/10 text-good">
              <Clock size={19} />
            </span>
          </div>
          <p className="mt-3 text-xs text-muted">{rawPercent(todaySeconds, goalDaily)}% of daily goal</p>
        </article>
        <article className="card card-hover p-5" data-motion="item">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">This week</p>
              <p className="mt-2 text-2xl font-bold tracking-tight text-ink">{formatDuration(weekSeconds)}</p>
            </div>
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-sky/10 text-sky">
              <CalendarRange size={19} />
            </span>
          </div>
          <p className="mt-3 text-xs text-muted">{rawPercent(weekSeconds, goalWeekly)}% of weekly goal</p>
        </article>
        <article className="card card-hover p-5" data-motion="item">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">This month</p>
              <p className="mt-2 text-2xl font-bold tracking-tight text-ink">{formatDuration(monthSeconds)}</p>
            </div>
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-accent/12 text-accent">
              <CalendarDays size={19} />
            </span>
          </div>
          <p className="mt-3 text-xs text-muted">{rawPercent(monthSeconds, goalMonthly)}% of monthly goal</p>
        </article>
        <article className="card card-hover p-5" data-motion="item">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">Daily average</p>
              <p className="mt-2 text-2xl font-bold tracking-tight text-ink">{formatDuration(avgDailySeconds)}</p>
            </div>
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-warn/10 text-warn">
              <TrendingUp size={19} />
            </span>
          </div>
          <p className="mt-3 text-xs text-muted">Across the last 30 days</p>
        </article>
      </section>

      {/* Main activity chart */}
      <section className="card min-w-0 p-5 sm:p-6" data-motion="chart">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <h2 className="section-title">Study activity</h2>
            <p className="mt-1 text-sm text-muted">{rangeTitle}.</p>
          </div>
          <div className="flex flex-wrap gap-1 rounded-xl border border-line bg-raised/60 p-1" role="tablist" aria-label="Analytics time range">
            {RANGE_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={range === tab.id}
                onClick={() => setRange(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition duration-200 sm:text-sm ${
                  range === tab.id ? "bg-panel text-ink shadow-sm" : "text-muted hover:text-ink"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-x-7 gap-y-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Total in range</p>
            <p className="mt-0.5 text-xl font-bold tracking-tight text-ink">{formatDuration(chartTotal)}</p>
          </div>
          <div className="border-l border-line/70 pl-7">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">{rangeAvgLabel}</p>
            <p className="mt-0.5 text-xl font-bold tracking-tight text-ink">{formatDuration(rangeAvg)}</p>
          </div>
        </div>

        {!hasData ? (
          <div className="mt-5">
            <EmptyState
              compact
              icon={BarChart3}
              title="No study data yet"
              description="Complete a study session and your activity graph, subject breakdown, and streak history will build from real data."
              action={
                <Link to="/timer" className="btn-primary">
                  <Play size={15} fill="currentColor" />
                  Start your first session
                </Link>
              }
            />
          </div>
        ) : (
          <div className="mt-4 h-[290px] w-full" role="img" aria-label={`Area chart showing ${rangeTitle.toLowerCase()}`}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 6, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="analyticsFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#7a5cf5" stopOpacity={0.4} />
                    <stop offset="100%" stopColor="#7a5cf5" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="rgba(148,156,174,0.16)" strokeDasharray="4 6" />
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "#8f97ab", fontSize: 11 }}
                  interval={range === "month" ? 4 : range === "6m" ? 4 : 0}
                  minTickGap={8}
                  dy={8}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "#8f97ab", fontSize: 11 }}
                  tickFormatter={(value: number) => formatHours(value)}
                  width={50}
                />
                <Tooltip content={<ChartTooltip />} cursor={{ stroke: "rgba(122,92,245,0.4)", strokeWidth: 1, strokeDasharray: "4 4" }} />
                <Area
                  type="monotone"
                  dataKey="seconds"
                  stroke="#7a5cf5"
                  strokeWidth={2.5}
                  fill="url(#analyticsFill)"
                  dot={false}
                  activeDot={{ r: 5, fill: "#b3a6ff", stroke: "#12141c", strokeWidth: 2 }}
                  isAnimationActive={!reduced}
                  animationDuration={800}
                  animationEasing="ease-out"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Breakdown + productive days */}
      <section className="grid gap-5 lg:grid-cols-2">
        <article className="card min-w-0 p-5 sm:p-6" data-motion="item">
          <div className="mb-4">
            <h2 className="section-title">Study time by subject</h2>
            <p className="mt-1 text-sm text-muted">All-time focus time, split by subject.</p>
          </div>
          {!hasBreakdown ? (
            <EmptyState compact icon={PieChartIcon} title="No subject time yet" description="Finished sessions are grouped by subject here. Add a subject and log your first session." />
          ) : (
            <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
              <div className="relative h-[200px] w-[200px] shrink-0" role="img" aria-label="Doughnut chart of study time by subject">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={donutData}
                      dataKey="seconds"
                      nameKey="name"
                      innerRadius={62}
                      outerRadius={88}
                      paddingAngle={3}
                      stroke="none"
                      cornerRadius={5}
                      isAnimationActive={!reduced}
                      animationDuration={750}
                    >
                      {donutData.map((entry) => (
                        <Cell key={entry.id} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<SubjectTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
                  <div>
                    <p className="text-xl font-bold tracking-tight text-ink">{formatHours(breakdownTotal)}</p>
                    <p className="mt-0.5 text-[11px] font-medium text-muted">total studied</p>
                  </div>
                </div>
              </div>
              <ul className="w-full min-w-0 flex-1 space-y-3.5">
                {donutData.map((item) => (
                  <li key={item.id}>
                    <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                        <span className="truncate font-medium text-ink">{item.name}</span>
                      </span>
                      <span className="shrink-0 text-xs text-muted">
                        <span className="font-semibold text-ink">{formatDuration(item.seconds)}</span> · {Math.round((item.seconds / breakdownTotal) * 100)}%
                      </span>
                    </div>
                    <ProgressBar value={(item.seconds / breakdownTotal) * 100} color={item.color} height={6} label={`${item.name} share of study time`} />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </article>

        <article className="card min-w-0 p-5 sm:p-6" data-motion="item">
          <div className="mb-4">
            <h2 className="section-title">Most productive days</h2>
            <p className="mt-1 text-sm text-muted">Average study time by weekday over the last 12 weeks.</p>
          </div>
          {productiveTotal <= 0 ? (
            <EmptyState compact icon={CalendarDays} title="Not enough data yet" description="Log study sessions on different days and this card will show which weekdays work best for you." />
          ) : (
            <>
              <ul className="space-y-3.5">
                {productiveDays.map((day, index) => (
                  <li key={day.label}>
                    <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                      <span className="flex items-center gap-2 font-medium text-ink">
                        {day.label}
                        {index === 0 && day.seconds > 0 && (
                          <span className="rounded-full bg-accent/12 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-accentSoft">Best day</span>
                        )}
                      </span>
                      <span className="text-xs font-semibold text-ink">{day.seconds > 0 ? formatDuration(day.seconds) : "—"}</span>
                    </div>
                    <ProgressBar value={bestWeekdaySeconds > 0 ? (day.seconds / bestWeekdaySeconds) * 100 : 0} color={index === 0 ? "#7a5cf5" : "rgba(122,92,245,0.45)"} height={7} label={`${day.label} average`} />
                  </li>
                ))}
              </ul>
              <p className="mt-4 rounded-xl border border-line/70 bg-raised/40 px-3.5 py-2.5 text-xs leading-relaxed text-muted">
                Your strongest weekday is <span className="font-semibold text-ink">{productiveDays[0].label}</span> with an average of{" "}
                <span className="font-semibold text-ink">{formatDuration(productiveDays[0].seconds)}</span>. Plan important revision blocks on that day.
              </p>
            </>
          )}
        </article>
      </section>

      {/* Streak history + goals */}
      <section className="grid gap-5 xl:grid-cols-3">
        <article className="card min-w-0 p-5 sm:p-6 xl:col-span-2" data-motion="item">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="section-title">Study streak history</h2>
              <p className="mt-1 text-sm text-muted">Each square is one day. Brighter squares mean more focus relative to your daily goal.</p>
            </div>
            <div className="flex shrink-0 items-center gap-4">
              <div className="text-right">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Current</p>
                <p className="mt-0.5 inline-flex items-center gap-1.5 text-sm font-bold text-ink">
                  <Flame size={15} className="text-warn" />
                  {streaks.current} day{streaks.current === 1 ? "" : "s"}
                </p>
              </div>
              <div className="border-l border-line/70 pl-4 text-right">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Longest</p>
                <p className="mt-0.5 text-sm font-bold text-ink">{streaks.longest} day{streaks.longest === 1 ? "" : "s"}</p>
              </div>
            </div>
          </div>

          <div className="mt-5 overflow-x-auto pb-1">
            <div className="grid min-w-[340px] grid-flow-col grid-rows-7 gap-1.5" role="img" aria-label="Heatmap of daily study time over the last 12 weeks">
              {heatmapWeeks.flat().map((day) => (
                <div
                  key={day.key}
                  className={`h-[18px] rounded-[5px] transition-transform duration-150 hover:scale-110 ${day.isToday ? "ring-2 ring-accent/70 ring-offset-2 ring-offset-panel" : ""}`}
                  style={{ backgroundColor: heatColor(day.seconds, day.isFuture) }}
                  title={`${formatDateKey(day.key, "EEE, MMM d")}: ${day.isFuture ? "Upcoming" : formatDuration(day.seconds)}`}
                />
              ))}
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between gap-3 text-[11px] text-muted">
            <span>{streaks.totalActiveDays} active day{streaks.totalActiveDays === 1 ? "" : "s"} on record</span>
            <span className="flex items-center gap-1.5">
              Less
              {[0, 0.3, 0.65, 0.9, 1].map((ratio, index) => (
                <span
                  key={index}
                  className="h-3 w-3 rounded-[4px]"
                  style={{ backgroundColor: index === 0 ? "rgba(148,156,174,0.16)" : `rgba(122,92,245,${ratio})` }}
                />
              ))}
              More
            </span>
          </div>
        </article>

        <article className="card p-5 sm:p-6" data-motion="item">
          <div className="mb-5 flex items-start justify-between gap-3">
            <div>
              <h2 className="section-title">Goal progress</h2>
              <p className="mt-1 text-sm text-muted">How this period is tracking.</p>
            </div>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-accent/10 text-accent">
              <Target size={18} />
            </span>
          </div>
          <div className="space-y-5">
            {goalCards.map((goal) => {
              const pct = percent(goal.seconds, goal.target);
              const actualPct = rawPercent(goal.seconds, goal.target);
              const remaining = Math.max(0, goal.target - goal.seconds);
              return (
                <div key={goal.label}>
                  <div className="mb-2 flex items-center justify-between gap-3 text-sm">
                    <span className="font-medium text-ink">{goal.label}</span>
                    <span className="text-xs text-muted">
                      <span className="font-semibold text-ink">{formatDuration(goal.seconds)}</span> / {formatDuration(goal.target)}
                    </span>
                  </div>
                  <ProgressBar value={pct} color={goal.color} height={8} label={`${goal.label} progress`} />
                  <div className="mt-1.5 flex items-center justify-between text-xs">
                    <span className={actualPct >= 100 ? "font-semibold text-good" : "text-muted"}>{actualPct}% complete</span>
                    <span className="text-muted">{remaining > 0 ? `${formatDuration(remaining)} to go` : "Goal reached"}</span>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-5 rounded-xl border border-line/70 bg-raised/40 px-3.5 py-3 text-xs leading-relaxed text-muted">
            {completedTasks} completed task{completedTasks === 1 ? "" : "s"} and {sessions.length} study session{sessions.length === 1 ? "" : "s"} are included in these totals.
          </div>
        </article>
      </section>

      {/* Session history */}
      <section className="card min-w-0 p-5 sm:p-6" data-motion="item">
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="section-title">Study session history</h2>
            <p className="mt-1 text-sm text-muted">
              {sessions.length > 0 ? `${sessions.length} recorded session${sessions.length === 1 ? "" : "s"} in total.` : "Every finished timer or completed planned session appears here."}
            </p>
          </div>
          {sessions.length > 8 && (
            <button type="button" className="btn-ghost self-start text-xs sm:self-auto" onClick={() => setShowAllSessions((value) => !value)}>
              {showAllSessions ? "Show fewer" : `Show all ${sessions.length}`}
            </button>
          )}
        </div>

        {sessions.length === 0 ? (
          <EmptyState
            compact
            icon={Clock}
            title="No sessions recorded yet"
            description="Finish a stopwatch or Pomodoro session and it will appear here with its date, subject, mode, and duration."
            action={
              <Link to="/timer" className="btn-primary">
                <Play size={15} fill="currentColor" />
                Open study timer
              </Link>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-sm">
              <thead>
                <tr className="border-b border-line/70 text-[11px] font-semibold uppercase tracking-wider text-muted">
                  <th className="pb-3 pr-4 font-semibold">Date</th>
                  <th className="pb-3 pr-4 font-semibold">Subject</th>
                  <th className="pb-3 pr-4 font-semibold">Mode</th>
                  <th className="pb-3 pr-4 text-right font-semibold">Duration</th>
                  <th className="pb-3 text-right font-semibold">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/55">
                {visibleSessions.map((session) => (
                  <tr key={session.id} className="transition-colors hover:bg-raised/35">
                    <td className="py-3 pr-4 text-muted">{formatDateTime(session.endedAt)}</td>
                    <td className="py-3 pr-4">
                      <span className="inline-flex items-center gap-2 font-medium text-ink">
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: subjectColor(session.subjectId, subjects) }} />
                        {subjectName(session.subjectId, subjects)}
                      </span>
                    </td>
                    <td className="py-3 pr-4">
                      <span className="chip border-line bg-raised/60 px-2 py-0.5 text-[11px] text-muted">
                        <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: sessionAccent(session.mode) }} />
                        {SESSION_MODE_LABEL[session.mode]}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-right font-semibold text-ink">{formatDuration(session.durationSeconds)}</td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        className="icon-btn ml-auto h-8 w-8 hover:bg-bad/10 hover:text-bad"
                        onClick={() => setDeleteTarget(session)}
                        aria-label={`Delete ${formatDuration(session.durationSeconds)} session from ${formatDateTime(session.endedAt)}`}
                        title="Delete session"
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) await deleteSession(deleteTarget.id);
        }}
        title="Delete this study session?"
        message={
          deleteTarget
            ? `The ${formatDuration(deleteTarget.durationSeconds)} session for ${subjectName(deleteTarget.subjectId, subjects)} on ${formatDateTime(deleteTarget.endedAt)} will be removed. Your totals and charts will update.`
            : "This session will be removed permanently."
        }
        confirmLabel="Delete session"
      />
    </div>
  );
}
