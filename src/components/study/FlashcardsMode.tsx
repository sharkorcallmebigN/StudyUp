import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Shuffle, Star } from "lucide-react";
import { useApp } from "../../context/AppContext";
import { reviewStudyCard, updateStudyCard } from "../../lib/studyApi";
import { shuffle } from "../../lib/study";
import type { StudyCard } from "../../lib/types";
import { cn } from "../../lib/utils";
import { Spinner } from "../UI";

interface Props {
  setId: string;
  cards: StudyCard[];
  onProgress: () => void;
  onBack: () => void;
}

export default function FlashcardsMode({ setId, cards, onProgress, onBack }: Props) {
  const { toast } = useApp();
  const [order, setOrder] = useState<string[]>(() => cards.map((card) => card.id));
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [starBusy, setStarBusy] = useState(false);
  const seenRef = useRef<Set<string>>(new Set());

  const current = cards.find((card) => card.id === order[index]) ?? null;

  useEffect(() => {
    if (!current || seenRef.current.has(current.id)) return;
    seenRef.current.add(current.id);
    void reviewStudyCard(setId, current.id, true, true)
      .then(() => onProgress())
      .catch(() => {
        // A failed "seen" update should not block flipping through cards.
      });
  }, [current, setId, onProgress]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) return;
      if (event.code === "Space" || event.key === " ") {
        event.preventDefault();
        setFlipped((value) => !value);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        setFlipped(false);
        setIndex((value) => Math.min(order.length - 1, value + 1));
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        setFlipped(false);
        setIndex((value) => Math.max(0, value - 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [order.length]);

  const goPrev = () => {
    setFlipped(false);
    setIndex((value) => Math.max(0, value - 1));
  };

  const goNext = () => {
    setFlipped(false);
    setIndex((value) => Math.min(order.length - 1, value + 1));
  };

  const shuffleCards = () => {
    setOrder(shuffle(cards.map((card) => card.id)));
    setIndex(0);
    setFlipped(false);
  };

  const toggleStar = async () => {
    if (!current || starBusy) return;
    setStarBusy(true);
    try {
      await updateStudyCard(current.id, { starred: !current.starred });
      onProgress();
    } catch (err) {
      toast("error", err instanceof Error ? err.message : "Could not update the star.");
    } finally {
      setStarBusy(false);
    }
  };

  if (cards.length === 0 || !current) {
    return (
      <div className="card p-8 text-center">
        <p className="text-sm text-muted">Add at least one card to this set before you start flashcards.</p>
        <button type="button" className="btn-secondary mt-4" onClick={onBack}>
          Back to set
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="chip border-accent/25 bg-accent/10 text-accent">
          Card {index + 1} of {order.length}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn-secondary px-3 py-2 text-xs" onClick={shuffleCards}>
            <Shuffle size={14} />
            Shuffle
          </button>
          <button
            type="button"
            className={cn("btn-secondary px-3 py-2 text-xs", current.starred && "border-warn/40 text-warn")}
            onClick={() => void toggleStar()}
            disabled={starBusy}
            aria-pressed={current.starred}
          >
            {starBusy ? <Spinner size={14} /> : <Star size={14} fill={current.starred ? "currentColor" : "none"} />}
            {current.starred ? "Starred" : "Star"}
          </button>
        </div>
      </div>

      <div style={{ perspective: "1400px" }}>
        <button
          type="button"
          onClick={() => setFlipped((value) => !value)}
          aria-label={flipped ? `${current.term}. Show the term.` : `${current.term}. Show the definition.`}
          className="relative block h-[330px] w-full rounded-3xl text-center outline-none focus-visible:ring-2 focus-visible:ring-accent/70 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas sm:h-[390px]"
          style={{
            transformStyle: "preserve-3d",
            transform: flipped ? "rotateY(180deg)" : "rotateY(0deg)",
            transition: "transform 0.45s cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        >
          <span
            className="absolute inset-0 flex flex-col items-center justify-center rounded-3xl border border-line bg-gradient-to-br from-panel via-panel to-accent/[0.07] p-6 shadow-card sm:p-10"
            style={{ backfaceVisibility: "hidden" }}
          >
            <span className="eyebrow text-accentSoft">Term</span>
            <span className="mt-5 max-h-[190px] overflow-y-auto whitespace-pre-wrap text-2xl font-bold leading-snug tracking-tight text-ink sm:text-4xl">
              {current.term}
            </span>
            <span className="mt-6 text-xs text-muted">Click or press Space to flip</span>
          </span>
          <span
            className="absolute inset-0 flex flex-col items-center justify-center rounded-3xl border border-accent/30 bg-gradient-to-br from-accent/[0.10] via-panel to-panel p-6 shadow-card sm:p-10"
            style={{ backfaceVisibility: "hidden", transform: "rotateY(180deg)" }}
          >
            <span className="eyebrow text-accentSoft">Definition</span>
            <span className="mt-5 max-h-[200px] overflow-y-auto whitespace-pre-wrap text-lg font-medium leading-relaxed text-ink sm:text-2xl">
              {current.definition}
            </span>
            <span className="mt-6 text-xs text-muted">Click or press Space to flip back</span>
          </span>
        </button>
      </div>

      <div className="flex items-center justify-between gap-3">
        <button type="button" className="btn-secondary px-3 sm:px-4" onClick={goPrev} disabled={index === 0}>
          <ChevronLeft size={16} />
          <span className="hidden sm:inline">Previous</span>
        </button>
        <p className="text-center text-xs text-muted">
          Seen {current.timesSeen} time{current.timesSeen === 1 ? "" : "s"} · Box {current.box}/5
        </p>
        <button type="button" className="btn-secondary px-3 sm:px-4" onClick={goNext} disabled={index >= order.length - 1}>
          <span className="hidden sm:inline">Next</span>
          <ChevronRight size={16} />
        </button>
      </div>
      <p className="text-center text-[11px] text-muted/80">Use the left and right arrow keys to move between cards.</p>
    </div>
  );
}
