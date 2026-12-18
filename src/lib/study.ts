import type { StudyCard } from "./types";

export type QuizFormat = "choice" | "typed";

export interface QuizQuestion {
  cardId: string;
  format: QuizFormat;
  options: string[];
}

export function shuffle<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Lowercase, remove accents and punctuation, and collapse spaces. */
export function normalizeAnswer(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
    }
    previous = current;
  }
  return previous[b.length];
}

const STOP_WORDS = new Set(["the", "and", "for", "with", "that", "this", "from", "into", "are", "was", "were", "has", "have", "its", "their", "when", "used", "use"]);

/**
 * Deterministic typed-answer check. It accepts an exact match, a small typo,
 * or an answer that contains the key words of the stored definition.
 */
export function isTypedAnswerCorrect(input: string, expected: string): boolean {
  const given = normalizeAnswer(input);
  const target = normalizeAnswer(expected);
  if (!given || !target) return false;
  if (given === target) return true;

  // Small edit distance for short answers or small typos.
  const distance = levenshtein(given, target);
  const maxDistance = target.length <= 8 ? 1 : target.length <= 20 ? 2 : 3;
  if (distance <= maxDistance) return true;

  // A full answer that contains the expected text, or a key phrase from it.
  const shorter = given.length < target.length ? given : target;
  const longer = given.length < target.length ? target : given;
  if (shorter.split(" ").length >= 2 && shorter.length >= Math.min(12, target.length) && longer.includes(shorter)) return true;

  const keyWords = target.split(" ").filter((word) => word.length >= 4 && !STOP_WORDS.has(word));
  if (keyWords.length > 0) {
    const unique = Array.from(new Set(keyWords));
    const hits = unique.filter((word) => given.includes(word)).length;
    if (unique.length <= 2) {
      if (hits === unique.length && given.length >= Math.min(6, target.length * 0.5)) return true;
    } else if (hits / unique.length >= 0.7 && given.length >= Math.min(12, target.length * 0.4)) {
      return true;
    }
  }
  return false;
}

export function buildChoiceOptions(card: StudyCard, cards: StudyCard[]): string[] {
  const correct = card.definition.trim();
  const seen = new Set([normalizeAnswer(correct)]);
  const distractors: string[] = [];
  for (const other of shuffle(cards.filter((item) => item.id !== card.id))) {
    const text = other.definition.trim();
    const key = normalizeAnswer(text);
    if (!text || seen.has(key)) continue;
    seen.add(key);
    distractors.push(text);
    if (distractors.length >= 3) break;
  }
  return shuffle([correct, ...distractors]);
}

export function questionForCard(card: StudyCard, cards: StudyCard[], index: number): QuizQuestion {
  // Alternate formats so every session mixes typed answers and multiple choice.
  // With one card there are no wrong options, so keep it typed.
  const format: QuizFormat = cards.length < 2 || index % 2 === 0 ? "typed" : "choice";
  return {
    cardId: card.id,
    format,
    options: format === "choice" ? buildChoiceOptions(card, cards) : [],
  };
}

export function buildTestQuestions(cards: StudyCard[]): QuizQuestion[] {
  return shuffle(cards).map((card, index) => questionForCard(card, cards, index));
}

export function gradeAnswer(card: StudyCard, question: QuizQuestion, response: string): boolean {
  if (question.format === "choice") return response === card.definition;
  return isTypedAnswerCorrect(response, card.definition);
}

export function formatMatchTime(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}
