import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, FileText, Pin, Trash2, Wand2 } from "lucide-react";
import { useApp } from "../context/AppContext";
import { cn } from "../lib/utils";
import { Studily } from "../components/Studily";
import { getNote, updateNote, deleteNote } from "../lib/notesApi";
import { generateStudySet } from "../lib/studyApi";
import type { NoteSummary } from "../lib/notesApi";

export default function NoteEditorPage() {
  const { id } = useParams<{ id: string }>();
  const { subjects, toast } = useApp();
  const navigate = useNavigate();
  const [note, setNote] = useState<NoteSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [subjectId, setSubjectId] = useState<string>("");
  const [pinned, setPinned] = useState(false);
  const [status, setStatus] = useState<"saved" | "saving" | "idle">("idle");
  const [making, setMaking] = useState(false);
  const saveTimer = useRef<number | null>(null);
  const latest = useRef({ title: "", body: "", subjectId: "", pinned: false });

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await getNote(id);
        if (cancelled) return;
        setNote(res.note);
        setTitle(res.note.title);
        setBody(res.note.body);
        setSubjectId(res.note.subjectId ?? "");
        setPinned(res.note.pinned);
        latest.current = { title: res.note.title, body: res.note.body, subjectId: res.note.subjectId ?? "", pinned: res.note.pinned };
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Could not load the note.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const doSave = async (next: { title: string; body: string; subjectId: string; pinned: boolean }) => {
    if (!id) return;
    setStatus("saving");
    try {
      const res = await updateNote(id, {
        title: next.title.trim() || "Untitled note",
        body: next.body,
        subjectId: next.subjectId || null,
        pinned: next.pinned,
      });
      setNote(res.note);
      setStatus("saved");
    } catch (e) {
      setStatus("idle");
      toast("error", e instanceof Error ? e.message : "Could not save the note.");
    }
  };

  const scheduleSave = (next: { title: string; body: string; subjectId: string; pinned: boolean }) => {
    latest.current = next;
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      void doSave(next);
    }, 700);
  };

  const handleTitleChange = (value: string) => {
    setTitle(value);
    scheduleSave({ title: value, body, subjectId, pinned });
  };
  const handleBodyChange = (value: string) => {
    setBody(value);
    scheduleSave({ title, body: value, subjectId, pinned });
  };
  const handleSubjectChange = (value: string) => {
    setSubjectId(value);
    scheduleSave({ title, body, subjectId: value, pinned });
  };
  const handlePinToggle = () => {
    const next = !pinned;
    setPinned(next);
    scheduleSave({ title, body, subjectId, pinned: next });
  };

  const handleBlurSave = () => {
    if (saveTimer.current) {
      window.clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    void doSave({ title, body, subjectId, pinned });
  };

  useEffect(() => {
    return () => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
    };
  }, []);

  const handleDelete = async () => {
    if (!id) return;
    if (!window.confirm("Delete this note? This cannot be undone.")) return;
    try {
      await deleteNote(id);
      toast("success", "Note deleted.");
      navigate("/notes");
    } catch (e) {
      toast("error", e instanceof Error ? e.message : "Could not delete the note.");
    }
  };

  const handleMakeSet = async () => {
    if (!note) return;
    const trimmedBody = body.trim();
    if (trimmedBody.length < 20) {
      toast("error", "Add a little more to the note first so Studily has something to work with.");
      return;
    }
    setMaking(true);
    try {
      const res = await generateStudySet({
        topic: title.trim() || note.title,
        notes: trimmedBody,
        count: 12,
        subjectId: subjectId || null,
        title: title.trim() || undefined,
      });
      toast("success", "Study set created.");
      navigate(`/sets/${res.set.id}`);
    } catch (e) {
      toast("error", e instanceof Error ? e.message : "Could not make a study set.");
    } finally {
      setMaking(false);
    }
  };

  if (loading) {
    return <p className="text-sm text-muted">Loading note...</p>;
  }
  if (error || !note) {
    return (
      <div className="space-y-4">
        <Link to="/notes" className="inline-flex items-center gap-2 text-sm text-muted hover:text-ink">
          <ArrowLeft size={16} /> Back to notes
        </Link>
        <p className="text-sm text-bad">{error ?? "Note not found."}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/notes" className="inline-flex items-center gap-2 text-sm text-muted hover:text-ink">
          <ArrowLeft size={16} /> All notes
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted">{status === "saving" ? "Saving..." : status === "saved" ? "Saved" : ""}</span>
          <button
            type="button"
            onClick={() => void handleMakeSet()}
            disabled={making}
            className="btn-secondary"
          >
            <Wand2 size={15} />
            {making ? "Making..." : "Make study set"}
          </button>
          <button type="button" onClick={() => void handleDelete()} className="icon-btn h-9 w-9 text-bad" aria-label="Delete note">
            <Trash2 size={16} />
          </button>
        </div>
      </div>

      <section className="card p-4 sm:p-6">
        <div className="flex items-center gap-3">
          <Studily size={36} className="shrink-0" />
          <input
            type="text"
            value={title}
            onChange={(e) => handleTitleChange(e.target.value)}
            onBlur={handleBlurSave}
            placeholder="Note title"
            className="input text-xl font-semibold"
            style={{ fontSize: "1.25rem" }}
          />
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <select
            value={subjectId}
            onChange={(e) => handleSubjectChange(e.target.value)}
            onBlur={handleBlurSave}
            className="input w-auto min-w-[180px]"
          >
            <option value="">No subject</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handlePinToggle}
            className={cn(
              "inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm transition",
              pinned ? "border-accent/40 bg-accent/10 text-accent" : "border-line bg-raised/50 text-muted hover:text-ink",
            )}
          >
            <Pin size={15} />
            {pinned ? "Pinned" : "Pin"}
          </button>
        </div>

        <textarea
          value={body}
          onChange={(e) => handleBodyChange(e.target.value)}
          onBlur={handleBlurSave}
          placeholder="Write your note here..."
          className="mt-4 min-h-[40vh] w-full resize-y rounded-xl border border-line bg-raised/30 p-4 text-base leading-relaxed text-ink outline-none focus:border-accent/60"
          style={{ fontSize: "16px" }}
        />
      </section>
    </div>
  );
}