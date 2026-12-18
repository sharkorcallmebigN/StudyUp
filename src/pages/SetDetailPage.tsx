import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  BookOpen,
  Brain,
  Check,
  ClipboardCheck,
  Gamepad2,
  Layers,
  Pencil,
  Plus,
  Star,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import FlashcardsMode from "../components/study/FlashcardsMode";
import LearnMode from "../components/study/LearnMode";
import TestMode from "../components/study/TestMode";
import MatchMode from "../components/study/MatchMode";
import { ConfirmDialog, InlineError, PageHeader, ProgressBar, Spinner } from "../components/UI";
import { StudilyAvatar } from "../components/Studily";
import { ApiError } from "../lib/api";
import { addStudyCard, deleteStudyCard, deleteStudySet, getStudySet, updateStudyCard } from "../lib/studyApi";
import { usePageMotion } from "../lib/motion";
import type { StudyCard, StudyPracticeMode, StudySetDetail } from "../lib/types";
import { cn, formatDateTime, subjectFor } from "../lib/utils";

const MODES: { id: StudyPracticeMode; label: string; description: string; icon: LucideIcon }[] = [
  { id: "flashcards", label: "Flashcards", description: "Flip cards, star tricky ones, and go at your own pace.", icon: BookOpen },
  { id: "learn", label: "Learn", description: "Adaptive quiz with typed answers and multiple choice.", icon: Brain },
  { id: "test", label: "Test", description: "A fixed quiz of every card. See your score and review misses at the end.", icon: ClipboardCheck },
  { id: "match", label: "Match", description: "Pair terms with definitions against the clock.", icon: Gamepad2 },
];

function parseMode(value: string | null): StudyPracticeMode | null {
  if (value === "flashcards" || value === "learn" || value === "test" || value === "match") return value;
  return null;
}

export default function SetDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { subjects, toast, reload } = useApp();
  const scope = usePageMotion<HTMLDivElement>();

  const [detail, setDetail] = useState<StudySetDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [learnOnly, setLearnOnly] = useState<string[] | null>(null);
  const [deleteSetOpen, setDeleteSetOpen] = useState(false);

  const [adding, setAdding] = useState(false);
  const [newTerm, setNewTerm] = useState("");
  const [newDefinition, setNewDefinition] = useState("");
  const [cardBusy, setCardBusy] = useState(false);

  const [editId, setEditId] = useState<string | null>(null);
  const [editTerm, setEditTerm] = useState("");
  const [editDefinition, setEditDefinition] = useState("");
  const [deleteCard, setDeleteCard] = useState<StudyCard | null>(null);

  const mode = parseMode(searchParams.get("mode"));

  const loadSet = useCallback(
    async (showSpinner = true) => {
      if (!id) return;
      if (showSpinner) setLoading(true);
      if (showSpinner) setError(null);
      try {
        const res = await getStudySet(id);
        setDetail(res);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          void reload();
          return;
        }
        if (showSpinner) setError(err instanceof Error ? err.message : "Could not load this study set.");
      } finally {
        if (showSpinner) setLoading(false);
      }
    },
    [id, reload],
  );

  useEffect(() => {
    void loadSet(true);
  }, [loadSet]);

  useEffect(() => {
    setLearnOnly(null);
    setAdding(false);
    setEditId(null);
    setNewTerm("");
    setNewDefinition("");
    setDeleteSetOpen(false);
    setDeleteCard(null);
  }, [id]);

  const refresh = useCallback(() => {
    void loadSet(false);
  }, [loadSet]);

  const startMode = (next: StudyPracticeMode, onlyCardIds: string[] | null = null) => {
    setLearnOnly(next === "learn" ? onlyCardIds : null);
    setSearchParams({ mode: next });
  };

  const backToSet = () => {
    setLearnOnly(null);
    setSearchParams({});
    void loadSet(false);
  };

  const handleAddCard = async (event: FormEvent) => {
    event.preventDefault();
    if (!id || cardBusy) return;
    const term = newTerm.trim();
    const definition = newDefinition.trim();
    if (!term || !definition) {
      toast("error", "Add both a term and a definition for the new card.");
      return;
    }
    setCardBusy(true);
    try {
      await addStudyCard(id, { term, definition });
      setNewTerm("");
      setNewDefinition("");
      setAdding(false);
      toast("success", "Card added.");
      await loadSet(false);
    } catch (err) {
      toast("error", err instanceof Error ? err.message : "Could not add the card.");
    } finally {
      setCardBusy(false);
    }
  };

  const beginEdit = (card: StudyCard) => {
    setAdding(false);
    setEditId(card.id);
    setEditTerm(card.term);
    setEditDefinition(card.definition);
  };

  const handleSaveEdit = async (event: FormEvent, cardId: string) => {
    event.preventDefault();
    if (cardBusy) return;
    const term = editTerm.trim();
    const definition = editDefinition.trim();
    if (!term || !definition) {
      toast("error", "A card needs both a term and a definition.");
      return;
    }
    setCardBusy(true);
    try {
      await updateStudyCard(cardId, { term, definition });
      setEditId(null);
      toast("success", "Card updated.");
      await loadSet(false);
    } catch (err) {
      toast("error", err instanceof Error ? err.message : "Could not update the card.");
    } finally {
      setCardBusy(false);
    }
  };

  const handleDeleteSet = async () => {
    if (!id || !detail) return;
    try {
      await deleteStudySet(id);
      toast("success", `"${detail.set.title}" deleted.`);
      navigate("/sets");
    } catch (err) {
      toast("error", err instanceof Error ? err.message : "Could not delete the study set.");
      throw err;
    }
  };

  const handleDeleteCard = async () => {
    if (!deleteCard) return;
    try {
      await deleteStudyCard(deleteCard.id);
      toast("success", "Card deleted.");
      await loadSet(false);
    } catch (err) {
      toast("error", err instanceof Error ? err.message : "Could not delete the card.");
      throw err;
    }
  };

  const toggleStar = async (card: StudyCard) => {
    if (cardBusy) return;
    setCardBusy(true);
    try {
      await updateStudyCard(card.id, { starred: !card.starred });
      await loadSet(false);
    } catch (err) {
      toast("error", err instanceof Error ? err.message : "Could not update the card.");
    } finally {
      setCardBusy(false);
    }
  };

  const backLink = (
    <Link to="/sets" className="btn-secondary">
      <ArrowLeft size={15} />
      All sets
    </Link>
  );

  if (loading) {
    return (
      <div ref={scope}>
        <PageHeader
          eyebrow="Study set"
          title="Loading study set…"
          actions={backLink}
          leading={
            <span className="grid h-14 w-14 place-items-center rounded-2xl border border-line bg-accent/10 text-accent">
              <Layers size={24} />
            </span>
          }
        />
        <div className="card grid min-h-[280px] place-items-center p-8" role="status" aria-label="Loading study set">
          <div className="flex flex-col items-center gap-3 text-sm text-muted">
            <Spinner size={24} className="text-accent" />
            Opening your cards…
          </div>
        </div>
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div ref={scope}>
        <PageHeader
          eyebrow="Study set"
          title="Study set"
          actions={backLink}
          leading={
            <span className="grid h-14 w-14 place-items-center rounded-2xl border border-line bg-accent/10 text-accent">
              <Layers size={24} />
            </span>
          }
        />
        <InlineError message={error ?? "Could not load this study set."} onRetry={() => void loadSet(true)} />
      </div>
    );
  }

  const { set, cards, attempts } = detail;
  if (!set) return null;
  const subject = subjectFor(set.subjectId, subjects);
  const recentAttempts = attempts.slice(0, 6);
  const tip =
    cards.length === 0
      ? "Add a few cards, then I can quiz you."
      : set.mastery >= 80
        ? "You know most of these cards. Try Test mode to check yourself."
        : set.seenCount === 0
          ? "Start with Flashcards to see every card. Then try Learn mode."
          : "Keep going. Learn mode brings back the cards you miss.";

  return (
    <div ref={scope} className="space-y-5">
      <PageHeader
        eyebrow="Study set"
        title={set.title}
        subtitle="Practice with flashcards, learn mode, test mode, and match. Each answer saves your progress."
        actions={
          <>
            {backLink}
            <button
              type="button"
              className="btn-secondary border-bad/25 text-bad hover:border-bad/50"
              onClick={() => setDeleteSetOpen(true)}
            >
              <Trash2 size={15} />
              Delete
            </button>
          </>
        }
        leading={
          <span className="grid h-14 w-14 place-items-center rounded-2xl border border-line bg-accent/10 text-accent">
            <Layers size={24} />
          </span>
        }
      />

      <section className="card p-5 sm:p-6" data-motion="item">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="chip border-line bg-raised/60 text-muted">
                <Layers size={13} />
                {set.cardCount} card{set.cardCount === 1 ? "" : "s"}
              </span>
              {subject ? (
                <span
                  className="chip border"
                  style={{ backgroundColor: `${subject.color}1f`, borderColor: `${subject.color}40`, color: subject.color }}
                >
                  {subject.name}
                </span>
              ) : (
                <span className="chip border-line bg-raised/60 text-muted">General</span>
              )}
              <span className="chip border-good/25 bg-good/10 text-good">
                <Star size={13} />
                {set.knownCount} known
              </span>
            </div>

            <div className="mt-4 flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-ink">Mastery</p>
                <p className="mt-0.5 text-xs text-muted">
                  {set.knownCount} of {set.cardCount} card{set.cardCount === 1 ? "" : "s"} in the highest box (box 5) · {set.seenCount} seen
                </p>
              </div>
              <span className="text-2xl font-bold tracking-tight text-ink">{set.mastery}%</span>
            </div>
            <ProgressBar className="mt-2.5" value={set.mastery} label="Set mastery" height={10} />

            {set.description.trim() && (
              <p className="mt-4 line-clamp-3 whitespace-pre-wrap text-xs leading-relaxed text-muted">{set.description}</p>
            )}
          </div>

          <div className="flex items-start gap-3 rounded-2xl border border-accent/25 bg-gradient-to-br from-accent/10 via-panel to-panel p-4 lg:max-w-xs">
            <StudilyAvatar size={46} className="shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-accentSoft">Studily&apos;s tip</p>
              <p className="mt-1 text-xs leading-relaxed text-muted">{tip}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Practice modes" data-motion="item">
        {MODES.map((item) => {
          const active = mode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => startMode(item.id)}
              aria-pressed={active}
              className={cn(
                "group flex items-start gap-3 rounded-2xl border p-4 text-left transition duration-200",
                active
                  ? "border-accent bg-accent/10 shadow-glow"
                  : "border-line/80 bg-panel hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-glow",
              )}
            >
              <span
                className={cn(
                  "grid h-10 w-10 shrink-0 place-items-center rounded-xl transition-colors",
                  active ? "bg-accent text-[#1a1300]" : "bg-accent/10 text-accent",
                )}
              >
                <item.icon size={19} />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-ink">{item.label}</span>
                <span className="mt-0.5 block text-xs leading-relaxed text-muted">{item.description}</span>
              </span>
            </button>
          );
        })}
      </section>

      {mode && (
        <div data-motion="item">
          {mode === "flashcards" && (
            <FlashcardsMode setId={set.id} cards={cards} onProgress={refresh} onBack={backToSet} />
          )}
          {mode === "learn" && (
            <LearnMode
              key={learnOnly ? `missed-${learnOnly.join("-")}` : "all"}
              setId={set.id}
              cards={cards}
              onlyCardIds={learnOnly}
              onProgress={refresh}
              onBack={backToSet}
              onReviewMissed={(ids) => startMode("learn", ids)}
            />
          )}
          {mode === "test" && <TestMode setId={set.id} cards={cards} onProgress={refresh} onBack={backToSet} />}
          {mode === "match" && (
            <MatchMode setId={set.id} cards={cards} onProgress={refresh} onBack={backToSet} />
          )}
        </div>
      )}

      {!mode && (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]" data-motion="item">
          <section className="card min-w-0 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold tracking-tight text-ink">Cards</h2>
                <p className="mt-0.5 text-sm text-muted">
                  {cards.length} card{cards.length === 1 ? "" : "s"} in this set.
                </p>
              </div>
              {cards.length > 0 && (
                <button
                  type="button"
                  className="btn-primary px-3.5 py-2 text-sm"
                  onClick={() => {
                    setAdding((value) => !value);
                    setEditId(null);
                  }}
                >
                  <Plus size={15} />
                  Add card
                </button>
              )}
            </div>

            {adding && (
              <form onSubmit={handleAddCard} className="mt-4 rounded-2xl border border-accent/30 bg-accent/[0.05] p-3.5">
                <div className="grid gap-2.5 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.3fr)]">
                  <div>
                    <label htmlFor="new-card-term" className="label">
                      Term or question
                    </label>
                    <input
                      id="new-card-term"
                      className="input"
                      placeholder="For example: Mitochondria"
                      value={newTerm}
                      onChange={(event) => setNewTerm(event.target.value)}
                      maxLength={160}
                      disabled={cardBusy}
                      autoFocus
                    />
                  </div>
                  <div>
                    <label htmlFor="new-card-definition" className="label">
                      Definition or answer
                    </label>
                    <textarea
                      id="new-card-definition"
                      className="input min-h-[42px] resize-y py-2.5 leading-relaxed"
                      placeholder="For example: The part of a cell that makes energy"
                      rows={2}
                      value={newDefinition}
                      onChange={(event) => setNewDefinition(event.target.value)}
                      maxLength={500}
                      disabled={cardBusy}
                    />
                  </div>
                </div>
                <div className="mt-3 flex justify-end gap-2">
                  <button
                    type="button"
                    className="btn-secondary px-3 py-2 text-xs"
                    onClick={() => {
                      setAdding(false);
                      setNewTerm("");
                      setNewDefinition("");
                    }}
                    disabled={cardBusy}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn-primary px-3.5 py-2 text-xs" disabled={cardBusy}>
                    {cardBusy ? <Spinner size={14} /> : <Check size={14} />}
                    {cardBusy ? "Saving…" : "Save card"}
                  </button>
                </div>
              </form>
            )}

            {cards.length === 0 ? (
              <div className="mt-4 rounded-2xl border border-dashed border-line bg-raised/30 p-6 text-center">
                <StudilyAvatar size={56} className="mx-auto" />
                <p className="mt-3 text-sm font-medium text-ink">This set has no cards yet.</p>
                <p className="mt-1 text-sm text-muted">Add your first card, or go back to study sets and make a new set with Studily.</p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    className="btn-primary px-3.5 py-2 text-sm"
                    onClick={() => {
                      setAdding(true);
                      setEditId(null);
                    }}
                  >
                    <Plus size={15} />
                    Add card
                  </button>
                  <Link to="/sets" className="btn-secondary px-3.5 py-2 text-sm">
                    Back to sets
                  </Link>
                </div>
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-line/60">
                {cards.map((card, index) =>
                  editId === card.id ? (
                    <li key={card.id} className="py-3.5">
                      <form onSubmit={(event) => void handleSaveEdit(event, card.id)} className="rounded-2xl border border-accent/30 bg-accent/[0.05] p-3.5">
                        <div className="grid gap-2.5 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.3fr)]">
                          <div>
                            <label htmlFor={`edit-term-${card.id}`} className="label">
                              Term or question
                            </label>
                            <input
                              id={`edit-term-${card.id}`}
                              className="input"
                              value={editTerm}
                              onChange={(event) => setEditTerm(event.target.value)}
                              maxLength={160}
                              disabled={cardBusy}
                              autoFocus
                            />
                          </div>
                          <div>
                            <label htmlFor={`edit-def-${card.id}`} className="label">
                              Definition or answer
                            </label>
                            <textarea
                              id={`edit-def-${card.id}`}
                              className="input min-h-[42px] resize-y py-2.5 leading-relaxed"
                              rows={2}
                              value={editDefinition}
                              onChange={(event) => setEditDefinition(event.target.value)}
                              maxLength={500}
                              disabled={cardBusy}
                            />
                          </div>
                        </div>
                        <div className="mt-3 flex justify-end gap-2">
                          <button type="button" className="btn-secondary px-3 py-2 text-xs" onClick={() => setEditId(null)} disabled={cardBusy}>
                            Cancel
                          </button>
                          <button type="submit" className="btn-primary px-3.5 py-2 text-xs" disabled={cardBusy}>
                            {cardBusy ? <Spinner size={14} /> : <Check size={14} />}
                            {cardBusy ? "Saving…" : "Save changes"}
                          </button>
                        </div>
                      </form>
                    </li>
                  ) : (
                    <li key={card.id} className="flex items-start gap-3 py-3">
                      <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-raised text-xs font-semibold text-muted">
                        {index + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold leading-snug text-ink">
                          {card.term}
                          {card.starred && <Star size={13} className="ml-1.5 inline align-[-2px] text-warn" fill="currentColor" aria-label="Starred" />}
                        </p>
                        <p className="mt-1 text-sm leading-relaxed text-muted">{card.definition}</p>
                        <p className="mt-1.5 text-[11px] text-muted/80">
                          Box {card.box}/5 · Seen {card.timesSeen} · Correct {card.timesCorrect}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          className={cn("icon-btn h-8 w-8", card.starred && "text-warn")}
                          onClick={() => void toggleStar(card)}
                          disabled={cardBusy}
                          aria-label={card.starred ? `Unstar ${card.term}` : `Star ${card.term}`}
                          aria-pressed={card.starred}
                          title={card.starred ? "Unstar card" : "Star card"}
                        >
                          <Star size={15} fill={card.starred ? "currentColor" : "none"} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn h-8 w-8"
                          onClick={() => beginEdit(card)}
                          disabled={cardBusy}
                          aria-label={`Edit ${card.term}`}
                          title="Edit card"
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn h-8 w-8 hover:bg-bad/10 hover:text-bad"
                          onClick={() => setDeleteCard(card)}
                          disabled={cardBusy}
                          aria-label={`Delete ${card.term}`}
                          title="Delete card"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </li>
                  ),
                )}
              </ul>
            )}
          </section>

          <aside className="space-y-5">
            <section className="card p-5">
              <h2 className="text-base font-semibold tracking-tight text-ink">Recent practice</h2>
              {recentAttempts.length === 0 ? (
                <p className="mt-3 text-sm leading-relaxed text-muted">
                  No practice attempts yet. Try Learn mode or Test mode to save your first score.
                </p>
              ) : (
                <ul className="mt-3 space-y-3">
                  {recentAttempts.map((attempt) => (
                    <li key={attempt.id} className="flex items-center justify-between gap-3 text-sm">
                      <span className="min-w-0">
                        <span className="block font-medium capitalize text-ink">{attempt.mode}</span>
                        <span className="block text-[11px] text-muted">{formatDateTime(attempt.createdAt)}</span>
                      </span>
                      <span className="shrink-0 font-semibold text-ink">
                        {attempt.score} / {attempt.total}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="card p-5">
              <h2 className="text-base font-semibold tracking-tight text-ink">How mastery works</h2>
              <p className="mt-2.5 text-sm leading-relaxed text-muted">
                A correct answer moves a card up one box. A wrong answer sends it back to box 1. Cards in box 5 count as known.
              </p>
              <div className="mt-3 flex items-center gap-1.5" aria-hidden="true">
                {[1, 2, 3, 4, 5].map((box) => (
                  <span key={box} className={cn("h-2 flex-1 rounded-full", box === 5 ? "bg-good" : "bg-accent/25")} />
                ))}
              </div>
              <p className="mt-2 text-[11px] text-muted">Box 5 means known. Flashcards only mark a card as seen.</p>
            </section>
          </aside>
        </div>
      )}

      <ConfirmDialog
        open={deleteSetOpen}
        onClose={() => setDeleteSetOpen(false)}
        onConfirm={handleDeleteSet}
        title={`Delete "${set.title}"?`}
        message="This study set, its cards, and its practice history will be removed from your account. This cannot be undone."
        confirmLabel="Delete set"
        busyLabel="Deleting…"
      />
      <ConfirmDialog
        open={Boolean(deleteCard)}
        onClose={() => setDeleteCard(null)}
        onConfirm={handleDeleteCard}
        title={deleteCard ? `Delete "${deleteCard.term}"?` : "Delete card?"}
        message="This card and its saved progress will be removed from the set. This cannot be undone."
        confirmLabel="Delete card"
        busyLabel="Deleting…"
      />
    </div>
  );
}
