import { useEffect, useState, type FormEvent } from "react";
import { useApp } from "../context/AppContext";
import type { Task, TaskPriority, TaskType } from "../lib/types";
import { PRIORITY_LABEL, TASK_TYPE_LABEL, cn } from "../lib/utils";
import { Modal, Spinner } from "./UI";

const PRIORITY_STYLES: Record<TaskPriority, string> = {
  low: "data-[active=true]:border-sky/50 data-[active=true]:bg-sky/12 data-[active=true]:text-sky",
  medium: "data-[active=true]:border-warn/50 data-[active=true]:bg-warn/12 data-[active=true]:text-warn",
  high: "data-[active=true]:border-bad/50 data-[active=true]:bg-bad/12 data-[active=true]:text-bad",
};

export default function TaskModal({
  open,
  onClose,
  task,
  defaultDate,
}: {
  open: boolean;
  onClose: () => void;
  task?: Task | null;
  defaultDate?: string;
}) {
  const { subjects, createTask, updateTask } = useApp();
  const [title, setTitle] = useState("");
  const [type, setType] = useState<TaskType>("assignment");
  const [subjectId, setSubjectId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTitle(task?.title ?? "");
    setType(task?.type ?? "assignment");
    setSubjectId(task?.subjectId ?? subjects[0]?.id ?? "");
    setDueDate(task?.dueDate ?? defaultDate ?? "");
    setPriority(task?.priority ?? "medium");
    setError(null);
    // Only reset when the modal opens or the edited task changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, task, defaultDate]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError("Enter a title for the task.");
      return;
    }
    setBusy(true);
    try {
      const input = { title: cleanTitle, type, subjectId: subjectId || null, dueDate: dueDate || null, priority };
      if (task) await updateTask(task.id, input);
      else await createTask(input);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the task.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !busy && onClose()}
      title={task ? "Edit task" : "Add a task"}
      description="Track assignments, homework, and revision in one place."
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label htmlFor="task-title" className="label">
            Task title
          </label>
          <input
            id="task-title"
            className="input"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="e.g. Finish problem set 4"
            maxLength={200}
            autoFocus
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="task-type" className="label">
              Type
            </label>
            <select id="task-type" className="input" value={type} onChange={(event) => setType(event.target.value as TaskType)}>
              {(Object.keys(TASK_TYPE_LABEL) as TaskType[]).map((value) => (
                <option key={value} value={value}>
                  {TASK_TYPE_LABEL[value]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="task-subject" className="label">
              Subject
            </label>
            <select id="task-subject" className="input" value={subjectId} onChange={(event) => setSubjectId(event.target.value)}>
              <option value="">General (no subject)</option>
              {subjects.map((subject) => (
                <option key={subject.id} value={subject.id}>
                  {subject.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="task-due" className="label">
            Due date <span className="normal-case tracking-normal text-muted/70">(optional)</span>
          </label>
          <input id="task-due" type="date" className="input" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
        </div>

        <fieldset>
          <legend className="label">Priority</legend>
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(PRIORITY_LABEL) as TaskPriority[]).map((level) => (
              <button
                key={level}
                type="button"
                data-active={priority === level}
                onClick={() => setPriority(level)}
                className={cn(
                  "rounded-xl border border-line bg-raised/60 px-3 py-2.5 text-sm font-semibold text-muted transition duration-200 hover:text-ink active:scale-[0.98]",
                  PRIORITY_STYLES[level],
                )}
                aria-pressed={priority === level}
              >
                {PRIORITY_LABEL[level]}
              </button>
            ))}
          </div>
        </fieldset>

        {error && (
          <div role="alert" className="rounded-xl border border-bad/25 bg-bad/10 px-3.5 py-2.5 text-sm text-bad">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={busy}>
            {busy && <Spinner size={15} />}
            {busy ? "Saving…" : task ? "Save changes" : "Add task"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
