import { useEffect, useRef, useState, type FormEvent } from "react";
import { Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import { useApp } from "../context/AppContext";
import { createStudySet, generateStudySet } from "../lib/studyApi";
import type { StudySetCardInput, StudySetDetail } from "../lib/types";
import { cn } from "../lib/utils";
import { Modal, Spinner } from "./UI";
import { StudilyAvatar } from "./Studily";

type Tab = "generate" | "manual";

interface ManualRow {
  id: number;
  term: string;
  definition: string;
}

const EMPTY_ROWS: ManualRow[] = [
  { id: 1, term: "", definition: "" },
  { id: 2, term: "", definition: "" },
  { id: 3, term: "", definition: "" },
];

export default function StudySetModal({
  open,
  onClose,
  initialTab = "generate",
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  initialTab?: Tab;
  onCreated: (detail: StudySetDetail) => void;
}) {
  const { subjects } = useApp();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [topic, setTopic] = useState("");
  const [notes, setNotes] = useState("");
  const [count, setCount] = useState(12);
  const [subjectId, setSubjectId] = useState("");
  const [title, setTitle] = useState("");
  const [rows, setRows] = useState<ManualRow[]>(EMPTY_ROWS);
  const [manualNotes, setManualNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nextRowId = useRef(4);

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setTopic("");
    setNotes("");
    setCount(12);
    setSubjectId("");
    setTitle("");
    setRows(EMPTY_ROWS.map((row) => ({ ...row })));
    setManualNotes("");
    setBusy(false);
    setError(null);
    nextRowId.current = 4;
  }, [open, initialTab]);

  const close = () => {
    if (busy) return;
    onClose();
  };

  const handleGenerate = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (!topic.trim() && !notes.trim()) {
      setError("Add a topic or some notes first.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const detail = await generateStudySet({
        topic: topic.trim(),
        notes: notes.trim(),
        count,
        subjectId: subjectId || null,
        title: title.trim() || undefined,
      });
      onCreated(detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Studily could not make cards right now. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const handleManual = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (!title.trim()) {
      setError("Give your study set a title.");
      return;
    }
    const cards: StudySetCardInput[] = [];
    let hasPartialRow = false;
    for (const row of rows) {
      const term = row.term.trim();
      const definition = row.definition.trim();
      if (!term && !definition) continue;
      if (!term || !definition) {
        hasPartialRow = true;
        continue;
      }
      cards.push({ term, definition });
    }
    if (hasPartialRow) {
      setError("Complete each card or remove empty rows.");
      return;
    }
    if (cards.length === 0) {
      setError("Add at least one card with a term and a definition.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const detail = await createStudySet({
        title: title.trim(),
        subjectId: subjectId || null,
        description: manualNotes.trim(),
        cards,
      });
      onCreated(detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the study set.");
    } finally {
      setBusy(false);
    }
  };

  const updateRow = (id: number, patch: Partial<Pick<ManualRow, "term" | "definition">>) => {
    setRows((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  };

  const addRow = () => {
    setRows((prev) => [...prev, { id: nextRowId.current++, term: "", definition: "" }]);
  };

  const removeRow = (id: number) => {
    setRows((prev) => (prev.length > 1 ? prev.filter((row) => row.id !== id) : prev));
  };

  const subjectSelect = (
    <div>
      <label htmlFor="set-subject" className="label">
        Subject (optional)
      </label>
      <select id="set-subject" className="input" value={subjectId} onChange={(event) => setSubjectId(event.target.value)} disabled={busy}>
        <option value="">No subject (General)</option>
        {subjects.map((subject) => (
          <option key={subject.id} value={subject.id}>
            {subject.name}
          </option>
        ))}
      </select>
    </div>
  );

  return (
    <Modal
      open={open}
      onClose={close}
      title="New study set"
      description={busy ? "Studily is getting your cards ready." : "Generate cards from a topic or notes, or add your own cards."}
      size="lg"
    >
      {busy && tab === "generate" ? (
        <div className="flex flex-col items-center justify-center py-10 text-center" role="status" aria-live="polite">
          <div className="relative">
            <span className="absolute inset-0 rounded-3xl bg-accent/25 blur-2xl animate-breathe" aria-hidden="true" />
            <StudilyAvatar size={88} className="relative animate-breathe" />
          </div>
          <p className="mt-5 text-base font-semibold text-ink">Studily is making your cards…</p>
          <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-muted">
            Reading your {topic.trim() ? "topic" : "notes"} and writing about {count} flashcards and quiz questions. This can take a few seconds.
          </p>
          <div className="mt-4 flex items-center gap-2 text-xs text-muted">
            <Spinner size={14} className="text-accent" />
            Please keep this window open.
          </div>
        </div>
      ) : (
        <>
          <div className="mb-5 grid grid-cols-2 rounded-xl border border-line bg-raised/70 p-1" role="tablist" aria-label="Create method">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "generate"}
              className={cn(
                "inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition duration-200",
                tab === "generate" ? "bg-panel text-ink shadow-sm" : "text-muted hover:text-ink",
              )}
              onClick={() => {
                setTab("generate");
                setError(null);
              }}
              disabled={busy}
            >
              <Sparkles size={15} className={tab === "generate" ? "text-accent" : undefined} />
              Generate with Studily
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "manual"}
              className={cn(
                "inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition duration-200",
                tab === "manual" ? "bg-panel text-ink shadow-sm" : "text-muted hover:text-ink",
              )}
              onClick={() => {
                setTab("manual");
                setError(null);
              }}
              disabled={busy}
            >
              <Pencil size={14} className={tab === "manual" ? "text-accent" : undefined} />
              Create manually
            </button>
          </div>

          {error && (
            <div role="alert" className="mb-4 rounded-xl border border-bad/25 bg-bad/10 px-3.5 py-2.5 text-sm leading-relaxed text-bad">
              {error}
            </div>
          )}

          {tab === "generate" ? (
            <form onSubmit={handleGenerate} className="space-y-4" noValidate>
              <div>
                <label htmlFor="set-topic" className="label">
                  Topic
                </label>
                <input
                  id="set-topic"
                  className="input"
                  placeholder="For example: Photosynthesis, Spanish irregular verbs, World War II causes"
                  value={topic}
                  onChange={(event) => setTopic(event.target.value)}
                  maxLength={300}
                  disabled={busy}
                />
              </div>
              <div>
                <label htmlFor="set-notes" className="label">
                  Notes (optional)
                </label>
                <textarea
                  id="set-notes"
                  className="input min-h-[108px] resize-y leading-relaxed"
                  placeholder="Paste class notes, a summary, or key facts. Studily will turn them into cards."
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  maxLength={6000}
                  disabled={busy}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="set-count" className="label">
                    Number of cards
                  </label>
                  <select id="set-count" className="input" value={count} onChange={(event) => setCount(Number(event.target.value))} disabled={busy}>
                    <option value={8}>8 cards</option>
                    <option value={12}>12 cards</option>
                    <option value={20}>20 cards</option>
                  </select>
                </div>
                {subjectSelect}
                <div>
                  <label htmlFor="set-title" className="label">
                    Title (optional)
                  </label>
                  <input
                    id="set-title"
                    className="input"
                    placeholder="Studily will name it"
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    maxLength={120}
                    disabled={busy}
                  />
                </div>
              </div>
              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <button type="button" className="btn-secondary" onClick={close} disabled={busy}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary" disabled={busy}>
                  <Sparkles size={16} />
                  Generate with Studily
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleManual} className="space-y-4" noValidate>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="manual-title" className="label">
                    Title
                  </label>
                  <input
                    id="manual-title"
                    className="input"
                    placeholder="For example: Biology Chapter 4"
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    maxLength={120}
                    disabled={busy}
                    required
                  />
                </div>
                {subjectSelect}
              </div>
              <div>
                <label htmlFor="manual-notes" className="label">
                  Notes (optional)
                </label>
                <textarea
                  id="manual-notes"
                  className="input min-h-[68px] resize-y leading-relaxed"
                  placeholder="A short description or reminder for this set."
                  value={manualNotes}
                  onChange={(event) => setManualNotes(event.target.value)}
                  maxLength={5000}
                  disabled={busy}
                />
              </div>
              <div>
                <div className="mb-2 flex items-center justify-between gap-3">
                  <span className="label mb-0">Cards</span>
                  <span className="text-xs text-muted">{rows.length} row{rows.length === 1 ? "" : "s"}</span>
                </div>
                <div className="space-y-2.5">
                  {rows.map((row, index) => (
                    <div key={row.id} className="grid gap-2 rounded-2xl border border-line/70 bg-raised/35 p-3 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.3fr)_auto] sm:items-start">
                      <div>
                        <label htmlFor={`manual-term-${row.id}`} className="sr-only">
                          Card {index + 1} term
                        </label>
                        <input
                          id={`manual-term-${row.id}`}
                          className="input"
                          placeholder="Term or question"
                          value={row.term}
                          onChange={(event) => updateRow(row.id, { term: event.target.value })}
                          maxLength={160}
                          disabled={busy}
                        />
                      </div>
                      <div>
                        <label htmlFor={`manual-def-${row.id}`} className="sr-only">
                          Card {index + 1} definition
                        </label>
                        <textarea
                          id={`manual-def-${row.id}`}
                          className="input min-h-[42px] resize-y py-2.5 leading-relaxed"
                          placeholder="Definition or answer"
                          rows={1}
                          value={row.definition}
                          onChange={(event) => updateRow(row.id, { definition: event.target.value })}
                          maxLength={500}
                          disabled={busy}
                        />
                      </div>
                      <button
                        type="button"
                        className="icon-btn hover:bg-bad/10 hover:text-bad sm:mt-0.5"
                        onClick={() => removeRow(row.id)}
                        disabled={busy || rows.length <= 1}
                        aria-label={`Remove card ${index + 1}`}
                        title="Remove card"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))}
                </div>
                <button type="button" className="btn-ghost mt-2 px-2.5 text-sm" onClick={addRow} disabled={busy || rows.length >= 100}>
                  <Plus size={15} />
                  Add another card
                </button>
              </div>
              <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
                <button type="button" className="btn-secondary" onClick={close} disabled={busy}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary" disabled={busy}>
                  {busy ? <Spinner size={16} /> : <Plus size={16} />}
                  {busy ? "Saving…" : "Save study set"}
                </button>
              </div>
            </form>
          )}
        </>
      )}
    </Modal>
  );
}
