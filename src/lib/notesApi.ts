import { api } from "./api";

export type NoteSummary = {
  id: string;
  subjectId: string | null;
  title: string;
  body: string;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
};

export async function listNotes(subjectId?: string | null, q?: string) {
  const params = new URLSearchParams();
  if (subjectId) params.set("subjectId", subjectId);
  if (q) params.set("q", q);
  const suffix = params.toString() ? `?${params.toString()}` : "";
  return api<{ notes: NoteSummary[] }>(`/api/notes${suffix}`);
}

export async function getNote(id: string) {
  return api<{ note: NoteSummary }>(`/api/notes/${encodeURIComponent(id)}`);
}

export async function createNote(input: { title: string; body?: string; subjectId?: string | null; pinned?: boolean }) {
  return api<{ note: NoteSummary }>(`/api/notes`, { method: "POST", body: input });
}

export async function updateNote(id: string, patch: { title?: string; body?: string; subjectId?: string | null; pinned?: boolean }) {
  return api<{ note: NoteSummary }>(`/api/notes/${encodeURIComponent(id)}`, { method: "PATCH", body: patch });
}

export async function deleteNote(id: string) {
  return api<{ ok: true }>(`/api/notes/${encodeURIComponent(id)}`, { method: "DELETE" });
}