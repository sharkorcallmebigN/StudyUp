import { useEffect, useRef, useState } from "react";
import { Clock, MousePointerClick, RotateCcw, Trophy } from "lucide-react";
import { formatMatchTime, shuffle } from "../../lib/study";
import type { StudyCard } from "../../lib/types";
import { cn } from "../../lib/utils";
import { StudilyAvatar } from "../Studily";

interface Props {
  setId: string;
  cards: StudyCard[];
  onProgress: () => void;
  onBack: () => void;
}

interface Tile {
  key: string;
  cardId: string;
  kind: "term" | "definition";
  text: string;
}

function buildTiles(cards: StudyCard[]): Tile[] {
  return shuffle(
    cards.flatMap((card) => [
      { key: `${card.id}:term`, cardId: card.id, kind: "term" as const, text: card.term },
      { key: `${card.id}:definition`, cardId: card.id, kind: "definition" as const, text: card.definition },
    ]),
  );
}

export default function MatchMode({ cards, onBack }: Props) {
  const [tiles, setTiles] = useState<Tile[]>(() => buildTiles(cards));
  const [selected, setSelected] = useState<Tile | null>(null);
  const [matched, setMatched] = useState<Set<string>>(new Set());
  const [wrong, setWrong] = useState<Set<string>>(new Set());
  const [locked, setLocked] = useState(false);
  const [moves, setMoves] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [finished, setFinished] = useState(false);
  const timeoutRef = useRef<number | null>(null);

  useEffect(() => {
    if (startedAt === null || finished) return;
    const timer = window.setInterval(() => {
      setElapsed((Date.now() - startedAt) / 1000);
    }, 200);
    return () => window.clearInterval(timer);
  }, [startedAt, finished]);

  useEffect(() => {
    return () => {
      if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    };
  }, []);

  const remainingPairs = Math.max(0, Math.round((tiles.length - matched.size) / 2));

  const handleTile = (tile: Tile) => {
    if (locked || finished || matched.has(tile.key)) return;
    const start = startedAt ?? Date.now();
    if (startedAt === null) setStartedAt(start);

    if (!selected) {
      setSelected(tile);
      return;
    }
    if (selected.key === tile.key) {
      setSelected(null);
      return;
    }

    setMoves((value) => value + 1);
    if (selected.cardId === tile.cardId && selected.kind !== tile.kind) {
      const nextMatched = new Set(matched);
      nextMatched.add(selected.key);
      nextMatched.add(tile.key);
      setMatched(nextMatched);
      setSelected(null);
      if (nextMatched.size === tiles.length) {
        setElapsed((Date.now() - start) / 1000);
        setFinished(true);
      }
    } else {
      setWrong(new Set([selected.key, tile.key]));
      setLocked(true);
      timeoutRef.current = window.setTimeout(() => {
        setWrong(new Set());
        setSelected(null);
        setLocked(false);
        timeoutRef.current = null;
      }, 550);
    }
  };

  const restart = () => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    setTiles(buildTiles(cards));
    setSelected(null);
    setMatched(new Set());
    setWrong(new Set());
    setLocked(false);
    setMoves(0);
    setStartedAt(null);
    setElapsed(0);
    setFinished(false);
  };

  if (cards.length < 2) {
    return (
      <div className="card p-8 text-center">
        <StudilyAvatar size={64} className="mx-auto" />
        <p className="mt-4 text-sm text-muted">Add at least two cards to play Match.</p>
        <button type="button" className="btn-secondary mt-4" onClick={onBack}>
          Back to set
        </button>
      </div>
    );
  }

  if (finished) {
    return (
      <div className="card p-6 text-center sm:p-8" role="status">
        <StudilyAvatar size={78} className="mx-auto" />
        <p className="eyebrow mt-4 text-accentSoft">Match complete</p>
        <h2 className="mt-1 text-2xl font-bold tracking-tight text-ink">All pairs matched!</h2>
        <p className="mt-2 text-sm text-muted">
          You matched {cards.length} pair{cards.length === 1 ? "" : "s"} in {formatMatchTime(elapsed)} with {moves} move{moves === 1 ? "" : "s"}.
        </p>
        <div className="mx-auto mt-5 grid max-w-sm grid-cols-2 gap-3">
          <div className="rounded-2xl border border-line/70 bg-raised/40 p-4">
            <Clock size={17} className="mx-auto text-accent" />
            <p className="mt-2 text-xl font-bold tracking-tight text-ink">{formatMatchTime(elapsed)}</p>
            <p className="text-xs text-muted">Time</p>
          </div>
          <div className="rounded-2xl border border-line/70 bg-raised/40 p-4">
            <Trophy size={17} className="mx-auto text-warn" />
            <p className="mt-2 text-xl font-bold tracking-tight text-ink">{moves}</p>
            <p className="text-xs text-muted">Moves</p>
          </div>
        </div>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button type="button" className="btn-primary" onClick={restart}>
            <RotateCcw size={15} />
            Play again
          </button>
          <button type="button" className="btn-secondary" onClick={onBack}>
            Back to set
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="chip border-accent/25 bg-accent/10 text-accent">
            <MousePointerClick size={13} />
            {remainingPairs} pair{remainingPairs === 1 ? "" : "s"} left
          </span>
          <span className="chip border-line bg-raised/50 text-muted">
            <Clock size={13} />
            {formatMatchTime(elapsed)}
          </span>
          <span className="chip border-line bg-raised/50 text-muted">
            {moves} move{moves === 1 ? "" : "s"}
          </span>
        </div>
        <p className="text-xs text-muted">Tap a term, then its matching definition.</p>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
        {tiles.map((tile) => {
          const isMatched = matched.has(tile.key);
          const isSelected = selected?.key === tile.key;
          const isWrong = wrong.has(tile.key);
          return (
            <button
              key={tile.key}
              type="button"
              onClick={() => handleTile(tile)}
              disabled={isMatched || locked}
              aria-hidden={isMatched ? true : undefined}
              tabIndex={isMatched ? -1 : undefined}
              className={cn(
                "flex min-h-[92px] items-center justify-center rounded-2xl border p-3 text-center text-sm leading-snug transition duration-200",
                isMatched && "invisible pointer-events-none",
                !isMatched && "border-line bg-raised/50 text-ink hover:border-accent/45 hover:bg-raised active:scale-[0.98]",
                tile.kind === "term" ? "font-semibold" : "font-medium text-ink/85",
                isSelected && "border-accent bg-accent/10 ring-2 ring-accent/25",
                isWrong && "border-bad/60 bg-bad/10 text-bad",
              )}
            >
              <span className="line-clamp-4">{tile.text}</span>
            </button>
          );
        })}
      </div>
      <p className="text-center text-[11px] text-muted/80">Correct pairs disappear. Wrong pairs flash red and clear.</p>
    </div>
  );
}
