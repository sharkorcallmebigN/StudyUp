import { api } from "./api";
import type {
  StudyAttempt,
  StudyAttemptMode,
  StudyCard,
  StudySetCardInput,
  StudySetCreateInput,
  StudySetDetail,
  StudySetGenerateInput,
  StudySetSummary,
} from "./types";

function idPart(value: string) {
  return encodeURIComponent(value);
}

export function listStudySets() {
  return api<{ sets: StudySetSummary[] }>("/api/sets");
}

export function getStudySet(id: string) {
  return api<StudySetDetail>(`/api/sets/${idPart(id)}`);
}

export function createStudySet(input: StudySetCreateInput) {
  return api<StudySetDetail>("/api/sets", { method: "POST", body: input });
}

export function generateStudySet(input: StudySetGenerateInput) {
  return api<StudySetDetail>("/api/sets/generate", { method: "POST", body: input });
}

export function updateStudySet(id: string, patch: { title?: string; subjectId?: string | null; description?: string }) {
  return api<{ set: StudySetSummary }>(`/api/sets/${idPart(id)}`, { method: "PATCH", body: patch });
}

export function deleteStudySet(id: string) {
  return api<{ ok: true }>(`/api/sets/${idPart(id)}`, { method: "DELETE" });
}

export function addStudyCard(setId: string, input: StudySetCardInput) {
  return api<StudyCard>(`/api/sets/${idPart(setId)}/cards`, { method: "POST", body: input });
}

export function updateStudyCard(cardId: string, patch: { term?: string; definition?: string; starred?: boolean }) {
  return api<StudyCard>(`/api/cards/${idPart(cardId)}`, { method: "PATCH", body: patch });
}

export function deleteStudyCard(cardId: string) {
  return api<{ ok: true }>(`/api/cards/${idPart(cardId)}`, { method: "DELETE" });
}

export function reviewStudyCard(setId: string, cardId: string, correct: boolean, seenOnly = false) {
  return api<{ card: StudyCard }>(`/api/sets/${idPart(setId)}/review`, {
    method: "POST",
    body: { cardId, correct, seenOnly },
  });
}

export function saveStudyAttempt(setId: string, input: { mode: StudyAttemptMode; score: number; total: number }) {
  return api<{ attempt: StudyAttempt }>(`/api/sets/${idPart(setId)}/attempts`, { method: "POST", body: input });
}
