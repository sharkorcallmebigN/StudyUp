import { useEffect, useState, type FormEvent } from "react";
import { useApp } from "../context/AppContext";
import type { CalendarEvent, EventInput, EventType } from "../lib/types";
import { EVENT_TYPE_LABEL, cn, todayKey } from "../lib/utils";
import { Modal, Spinner } from "./UI";

const TYPE_OPTIONS: { value: EventType; label: string; hint: string }[] = [
  { value: "study", label: "Study session", hint: "Planned focus block" },
  { value: "exam", label: "Exam", hint: "Test or quiz" },
  { value: "deadline", label: "Deadline", hint: "Assignment due" },
  { value: "other", label: "Other", hint: "Anything else" },
];

export default function EventModal({
  open,
  onClose,
  event,
  defaultDate,
}: {
  open: boolean;
  onClose: () => void;
  event?: CalendarEvent | null;
  defaultDate?: string;
}) {
  const { subjects, events, createEvent, updateEvent } = useApp();
  const [type, setType] = useState<EventType>("study");
  const [title, setTitle] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [date, setDate] = useState(todayKey());
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [duration, setDuration] = useState("60");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setType(event?.type ?? "study");
    setTitle(event?.title ?? "");
    setSubjectId(event?.subjectId ?? subjects[0]?.id ?? "");
    setDate(event?.date ?? defaultDate ?? todayKey());
    setStartTime(event?.startTime ?? "");
    setEndTime(event?.endTime ?? "");
    setDuration(String(event?.durationMinutes ?? 60));
    setNotes(event?.notes ?? "");
    setError(null);
    // Only reset when the modal opens or the edited event changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, event, defaultDate]);

  const handleSubmit = async (formEvent: FormEvent) => {
    formEvent.preventDefault();
    setError(null);
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError("Enter a title for this event.");
      return;
    }
    if (!date) {
      setError("Choose a date.");
      return;
    }
    if (type === "study" && !subjectId) {
      setError("Choose a subject for the study session.");
      return;
    }
    if (type === "study") {
      const minutes = Number(duration);
      if (!Number.isInteger(minutes) || minutes < 5 || minutes > 720) {
        setError("Study duration must be between 5 minutes and 12 hours.");
        return;
      }
    }
    if (startTime && endTime && endTime <= startTime && type !== "study") {
      setError("End time must be after the start time.");
      return;
    }
    const input: EventInput = {
      title: cleanTitle,
      type,
      subjectId: subjectId || null,
      date,
      startTime: startTime || null,
      endTime: type === "study" ? null : endTime || null,
      durationMinutes: type === "study" ? Math.round(Number(duration)) : null,
      notes: notes.trim(),
    };
    setBusy(true);
    try {
      if (event) await updateEvent(event.id, input);
      else await createEvent(input);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the event.");
    } finally {
      setBusy(false);
    }
  };

  const linkedCompleted = Boolean(event && event.completed && event.type === "study" && events.some((e) => e.id === event.id));

  return (
    <Modal
      open={open}
      onClose={() => !busy && onClose()}
      title={event ? "Edit event" : "Add to calendar"}
      description="Schedule a study block, an exam, or an assignment deadline."
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <fieldset>
          <legend className="label">Event type</legend>
          <div className="grid grid-cols-2 gap-2">
            {TYPE_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setType(option.value)}
                aria-pressed={type === option.value}
                className={cn(
                  "rounded-xl border border-line bg-raised/60 px-3 py-2.5 text-left transition duration-200 hover:border-accent/35 active:scale-[0.98]",
                  type === option.value && "border-accent/55 bg-accent/10",
                )}
              >
                <span className="block text-sm font-semibold text-ink">{option.label}</span>
                <span className="mt-0.5 block text-xs text-muted">{option.hint}</span>
              </button>
            ))}
          </div>
        </fieldset>

        <div>
          <label htmlFor="event-title" className="label">
            Title
          </label>
          <input
            id="event-title"
            className="input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={type === "study" ? "e.g. Calculus revision block" : type === "exam" ? "e.g. Midterm exam" : type === "deadline" ? "e.g. Essay submission" : "e.g. Group meeting"}
            maxLength={160}
            autoFocus
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="event-date" className="label">
              Date
            </label>
            <input id="event-date" type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div>
            <label htmlFor="event-subject" className="label">
              Subject {type !== "study" && <span className="normal-case tracking-normal text-muted/70">(optional)</span>}
            </label>
            <select id="event-subject" className="input" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
              <option value="">{type === "study" ? "Choose a subject" : "General (no subject)"}</option>
              {subjects.map((subject) => (
                <option key={subject.id} value={subject.id}>
                  {subject.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="event-start" className="label">
              Start time <span className="normal-case tracking-normal text-muted/70">(optional)</span>
            </label>
            <input id="event-start" type="time" className="input" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
          </div>
          {type === "study" ? (
            <div>
              <label htmlFor="event-duration" className="label">
                Duration (minutes)
              </label>
              <input
                id="event-duration"
                type="number"
                className="input"
                min={5}
                max={720}
                step={5}
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                inputMode="numeric"
              />
            </div>
          ) : (
            <div>
              <label htmlFor="event-end" className="label">
                End time <span className="normal-case tracking-normal text-muted/70">(optional)</span>
              </label>
              <input id="event-end" type="time" className="input" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
            </div>
          )}
        </div>

        <div>
          <label htmlFor="event-notes" className="label">
            Notes <span className="normal-case tracking-normal text-muted/70">(optional)</span>
          </label>
          <textarea
            id="event-notes"
            className="input min-h-[78px] resize-y"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Room, topics to cover, or anything to remember."
            maxLength={1000}
          />
        </div>

        {linkedCompleted && (
          <p className="rounded-xl border border-good/20 bg-good/10 px-3.5 py-2.5 text-xs leading-relaxed text-good">
            This study session is marked complete. Saving date, duration, or subject changes will update its logged study time.
          </p>
        )}

        {subjects.length === 0 && type === "study" && (
          <p className="rounded-xl border border-warn/25 bg-warn/10 px-3.5 py-2.5 text-xs leading-relaxed text-warn">
            Add a subject first so this study session can count toward your progress.
          </p>
        )}

        {error && (
          <div role="alert" className="rounded-xl border border-bad/25 bg-bad/10 px-3.5 py-2.5 text-sm text-bad">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={busy || (type === "study" && subjects.length === 0)}>
            {busy && <Spinner size={15} />}
            {busy ? "Saving…" : event ? "Save changes" : "Add event"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
