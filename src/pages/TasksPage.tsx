import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  CalendarClock,
  Check,
  CheckCheck,
  CheckSquare,
  Clock,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import TaskModal from "../components/TaskModal";
import { ConfirmDialog, EmptyState, PageHeader, ProgressRing } from "../components/UI";
import { usePageMotion } from "../lib/motion";
import type { Task } from "../lib/types";
import {
  PRIORITY_LABEL,
  TASK_TYPE_LABEL,
  cn,
  formatDateKey,
  relativeDay,
  shiftKey,
  subjectColor,
  subjectName,
  todayKey,
} from "../lib/utils";

type Filter = "all" | "open" | "overdue" | "completed";

const PRIORITY_DOT: Record<Task["priority"], string> = {
  low: "bg-sky",
  medium: "bg-warn",
  high: "bg-bad",
};

const PRIORITY_TEXT: Record<Task["priority"], string> = {
  low: "text-sky",
  medium: "text-warn",
  high: "text-bad",
};

export default function TasksPage() {
  const { tasks, subjects, updateTask, deleteTask } = useApp();
  const scope = usePageMotion<HTMLDivElement>();
  const [filter, setFilter] = useState<Filter>("all");
  const [subjectFilter, setSubjectFilter] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Task | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const today = todayKey();
  const tomorrow = shiftKey(today, 1);

  const counts = useMemo(() => {
    const completed = tasks.filter((task) => task.completed).length;
    const overdue = tasks.filter((task) => !task.completed && task.dueDate && task.dueDate < today).length;
    const open = tasks.length - completed;
    return { all: tasks.length, open, overdue, completed };
  }, [tasks, today]);

  const completionPct = tasks.length ? Math.round((counts.completed / tasks.length) * 100) : 0;

  const filtered = useMemo(() => {
    return tasks.filter((task) => {
      if (subjectFilter !== "all" && (task.subjectId ?? "general") !== subjectFilter) return false;
      if (filter === "open") return !task.completed;
      if (filter === "overdue") return !task.completed && Boolean(task.dueDate) && task.dueDate! < today;
      if (filter === "completed") return task.completed;
      return true;
    });
  }, [tasks, filter, subjectFilter, today]);

  const upcoming = useMemo(
    () =>
      tasks
        .filter((task) => !task.completed && task.dueDate && task.dueDate >= today)
        .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!) || a.createdAt.localeCompare(b.createdAt))
        .slice(0, 4),
    [tasks, today],
  );

  const overdueList = useMemo(
    () =>
      tasks
        .filter((task) => !task.completed && task.dueDate && task.dueDate < today)
        .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!)),
    [tasks, today],
  );

  const openCreate = () => {
    setEditing(null);
    setModalOpen(true);
  };
  const openEdit = (task: Task) => {
    setEditing(task);
    setModalOpen(true);
  };

  const toggleTask = async (task: Task) => {
    setBusyId(task.id);
    try {
      await updateTask(task.id, { completed: !task.completed });
    } catch {
      // The context already shows the error message.
    } finally {
      setBusyId(null);
    }
  };

  const tabs: { id: Filter; label: string }[] = [
    { id: "all", label: "All" },
    { id: "open", label: "Open" },
    { id: "overdue", label: "Overdue" },
    { id: "completed", label: "Completed" },
  ];

  return (
    <div ref={scope} className="space-y-5">
      <PageHeader
        title="Tasks & assignments"
        eyebrow="Stay on top"
        subtitle="Keep assignments, homework, and revision in one list. Check items off as you finish them."
        actions={
          <button type="button" className="btn-primary" onClick={openCreate}>
            <Plus size={16} />
            Add task
          </button>
        }
      />

      {overdueList.length > 0 && (
        <div role="status" className="flex flex-col gap-2.5 rounded-2xl border border-bad/25 bg-bad/10 px-4 py-3.5 text-sm text-bad sm:flex-row sm:items-center sm:justify-between" data-motion="item">
          <div className="flex items-start gap-2.5">
            <AlertCircle size={18} className="mt-0.5 shrink-0" />
            <p>
              <span className="font-semibold">{overdueList.length} overdue task{overdueList.length === 1 ? "" : "s"}.</span>{" "}
              Oldest: &ldquo;{overdueList[0].title}&rdquo; (due {formatDateKey(overdueList[0].dueDate!, "MMM d")}).
            </p>
          </div>
          <button type="button" className="btn-secondary shrink-0 border-bad/25 py-2 text-bad hover:border-bad/50" onClick={() => setFilter("overdue")}>
            Show overdue
          </button>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-3">
        {/* Task list */}
        <section className="min-w-0 space-y-4 xl:col-span-2" data-motion="item">
          <div className="card p-4 sm:p-5">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap gap-1 rounded-xl border border-line bg-raised/60 p-1" role="tablist" aria-label="Filter tasks">
                {tabs.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={filter === tab.id}
                    onClick={() => setFilter(tab.id)}
                    className={cn(
                      "rounded-lg px-3 py-2 text-xs font-semibold transition duration-200 sm:text-sm",
                      filter === tab.id ? "bg-panel text-ink shadow-sm" : "text-muted hover:text-ink",
                    )}
                  >
                    {tab.label}
                    <span className={cn("ml-1.5 text-[11px] font-medium", filter === tab.id ? "text-accentSoft" : "text-muted/70")}>{counts[tab.id]}</span>
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <label htmlFor="task-subject-filter" className="sr-only">
                  Filter by subject
                </label>
                <select
                  id="task-subject-filter"
                  className="input w-full min-w-[10rem] py-2 text-xs sm:text-sm"
                  value={subjectFilter}
                  onChange={(event) => setSubjectFilter(event.target.value)}
                >
                  <option value="all">All subjects</option>
                  {subjects.map((subject) => (
                    <option key={subject.id} value={subject.id}>
                      {subject.name}
                    </option>
                  ))}
                  <option value="general">General</option>
                </select>
              </div>
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="card p-5">
              <EmptyState
                icon={tasks.length === 0 ? CheckSquare : filter === "completed" ? CheckCheck : Clock}
                title={
                  tasks.length === 0
                    ? "No tasks yet"
                    : filter === "completed"
                      ? "Nothing completed yet"
                      : filter === "overdue"
                        ? "No overdue tasks"
                        : "No tasks match this view"
                }
                description={
                  tasks.length === 0
                    ? "Add an assignment, homework, or revision task. Give it a due date so it shows up in your upcoming deadlines."
                    : filter === "completed"
                      ? "Check off a task and it will appear here with its completion record."
                      : filter === "overdue"
                        ? "You are up to date on overdue work. Keep going."
                        : "Try a different filter or add a new task for this subject."
                }
                action={
                  tasks.length === 0 || (filter !== "overdue" && filtered.length === 0) ? (
                    <button type="button" className="btn-primary" onClick={openCreate}>
                      <Plus size={15} />
                      Add task
                    </button>
                  ) : undefined
                }
              />
            </div>
          ) : (
            <ul className="space-y-2.5">
              {filtered.map((task) => {
                const overdue = !task.completed && task.dueDate && task.dueDate < today;
                const dueSoon = !task.completed && task.dueDate === today;
                const dueLabel = task.dueDate ? relativeDay(task.dueDate) : "";
                const color = subjectColor(task.subjectId, subjects);
                const busy = busyId === task.id;
                return (
                  <li
                    key={task.id}
                    className={cn(
                      "group card flex items-start gap-3.5 p-4 transition duration-200 sm:gap-4 sm:p-4.5",
                      overdue && "border-bad/25",
                      task.completed && "bg-panel/70",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => void toggleTask(task)}
                      disabled={busy}
                      aria-pressed={task.completed}
                      aria-label={task.completed ? `Mark "${task.title}" as open` : `Mark "${task.title}" as complete`}
                      className={cn(
                        "mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-lg border-2 transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70 focus-visible:ring-offset-2 focus-visible:ring-offset-panel active:scale-90 disabled:opacity-50",
                        task.completed ? "border-good bg-good text-[#08130f]" : "border-line text-transparent hover:border-accent hover:bg-accent/10",
                      )}
                    >
                      <Check size={15} strokeWidth={3.2} />
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                        <h3 className={cn("text-sm font-semibold leading-snug text-ink sm:text-[15px]", task.completed && "text-muted line-through decoration-line")}>
                          {task.title}
                        </h3>
                        <div className="flex shrink-0 items-center gap-0.5 opacity-100 transition sm:opacity-70 sm:group-hover:opacity-100">
                          <button type="button" className="icon-btn h-8 w-8" onClick={() => openEdit(task)} aria-label={`Edit "${task.title}"`} title="Edit task">
                            <Pencil size={15} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn h-8 w-8 hover:bg-bad/10 hover:text-bad"
                            onClick={() => setDeleteTarget(task)}
                            aria-label={`Delete "${task.title}"`}
                            title="Delete task"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted">
                        <span className="chip border-line bg-raised/70 px-2 py-0.5 text-[11px] text-muted">{TASK_TYPE_LABEL[task.type]}</span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
                          {subjectName(task.subjectId, subjects)}
                        </span>
                        <span className={cn("inline-flex items-center gap-1.5 font-medium", PRIORITY_TEXT[task.priority])}>
                          <span className={cn("h-1.5 w-1.5 rounded-full", PRIORITY_DOT[task.priority])} />
                          {PRIORITY_LABEL[task.priority]} priority
                        </span>
                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5",
                            overdue && "font-semibold text-bad",
                            dueSoon && "font-semibold text-warn",
                          )}
                        >
                          <CalendarClock size={13} />
                          {task.dueDate
                            ? overdue
                              ? `Overdue · ${formatDateKey(task.dueDate, "MMM d")}`
                              : dueSoon
                                ? "Due today"
                                : `Due ${dueLabel.toLowerCase()}`
                            : "No due date"}
                        </span>
                        {task.completed && (
                          <span className="inline-flex items-center gap-1 font-medium text-good">
                            <CheckCheck size={13} />
                            Completed
                          </span>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Aside */}
        <aside className="space-y-5">
          <article className="card p-5" data-motion="item">
            <div className="flex items-center gap-4">
              <ProgressRing
                value={completionPct}
                size={108}
                stroke={9}
                color="#2fd68a"
                label={`${completionPct}%`}
                sublabel="complete"
              />
              <div className="min-w-0">
                <h2 className="section-title">Completion</h2>
                <p className="mt-1 text-sm text-muted">
                  <span className="font-semibold text-ink">{counts.completed}</span> of {counts.all} task{counts.all === 1 ? "" : "s"} done
                </p>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  {counts.open === 0 && counts.all > 0 ? "Everything is checked off." : `${counts.open} still open.`}
                </p>
              </div>
            </div>
            {subjects.length === 0 && (
              <p className="mt-4 rounded-xl bg-raised/60 px-3.5 py-2.5 text-xs leading-relaxed text-muted">
                Want to group tasks by course?{" "}
                <Link to="/subjects" className="font-semibold text-accentSoft underline-offset-2 hover:underline">
                  Add a subject
                </Link>
                .
              </p>
            )}
          </article>

          <article className="card p-5" data-motion="item">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h2 className="section-title">Upcoming deadlines</h2>
                <p className="mt-1 text-xs text-muted">Next four open tasks with a due date.</p>
              </div>
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent/10 text-accent">
                <CalendarClock size={17} />
              </span>
            </div>
            {upcoming.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line bg-raised/35 px-3.5 py-4 text-sm leading-relaxed text-muted">
                No upcoming deadlines. Add a due date to a task to see it here.
              </p>
            ) : (
              <ul className="space-y-3">
                {upcoming.map((task) => (
                  <li key={task.id} className="flex items-start gap-3">
                    <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-line bg-raised/70 text-center">
                      <span>
                        <span className="block text-[8px] font-semibold uppercase leading-none text-muted">{formatDateKey(task.dueDate!, "MMM")}</span>
                        <span className="mt-0.5 block text-xs font-bold leading-none text-ink">{formatDateKey(task.dueDate!, "d")}</span>
                      </span>
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-ink">{task.title}</p>
                      <p className="mt-0.5 text-xs text-muted">
                        {task.dueDate === today ? "Due today" : task.dueDate === tomorrow ? "Due tomorrow" : relativeDay(task.dueDate!)} · {subjectName(task.subjectId, subjects)}
                      </p>
                    </div>
                    <span className={cn("mt-1 h-2 w-2 shrink-0 rounded-full", PRIORITY_DOT[task.priority])} title={`${PRIORITY_LABEL[task.priority]} priority`} />
                  </li>
                ))}
              </ul>
            )}
          </article>
        </aside>
      </div>

      <TaskModal open={modalOpen} onClose={() => setModalOpen(false)} task={editing} />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) await deleteTask(deleteTarget.id);
        }}
        title="Delete this task?"
        message={deleteTarget ? `"${deleteTarget.title}" will be removed permanently.` : "This task will be removed permanently."}
        confirmLabel="Delete task"
      />
    </div>
  );
}
