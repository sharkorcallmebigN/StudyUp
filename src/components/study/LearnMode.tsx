import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ArrowRight, CheckCircle2, RotateCcw, XCircle } from "lucide-react";
import { useApp } from "../../context/AppContext";
import { gradeAnswer, questionForCard, type QuizQuestion } from "../../lib/study";
import { reviewStudyCard, saveStudyAttempt } from "../../lib/studyApi";
import type { StudyCard } from "../../lib/types";
import { cn } from "../../lib/utils";
import { ProgressBar, Spinner } from "../UI";
import { StudilyAvatar } from "../Studily";

interface Props {
  setId: string;
  cards: StudyCard[];
  onlyCardIds?: string[] | null;
  onProgress: () => void;
  onBack: () => void;
  onReviewMissed: (cardIds: string[]) => void;
}

interface LearnSummary {
  score: number;
  total: number;
  missed: string[];
}

export default function LearnMode({ setId, cards, onlyCardIds, onProgress, onBack, onReviewMissed }: Props) {
  const { toast } = useApp();
  const [pool] = useState<StudyCard[]>(() => {
    const source = onlyCardIds && onlyCardIds.length > 0 ? cards.filter((card) => onlyCardIds.includes(card.id)) : [...cards];
    return source.sort((a, b) => a.box - b.box);
  });
  const [queue, setQueue] = useState<string[]>(() => pool.map((card) => card.id));
  const total = pool.length;
  const cardById = useMemo(() => new Map(pool.map((card) => [card.id, card])), [pool]);

  const [askedCount, setAskedCount] = useState(0);
  const [response, setResponse] = useState("");
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ correct: boolean; correctAnswer: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [summary, setSummary] = useState<LearnSummary | null>(null);
  const [firstCorrect, setFirstCorrect] = useState(0);
  const [missed, setMissed] = useState<string[]>([]);
  const askedRef = useRef<Set<string>>(new Set());
  const inputRef = useRef<HTMLInputElement>(null);

  const currentCard = queue.length > 0 ? cardById.get(queue[0]) ?? null : null;
  const question: QuizQuestion | null = useMemo(
    () => (currentCard ? questionForCard(currentCard, pool, askedCount) : null),
    [currentCard, pool, askedCount],
  );

  useEffect(() => {
    if (!feedback && question?.format === "typed") inputRef.current?.focus();
  }, [feedback, question?.format, queue, askedCount]);

  const submitAnswer = async (raw: string) => {
    if (!currentCard || !question || feedback || submitting) return;
    const answer = raw.trim();
    if (question.format === "typed" && !answer) return;
    const correct = gradeAnswer(currentCard, question, answer);
    setSubmitting(true);

    const firstTry = !askedRef.current.has(currentCard.id);
    if (firstTry) {
      askedRef.current.add(currentCard.id);
      if (correct) setFirstCorrect((value) => value + 1);
      else setMissed((prev) => (prev.includes(currentCard.id) ? prev : [...prev, currentCard.id]));
    }
    setFeedback({ correct, correctAnswer: currentCard.definition });

    try {
      await reviewStudyCard(setId, currentCard.id, correct);
      onProgress();
    } catch (err) {
      toast("error", err instanceof Error ? err.message : "Could not save this answer.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void submitAnswer(response);
  };

  const handleContinue = () => {
    if (!feedback || !currentCard) return;
    const rest = queue.slice(1);
    if (feedback.correct) {
      if (rest.length === 0) {
        const result = { score: firstCorrect, total, missed };
        setSummary(result);
        void saveStudyAttempt(setId, { mode: "learn", score: result.score, total: result.total })
          .then(() => onProgress())
          .catch((err) => toast("error", err instanceof Error ? err.message : "Could not save the attempt."));
        return;
      }
      setQueue(rest);
    } else {
      setQueue([...rest, currentCard.id]);
    }
    setAskedCount((value) => value + 1);
    setFeedback(null);
    setResponse("");
    setSelectedOption(null);
  };

  if (total === 0) {
    return (
      <div className="card p-8 text-center">
        <StudilyAvatar size={64} className="mx-auto" />
        <p className="mt-4 text-sm text-muted">Add some cards first, then Studily can quiz you.</p>
        <button type="button" className="btn-secondary mt-4" onClick={onBack}>
          Back to set
        </button>
      </div>
    );
  }

  if (summary) {
    const missedCards = pool.filter((card) => summary.missed.includes(card.id));
    const pct = summary.total > 0 ? Math.round((summary.score / summary.total) * 100) : 0;
    return (
      <div className="card p-6 text-center sm:p-8" role="status">
        <StudilyAvatar size={78} className="mx-auto" />
        <p className="eyebrow mt-4 text-accentSoft">Learn session complete</p>
        <h2 className="mt-1 text-2xl font-bold tracking-tight text-ink">
          {pct >= 80 ? "Strong work!" : pct >= 50 ? "Good progress." : "Keep going. You are learning."}
        </h2>
        <p className="mt-2 text-sm text-muted">
          You got <strong className="font-semibold text-ink">{summary.score} of {summary.total}</strong> right on the first try ({pct}%).
        </p>
        <div className="mx-auto mt-5 max-w-md">
          <ProgressBar value={pct} label="Learn first-try score" />
        </div>

        {missedCards.length > 0 ? (
          <div className="mx-auto mt-6 max-w-xl rounded-2xl border border-line/70 bg-raised/40 p-4 text-left">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">Cards to review again</p>
            <ul className="mt-2.5 space-y-2">
              {missedCards.map((card) => (
                <li key={card.id} className="flex items-start gap-2.5 text-sm">
                  <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-warn" aria-hidden="true" />
                  <span>
                    <span className="font-semibold text-ink">{card.term}</span>
                    <span className="text-muted"> · {card.definition}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="mt-5 text-sm text-good">You knew every card on the first try. Great job.</p>
        )}

        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {missedCards.length > 0 && (
            <button type="button" className="btn-primary" onClick={() => onReviewMissed(summary.missed)}>
              <RotateCcw size={15} />
              Review missed ({missedCards.length})
            </button>
          )}
          <button type="button" className="btn-secondary" onClick={onBack}>
            Back to set
          </button>
        </div>
      </div>
    );
  }

  if (!currentCard || !question) {
    return (
      <div className="card p-8 text-center">
        <p className="text-sm text-muted">This card is no longer in the set.</p>
        <button type="button" className="btn-secondary mt-4" onClick={onBack}>
          Back to set
        </button>
      </div>
    );
  }

  const firstTryDone = askedRef.current.size;
  const progress = total > 0 ? Math.round((firstTryDone / total) * 100) : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="chip border-accent/25 bg-accent/10 text-accent">
          <span className="font-semibold">{queue.length}</span> card{queue.length === 1 ? "" : "s"} left in this round
        </span>
        <span className="text-xs text-muted">
          First-try score: <strong className="font-semibold text-ink">{firstCorrect}</strong> / {total}
        </span>
      </div>
      <ProgressBar value={progress} label="Learn progress" />

      <div className="rounded-3xl border border-line/80 bg-gradient-to-br from-panel via-panel to-accent/[0.05] p-5 shadow-card sm:p-7">
        <p className="eyebrow text-accentSoft">{question.format === "choice" ? "Choose the best definition" : "Type the definition"}</p>
        <h2 className="mt-3 text-2xl font-bold leading-tight tracking-tight text-ink sm:text-3xl">{currentCard.term}</h2>

        {question.format === "choice" ? (
          <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
            {question.options.map((option, index) => {
              const isCorrectOption = Boolean(feedback) && option === feedback!.correctAnswer;
              const isWrongPick = Boolean(feedback) && !feedback!.correct && option === selectedOption;
              return (
                <button
                  key={option}
                  type="button"
                  disabled={Boolean(feedback) || submitting}
                  onClick={() => {
                    setSelectedOption(option);
                    void submitAnswer(option);
                  }}
                  className={cn(
                    "flex items-start gap-3 rounded-2xl border px-3.5 py-3 text-left text-sm leading-relaxed transition duration-200",
                    !feedback && "border-line bg-raised/45 text-ink hover:border-accent/45 hover:bg-raised/80 active:scale-[0.99]",
                    feedback && isCorrectOption && "border-good/50 bg-good/10 text-ink",
                    feedback && isWrongPick && "border-bad/50 bg-bad/10 text-ink",
                    feedback && !isCorrectOption && !isWrongPick && "border-line/60 bg-raised/25 text-muted opacity-70",
                  )}
                >
                  <span
                    className={cn(
                      "grid h-6 w-6 shrink-0 place-items-center rounded-lg text-xs font-bold",
                      feedback && isCorrectOption ? "bg-good/20 text-good" : feedback && isWrongPick ? "bg-bad/20 text-bad" : "bg-accent/10 text-accent",
                    )}
                  >
                    {String.fromCharCode(65 + index)}
                  </span>
                  <span className="flex-1">{option}</span>
                  {feedback && isCorrectOption && <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-good" />}
                  {feedback && isWrongPick && <XCircle size={16} className="mt-0.5 shrink-0 text-bad" />}
                </button>
              );
            })}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-3">
            <label htmlFor="learn-answer" className="sr-only">
              Your answer
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="learn-answer"
                ref={inputRef}
                className="input flex-1"
                placeholder="Type the definition in your own words"
                value={response}
                onChange={(event) => setResponse(event.target.value)}
                disabled={Boolean(feedback) || submitting}
                autoComplete="off"
                maxLength={500}
              />
              <button type="submit" className="btn-primary shrink-0" disabled={Boolean(feedback) || submitting || !response.trim()}>
                {submitting ? <Spinner size={16} /> : <ArrowRight size={16} />}
                Check answer
              </button>
            </div>
            <p className="text-[11px] text-muted">Small typos are okay. A close answer counts as correct.</p>
          </form>
        )}

        {feedback && (
          <div
            role="status"
            className={cn(
              "mt-5 rounded-2xl border p-4",
              feedback.correct ? "border-good/35 bg-good/10" : "border-bad/30 bg-bad/10",
            )}
          >
            <div className="flex items-start gap-2.5">
              {feedback.correct ? (
                <CheckCircle2 size={19} className="mt-0.5 shrink-0 text-good" />
              ) : (
                <XCircle size={19} className="mt-0.5 shrink-0 text-bad" />
              )}
              <div className="min-w-0 flex-1">
                <p className={cn("text-sm font-semibold", feedback.correct ? "text-good" : "text-bad")}>
                  {feedback.correct ? "Correct!" : "Not quite."}
                </p>
                {!feedback.correct && (
                  <p className="mt-1.5 text-sm leading-relaxed text-ink">
                    <span className="font-semibold">Correct answer:</span> {feedback.correctAnswer}
                  </p>
                )}
                {!feedback.correct && <p className="mt-1 text-xs text-muted">This card will come back later in this session.</p>}
              </div>
            </div>
            <button type="button" className="btn-primary mt-4 w-full sm:w-auto" onClick={handleContinue}>
              {feedback.correct && queue.length === 1 ? "See results" : "Continue"}
              <ArrowRight size={15} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
