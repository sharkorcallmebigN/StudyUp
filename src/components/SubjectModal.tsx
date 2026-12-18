import { useEffect, useState, type FormEvent } from "react";
import { Check } from "lucide-react";
import { useApp } from "../context/AppContext";
import type { Subject } from "../lib/types";
import { PALETTE, cn } from "../lib/utils";
import { Modal, Spinner } from "./UI";

export default function SubjectModal({
  open,
  onClose,
  subject,
}: {
  open: boolean;
  onClose: () => void;
  subject?: Subject | null;
}) {
  const { createSubject, updateSubject } = useApp();
  const [name, setName] = useState("");
  const [color, setColor] = useState(PALETTE[0]);
  const [hours, setHours] = useState("3");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(subject?.name ?? "");
    setColor(subject?.color ?? PALETTE[Math.floor(Math.random() * 9)]);
    setHours(subject ? String(Math.round((subject.weeklyGoalMinutes / 60) * 100) / 100) : "3");
    setError(null);
    // The random default color should only be chosen when the modal opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, subject]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const cleanName = name.trim();
    const goalHours = Number(hours);
    if (cleanName.length < 1) {
      setError("Enter a subject name.");
      return;
    }
    if (!Number.isFinite(goalHours) || goalHours < 0.25 || goalHours > 168) {
      setError("Weekly goal must be between 0.25 and 168 hours.");
      return;
    }
    setBusy(true);
    try {
      const input = { name: cleanName, color, weeklyGoalMinutes: Math.max(1, Math.round(goalHours * 60)) };
      if (subject) await updateSubject(subject.id, input);
      else await createSubject(input);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the subject.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !busy && onClose()}
      title={subject ? "Edit subject" : "Add a subject"}
      description={subject ? "Update the name, color, or weekly focus goal." : "Give this subject a color and a weekly study goal you can track."}
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label htmlFor="subject-name" className="label">
            Subject name
          </label>
          <input
            id="subject-name"
            className="input"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. Organic Chemistry"
            maxLength={60}
            autoFocus
          />
        </div>

        <div>
          <span className="label">Color</span>
          <div className="flex flex-wrap items-center gap-2.5">
            {PALETTE.map((swatch) => (
              <button
                key={swatch}
                type="button"
                onClick={() => setColor(swatch)}
                className={cn(
                  "grid h-9 w-9 place-items-center rounded-xl text-white transition duration-200 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70 focus-visible:ring-offset-2 focus-visible:ring-offset-panel active:scale-95",
                  color.toLowerCase() === swatch.toLowerCase() && "ring-2 ring-ink/70 ring-offset-2 ring-offset-panel",
                )}
                style={{ backgroundColor: swatch }}
                aria-label={`Choose color ${swatch}`}
                aria-pressed={color.toLowerCase() === swatch.toLowerCase()}
              >
                {color.toLowerCase() === swatch.toLowerCase() && <Check size={16} strokeWidth={3} />}
              </button>
            ))}
            <label className="relative grid h-9 w-9 cursor-pointer place-items-center overflow-hidden rounded-xl border border-line bg-raised text-xs font-semibold text-muted transition hover:border-accent/50" title="Custom color">
              <span className="pointer-events-none">+</span>
              <input
                type="color"
                value={color}
                onChange={(event) => setColor(event.target.value)}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                aria-label="Pick a custom color"
              />
            </label>
          </div>
        </div>

        <div>
          <label htmlFor="subject-goal" className="label">
            Weekly study goal (hours)
          </label>
          <input
            id="subject-goal"
            type="number"
            className="input"
            min={0.25}
            max={168}
            step={0.25}
            value={hours}
            onChange={(event) => setHours(event.target.value)}
            inputMode="decimal"
          />
          <p className="mt-1.5 text-xs text-muted">Set a target that is realistic for one week. You can change it later.</p>
        </div>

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
            {busy ? "Saving…" : subject ? "Save changes" : "Add subject"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
