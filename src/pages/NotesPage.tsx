import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { FileText, Pin, Plus, Search } from "lucide-react";
import { useApp } from "../context/AppContext";
import { cn } from "../lib/utils";
import { Studily } from "../components/Studily";
import { listNotes, createNote, type NoteSummary } from "../lib/notesApi";

function snippet(body: string) {
  const text = body.replace(/\s+/g, " ").trim();
  return text.length > 120 ? `${text.slice(0, 120)}…` : text;
}

function formatTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

export default function NotesPage() {
  const { subjects, toast } = useApp();
  const navigate = useNavigate();
  const [notes, setNotes] = useState<NoteSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [subjectFilter, setSubjectFilter] = useState<string>("");
  const [creating, setCreating] = useState(false);

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listNotes(subjectFilter || null, query.trim() || undefined);
      setNotes(res.notes);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load notes.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const handle = window.setTimeout(() => void load(), 250);
    return () => window.clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, subjectFilter]);

  const handleNew = async () => {
    setCreating(true);
    try {
      const res = await createNote({ title: "Untitled note", body: "", subjectId: subjectFilter || null });
      navigate(`/notes/${res.note.id}`);
    } catch (e) {
      toast("error", e instanceof Error ? e.message : "Could not create the note.");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">WRITE AND KEEP</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink sm:text-3xl">Notes</h1>
          <p className="mt-1 text-sm text-muted">Capture ideas, then turn them into study sets with Studily.</p>
        </div>
        <button type="button" className="btn-primary" onClick={() => void handleNew()} disabled={creating}>
          <Plus size={16} />
          {creating ? "Creating..." : "New note"}
        </button>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search notes"
            className="input pl-9"
          />
        </div>
        <select
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          className="input w-auto min-w-[160px]"
        >
          <option value="">All subjects</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      {error && <p className="text-sm text-bad">{error}</p>}

      {loading ? (
        <p className="text-sm text-muted">Loading notes...</p>
      ) : notes.length === 0 ? (
        <section className="card relative overflow-hidden p-6 sm:p-10">
          <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-accent/20 blur-3xl" aria-hidden="true" />
          <div className="relative mx-auto flex max-w-xl flex-col items-center text-center">
            <Studily size={96} title="Studily, your study buddy" />
            <p className="eyebrow mt-5 text-accentSoft">Your first note</p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-ink sm:text-3xl">Write it down. Studily can turn it into cards.</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">Create a note, then use "Make study set" to generate flashcards from it.</p>
            <button type="button" className="btn-primary mt-5" onClick={() => void handleNew()} disabled={creating}>
              <Plus size={16} />
              New note
            </button>
          </div>
        </section>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {notes.map((note) => {
            const subject = note.subjectId ? subjectMap.get(note.subjectId) : null;
            return (
              <Link
                key={note.id}
                to={`/notes/${note.id}`}
                className="card group flex flex-col gap-2 p-4 transition hover:-translate-y-0.5 hover:border-accent/40"
              >
                <div className="flex items-start justify-between gap-2">
                  <h2 className="line-clamp-1 text-base font-semibold text-ink">{note.title}</h2>
                  {note.pinned && <Pin size={14} className="shrink-0 text-accent" />}
                </div>
                <p className="line-clamp-3 text-sm text-muted">{snippet(note.body) || "Empty note"}</p>
                <div className="mt-auto flex flex-wrap items-center gap-2 text-xs text-muted">
                  {subject && (
                    <span
                      className="chip border-line bg-raised/50"
                      style={{ color: subject.color }}
                    >
                      {subject.name}
                    </span>
                  )}
                  <span>{formatTime(note.updatedAt)}</span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}