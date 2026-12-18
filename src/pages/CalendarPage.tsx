import { useMemo, useState, type KeyboardEvent } from "react";
import { useNavigate } from "react-router-dom";
import {
  addDays,
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  Pencil,
  Plus,
  Timer,
  Trash2,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import EventModal from "../components/EventModal";
import { ConfirmDialog, EmptyState, PageHeader, Spinner } from "../components/UI";
import { usePageMotion } from "../lib/motion";
import type { CalendarEvent } from "../lib/types";
import {
  EVENT_COLORS,
  EVENT_TYPE_LABEL,
  PRIORITY_LABEL,
  cn,
  eventEndTime,
  formatDateKey,
  formatDuration,
  keyToDate,
  relativeDay,
  sessionDayKey,
  sessionAccent,
  sortEvents,
  subjectColor,
  subjectName,
  todayKey,
} from "../lib/utils";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const PRIORITY_DOT: Record<string, string> = { low: "bg-sky", medium: "bg-warn", high: "bg-bad" };

function timeLabel(time: string | null) {
  if (!time) return "";
  const [h, m] = time.split(":").map(Number);
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}

export default function CalendarPage() {
  const { events, tasks, sessions, subjects, updateEvent, deleteEvent } = useApp();
  const navigate = useNavigate();
  const scope = usePageMotion<HTMLDivElement>();
  const now = useMemo(() => new Date(), []);
  const today = todayKey(now);
  const [viewDate, setViewDate] = useState(() => startOfMonth(now));
  const [selectedKey, setSelectedKey] = useState(today);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CalendarEvent | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CalendarEvent | null>(null);
  const [busyEventId, setBusyEventId] = useState<string | null>(null);

  const gridDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(viewDate), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(viewDate), { weekStartsOn: 1 });
    return eachDayOfInterval({ start, end });
  }, [viewDate]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const event of events) {
      const list = map.get(event.date) ?? [];
      list.push(event);
      map.set(event.date, list);
    }
    for (const [key, list] of map) map.set(key, sortEvents(list));
    return map;
  }, [events]);

  const tasksByDate = useMemo(() => {
    const map = new Map<string, typeof tasks>();
    for (const task of tasks) {
      if (task.completed || !task.dueDate) continue;
      const list = map.get(task.dueDate) ?? [];
      list.push(task);
      map.set(task.dueDate, list);
    }
    return map;
  }, [tasks]);

  const sessionsByDate = useMemo(() => {
    const map = new Map<string, typeof sessions>();
    for (const session of sessions) {
      const key = sessionDayKey(session);
      const list = map.get(key) ?? [];
      list.push(session);
      map.set(key, list);
    }
    return map;
  }, [sessions]);

  const selectedEvents = eventsByDate.get(selectedKey) ?? [];
  const selectedTasks = tasksByDate.get(selectedKey) ?? [];
  const selectedSessions = sessionsByDate.get(selectedKey) ?? [];
  const overdueCount = tasks.filter((task) => !task.completed && task.dueDate && task.dueDate < today).length;

  const upcoming = useMemo(() => {
    type Item =
      | { kind: "event"; id: string; date: string; time: string | null; title: string; meta: string; color: string; event: CalendarEvent }
      | { kind: "task"; id: string; date: string; time: null; title: string; meta: string; color: string; priority: string };
    const eventItems: Item[] = events
      .filter((event) => event.date >= today && !(event.type === "study" && event.completed))
      .map((event) => ({
        kind: "event" as const,
        id: event.id,
        date: event.date,
        time: event.startTime,
        title: event.title,
        meta: `${EVENT_TYPE_LABEL[event.type]}${event.startTime ? ` · ${timeLabel(event.startTime)}` : ""} · ${subjectName(event.subjectId, subjects)}`,
        color: EVENT_COLORS[event.type],
        event,
      }));
    const taskItems: Item[] = tasks
      .filter((task) => !task.completed && task.dueDate && task.dueDate >= today)
      .map((task) => ({
        kind: "task" as const,
        id: task.id,
        date: task.dueDate!,
        time: null,
        title: task.title,
        meta: `Task due · ${subjectName(task.subjectId, subjects)}`,
        color: "#f5b84b",
        priority: task.priority,
      }));
    return [...eventItems, ...taskItems]
      .sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "99:99").localeCompare(b.time ?? "99:99"))
      .slice(0, 7);
  }, [events, tasks, subjects, today]);

  const openCreate = (dateKey?: string) => {
    if (dateKey) setSelectedKey(dateKey);
    setEditing(null);
    setModalOpen(true);
  };
  const openEdit = (event: CalendarEvent) => {
    setEditing(event);
    setModalOpen(true);
  };

  const selectDay = (key: string) => setSelectedKey(key);

  const changeMonth = (delta: number) => {
    const next = addMonths(viewDate, delta);
    setViewDate(next);
    const current = new Date();
    if (isSameMonth(next, current)) setSelectedKey(todayKey(current));
    else setSelectedKey(format(startOfMonth(next), "yyyy-MM-dd"));
  };

  const goToday = () => {
    setViewDate(startOfMonth(now));
    setSelectedKey(today);
  };

  const toggleStudyComplete = async (event: CalendarEvent) => {
    setBusyEventId(event.id);
    try {
      await updateEvent(event.id, { completed: !event.completed });
    } catch {
      // The context already shows the error message.
    } finally {
      setBusyEventId(null);
    }
  };

  const onCellKeyDown = (event: KeyboardEvent<HTMLDivElement>, key: string) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      selectDay(key);
    }
  };

  const selectedDateLabel = selectedKey === today ? `Today · ${formatDateKey(selectedKey, "MMMM d")}` : formatDateKey(selectedKey, "EEEE, MMMM d");
  const selectedStudySeconds = selectedSessions.reduce((sum, session) => sum + session.durationSeconds, 0);
  const hasSelectedItems = selectedEvents.length > 0 || selectedTasks.length > 0 || selectedSessions.length > 0;

  return (
    <div ref={scope} className="space-y-5">
      <PageHeader
        title="Calendar"
        eyebrow="Plan ahead"
        subtitle="Schedule study blocks, add exams and deadlines, and see your completed sessions beside your plan."
        actions={
          <button type="button" className="btn-primary" onClick={() => openCreate(selectedKey)}>
            <Plus size={16} />
            Add event
          </button>
        }
      />

      <div className="grid gap-5 xl:grid-cols-3">
        {/* Month grid */}
        <section className="card min-w-0 overflow-hidden xl:col-span-2" data-motion="item">
          <div className="flex flex-col gap-3 border-b border-line/70 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div className="flex items-center gap-3">
              <h2 className="text-lg font-semibold tracking-tight text-ink">{format(viewDate, "MMMM yyyy")}</h2>
              <button type="button" className="btn-ghost px-2.5 py-1.5 text-xs" onClick={goToday}>
                Today
              </button>
            </div>
            <div className="flex items-center gap-1">
              <button type="button" className="icon-btn border border-line" onClick={() => changeMonth(-1)} aria-label="Previous month">
                <ChevronLeft size={18} />
              </button>
              <button type="button" className="icon-btn border border-line" onClick={() => changeMonth(1)} aria-label="Next month">
                <ChevronRight size={18} />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 border-b border-line/70 bg-raised/30">
            {WEEKDAYS.map((day) => (
              <div key={day} className="px-1 py-2.5 text-center text-[10px] font-semibold uppercase tracking-wider text-muted sm:text-xs">
                <span className="hidden sm:inline">{day}</span>
                <span className="sm:hidden">{day[0]}</span>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7" role="grid" aria-label={`Calendar for ${format(viewDate, "MMMM yyyy")}`}>
            {gridDays.map((date, index) => {
              const key = format(date, "yyyy-MM-dd");
              const dayEvents = eventsByDate.get(key) ?? [];
              const dayTasks = tasksByDate.get(key) ?? [];
              const daySessions = sessionsByDate.get(key) ?? [];
              const studiedSeconds = daySessions.reduce((sum, session) => sum + session.durationSeconds, 0);
              const inMonth = isSameMonth(date, viewDate);
              const isToday = key === today;
              const isSelected = key === selectedKey;
              const visibleItems = [
                ...dayEvents.map((event) => ({ kind: "event" as const, event, color: EVENT_COLORS[event.type] })),
                ...dayTasks.map((task) => ({ kind: "task" as const, task, color: "#f5b84b" })),
              ];
              const extra = visibleItems.length - 2;

              return (
                <div
                  key={key}
                  role="gridcell"
                  tabIndex={0}
                  aria-selected={isSelected}
                  aria-label={`${formatDateKey(key, "EEEE, MMMM d")}${isToday ? ", today" : ""}. ${dayEvents.length} event${dayEvents.length === 1 ? "" : "s"}, ${dayTasks.length} task deadline${dayTasks.length === 1 ? "" : "s"}${studiedSeconds > 0 ? `, ${formatDuration(studiedSeconds)} studied` : ""}.`}
                  onClick={() => selectDay(key)}
                  onKeyDown={(event) => onCellKeyDown(event, key)}
                  className={cn(
                    "group relative flex min-h-[86px] cursor-pointer flex-col border-b border-r border-line/55 p-1.5 text-left outline-none transition-colors duration-150 focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent sm:min-h-[118px] sm:p-2",
                    index % 7 === 6 && "border-r-0",
                    !inMonth && "bg-raised/25",
                    isSelected ? "bg-accent/[0.08] ring-1 ring-inset ring-accent/55" : "hover:bg-raised/45",
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={cn(
                        "grid h-6 w-6 place-items-center rounded-full text-xs font-semibold transition-colors",
                        isToday ? "bg-accent text-[#1a1300] shadow-[0_4px_12px_-4px_rgba(255,194,51,0.9)]" : inMonth ? "text-ink" : "text-muted/60",
                      )}
                    >
                      {format(date, "d")}
                    </span>
                    {studiedSeconds > 0 && (
                      <span className="hidden h-1.5 w-1.5 rounded-full bg-sky sm:block" title={`${formatDuration(studiedSeconds)} studied`} />
                    )}
                  </div>

                  {/* Mobile: compact dots */}
                  <div className="mt-1.5 flex flex-wrap gap-1 sm:hidden" aria-hidden="true">
                    {visibleItems.slice(0, 4).map((item) => (
                      <span key={item.kind === "event" ? `dot-e-${item.event.id}` : `dot-t-${item.task.id}`} className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: item.color }} />
                    ))}
                    {visibleItems.length > 4 && <span className="text-[9px] font-semibold leading-none text-muted">+{visibleItems.length - 4}</span>}
                  </div>

                  {/* Tablet and desktop: event chips */}
                  <div className="mt-1.5 hidden min-w-0 flex-1 flex-col gap-1 sm:flex">
                    {visibleItems.slice(0, 2).map((item) =>
                      item.kind === "event" ? (
                        <button
                          key={`e-${item.event.id}`}
                          type="button"
                          onClick={(clickEvent) => {
                            clickEvent.stopPropagation();
                            openEdit(item.event);
                          }}
                          className="flex w-full items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-[10.5px] font-medium leading-tight text-ink transition hover:brightness-110"
                          style={{ backgroundColor: `${item.color}24` }}
                          title={`${item.event.title} · ${EVENT_TYPE_LABEL[item.event.type]}`}
                        >
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                          <span className={cn("truncate", item.event.completed && "line-through opacity-60")}>{item.event.title}</span>
                          {item.event.completed && <CheckCircle2 size={10} className="ml-auto shrink-0 text-good" />}
                        </button>
                      ) : (
                        <button
                          key={`t-${item.task.id}`}
                          type="button"
                          onClick={(clickEvent) => {
                            clickEvent.stopPropagation();
                            navigate("/tasks");
                          }}
                          className="flex w-full items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-[10.5px] font-medium leading-tight text-ink transition hover:brightness-110"
                          style={{ backgroundColor: `${item.color}1f` }}
                          title={`${item.task.title} · ${PRIORITY_LABEL[item.task.priority]} priority task`}
                        >
                          <span className="h-1.5 w-1.5 shrink-0 rotate-45 rounded-[1px]" style={{ backgroundColor: item.color }} />
                          <span className="truncate">{item.task.title}</span>
                        </button>
                      ),
                    )}
                    {extra > 0 && <span className="px-1.5 text-[10px] font-medium text-muted">+{extra} more</span>}
                  </div>

                  {studiedSeconds > 0 && (
                    <div className="mt-auto hidden items-center gap-1 pt-1.5 text-[10px] font-medium text-sky sm:flex">
                      <Clock size={10} />
                      {formatDuration(studiedSeconds)} studied
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 text-[11px] text-muted sm:px-5">
            {(["study", "exam", "deadline"] as const).map((type) => (
              <span key={type} className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: EVENT_COLORS[type] }} />
                {EVENT_TYPE_LABEL[type]}
              </span>
            ))}
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rotate-45 rounded-[1px] bg-warn" />
              Task deadline
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-sky" />
              Study time logged
            </span>
          </div>
        </section>

        {/* Day detail + upcoming */}
        <aside className="space-y-5">
          <article className="card p-5" data-motion="item">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <p className="eyebrow mb-1">Selected day</p>
                <h2 className="text-lg font-semibold tracking-tight text-ink">{selectedDateLabel}</h2>
                {selectedStudySeconds > 0 && (
                  <p className="mt-1 text-xs font-medium text-sky">{formatDuration(selectedStudySeconds)} studied this day</p>
                )}
              </div>
              <button type="button" className="btn-secondary shrink-0 px-3 py-2 text-xs" onClick={() => openCreate(selectedKey)}>
                <Plus size={14} />
                Add
              </button>
            </div>

            {!hasSelectedItems ? (
              <EmptyState
                compact
                icon={CalendarDays}
                title="Nothing planned"
                description="Add a study session, exam, or deadline for this day."
                action={
                  <button type="button" className="btn-secondary" onClick={() => openCreate(selectedKey)}>
                    <Plus size={14} />
                    Add to this day
                  </button>
                }
              />
            ) : (
              <div className="space-y-5">
                {selectedEvents.length > 0 && (
                  <div>
                    <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">Events &amp; study sessions</h3>
                    <ul className="space-y-2.5">
                      {selectedEvents.map((event) => {
                        const color = EVENT_COLORS[event.type];
                        const end = eventEndTime(event);
                        const busy = busyEventId === event.id;
                        return (
                          <li key={event.id} className={cn("rounded-xl border border-line/70 bg-raised/35 p-3", event.completed && "border-good/20 bg-good/[0.05]")}>
                            <div className="flex items-start gap-2.5">
                              <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                              <div className="min-w-0 flex-1">
                                <p className={cn("text-sm font-semibold leading-snug text-ink", event.completed && "text-muted line-through decoration-line")}>{event.title}</p>
                                <p className="mt-1 text-xs text-muted">
                                  {EVENT_TYPE_LABEL[event.type]}
                                  {event.startTime ? ` · ${timeLabel(event.startTime)}${end ? ` – ${timeLabel(end)}` : ""}` : ""}
                                  {event.subjectId ? ` · ${subjectName(event.subjectId, subjects)}` : ""}
                                </p>
                                {event.notes && <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-muted">{event.notes}</p>}
                              </div>
                              <div className="flex shrink-0 items-center gap-0.5">
                                <button type="button" className="icon-btn h-8 w-8" onClick={() => openEdit(event)} aria-label={`Edit ${event.title}`} title="Edit event">
                                  <Pencil size={14} />
                                </button>
                                <button
                                  type="button"
                                  className="icon-btn h-8 w-8 hover:bg-bad/10 hover:text-bad"
                                  onClick={() => setDeleteTarget(event)}
                                  aria-label={`Delete ${event.title}`}
                                  title="Delete event"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </div>
                            {event.type === "study" && (
                              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line/60 pt-2.5">
                                <span className="text-[11px] text-muted">
                                  {event.durationMinutes ? `${event.durationMinutes} min planned` : "Planned study"}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => void toggleStudyComplete(event)}
                                  disabled={busy}
                                  className={cn(
                                    "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition duration-200 active:scale-[0.97] disabled:opacity-60",
                                    event.completed
                                      ? "border-good/25 bg-good/10 text-good hover:bg-good/15"
                                      : "border-accent/25 bg-accent/10 text-accentSoft hover:bg-accent/15",
                                  )}
                                  aria-pressed={event.completed}
                                >
                                  {busy ? <Spinner size={12} /> : event.completed ? <CheckCircle2 size={13} /> : <Circle size={13} />}
                                  {event.completed ? "Completed · Undo" : "Mark complete"}
                                </button>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                {selectedTasks.length > 0 && (
                  <div>
                    <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">Task deadlines</h3>
                    <ul className="space-y-2">
                      {selectedTasks.map((task) => (
                        <li key={task.id} className="flex items-start gap-2.5 rounded-xl border border-line/70 bg-raised/35 p-3">
                          <span className={cn("mt-1.5 h-2 w-2 shrink-0 rotate-45 rounded-[1px]", PRIORITY_DOT[task.priority])} />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium leading-snug text-ink">{task.title}</p>
                            <p className="mt-0.5 text-xs text-muted">
                              {PRIORITY_LABEL[task.priority]} priority · {subjectName(task.subjectId, subjects)}
                            </p>
                          </div>
                          <button type="button" className="btn-ghost shrink-0 px-2 py-1 text-xs" onClick={() => navigate("/tasks")}>
                            Open
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {selectedSessions.length > 0 && (
                  <div>
                    <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">Completed study sessions</h3>
                    <ul className="space-y-2">
                      {selectedSessions.map((session) => (
                        <li key={session.id} className="flex items-center gap-2.5 rounded-xl border border-line/70 bg-raised/35 p-3">
                          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: subjectColor(session.subjectId, subjects) }} />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-ink">{subjectName(session.subjectId, subjects)}</p>
                            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: sessionAccent(session.mode) }} />
                              {session.mode === "scheduled" ? "Planned session" : session.mode === "pomodoro" ? "Pomodoro" : "Stopwatch"} · {timeLabel(format(new Date(session.endedAt), "HH:mm"))}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-lg bg-raised px-2.5 py-1 text-xs font-semibold text-ink">{formatDuration(session.durationSeconds)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </article>

          <article className="card p-5" data-motion="item">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 className="section-title">Upcoming</h2>
                <p className="mt-1 text-xs text-muted">Events and deadlines from today onward.</p>
              </div>
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
                <Timer size={17} />
              </span>
            </div>
            {upcoming.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line bg-raised/35 px-3.5 py-4 text-sm leading-relaxed text-muted">
                Nothing upcoming yet. Add an exam, deadline, or study session to start planning.
              </p>
            ) : (
              <ul className="space-y-1">
                {upcoming.map((item) => (
                  <li key={`${item.kind}-${item.id}`}>
                    <button
                      type="button"
                      className="flex w-full items-center gap-3 rounded-xl px-1.5 py-2.5 text-left transition hover:bg-raised/50"
                      onClick={() => {
                        if (item.kind === "event") openEdit(item.event);
                        else navigate("/tasks");
                      }}
                    >
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-line bg-raised/60 text-center">
                        <span>
                          <span className="block text-[8px] font-semibold uppercase leading-none text-muted">{formatDateKey(item.date, "MMM")}</span>
                          <span className="mt-0.5 block text-xs font-bold leading-none text-ink">{formatDateKey(item.date, "d")}</span>
                        </span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-ink">{item.title}</span>
                        <span className="mt-0.5 block truncate text-xs text-muted">
                          {relativeDay(item.date)} · {item.meta}
                        </span>
                      </span>
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {overdueCount > 0 && (
              <button type="button" className="mt-3 w-full rounded-xl border border-bad/20 bg-bad/10 px-3.5 py-2.5 text-left text-xs font-medium text-bad transition hover:bg-bad/15" onClick={() => navigate("/tasks")}>
                {overdueCount} overdue task{overdueCount === 1 ? "" : "s"} need attention →
              </button>
            )}
          </article>
        </aside>
      </div>

      <EventModal open={modalOpen} onClose={() => setModalOpen(false)} event={editing} defaultDate={selectedKey} />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) await deleteEvent(deleteTarget.id);
        }}
        title="Delete this event?"
        message={
          deleteTarget?.type === "study" && deleteTarget.completed
            ? "The event will be removed from your calendar. The study time already recorded from it stays in your history."
            : deleteTarget
              ? `"${deleteTarget.title}" will be removed from your calendar.`
              : "This event will be removed."
        }
        confirmLabel="Delete event"
      />
    </div>
  );
}
