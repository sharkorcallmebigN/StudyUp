import { useMemo, useState } from "react";
import { ArrowRight, CheckCircle2, RotateCcw, XCircle } from "lucide-react";
import { useApp } from "../../context/AppContext";
import { buildTestQuestions, gradeAnswer, type QuizQuestion } from "../../lib/study";
import { saveStudyAttempt } from "../../lib/studyApi";
import type { StudyCard } from "../../lib/types";
import { cn } from "../../lib/utils";
import { ProgressBar } from "../UI";
import { StudilyAvatar } from "../Studily";

interface Props {
  setId: string;
  cards: StudyCard[];
  onProgress: () => void;
  onBack: () => void;
}

interface MissedQuestion {
  question: QuizQuestion;
  card: StudyCard;
  response: string;
}

interface TestResult {
  score: number;
  total: number;
  missed: MissedQuestion[];
}

export default function TestMode({ setId, cards, onProgress, onBack }: Props) {
  const { toast } = useApp();
  const [questions, setQuestions] = useState<QuizQuestion[]>(() => buildTestQuestions(cards));
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [value, setValue] = useState("");
  const [result, setResult] = useState<TestResult | null>(null);
  const cardById = useMemo(() => new Map(cards.map((card) => [card.id, card])), [cards]);

  const currentQuestion = questions[index] ?? null;
  const currentCard = currentQuestion ? cardById.get(currentQuestion.cardId) ?? null : null;

  const finishTest = (finalAnswers: Record<string, string>) => {
    const missed: MissedQuestion[] = [];
    let score = 0;
    for (const question of questions) {
      const card = cardById.get(question.cardId);
      if (!card) continue;
      const response = finalAnswers[question.cardId] ?? "";
      if (gradeAnswer(card, question, response)) score += 1;
      else missed.push({ question, card, response });
    }
    const nextResult = { score, total: questions.length, missed };
    setResult(nextResult);
    void saveStudyAttempt(setId, { mode: "test", score, total: questions.length })
      .then(() => onProgress())
      .catch((err) => toast("error", err instanceof Error ? err.message : "Could not save the test result."));
  };

  const goNext = () => {
    if (!currentQuestion) return;
    const updated = { ...answers, [currentQuestion.cardId]: value };
    setAnswers(updated);
    if (index < questions.length - 1) {
      const nextQuestion = questions[index + 1];
      setIndex(index + 1);
      setValue(updated[nextQuestion.cardId] ?? "");
      return;
    }
    finishTest(updated);
  };

  const retry = () => {
    setQuestions(buildTestQuestions(cards));
    setIndex(0);
    setAnswers({});
    setValue("");
    setResult(null);
  };

  if (cards.length === 0) {
    return (
      <div className="card p-8 text-center">
        <StudilyAvatar size={64} className="mx-auto" />
        <p className="mt-4 text-sm text-muted">Add some cards first, then you can take a test.</p>
        <button type="button" className="btn-secondary mt-4" onClick={onBack}>
          Back to set
        </button>
      </div>
    );
  }

  if (result) {
    const pct = result.total > 0 ? Math.round((result.score / result.total) * 100) : 0;
    return (
      <div className="card p-6 sm:p-8" role="status">
        <div className="text-center">
          <StudilyAvatar size={78} className="mx-auto" />
          <p className="eyebrow mt-4 text-accentSoft">Test complete</p>
          <h2 className="mt-1 text-3xl font-bold tracking-tight text-ink">
            {result.score} <span className="text-lg font-medium text-muted">/ {result.total}</span>
          </h2>
          <p className="mt-1.5 text-sm text-muted">
            You scored {pct}%.{result.missed.length === 0 ? " Every answer was correct." : ` ${result.missed.length} question${result.missed.length === 1 ? "" : "s"} to review.`}
          </p>
          <div className="mx-auto mt-5 max-w-md">
            <ProgressBar value={pct} label="Test score" />
          </div>
        </div>

        {result.missed.length > 0 && (
          <div className="mx-auto mt-6 max-w-2xl">
            <h3 className="text-sm font-semibold text-ink">Questions to review</h3>
            <ul className="mt-3 space-y-3">
              {result.missed.map(({ question, card, response }) => (
                <li key={card.id} className="rounded-2xl border border-line/80 bg-raised/40 p-4">
                  <div className="flex items-start gap-2.5">
                    <XCircle size={17} className="mt-0.5 shrink-0 text-bad" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-ink">{card.term}</p>
                      <p className="mt-1.5 text-xs leading-relaxed text-muted">
                        <span className="font-semibold text-bad">Your answer:</span> {response.trim() || "No answer"}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-muted">
                        <span className="font-semibold text-good">Correct answer:</span> {card.definition}
                      </p>
                      {question.format === "choice" && <p className="mt-1 text-[11px] text-muted/80">Multiple choice</p>}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {result.missed.length === 0 && (
          <p className="mx-auto mt-5 flex max-w-md items-center justify-center gap-2 rounded-2xl border border-good/25 bg-good/10 px-4 py-3 text-sm font-medium text-good">
            <CheckCircle2 size={17} />
            Perfect score. Studily is proud of you.
          </p>
        )}

        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button type="button" className="btn-primary" onClick={retry}>
            <RotateCcw size={15} />
            Retry test
          </button>
          <button type="button" className="btn-secondary" onClick={onBack}>
            Back to set
          </button>
        </div>
      </div>
    );
  }

  if (!currentQuestion || !currentCard) {
    return (
      <div className="card p-8 text-center">
        <p className="text-sm text-muted">This question is no longer available.</p>
        <button type="button" className="btn-secondary mt-4" onClick={onBack}>
          Back to set
        </button>
      </div>
    );
  }

  const progress = questions.length > 0 ? Math.round((index / questions.length) * 100) : 0;
  const isLast = index === questions.length - 1;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="chip border-accent/25 bg-accent/10 text-accent">
          Question {index + 1} of {questions.length}
        </span>
        <span className="text-xs text-muted">No feedback until the end. Answer every question.</span>
      </div>
      <ProgressBar value={progress} label="Test progress" />

      <div className="rounded-3xl border border-line/80 bg-gradient-to-br from-panel via-panel to-accent/[0.05] p-5 shadow-card sm:p-7">
        <p className="eyebrow text-accentSoft">{currentQuestion.format === "choice" ? "Multiple choice" : "Written answer"}</p>
        <h2 className="mt-3 text-2xl font-bold leading-tight tracking-tight text-ink sm:text-3xl">{currentCard.term}</h2>
        <p className="mt-2 text-sm text-muted">{currentQuestion.format === "choice" ? "Choose the best definition." : "Write the definition."}</p>

        {currentQuestion.format === "choice" ? (
          <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
            {currentQuestion.options.map((option, optionIndex) => {
              const selected = value === option;
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => setValue(option)}
                  aria-pressed={selected}
                  className={cn(
                    "flex items-start gap-3 rounded-2xl border px-3.5 py-3 text-left text-sm leading-relaxed transition duration-200",
                    selected
                      ? "border-accent bg-accent/10 text-ink ring-2 ring-accent/20"
                      : "border-line bg-raised/45 text-ink hover:border-accent/45 hover:bg-raised/80 active:scale-[0.99]",
                  )}
                >
                  <span className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-lg text-xs font-bold", selected ? "bg-accent text-[#1a1300]" : "bg-accent/10 text-accent")}>
                    {String.fromCharCode(65 + optionIndex)}
                  </span>
                  <span className="flex-1">{option}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="mt-5">
            <label htmlFor="test-answer" className="sr-only">
              Your answer
            </label>
            <input
              id="test-answer"
              className="input"
              placeholder="Type your answer"
              value={value}
              onChange={(event) => setValue(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  goNext();
                }
              }}
              autoComplete="off"
              maxLength={500}
            />
          </div>
        )}

        <div className="mt-5 flex items-center justify-between gap-3">
          <p className="text-xs text-muted">{value.trim() ? "Answer saved for scoring." : "You can skip and come back to it in the review."}</p>
          <button type="button" className="btn-primary shrink-0" onClick={goNext}>
            {isLast ? "See results" : "Next question"}
            <ArrowRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
