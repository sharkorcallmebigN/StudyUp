import { useMemo, useState } from "react";
import { BookOpen, CheckCircle2, Clock, Layers, Pencil, Plus, Trash2 } from "lucide-react";
import { useApp } from "../context/AppContext";
import SubjectModal from "../components/SubjectModal";
import { ConfirmDialog, EmptyState, PageHeader, ProgressBar } from "../components/UI";
import { usePageMotion } from "../lib/motion";
import type { Subject } from "../lib/types";
import { formatDateKey, formatDuration, percent, sessionDayKey, todayKey, weekRange } from "../lib/utils";

export default function SubjectsPage() {
  const { subjects, sessions, tasks, deleteSubject } = useApp();
  const scope = usePageMotion<HTMLDivElement>();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Subject | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Subject | null>(null);

  const week = useMemo(() => weekRange(), []);
  const stats = useMemo(() => {
    const bySubject = new Map<
      string,
      { total: number; week: number; count: number; bestDay: string | null; bestDaySeconds: number }
    >();
    for (const subject of subjects) {
      bySubject.set(subject.id, { total: 0, week: 0, count: 0, bestDay: null, bestDaySeconds: 0 });
    }
    const perDay = new Map<string, Map<string, number>>();
    for (const session of sessions) {
      if (!session.subjectId) continue;
      const entry = bySubject.get(session.subjectId);
      if (!entry) continue;
      entry.total += session.durationSeconds;
      entry.count += 1;
      const ended = new Date(session.endedAt);
      if (ended >= week.start && ended <= new Date(week.end.getTime() + 86400000 - 1)) {
        entry.week += session.durationSeconds;
      }
      const day = sessionDayKey(session);
      if (!perDay.has(session.subjectId)) perDay.set(session.subjectId, new Map());
      const days = perDay.get(session.subjectId)!;
      days.set(day, (days.get(day) ?? 0) + session.durationSeconds);
    }
    for (const [subjectId, days] of perDay) {
      const entry = bySubject.get(subjectId);
      if (!entry) continue;
      for (const [day, seconds] of days) {
        if (seconds > entry.bestDaySeconds) {
          entry.bestDaySeconds = seconds;
          entry.bestDay = day;
        }
      }
    }
    return bySubject;
  }, [subjects, sessions, week]);

  const totalStudySeconds = sessions.reduce((sum, s) => sum + s.durationSeconds, 0);
  const today = todayKey();

  const openCreate = () => {
    setEditing(null);
    setModalOpen(true);
  };
  const openEdit = (subject: Subject) => {
    setEditing(subject);
    setModalOpen(true);
  };

  return (
    <div ref={scope} className="space-y-5">
      <PageHeader
        title="Subjects"
        eyebrow="Your courses"
        subtitle="Organize your courses, set a weekly focus goal for each one, and see where your study time goes."
        actions={
          <button type="button" className="btn-primary" onClick={openCreate}>
            <Plus size={16} />
            Add subject
          </button>
        }
      />

      {subjects.length === 0 ? (
        <div className="card p-6" data-motion="item">
          <EmptyState
            icon={Layers}
            title="No subjects yet"
            description="Add your first course to start tracking study time, tasks, and goals by subject."
            action={
              <button type="button" className="btn-primary" onClick={openCreate}>
                <Plus size={16} />
                Add your first subject
              </button>
            }
          />
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted" data-motion="item">
            <span>
              <strong className="font-semibold text-ink">{subjects.length}</strong> subject{subjects.length === 1 ? "" : "s"}
            </span>
            <span className="hidden h-1 w-1 rounded-full bg-line sm:inline-block" />
            <span>
              <strong className="font-semibold text-ink">{formatDuration(totalStudySeconds)}</strong> studied in total
            </span>
            <span className="hidden h-1 w-1 rounded-full bg-line sm:inline-block" />
            <span>Goals run from Monday to Sunday.</span>
          </div>

          <div className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
            {subjects.map((subject) => {
              const entry = stats.get(subject.id) ?? { total: 0, week: 0, count: 0, bestDay: null, bestDaySeconds: 0 };
              const goalSeconds = subject.weeklyGoalMinutes * 60;
              const progress = percent(entry.week, goalSeconds);
              const avg = entry.count > 0 ? entry.total / entry.count : 0;
              const openTasks = tasks.filter((task) => task.subjectId === subject.id && !task.completed).length;
              const overdueTasks = tasks.filter((task) => task.subjectId === subject.id && !task.completed && task.dueDate && task.dueDate < today).length;
              const share = totalStudySeconds > 0 ? Math.round((entry.total / totalStudySeconds) * 100) : 0;
              const met = entry.week >= goalSeconds && goalSeconds > 0;

              return (
                <article key={subject.id} className="card card-hover relative overflow-hidden p-5" data-motion="item">
                  <span className="absolute inset-x-0 top-0 h-1" style={{ backgroundColor: subject.color }} aria-hidden="true" />
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl"
                        style={{ backgroundColor: `${subject.color}1f`, color: subject.color }}
                      >
                        <BookOpen size={20} />
                      </span>
                      <div className="min-w-0">
                        <h2 className="truncate text-base font-semibold tracking-tight text-ink">{subject.name}</h2>
                        <p className="mt-0.5 text-xs text-muted">{share}% of all study time</p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <button type="button" className="icon-btn" onClick={() => openEdit(subject)} aria-label={`Edit ${subject.name}`} title="Edit subject">
                        <Pencil size={16} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn hover:bg-bad/10 hover:text-bad"
                        onClick={() => setDeleteTarget(subject)}
                        aria-label={`Delete ${subject.name}`}
                        title="Delete subject"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>

                  <div className="mt-5 rounded-2xl border border-line/70 bg-raised/40 p-4">
                    <div className="mb-2.5 flex items-center justify-between gap-3">
                      <span className="text-xs font-medium text-muted">Weekly goal</span>
                      <span className="text-xs font-semibold text-ink">
                        {formatDuration(entry.week)} <span className="font-normal text-muted">/ {formatDuration(goalSeconds)}</span>
                      </span>
                    </div>
                    <ProgressBar value={progress} color={subject.color} label={`${subject.name} weekly goal progress`} />
                    <div className="mt-2.5 flex items-center justify-between text-xs">
                      <span className="text-muted">{progress}% complete</span>
                      {met ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-good">
                          <CheckCircle2 size={13} />
                          Goal met
                        </span>
                      ) : (
                        <span className="text-muted">{formatDuration(Math.max(0, goalSeconds - entry.week))} to go</span>
                      )}
                    </div>
                  </div>

                  <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4">
                    <div>
                      <dt className="text-[11px] font-semibold uppercase tracking-wider text-muted">Total time</dt>
                      <dd className="mt-1 text-base font-semibold tracking-tight text-ink">{formatDuration(entry.total)}</dd>
                    </div>
                    <div>
                      <dt className="text-[11px] font-semibold uppercase tracking-wider text-muted">Sessions</dt>
                      <dd className="mt-1 text-base font-semibold tracking-tight text-ink">{entry.count}</dd>
                    </div>
                    <div>
                      <dt className="text-[11px] font-semibold uppercase tracking-wider text-muted">Avg / session</dt>
                      <dd className="mt-1 text-base font-semibold tracking-tight text-ink">{entry.count > 0 ? formatDuration(avg) : "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-[11px] font-semibold uppercase tracking-wider text-muted">Best day</dt>
                      <dd className="mt-1 text-base font-semibold tracking-tight text-ink">{entry.bestDay ? formatDateKey(entry.bestDay, "MMM d") : "—"}</dd>
                    </div>
                  </dl>

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line/60 pt-4 text-xs text-muted">
                    <Clock size={13} />
                    <span>
                      {openTasks > 0 ? `${openTasks} open task${openTasks === 1 ? "" : "s"}` : "No open tasks"}
                      {overdueTasks > 0 ? ` · ${overdueTasks} overdue` : ""}
                    </span>
                    {entry.bestDaySeconds > 0 && (
                      <span className="ml-auto rounded-full bg-raised px-2.5 py-1 font-medium text-muted">
                        Best day: {formatDuration(entry.bestDaySeconds)}
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      <SubjectModal open={modalOpen} onClose={() => setModalOpen(false)} subject={editing} />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) await deleteSubject(deleteTarget.id);
        }}
        title={deleteTarget ? `Delete ${deleteTarget.name}?` : "Delete subject?"}
        message="The subject will be removed. Its study sessions and tasks stay in your account as General items, so your past statistics and study time are kept."
        confirmLabel="Delete subject"
      />
    </div>
  );
}
