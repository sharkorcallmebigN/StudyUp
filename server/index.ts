import express, { type NextFunction, type Request, type RequestHandler, type Response } from "express";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import { createDb } from "./db";
import { SCHEMA_SQL } from "./schema";

/* ------------------------------------------------------------------ */
/* Database                                                            */
/* ------------------------------------------------------------------ */

const ROOT = path.resolve(import.meta.dir, "..");
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, "data");
const db = await createDb(DATA_DIR);

await db.exec(SCHEMA_SQL);

// Lightweight migration for databases created before monthly goals existed.
const userColumns = (await db.query("PRAGMA table_info(users)").all()) as unknown as { name: string }[];
if (!userColumns.some((c) => c.name === "monthly_goal_minutes")) {
  await db.exec("ALTER TABLE users ADD COLUMN monthly_goal_minutes INTEGER NOT NULL DEFAULT 3600");
}

console.log(`StudyUp database: ${db.kind === "turso" ? "hosted Turso" : "local SQLite"}`);

/* ------------------------------------------------------------------ */
/* Types and row mappers                                               */
/* ------------------------------------------------------------------ */

type UserRow = {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  daily_goal_minutes: number;
  weekly_goal_minutes: number;
  monthly_goal_minutes: number;
  created_at: string;
};

type TaskRow = {
  id: string;
  title: string;
  type: string;
  subjectId: string | null;
  dueDate: string | null;
  priority: string;
  completed: number;
  completedAt: string | null;
  createdAt: string;
};

type EventRow = {
  id: string;
  user_id: string;
  title: string;
  type: string;
  subject_id: string | null;
  date: string;
  start_time: string | null;
  end_time: string | null;
  duration_minutes: number | null;
  notes: string;
  completed: number;
  created_at: string;
  updated_at: string;
};

type SessionRow = {
  id: string;
  subjectId: string | null;
  calendarEventId: string | null;
  startedAt: string;
  endedAt: string;
  durationSeconds: number;
  mode: string;
};

declare global {
  namespace Express {
    interface Request {
      user?: UserRow;
    }
  }
}

const SUBJECT_COLS = "id, name, color, weekly_goal_minutes AS weeklyGoalMinutes, created_at AS createdAt";
const SESSION_COLS =
  "id, subject_id AS subjectId, calendar_event_id AS calendarEventId, started_at AS startedAt, ended_at AS endedAt, duration_seconds AS durationSeconds, mode";
const EVENT_COLS =
  "id, title, type, subject_id AS subjectId, date, start_time AS startTime, end_time AS endTime, duration_minutes AS durationMinutes, notes, completed, created_at AS createdAt";
const TASK_COLS =
  "id, title, type, subject_id AS subjectId, due_date AS dueDate, priority, completed, completed_at AS completedAt, created_at AS createdAt";

function publicUser(row: UserRow) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    dailyGoalMinutes: row.daily_goal_minutes,
    weeklyGoalMinutes: row.weekly_goal_minutes,
    monthlyGoalMinutes: row.monthly_goal_minutes,
    createdAt: row.created_at,
  };
}

function eventOut(row: EventRow) {
  return {
    id: row.id,
    title: row.title,
    type: row.type,
    subjectId: row.subject_id,
    date: row.date,
    startTime: row.start_time,
    endTime: row.end_time,
    durationMinutes: row.duration_minutes,
    notes: row.notes,
    completed: Boolean(row.completed),
    createdAt: row.created_at,
  };
}

function mapTasks(rows: TaskRow[]) {
  return rows.map((t) => ({ ...t, completed: Boolean(t.completed) }));
}

async function getUserRow(userId: string) {
  return (await db.query("SELECT * FROM users WHERE id = ?").get(userId)) as UserRow | null;
}

async function getSessionRow(userId: string, id: string) {
  return (await db.query(`SELECT ${SESSION_COLS} FROM study_sessions WHERE id = ? AND user_id = ?`).get(id, userId)) as SessionRow | null;
}

async function getEventRow(userId: string, id: string) {
  return (await db.query("SELECT * FROM calendar_events WHERE id = ? AND user_id = ?").get(id, userId)) as EventRow | null;
}

/* ------------------------------------------------------------------ */
/* Small validators                                                    */
/* ------------------------------------------------------------------ */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const HEX_RE = /^#[0-9a-fA-F]{6}$/;

function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text || text.length > max) return null;
  return text;
}

function intInRange(value: unknown, min: number, max: number): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(n) || n < min || n > max) return null;
  return n;
}

function isDateKey(value: unknown): value is string {
  if (typeof value !== "string" || !DATE_RE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function isTime(value: unknown): value is string {
  return typeof value === "string" && TIME_RE.test(value);
}

async function resolveSubject(userId: string, value: unknown): Promise<string | null | undefined> {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string") return undefined;
  const owned = (await db.query("SELECT id FROM subjects WHERE id = ? AND user_id = ?").get(value, userId)) as { id: string } | null;
  return owned ? owned.id : undefined;
}

function shiftDate(key: string, days: number) {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function clampOffset(value: unknown) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(-900, Math.min(900, Math.round(n)));
}

/* ------------------------------------------------------------------ */
/* Auth helpers                                                        */
/* ------------------------------------------------------------------ */

const COOKIE_NAME = "lockd_session";
const SESSION_DAYS = 30;

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function getCookie(header: string | undefined, name: string) {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

function isSecureRequest(req: Request) {
  return req.secure || req.headers["x-forwarded-proto"] === "https";
}

function paramId(req: Request): string {
  const value = req.params.id;
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

async function startLoginSession(userId: string, req: Request, res: Response) {
  const token = randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await db.query("DELETE FROM auth_sessions WHERE expires_at <= ?").run(new Date().toISOString());
  await db.query("INSERT INTO auth_sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)").run(
    hashToken(token),
    userId,
    expires.toISOString(),
    new Date().toISOString(),
  );
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureRequest(req),
    maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000,
    path: "/",
  });
}

const requireAuth: RequestHandler = async (req, res, next) => {
  const token = getCookie(req.headers.cookie, COOKIE_NAME);
  if (!token) {
    res.status(401).json({ error: "Please sign in to continue." });
    return;
  }
  const row = (await db
    .query("SELECT u.* FROM auth_sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?")
    .get(hashToken(token), new Date().toISOString())) as UserRow | null;
  if (!row) {
    res.clearCookie(COOKIE_NAME, { path: "/" });
    res.status(401).json({ error: "Your session has expired. Please sign in again." });
    return;
  }
  req.user = row;
  next();
};

/* ------------------------------------------------------------------ */
/* Bootstrap                                                           */
/* ------------------------------------------------------------------ */

const DEFAULT_AI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai";
const DEFAULT_AI_MODELS = [
  "gemini-3.1-flash-lite",
  "gemini-3.5-flash-lite",
  "gemini-3.5-flash",
  "gemini-3.6-flash",
  "gemini-3.7-flash",
  "gemini-3.8-flash",
  "gemini-3-flash-preview",
  "gemma-4-31b-it",
];

function aiKey() {
  return (process.env.AI_API_KEY || "").trim();
}
function aiBaseUrl() {
  return (process.env.AI_BASE_URL || DEFAULT_AI_BASE_URL).trim().replace(/\/+$/, "");
}
function aiModel() {
  return (process.env.AI_MODEL || "").trim() || DEFAULT_AI_MODELS[0];
}
function aiFallbackModels() {
  const raw = (process.env.AI_FALLBACK_MODELS || "").trim();
  if (!raw) return DEFAULT_AI_MODELS;
  return raw
    .split(",")
    .map((model) => model.trim())
    .filter(Boolean);
}
function aiCandidates() {
  // Always try the primary model first for each new message.
  return Array.from(new Set([aiModel(), ...aiFallbackModels()]));
}

async function buildBootstrap(userId: string) {
  const user = await getUserRow(userId);
  if (!user) return null;
  const subjects = await db.query(`SELECT ${SUBJECT_COLS} FROM subjects WHERE user_id = ? ORDER BY created_at ASC`).all(userId);
  const tasks = mapTasks(
    (await db.query(`SELECT ${TASK_COLS} FROM tasks WHERE user_id = ? ORDER BY created_at DESC`).all(userId)) as unknown as TaskRow[],
  );
  const sessions = (await db
    .query(`SELECT ${SESSION_COLS} FROM study_sessions WHERE user_id = ? ORDER BY ended_at DESC`)
    .all(userId)) as unknown as SessionRow[];
  const events = (
    (await db.query(`SELECT ${EVENT_COLS} FROM calendar_events WHERE user_id = ? ORDER BY date ASC, start_time ASC`).all(userId)) as unknown as (Omit<
      ReturnType<typeof eventOut>,
      "completed"
    > & { completed: number })[]
  ).map((e) => ({ ...e, completed: Boolean(e.completed) }));
  return {
    user: publicUser(user),
    subjects,
    tasks,
    sessions,
    events,
    ai: { configured: Boolean(aiKey()), model: aiModel() },
  };
}

/* ------------------------------------------------------------------ */
/* App and auth routes                                                 */
/* ------------------------------------------------------------------ */

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, name: "StudyUp", storage: db.kind });
});

app.post("/api/auth/register", async (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const name = cleanText(body.name, 60);
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!name) return void res.status(400).json({ error: "Please enter your name." });
  if (!EMAIL_RE.test(email) || email.length > 254) return void res.status(400).json({ error: "Please enter a valid email address." });
  if (password.length < 8 || password.length > 128) return void res.status(400).json({ error: "Password must be at least 8 characters." });
  const existing = await db.query("SELECT id FROM users WHERE email = ?").get(email);
  if (existing) return void res.status(409).json({ error: "An account with this email already exists." });

  const id = randomUUID();
  const hash = await Bun.password.hash(password);
  await db
    .query("INSERT INTO users (id, name, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(id, name, email, hash, new Date().toISOString());
  await startLoginSession(id, req, res);
  res.status(201).json(await buildBootstrap(id));
});

app.post("/api/auth/login", async (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const user = (await db.query("SELECT * FROM users WHERE email = ?").get(email)) as UserRow | null;
  const valid = user ? await Bun.password.verify(password, user.password_hash) : false;
  if (!user || !valid) return void res.status(401).json({ error: "Email or password is incorrect." });
  await startLoginSession(user.id, req, res);
  res.json(await buildBootstrap(user.id));
});

app.post("/api/auth/logout", async (req, res) => {
  const token = getCookie(req.headers.cookie, COOKIE_NAME);
  if (token) await db.query("DELETE FROM auth_sessions WHERE token_hash = ?").run(hashToken(token));
  res.clearCookie(COOKIE_NAME, { path: "/" });
  res.json({ ok: true });
});

app.get("/api/auth/me", requireAuth, async (req, res) => {
  res.json(await buildBootstrap(req.user!.id));
});

app.patch("/api/settings", requireAuth, async (req, res) => {
  const user = req.user!;
  const body = (req.body ?? {}) as Record<string, unknown>;
  const name = body.name !== undefined ? cleanText(body.name, 60) : user.name;
  const daily = body.dailyGoalMinutes !== undefined ? intInRange(body.dailyGoalMinutes, 5, 1440) : user.daily_goal_minutes;
  const weekly = body.weeklyGoalMinutes !== undefined ? intInRange(body.weeklyGoalMinutes, 30, 10080) : user.weekly_goal_minutes;
  const monthly = body.monthlyGoalMinutes !== undefined ? intInRange(body.monthlyGoalMinutes, 60, 45000) : user.monthly_goal_minutes;
  if (!name) return void res.status(400).json({ error: "Please enter a valid name." });
  if (daily === null || weekly === null || monthly === null) {
    return void res.status(400).json({ error: "Goals must be within the allowed range." });
  }
  await db
    .query("UPDATE users SET name = ?, daily_goal_minutes = ?, weekly_goal_minutes = ?, monthly_goal_minutes = ? WHERE id = ?")
    .run(name, daily, weekly, monthly, user.id);
  res.json({ user: publicUser((await getUserRow(user.id))!) });
});

/* ------------------------------------------------------------------ */
/* Subjects                                                            */
/* ------------------------------------------------------------------ */

app.post("/api/subjects", requireAuth, async (req, res) => {
  const userId = req.user!.id;
  const body = (req.body ?? {}) as Record<string, unknown>;
  const name = cleanText(body.name, 60);
  const color = typeof body.color === "string" && HEX_RE.test(body.color) ? body.color : "#FFC233";
  const goal = body.weeklyGoalMinutes !== undefined ? intInRange(body.weeklyGoalMinutes, 1, 10080) : 180;
  if (!name) return void res.status(400).json({ error: "Subject name is required." });
  if (goal === null) return void res.status(400).json({ error: "Subject goal must be between 1 minute and 168 hours." });
  const dup = await db.query("SELECT id FROM subjects WHERE user_id = ? AND name = ? COLLATE NOCASE").get(userId, name);
  if (dup) return void res.status(409).json({ error: "You already have a subject with this name." });
  const id = randomUUID();
  await db
    .query("INSERT INTO subjects (id, user_id, name, color, weekly_goal_minutes, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .run(id, userId, name, color, goal, new Date().toISOString());
  const subject = await db.query(`SELECT ${SUBJECT_COLS} FROM subjects WHERE id = ?`).get(id);
  res.status(201).json(subject);
});

app.patch("/api/subjects/:id", requireAuth, async (req, res) => {
  const userId = req.user!.id;
  const current = (await db.query("SELECT * FROM subjects WHERE id = ? AND user_id = ?").get(paramId(req), userId)) as
    | { id: string; name: string; color: string; weekly_goal_minutes: number }
    | null;
  if (!current) return void res.status(404).json({ error: "Subject not found." });
  const body = (req.body ?? {}) as Record<string, unknown>;
  const name = body.name !== undefined ? cleanText(body.name, 60) : current.name;
  const color = body.color !== undefined ? (typeof body.color === "string" && HEX_RE.test(body.color) ? body.color : null) : current.color;
  const goal = body.weeklyGoalMinutes !== undefined ? intInRange(body.weeklyGoalMinutes, 1, 10080) : current.weekly_goal_minutes;
  if (!name) return void res.status(400).json({ error: "Subject name is required." });
  if (!color) return void res.status(400).json({ error: "Choose a valid color." });
  if (goal === null) return void res.status(400).json({ error: "Subject goal must be between 1 minute and 168 hours." });
  const dup = await db
    .query("SELECT id FROM subjects WHERE user_id = ? AND name = ? COLLATE NOCASE AND id != ?")
    .get(userId, name, current.id);
  if (dup) return void res.status(409).json({ error: "You already have a subject with this name." });
  await db
    .query("UPDATE subjects SET name = ?, color = ?, weekly_goal_minutes = ? WHERE id = ? AND user_id = ?")
    .run(name, color, goal, current.id, userId);
  res.json(await db.query(`SELECT ${SUBJECT_COLS} FROM subjects WHERE id = ?`).get(current.id));
});

app.delete("/api/subjects/:id", requireAuth, async (req, res) => {
  const result = await db.query("DELETE FROM subjects WHERE id = ? AND user_id = ?").run(paramId(req), req.user!.id);
  if (!result.changes) return void res.status(404).json({ error: "Subject not found." });
  res.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* Tasks                                                               */
/* ------------------------------------------------------------------ */

const TASK_TYPES = ["assignment", "homework", "revision"];
const PRIORITIES = ["low", "medium", "high"];

app.post("/api/tasks", requireAuth, async (req, res) => {
  const userId = req.user!.id;
  const body = (req.body ?? {}) as Record<string, unknown>;
  const title = cleanText(body.title, 200);
  const type = typeof body.type === "string" && TASK_TYPES.includes(body.type) ? body.type : "assignment";
  const priority = typeof body.priority === "string" && PRIORITIES.includes(body.priority) ? body.priority : "medium";
  const subjectId = await resolveSubject(userId, body.subjectId);
  const dueDate = body.dueDate === null || body.dueDate === undefined || body.dueDate === "" ? null : body.dueDate;
  if (!title) return void res.status(400).json({ error: "Task title is required." });
  if (subjectId === undefined) return void res.status(400).json({ error: "That subject does not exist." });
  if (dueDate !== null && !isDateKey(dueDate)) return void res.status(400).json({ error: "Enter a valid due date." });
  const id = randomUUID();
  const now = new Date().toISOString();
  await db
    .query(
      `INSERT INTO tasks (id, user_id, title, type, subject_id, due_date, priority, completed, completed_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)`,
    )
    .run(id, userId, title, type, subjectId, dueDate, priority, now, now);
  const task = (await db.query(`SELECT ${TASK_COLS} FROM tasks WHERE id = ?`).get(id)) as TaskRow;
  res.status(201).json({ ...task, completed: Boolean(task.completed) });
});

app.patch("/api/tasks/:id", requireAuth, async (req, res) => {
  const userId = req.user!.id;
  const current = (await db.query("SELECT * FROM tasks WHERE id = ? AND user_id = ?").get(paramId(req), userId)) as
    | { id: string; title: string; type: string; subject_id: string | null; due_date: string | null; priority: string; completed: number; completed_at: string | null }
    | null;
  if (!current) return void res.status(404).json({ error: "Task not found." });
  const body = (req.body ?? {}) as Record<string, unknown>;
  const title = body.title !== undefined ? cleanText(body.title, 200) : current.title;
  const type = body.type !== undefined ? (typeof body.type === "string" && TASK_TYPES.includes(body.type) ? body.type : null) : current.type;
  const priority = body.priority !== undefined ? (typeof body.priority === "string" && PRIORITIES.includes(body.priority) ? body.priority : null) : current.priority;
  let subjectId: string | null | undefined = current.subject_id;
  if (body.subjectId !== undefined) subjectId = await resolveSubject(userId, body.subjectId);
  let dueDate: string | null = current.due_date;
  if (body.dueDate !== undefined) {
    if (body.dueDate === null || body.dueDate === "") dueDate = null;
    else if (isDateKey(body.dueDate)) dueDate = body.dueDate;
    else return void res.status(400).json({ error: "Enter a valid due date." });
  }
  if (!title) return void res.status(400).json({ error: "Task title is required." });
  if (!type) return void res.status(400).json({ error: "Choose a valid task type." });
  if (!priority) return void res.status(400).json({ error: "Choose a valid priority." });
  if (subjectId === undefined) return void res.status(400).json({ error: "That subject does not exist." });
  const completed = body.completed !== undefined ? Boolean(body.completed) : Boolean(current.completed);
  const completedAt = completed ? (current.completed ? current.completed_at : new Date().toISOString()) : null;
  await db
    .query(
      `UPDATE tasks SET title = ?, type = ?, subject_id = ?, due_date = ?, priority = ?, completed = ?, completed_at = ?, updated_at = ?
     WHERE id = ? AND user_id = ?`,
    )
    .run(title, type, subjectId, dueDate, priority, completed ? 1 : 0, completedAt, new Date().toISOString(), current.id, userId);
  const task = (await db.query(`SELECT ${TASK_COLS} FROM tasks WHERE id = ?`).get(current.id)) as TaskRow;
  res.json({ ...task, completed: Boolean(task.completed) });
});

app.delete("/api/tasks/:id", requireAuth, async (req, res) => {
  const result = await db.query("DELETE FROM tasks WHERE id = ? AND user_id = ?").run(paramId(req), req.user!.id);
  if (!result.changes) return void res.status(404).json({ error: "Task not found." });
  res.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* Study sessions                                                      */
/* ------------------------------------------------------------------ */

app.post("/api/sessions", requireAuth, async (req, res) => {
  const userId = req.user!.id;
  const body = (req.body ?? {}) as Record<string, unknown>;
  const subjectId = await resolveSubject(userId, body.subjectId);
  if (!subjectId) return void res.status(400).json({ error: "Choose a subject for this study session." });
  const duration = intInRange(body.durationSeconds, 1, 172800);
  if (duration === null) return void res.status(400).json({ error: "Session duration is not valid." });
  const mode = body.mode === "pomodoro" ? "pomodoro" : "stopwatch";
  const endRaw = typeof body.endedAt === "string" ? new Date(body.endedAt) : new Date();
  if (Number.isNaN(endRaw.getTime())) return void res.status(400).json({ error: "Session end time is not valid." });
  const startRaw = typeof body.startedAt === "string" ? new Date(body.startedAt) : endRaw;
  if (Number.isNaN(startRaw.getTime())) return void res.status(400).json({ error: "Session start time is not valid." });
  const endedAt = endRaw.getTime() > Date.now() + 60000 ? new Date() : endRaw;
  const startedAt = startRaw.getTime() > endedAt.getTime() ? endedAt : startRaw;
  const wallSeconds = (endedAt.getTime() - startedAt.getTime()) / 1000;
  if (wallSeconds + 5 < duration) return void res.status(400).json({ error: "Session length does not match its time range." });
  const id = randomUUID();
  await db
    .query(
      `INSERT INTO study_sessions (id, user_id, subject_id, calendar_event_id, started_at, ended_at, duration_seconds, mode, created_at)
     VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?)`,
    )
    .run(id, userId, subjectId, startedAt.toISOString(), endedAt.toISOString(), duration, mode, new Date().toISOString());
  res.status(201).json(await getSessionRow(userId, id));
});

app.delete("/api/sessions/:id", requireAuth, async (req, res) => {
  const result = await db.query("DELETE FROM study_sessions WHERE id = ? AND user_id = ?").run(paramId(req), req.user!.id);
  if (!result.changes) return void res.status(404).json({ error: "Session not found." });
  res.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* Calendar events                                                     */
/* ------------------------------------------------------------------ */

const EVENT_TYPES = ["exam", "study", "deadline", "other"];

async function createLinkedSession(userId: string, ev: EventRow, offsetRaw: unknown): Promise<SessionRow> {
  const offset = clampOffset(offsetRaw);
  const [y, m, d] = ev.date.split("-").map(Number);
  const [hh, mm] = (ev.start_time || "09:00").split(":").map(Number);
  const startMs = Date.UTC(y, m - 1, d, hh, mm) + offset * 60000;
  const minutes = ev.duration_minutes || 60;
  const id = randomUUID();
  await db
    .query(
      `INSERT INTO study_sessions (id, user_id, subject_id, calendar_event_id, started_at, ended_at, duration_seconds, mode, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'scheduled', ?)`,
    )
    .run(
      id,
      userId,
      ev.subject_id,
      ev.id,
      new Date(startMs).toISOString(),
      new Date(startMs + minutes * 60000).toISOString(),
      minutes * 60,
      new Date().toISOString(),
    );
  return (await getSessionRow(userId, id))!;
}

app.post("/api/events", requireAuth, async (req, res) => {
  const userId = req.user!.id;
  const body = (req.body ?? {}) as Record<string, unknown>;
  const title = cleanText(body.title, 160);
  const type = typeof body.type === "string" && EVENT_TYPES.includes(body.type) ? body.type : "other";
  const subjectId = await resolveSubject(userId, body.subjectId);
  if (!title) return void res.status(400).json({ error: "Event title is required." });
  if (subjectId === undefined) return void res.status(400).json({ error: "That subject does not exist." });
  if (type === "study" && !subjectId) return void res.status(400).json({ error: "Choose a subject for a study session." });
  if (!isDateKey(body.date)) return void res.status(400).json({ error: "Choose a valid date." });
  const startTime = body.startTime === null || body.startTime === undefined || body.startTime === "" ? null : isTime(body.startTime) ? body.startTime : undefined;
  const endTime = body.endTime === null || body.endTime === undefined || body.endTime === "" ? null : isTime(body.endTime) ? body.endTime : undefined;
  if (startTime === undefined || endTime === undefined) return void res.status(400).json({ error: "Enter valid times." });
  let durationMinutes: number | null = null;
  if (type === "study") {
    durationMinutes = intInRange(body.durationMinutes, 5, 720);
    if (durationMinutes === null) return void res.status(400).json({ error: "Study duration must be between 5 minutes and 12 hours." });
  }
  const notes = typeof body.notes === "string" ? body.notes.trim().slice(0, 1000) : "";
  const completed = type === "study" && body.completed === true;
  const now = new Date().toISOString();
  const id = randomUUID();
  await db
    .query(
      `INSERT INTO calendar_events (id, user_id, title, type, subject_id, date, start_time, end_time, duration_minutes, notes, completed, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(id, userId, title, type, subjectId, body.date, startTime, endTime, durationMinutes, notes, completed ? 1 : 0, now, now);
  const ev = (await getEventRow(userId, id))!;
  let linkedSession: SessionRow | null = null;
  if (completed) linkedSession = await createLinkedSession(userId, ev, body.timezoneOffsetMinutes);
  res.status(201).json({ event: eventOut(ev), linkedSession });
});

app.patch("/api/events/:id", requireAuth, async (req, res) => {
  const userId = req.user!.id;
  const current = await getEventRow(userId, paramId(req));
  if (!current) return void res.status(404).json({ error: "Event not found." });
  const body = (req.body ?? {}) as Record<string, unknown>;
  const title = body.title !== undefined ? cleanText(body.title, 160) : current.title;
  const type = body.type !== undefined ? (typeof body.type === "string" && EVENT_TYPES.includes(body.type) ? body.type : null) : current.type;
  if (!title) return void res.status(400).json({ error: "Event title is required." });
  if (!type) return void res.status(400).json({ error: "Choose a valid event type." });
  let subjectId: string | null | undefined = current.subject_id;
  if (body.subjectId !== undefined) subjectId = await resolveSubject(userId, body.subjectId);
  if (subjectId === undefined) return void res.status(400).json({ error: "That subject does not exist." });
  if (type === "study" && !subjectId) return void res.status(400).json({ error: "Choose a subject for a study session." });
  const date = body.date !== undefined ? body.date : current.date;
  if (!isDateKey(date)) return void res.status(400).json({ error: "Choose a valid date." });
  let startTime: string | null = current.start_time;
  if (body.startTime !== undefined) {
    if (body.startTime === null || body.startTime === "") startTime = null;
    else if (isTime(body.startTime)) startTime = body.startTime;
    else return void res.status(400).json({ error: "Enter a valid start time." });
  }
  let endTime: string | null = current.end_time;
  if (body.endTime !== undefined) {
    if (body.endTime === null || body.endTime === "") endTime = null;
    else if (isTime(body.endTime)) endTime = body.endTime;
    else return void res.status(400).json({ error: "Enter a valid end time." });
  }
  let durationMinutes: number | null = type === "study" ? current.duration_minutes ?? 60 : null;
  if (type === "study" && body.durationMinutes !== undefined) {
    const parsed = intInRange(body.durationMinutes, 5, 720);
    if (parsed === null) return void res.status(400).json({ error: "Study duration must be between 5 minutes and 12 hours." });
    durationMinutes = parsed;
  }
  const notes = body.notes !== undefined ? (typeof body.notes === "string" ? body.notes.trim().slice(0, 1000) : "") : current.notes;
  let completed = body.completed !== undefined ? Boolean(body.completed) : Boolean(current.completed);
  if (type !== "study") completed = false;

  await db
    .query(
      `UPDATE calendar_events SET title = ?, type = ?, subject_id = ?, date = ?, start_time = ?, end_time = ?, duration_minutes = ?, notes = ?, completed = ?, updated_at = ?
     WHERE id = ? AND user_id = ?`,
    )
    .run(title, type, subjectId, date, startTime, endTime, durationMinutes, notes, completed ? 1 : 0, new Date().toISOString(), current.id, userId);

  await db.query("DELETE FROM study_sessions WHERE calendar_event_id = ? AND user_id = ?").run(current.id, userId);
  const ev = (await getEventRow(userId, current.id))!;
  const linkedSession = type === "study" && completed ? await createLinkedSession(userId, ev, body.timezoneOffsetMinutes) : null;
  res.json({ event: eventOut(ev), linkedSession });
});

app.delete("/api/events/:id", requireAuth, async (req, res) => {
  const result = await db.query("DELETE FROM calendar_events WHERE id = ? AND user_id = ?").run(paramId(req), req.user!.id);
  if (!result.changes) return void res.status(404).json({ error: "Event not found." });
  res.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* AI assistant                                                        */
/* ------------------------------------------------------------------ */

type CoachSnapshot = {
  today: string;
  todayMinutes: number;
  weekMinutes: number;
  monthMinutes: number;
  avgDailyMinutes30: number;
  weekStart: string;
  monthLabel: string;
  streak: { current: number; longest: number };
  goals: { dailyMinutes: number; weeklyMinutes: number; monthlyMinutes: number };
  totalHours: number;
  totalSessions: number;
  completedTasks: number;
  openTasks: number;
  subjects: { name: string; weeklyGoalMinutes: number; totalMinutes: number; thisWeekMinutes: number }[];
  overdue: { title: string; subject: string; dueDate: string }[];
  upcomingTasks: { title: string; type: string; subject: string; dueDate: string; priority: string }[];
  upcomingEvents: { title: string; type: string; subject: string; date: string; startTime: string | null }[];
};

function round1(n: number) {
  return Math.round(n * 10) / 10;
}

async function buildCoachSnapshot(userId: string, offsetRaw: unknown): Promise<CoachSnapshot> {
  const user = (await getUserRow(userId))!;
  const offset = clampOffset(offsetRaw);
  const now = new Date();
  const todayKey = new Date(now.getTime() - offset * 60000).toISOString().slice(0, 10);
  const dow = new Date(`${todayKey}T00:00:00Z`).getUTCDay();
  const weekStart = shiftDate(todayKey, -((dow + 6) % 7));
  const monthLabel = todayKey.slice(0, 7);

  const sessions = (await db
    .query("SELECT subject_id, ended_at, duration_seconds FROM study_sessions WHERE user_id = ?")
    .all(userId)) as unknown as {
    subject_id: string | null;
    ended_at: string;
    duration_seconds: number;
  }[];
  const dayTotals = new Map<string, number>();
  const subjectTotals = new Map<string, { total: number; week: number }>();
  let totalSeconds = 0;
  let weekSeconds = 0;
  let monthSeconds = 0;
  let todaySeconds = 0;
  let last30Seconds = 0;
  const start30 = shiftDate(todayKey, -29);

  for (const s of sessions) {
    const key = new Date(new Date(s.ended_at).getTime() - offset * 60000).toISOString().slice(0, 10);
    dayTotals.set(key, (dayTotals.get(key) ?? 0) + s.duration_seconds);
    totalSeconds += s.duration_seconds;
    if (key === todayKey) todaySeconds += s.duration_seconds;
    if (key >= weekStart && key <= todayKey) weekSeconds += s.duration_seconds;
    if (key.startsWith(monthLabel)) monthSeconds += s.duration_seconds;
    if (key >= start30 && key <= todayKey) last30Seconds += s.duration_seconds;
    const sid = s.subject_id ?? "__none";
    const bucket = subjectTotals.get(sid) ?? { total: 0, week: 0 };
    bucket.total += s.duration_seconds;
    if (key >= weekStart && key <= todayKey) bucket.week += s.duration_seconds;
    subjectTotals.set(sid, bucket);
  }

  const dayKeys = [...dayTotals.keys()].filter((k) => (dayTotals.get(k) ?? 0) > 0).sort();
  let cursor = dayKeys.includes(todayKey) ? todayKey : dayKeys.includes(shiftDate(todayKey, -1)) ? shiftDate(todayKey, -1) : null;
  let current = 0;
  while (cursor && dayKeys.includes(cursor)) {
    current += 1;
    cursor = shiftDate(cursor, -1);
  }
  let longest = 0;
  let run = 0;
  let previous: string | null = null;
  for (const key of dayKeys) {
    run = previous && shiftDate(previous, 1) === key ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = key;
  }

  const subjectRows = (await db
    .query("SELECT id, name, weekly_goal_minutes FROM subjects WHERE user_id = ? ORDER BY created_at ASC")
    .all(userId)) as unknown as {
    id: string;
    name: string;
    weekly_goal_minutes: number;
  }[];
  const subjectNames = new Map(subjectRows.map((s) => [s.id, s.name]));
  const subjects = subjectRows.map((s) => {
    const bucket = subjectTotals.get(s.id) ?? { total: 0, week: 0 };
    return {
      name: s.name,
      weeklyGoalMinutes: s.weekly_goal_minutes,
      totalMinutes: Math.round(bucket.total / 60),
      thisWeekMinutes: Math.round(bucket.week / 60),
    };
  });

  const tasks = (await db
    .query("SELECT title, type, subject_id, due_date, priority, completed FROM tasks WHERE user_id = ?")
    .all(userId)) as unknown as {
    title: string;
    type: string;
    subject_id: string | null;
    due_date: string | null;
    priority: string;
    completed: number;
  }[];
  const incomplete = tasks.filter((t) => !t.completed);
  const overdue = incomplete
    .filter((t) => t.due_date && t.due_date < todayKey)
    .sort((a, b) => (a.due_date! < b.due_date! ? -1 : 1))
    .slice(0, 8)
    .map((t) => ({ title: t.title, subject: t.subject_id ? subjectNames.get(t.subject_id) ?? "General" : "General", dueDate: t.due_date! }));
  const upcomingTasks = incomplete
    .filter((t) => t.due_date && t.due_date >= todayKey)
    .sort((a, b) => (a.due_date! < b.due_date! ? -1 : 1))
    .slice(0, 8)
    .map((t) => ({
      title: t.title,
      type: t.type,
      subject: t.subject_id ? subjectNames.get(t.subject_id) ?? "General" : "General",
      dueDate: t.due_date!,
      priority: t.priority,
    }));

  const events = (await db
    .query("SELECT title, type, subject_id, date, start_time FROM calendar_events WHERE user_id = ? AND date >= ? AND NOT (type = 'study' AND completed = 1) ORDER BY date ASC LIMIT 8")
    .all(userId, todayKey)) as unknown as {
    title: string;
    type: string;
    subject_id: string | null;
    date: string;
    start_time: string | null;
  }[];
  const upcomingEvents = events.map((e) => ({
    title: e.title,
    type: e.type,
    subject: e.subject_id ? subjectNames.get(e.subject_id) ?? "General" : "General",
    date: e.date,
    startTime: e.start_time,
  }));

  return {
    today: todayKey,
    todayMinutes: Math.round(todaySeconds / 60),
    weekMinutes: Math.round(weekSeconds / 60),
    monthMinutes: Math.round(monthSeconds / 60),
    avgDailyMinutes30: Math.round(last30Seconds / 60 / 30),
    weekStart,
    monthLabel,
    streak: { current, longest },
    goals: { dailyMinutes: user.daily_goal_minutes, weeklyMinutes: user.weekly_goal_minutes, monthlyMinutes: user.monthly_goal_minutes },
    totalHours: round1(totalSeconds / 3600),
    totalSessions: sessions.length,
    completedTasks: tasks.filter((t) => t.completed).length,
    openTasks: incomplete.length,
    subjects,
    overdue,
    upcomingTasks,
    upcomingEvents,
  };
}

function minsText(minutes: number) {
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

function localCoachReply(message: string, s: CoachSnapshot): string {
  const lower = message.toLowerCase();
  const prettyDate = (key: string) =>
    new Date(`${key}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
  const dailyPct = s.goals.dailyMinutes ? Math.round((s.todayMinutes / s.goals.dailyMinutes) * 100) : 0;
  const weekPct = s.goals.weeklyMinutes ? Math.round((s.weekMinutes / s.goals.weeklyMinutes) * 100) : 0;
  const weakSubject = [...s.subjects]
    .map((sub) => ({ ...sub, ratio: sub.weeklyGoalMinutes ? sub.thisWeekMinutes / sub.weeklyGoalMinutes : 0 }))
    .sort((a, b) => a.ratio - b.ratio)[0];
  const focus = weakSubject
    ? `**${weakSubject.name}** has the most room for progress this week (${minsText(weakSubject.thisWeekMinutes)} of a ${minsText(weakSubject.weeklyGoalMinutes)} weekly goal).`
    : "Add a subject in StudyUp so I can point you to the best next topic.";
  const nextTask = s.overdue[0] ?? s.upcomingTasks[0];
  const nextEvent = s.upcomingEvents[0];

  if (/plan|schedule|today|week|organi[sz]e|routine|what should i (do|study)|priorit/.test(lower)) {
    const lines = [
      "**Your focus plan**",
      "",
      `You have studied ${minsText(s.todayMinutes)} today (${dailyPct}% of your daily goal) and ${minsText(s.weekMinutes)} this week (${weekPct}% of your weekly goal).`,
      "",
    ];
    let step = 1;
    if (s.overdue.length > 0) {
      lines.push(`${step++}. **Clear an overdue item first.** ${s.overdue.map((t) => `"${t.title}" (${t.subject})`).join(", ")}.`);
    }
    lines.push(`${step++}. **Give your next focus block to ${weakSubject ? weakSubject.name : "your priority subject"}.** ${focus}`);
    if (nextTask) {
      const due = s.overdue[0] === nextTask ? `it was due ${prettyDate(nextTask.dueDate)}` : `it is due ${prettyDate(nextTask.dueDate)}`;
      lines.push(`${step++}. **Make the next task concrete.** Start "${nextTask.title}" (${nextTask.subject}); ${due}.`);
    }
    if (nextEvent) {
      lines.push(`${step++}. **Prepare for ${nextEvent.title}.** It is on ${prettyDate(nextEvent.date)}${nextEvent.startTime ? ` at ${nextEvent.startTime}` : ""}.`);
    }
    lines.push("", "Use a 25-minute Pomodoro block to start. End the session in StudyUp so your progress updates.");
    return lines.join("\n");
  }

  if (/progress|how am i|how am i doing|stats|doing|analytics|report|productive|summary/.test(lower)) {
    const lines = [
      "**Your progress at a glance**",
      "",
      `- Today: **${minsText(s.todayMinutes)}** of ${minsText(s.goals.dailyMinutes)} (${dailyPct}%)`,
      `- This week: **${minsText(s.weekMinutes)}** of ${minsText(s.goals.weeklyMinutes)} (${weekPct}%)`,
      `- This month: **${minsText(s.monthMinutes)}** of ${minsText(s.goals.monthlyMinutes)}`,
      `- 30-day daily average: **${minsText(s.avgDailyMinutes30)}**`,
      `- Study streak: **${s.streak.current} day${s.streak.current === 1 ? "" : "s"}** (longest: ${s.streak.longest})`,
      `- Tasks: **${s.completedTasks} completed**, ${s.openTasks} open`,
      "",
      focus,
    ];
    if (s.overdue.length > 0) lines.push("", `You also have ${s.overdue.length} overdue task${s.overdue.length === 1 ? "" : "s"}. Start with "${s.overdue[0].title}".`);
    else if (s.todayMinutes < s.goals.dailyMinutes) lines.push("", `You need ${minsText(Math.max(0, s.goals.dailyMinutes - s.todayMinutes))} more today to reach your daily goal.`);
    return lines.join("\n");
  }

  if (/motivat|stuck|tired|overwhelm|procrastinat|focus|can't start|cant start|hard/.test(lower)) {
    const next = nextTask ? `"${nextTask.title}" for ${nextTask.subject}` : weakSubject ? `one short ${weakSubject.name} review` : "one small topic";
    return [
      "**Start smaller than you think you need to.**",
      "",
      `Pick ${next} and set the timer for just 10 minutes. You do not need to finish it. You only need to begin.`,
      "",
      `Your data says you have already built something: ${s.totalSessions} recorded session${s.totalSessions === 1 ? "" : "s"} and a current streak of ${s.streak.current} day${s.streak.current === 1 ? "" : "s"}. Add one small block today and let that be enough.`,
      "",
      "When the 10 minutes end, decide whether to continue. Most of the time, starting is the hard part.",
    ].join("\n");
  }

  return [
    "**Quick read on your studies**",
    "",
    `You have studied ${minsText(s.todayMinutes)} today and ${minsText(s.weekMinutes)} this week. Your current streak is ${s.streak.current} day${s.streak.current === 1 ? "" : "s"}.`,
    "",
    focus,
    "",
    "**Three useful next steps**",
    `1. ${s.overdue.length > 0 ? `Finish the overdue task "${s.overdue[0].title}".` : nextTask ? `Work on "${nextTask.title}" next (due ${prettyDate(nextTask.dueDate)}).` : "Add your next assignment so you can plan around it."}`,
    `2. ${s.overdue.length === 0 && s.todayMinutes < s.goals.dailyMinutes ? `Study for ${minsText(s.goals.dailyMinutes - s.todayMinutes)} to reach today's goal.` : "Protect one 25-minute focus block for your weakest subject this week."}`,
    "3. Ask me for a **study plan** or a **progress check** any time.",
    "",
    "_From Studily's built-in study guide._",
  ].join("\n");
}

type AIChatMessage = { role: string; content: string };

async function callAIModels<T = string>(
  messages: AIChatMessage[],
  options: { temperature?: number; maxTokens?: number; timeoutMs?: number; parse?: (content: string) => T } = {},
): Promise<T> {
  const key = aiKey();
  if (!key) throw new Error("AI provider is not configured.");
  const baseUrl = aiBaseUrl();
  const candidates = aiCandidates();
  const parse = options.parse ?? ((content: string) => content as T);
  let lastError = "No AI model is configured.";
  for (const model of candidates) {
    try {
      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model,
          temperature: options.temperature ?? 0.6,
          max_tokens: options.maxTokens ?? 800,
          messages,
        }),
        // Keep each model attempt short so one busy model cannot hold up the chat.
        signal: AbortSignal.timeout(options.timeoutMs ?? 15000),
      });
      if (!response.ok) {
        const text = await response.text().catch(() => "");
        const error = new Error(`model ${model} returned ${response.status}: ${text.slice(0, 300)}`) as Error & { status?: number };
        error.status = response.status;
        throw error;
      }
      const data = (await response.json()) as { choices?: { message?: { content?: unknown } }[] };
      const raw = data.choices?.[0]?.message?.content;
      const content = typeof raw === "string" ? raw : Array.isArray(raw) ? raw.map((p: { text?: string }) => p?.text ?? "").join("") : "";
      if (!content.trim()) throw new Error(`model ${model} returned an empty reply`);
      const parsed = parse(content.trim());
      if (model !== candidates[0]) {
        console.warn(`[ai] primary model ${candidates[0]} failed; fallback ${model} answered.`);
      }
      return parsed;
    } catch (error) {
      const status = (error as { status?: number }).status;
      const retryable = status === undefined || status === 429 || status === 404 || status >= 500;
      lastError = error instanceof Error ? error.message : String(error);
      if (!retryable) {
        console.error(`[ai] ${lastError}`);
        throw error;
      }
      const hasNext = candidates.indexOf(model) < candidates.length - 1;
      console.error(`[ai] ${lastError}${hasNext ? "; trying the next model" : ""}`);
    }
  }
  throw new Error(`All AI models failed. Last error: ${lastError}`);
}

function compactSnapshot(s: CoachSnapshot) {
  return {
    today: s.today,
    todayMinutes: s.todayMinutes,
    weekMinutes: s.weekMinutes,
    monthMinutes: s.monthMinutes,
    streak: s.streak,
    goals: s.goals,
    subjects: s.subjects.map((x) => ({ name: x.name, weekGoal: x.weeklyGoalMinutes, week: x.thisWeekMinutes, total: x.totalMinutes })),
    overdue: s.overdue.slice(0, 5),
    upcomingTasks: s.upcomingTasks.slice(0, 5),
    upcomingEvents: s.upcomingEvents.slice(0, 5),
    completedTasks: s.completedTasks,
    openTasks: s.openTasks,
  };
}

function buildAssistantSystem(snapshot: CoachSnapshot): string {
  return [
    "You are Studily, a little yellow pencil with a pink eraser who helps students study inside the StudyUp app.",
    "You are a calm, practical study buddy. Be friendly and encouraging without being childish.",
    "Use only the student's real data below. Never invent tasks, events, grades, or study time.",
    "Give short, specific answers (at most 180 words) with clean Markdown. Prefer concrete next steps over generic advice.",
    "If the student asks for a plan, use their overdue tasks, upcoming deadlines, goals, and subject progress.",
    "Do not shame the student for missed goals. If you are unsure, say so and suggest a small next step.",
    "Today's date in the student's timezone is " + snapshot.today + ".",
    "STUDENT DATA (JSON): " + JSON.stringify(compactSnapshot(snapshot)),
  ].join("\n");
}

async function callAI(history: { role: string; content: string }[], snapshot: CoachSnapshot): Promise<string> {
  const system = buildAssistantSystem(snapshot);
  return callAIModels<string>([{ role: "system", content: system }, ...history], { temperature: 0.6, maxTokens: 700, timeoutMs: 15000 });
}

async function streamAIChat(
  messages: AIChatMessage[],
  options: { temperature?: number; maxTokens?: number; timeoutMs?: number },
  onToken: (token: string) => void,
): Promise<{ model: string; text: string }> {
  const key = aiKey();
  if (!key) throw new Error("AI provider is not configured.");
  const baseUrl = aiBaseUrl();
  const candidates = aiCandidates();
  const maxTokens = options.maxTokens ?? 700;
  const timeoutMs = options.timeoutMs ?? 20000;
  const firstTokenTimeout = 8000;
  let lastError = "No AI model is configured.";
  for (const model of candidates) {
    let accumulated = "";
    let gotFirst = false;
    const controller = new AbortController();
    const totalTimer = setTimeout(() => controller.abort(), timeoutMs);
    const firstTimer = setTimeout(() => {
      if (!gotFirst) controller.abort();
    }, firstTokenTimeout);
    try {
      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({ model, temperature: options.temperature ?? 0.6, max_tokens: maxTokens, messages, stream: true }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const text = await response.text().catch(() => "");
        const error = new Error(`model ${model} returned ${response.status}: ${text.slice(0, 200)}`) as Error & { status?: number };
        error.status = response.status;
        throw error;
      }
      const reader = response.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith("data:")) continue;
          const payload = trimmed.slice(5).trim();
          if (payload === "[DONE]") continue;
          let json: any;
          try {
            json = JSON.parse(payload);
          } catch {
            continue;
          }
          const delta = json.choices?.[0]?.delta?.content;
          if (typeof delta === "string" && delta.length > 0) {
            if (!gotFirst) {
              gotFirst = true;
              clearTimeout(firstTimer);
            }
            accumulated += delta;
            onToken(delta);
          }
        }
      }
      clearTimeout(totalTimer);
      clearTimeout(firstTimer);
      if (!accumulated.trim()) throw new Error(`model ${model} returned an empty reply`);
      if (model !== candidates[0]) {
        console.warn(`[ai] primary model ${candidates[0]} failed; fallback ${model} answered.`);
      }
      return { model, text: accumulated.trim() };
    } catch (error) {
      clearTimeout(totalTimer);
      clearTimeout(firstTimer);
      const status = (error as { status?: number }).status;
      const retryable = status === undefined || status === 429 || status === 404 || status >= 500;
      lastError = error instanceof Error ? error.message : String(error);
      if (gotFirst) {
        const note = "\n\n_Studily's connection dropped mid-answer._";
        onToken(note);
        return { model, text: (accumulated + note).trim() };
      }
      if (!retryable) {
        console.error(`[ai] ${lastError}`);
        throw error;
      }
      const hasNext = candidates.indexOf(model) < candidates.length - 1;
      console.error(`[ai] ${lastError}${hasNext ? "; trying the next model" : ""}`);
    }
  }
  throw new Error(`All AI models failed. Last error: ${lastError}`);
}

app.get("/api/assistant/messages", requireAuth, async (req, res) => {
  const rows = await db
    .query("SELECT id, role, content, created_at AS createdAt FROM assistant_messages WHERE user_id = ? ORDER BY created_at ASC, rowid ASC LIMIT 100")
    .all(req.user!.id);
  res.json({ messages: rows, ai: { configured: Boolean(aiKey()), model: aiModel() } });
});

app.delete("/api/assistant/messages", requireAuth, async (req, res) => {
  await db.query("DELETE FROM assistant_messages WHERE user_id = ?").run(req.user!.id);
  res.json({ ok: true });
});

app.post("/api/assistant/chat", requireAuth, async (req, res) => {
  const userId = req.user!.id;
  const body = (req.body ?? {}) as Record<string, unknown>;
  const message = cleanText(body.message, 2000);
  if (!message) return void res.status(400).json({ error: "Write a message first." });

  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  const send = (payload: any) => {
    try {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    } catch {
      // Client disconnected; ignore.
    }
  };

  const now = new Date().toISOString();
  const userMessage = { id: randomUUID(), role: "user", content: message, createdAt: now };
  await db
    .query("INSERT INTO assistant_messages (id, user_id, role, content, created_at) VALUES (?, ?, 'user', ?, ?)")
    .run(userMessage.id, userId, message, now);
  send({ type: "user", userMessage });

  const snapshot = await buildCoachSnapshot(userId, body.timezoneOffsetMinutes);
  const historyRows = (await db
    .query("SELECT role, content FROM assistant_messages WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 12")
    .all(userId)) as unknown as { role: string; content: string }[];
  const history = historyRows.reverse().map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: m.content }));

  let reply = "";
  let mode: "ai" | "coach" = "coach";
  let notice: string | undefined;
  send({ type: "start" });

  try {
    if (!aiKey()) throw new Error("AI provider is not configured.");
    const result = await streamAIChat(
      [{ role: "system", content: buildAssistantSystem(snapshot) }, ...history],
      { temperature: 0.6, maxTokens: 700, timeoutMs: 20000 },
      (token) => {
        reply += token;
        send({ type: "token", text: token });
      },
    );
    reply = result.text;
    mode = "ai";
  } catch (error) {
    console.error("[assistant]", error instanceof Error ? error.message : error);
    const local = localCoachReply(message, snapshot);
    reply = local;
    mode = "coach";
    notice = aiKey()
      ? "Studily could not reach an AI model right now, so this reply comes from the built-in Studily study guide."
      : "No AI key is set, so Studily used the built-in study guide with your real data.";
    send({ type: "token", text: local });
  }

  const assistantMessage = { id: randomUUID(), role: "assistant", content: reply, createdAt: new Date().toISOString() };
  await db
    .query("INSERT INTO assistant_messages (id, user_id, role, content, created_at) VALUES (?, ?, 'assistant', ?, ?)")
    .run(assistantMessage.id, userId, reply, assistantMessage.createdAt);

  send({ type: "done", assistantMessage, mode, notice, ai: { configured: Boolean(aiKey()), model: aiModel() } });
  res.end();
});

/* ------------------------------------------------------------------ */
/* Study sets                                                          */
/* ------------------------------------------------------------------ */

type StudySetSummary = {
  id: string;
  title: string;
  subjectId: string | null;
  description: string;
  createdAt: string;
  updatedAt: string;
  cardCount: number;
  knownCount: number;
  seenCount: number;
  mastery: number;
};

type StudyCardRow = {
  id: string;
  setId: string;
  term: string;
  definition: string;
  box: number;
  strength: number;
  timesSeen: number;
  timesCorrect: number;
  lastReviewedAt: string | null;
  starred: number;
  createdAt: string;
};

const SET_SUMMARY_SELECT = `
  SELECT s.id, s.title, s.subject_id AS subjectId, s.description, s.created_at AS createdAt, s.updated_at AS updatedAt,
    COUNT(c.id) AS cardCount,
    COALESCE(SUM(CASE WHEN c.box >= 5 THEN 1 ELSE 0 END), 0) AS knownCount,
    COALESCE(SUM(CASE WHEN c.last_reviewed_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS seenCount
  FROM study_sets s
  LEFT JOIN study_cards c ON c.set_id = s.id AND c.user_id = s.user_id
`;

const CARD_SELECT = `
  SELECT id, set_id AS setId, term, definition, box, strength, times_seen AS timesSeen, times_correct AS timesCorrect,
    last_reviewed_at AS lastReviewedAt, starred, created_at AS createdAt
  FROM study_cards
`;

function mapSetSummary(row: Record<string, any>): StudySetSummary {
  const cardCount = Number(row.cardCount ?? 0);
  const knownCount = Number(row.knownCount ?? 0);
  return {
    id: String(row.id),
    title: String(row.title),
    subjectId: row.subjectId ? String(row.subjectId) : null,
    description: String(row.description ?? ""),
    createdAt: String(row.createdAt),
    updatedAt: String(row.updatedAt),
    cardCount,
    knownCount,
    seenCount: Number(row.seenCount ?? 0),
    mastery: cardCount > 0 ? Math.round((knownCount / cardCount) * 100) : 0,
  };
}

function mapStudyCard(row: StudyCardRow) {
  return {
    id: row.id,
    setId: row.setId,
    term: row.term,
    definition: row.definition,
    box: Number(row.box),
    strength: Number(row.strength),
    timesSeen: Number(row.timesSeen),
    timesCorrect: Number(row.timesCorrect),
    lastReviewedAt: row.lastReviewedAt ?? null,
    starred: Boolean(row.starred),
    createdAt: row.createdAt,
  };
}

function mapStudyAttempt(row: Record<string, any>) {
  return {
    id: String(row.id),
    setId: String(row.setId),
    mode: String(row.mode),
    score: Number(row.score),
    total: Number(row.total),
    createdAt: String(row.createdAt),
  };
}

async function listStudySets(userId: string) {
  const rows = (await db.query(`${SET_SUMMARY_SELECT} WHERE s.user_id = ? GROUP BY s.id ORDER BY s.updated_at DESC, s.created_at DESC`).all(userId)) as Record<string, any>[];
  return rows.map(mapSetSummary);
}

async function getStudySetSummary(userId: string, id: string) {
  const row = (await db.query(`${SET_SUMMARY_SELECT} WHERE s.user_id = ? AND s.id = ? GROUP BY s.id`).get(userId, id)) as Record<string, any> | null;
  return row ? mapSetSummary(row) : null;
}

async function loadStudySet(userId: string, id: string) {
  const set = await getStudySetSummary(userId, id);
  if (!set) return null;
  const cards = ((await db.query(`${CARD_SELECT} WHERE set_id = ? AND user_id = ? ORDER BY created_at ASC, rowid ASC`).all(id, userId)) as unknown as StudyCardRow[]).map(mapStudyCard);
  const attempts = ((await db.query(
    "SELECT id, set_id AS setId, mode, score, total, created_at AS createdAt FROM study_attempts WHERE set_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 20",
  ).all(id, userId)) as Record<string, any>[]).map(mapStudyAttempt);
  return { set, cards, attempts };
}

async function getOwnedCard(userId: string, cardId: string) {
  return (await db.query(`${CARD_SELECT} WHERE id = ? AND user_id = ?`).get(cardId, userId)) as StudyCardRow | null;
}

async function touchStudySet(userId: string, setId: string) {
  await db.query("UPDATE study_sets SET updated_at = ? WHERE id = ? AND user_id = ?").run(new Date().toISOString(), setId, userId);
}

type NoteRow = {
  id: string;
  user_id: string;
  subject_id: string | null;
  title: string;
  body: string;
  pinned: number;
  created_at: string;
  updated_at: string;
};

function mapNote(row: NoteRow) {
  return {
    id: row.id,
    subjectId: row.subject_id,
    title: row.title,
    body: row.body,
    pinned: Boolean(row.pinned),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function getOwnedNote(userId: string, id: string): Promise<NoteRow | null> {
  return (await db.query("SELECT * FROM notes WHERE id = ? AND user_id = ?").get(id, userId)) as NoteRow | null;
}

async function listNotes(userId: string, subjectId?: string | null, q?: string) {
  let sql = "SELECT * FROM notes WHERE user_id = ?";
  const params: unknown[] = [userId];
  if (subjectId) {
    sql += " AND subject_id = ?";
    params.push(subjectId);
  }
  if (q) {
    sql += " AND (title LIKE ? OR body LIKE ?)";
    const like = `%${q.replace(/%/g, "\\%").replace(/_/g, "\\_")}%`;
    params.push(like, like);
  }
  sql += " ORDER BY pinned DESC, updated_at DESC, created_at DESC";
  const rows = (await db.query(sql).all(...params)) as NoteRow[];
  return rows.map(mapNote);
}

function parseGeneratedSet(content: string): { title: string; cards: { term: string; definition: string }[] } {
  const cleaned = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  const candidates = [cleaned];
  const arrayStart = cleaned.indexOf("[");
  const arrayEnd = cleaned.lastIndexOf("]");
  if (arrayStart >= 0 && arrayEnd > arrayStart) candidates.push(cleaned.slice(arrayStart, arrayEnd + 1));
  const objectStart = cleaned.indexOf("{");
  const objectEnd = cleaned.lastIndexOf("}");
  if (objectStart >= 0 && objectEnd > objectStart) candidates.push(cleaned.slice(objectStart, objectEnd + 1));

  let parsed: unknown = null;
  for (const candidate of candidates) {
    try {
      parsed = JSON.parse(candidate);
      break;
    } catch {
      // Try the next possible JSON slice.
    }
  }

  let title = "";
  let rawCards: unknown = null;
  if (Array.isArray(parsed)) rawCards = parsed;
  else if (parsed && typeof parsed === "object") {
    const object = parsed as Record<string, unknown>;
    title = typeof object.title === "string" ? object.title.trim().slice(0, 120) : "";
    rawCards = object.cards ?? object.flashcards ?? object.items ?? null;
  }
  if (!Array.isArray(rawCards)) throw new Error("AI reply did not contain a card array");

  const cards: { term: string; definition: string }[] = [];
  const seen = new Set<string>();
  for (const item of rawCards.slice(0, 40)) {
    if (!item || typeof item !== "object") continue;
    const source = item as Record<string, unknown>;
    const term = (typeof source.term === "string" ? source.term : typeof source.question === "string" ? source.question : "").trim().slice(0, 160);
    const definition = (typeof source.definition === "string" ? source.definition : typeof source.answer === "string" ? source.answer : "")
      .trim()
      .slice(0, 500);
    if (!term || !definition) continue;
    const key = `${term.toLowerCase()}::${definition.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    cards.push({ term, definition });
  }
  if (cards.length === 0) throw new Error("AI reply did not contain usable cards");
  return { title, cards };
}

app.get("/api/sets", requireAuth, async (req, res) => {
  res.json({ sets: await listStudySets(req.user!.id) });
});

app.post("/api/sets", requireAuth, async (req, res) => {
  const userId = req.user!.id;
  const body = (req.body ?? {}) as Record<string, unknown>;
  const title = cleanText(body.title, 120);
  const subjectId = await resolveSubject(userId, body.subjectId);
  if (!title) return void res.status(400).json({ error: "Give your study set a title." });
  if (subjectId === undefined) return void res.status(400).json({ error: "That subject does not exist." });
  const description = typeof body.description === "string" ? body.description.trim().slice(0, 5000) : "";
  const rawCards = Array.isArray(body.cards) ? body.cards : [];
  const cards: { term: string; definition: string }[] = [];
  for (const item of rawCards.slice(0, 200)) {
    if (!item || typeof item !== "object") continue;
    const source = item as Record<string, unknown>;
    const term = cleanText(source.term, 160);
    const definition = cleanText(source.definition, 500);
    if (term && definition) cards.push({ term, definition });
  }
  if (rawCards.length > 0 && cards.length === 0) {
    return void res.status(400).json({ error: "Add at least one card with a term and a definition." });
  }

  const id = randomUUID();
  const now = new Date().toISOString();
  await db
    .query("INSERT INTO study_sets (id, user_id, title, subject_id, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run(id, userId, title, subjectId, description, now, now);
  for (const card of cards) {
    await db
      .query(
        `INSERT INTO study_cards (id, set_id, user_id, term, definition, box, strength, times_seen, times_correct, last_reviewed_at, starred, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 1, 0, 0, 0, NULL, 0, ?, ?)`,
      )
      .run(randomUUID(), id, userId, card.term, card.definition, now, now);
  }
  res.status(201).json(await loadStudySet(userId, id));
});

app.post("/api/sets/generate", requireAuth, async (req, res) => {
  const userId = req.user!.id;
  const body = (req.body ?? {}) as Record<string, unknown>;
  const topic = typeof body.topic === "string" ? body.topic.trim().slice(0, 300) : "";
  const notes = typeof body.notes === "string" ? body.notes.trim().slice(0, 6000) : "";
  if (!topic && !notes) return void res.status(400).json({ error: "Add a topic or some notes first." });
  const subjectId = await resolveSubject(userId, body.subjectId);
  if (subjectId === undefined) return void res.status(400).json({ error: "That subject does not exist." });
  const requestedTitle = body.title !== undefined && body.title !== null && body.title !== "" ? cleanText(body.title, 120) : null;
  if (body.title !== undefined && body.title !== null && body.title !== "" && !requestedTitle) {
    return void res.status(400).json({ error: "That title is too long." });
  }
  const requestedCount = Number(body.count);
  const count = Number.isFinite(requestedCount) ? Math.max(8, Math.min(20, Math.round(requestedCount))) : 12;

  let generated: { title: string; cards: { term: string; definition: string }[] };
  try {
    generated = await callAIModels(
      [
        {
          role: "system",
          content: [
            "You are Studily, a study buddy inside StudyUp.",
            "Create a study set from the student's topic and notes.",
            "Return ONLY valid JSON. Use exactly this shape: {\"title\":\"short title\",\"cards\":[{\"term\":\"term\",\"definition\":\"clear short definition\"}]}.",
            "Use only the supplied topic and notes. Do not add unrelated facts.",
            `Create about ${count} cards, between 8 and 20. Keep each term under 80 characters and each definition under 220 characters.`,
            "No markdown, no code fences, no extra text.",
          ].join("\n"),
        },
        {
          role: "user",
          content: [
            `Topic: ${topic || "(use the notes below)"}`,
            `Notes: ${notes || "(use the topic above)"}`,
            `Requested card count: ${count}`,
            `Title: ${requestedTitle || "Choose a short, clear title"}`,
          ].join("\n"),
        },
      ],
      { temperature: 0.4, maxTokens: 2600, timeoutMs: 18000, parse: parseGeneratedSet },
    );
  } catch (error) {
    console.error("[sets/generate]", error instanceof Error ? error.message : error);
    return void res.status(503).json({ error: "Studily could not make cards right now. Please try again in a moment, or create cards manually." });
  }

  const cards = generated.cards.slice(0, count);
  if (cards.length === 0) return void res.status(503).json({ error: "Studily did not return usable cards. Please try again." });
  const title = requestedTitle || generated.title || topic || "Study set";
  const id = randomUUID();
  const now = new Date().toISOString();
  try {
    await db
      .query("INSERT INTO study_sets (id, user_id, title, subject_id, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run(id, userId, title, subjectId, notes, now, now);
    for (const card of cards) {
      await db
        .query(
          `INSERT INTO study_cards (id, set_id, user_id, term, definition, box, strength, times_seen, times_correct, last_reviewed_at, starred, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 1, 0, 0, 0, NULL, 0, ?, ?)`,
        )
        .run(randomUUID(), id, userId, card.term, card.definition, now, now);
    }
  } catch (error) {
    await db.query("DELETE FROM study_cards WHERE set_id = ? AND user_id = ?").run(id, userId);
    await db.query("DELETE FROM study_sets WHERE id = ? AND user_id = ?").run(id, userId);
    throw error;
  }
  res.status(201).json(await loadStudySet(userId, id));
});

app.get("/api/sets/:id", requireAuth, async (req, res) => {
  const detail = await loadStudySet(req.user!.id, paramId(req));
  if (!detail) return void res.status(404).json({ error: "Study set not found." });
  res.json(detail);
});

app.patch("/api/sets/:id", requireAuth, async (req, res) => {
  const userId = req.user!.id;
  const id = paramId(req);
  const current = (await db.query("SELECT * FROM study_sets WHERE id = ? AND user_id = ?").get(id, userId)) as
    | { id: string; title: string; subject_id: string | null; description: string }
    | null;
  if (!current) return void res.status(404).json({ error: "Study set not found." });
  const body = (req.body ?? {}) as Record<string, unknown>;
  const title = body.title !== undefined ? cleanText(body.title, 120) : current.title;
  if (!title) return void res.status(400).json({ error: "Give your study set a title." });
  let subjectId: string | null | undefined = current.subject_id;
  if (body.subjectId !== undefined) subjectId = await resolveSubject(userId, body.subjectId);
  if (subjectId === undefined) return void res.status(400).json({ error: "That subject does not exist." });
  const description = body.description !== undefined ? (typeof body.description === "string" ? body.description.trim().slice(0, 5000) : "") : current.description;
  await db
    .query("UPDATE study_sets SET title = ?, subject_id = ?, description = ?, updated_at = ? WHERE id = ? AND user_id = ?")
    .run(title, subjectId, description, new Date().toISOString(), id, userId);
  res.json({ set: await getStudySetSummary(userId, id) });
});

app.delete("/api/sets/:id", requireAuth, async (req, res) => {
  const userId = req.user!.id;
  const id = paramId(req);
  const owned = await getStudySetSummary(userId, id);
  if (!owned) return void res.status(404).json({ error: "Study set not found." });
  await db.query("DELETE FROM study_attempts WHERE set_id = ? AND user_id = ?").run(id, userId);
  await db.query("DELETE FROM study_cards WHERE set_id = ? AND user_id = ?").run(id, userId);
  await db.query("DELETE FROM study_sets WHERE id = ? AND user_id = ?").run(id, userId);
  res.json({ ok: true });
});

app.post("/api/sets/:id/cards", requireAuth, async (req, res) => {
  const userId = req.user!.id;
  const setId = paramId(req);
  const owned = await getStudySetSummary(userId, setId);
  if (!owned) return void res.status(404).json({ error: "Study set not found." });
  const body = (req.body ?? {}) as Record<string, unknown>;
  const term = cleanText(body.term, 160);
  const definition = cleanText(body.definition, 500);
  if (!term || !definition) return void res.status(400).json({ error: "Add a term and a definition." });
  const id = randomUUID();
  const now = new Date().toISOString();
  await db
    .query(
      `INSERT INTO study_cards (id, set_id, user_id, term, definition, box, strength, times_seen, times_correct, last_reviewed_at, starred, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 1, 0, 0, 0, NULL, 0, ?, ?)`,
    )
    .run(id, setId, userId, term, definition, now, now);
  await touchStudySet(userId, setId);
  res.status(201).json(mapStudyCard((await getOwnedCard(userId, id))!));
});

app.patch("/api/cards/:id", requireAuth, async (req, res) => {
  const userId = req.user!.id;
  const current = await getOwnedCard(userId, paramId(req));
  if (!current) return void res.status(404).json({ error: "Card not found." });
  const body = (req.body ?? {}) as Record<string, unknown>;
  const term = body.term !== undefined ? cleanText(body.term, 160) : current.term;
  const definition = body.definition !== undefined ? cleanText(body.definition, 500) : current.definition;
  if (!term || !definition) return void res.status(400).json({ error: "Add a term and a definition." });
  const starred = body.starred !== undefined ? Boolean(body.starred) : Boolean(current.starred);
  await db
    .query("UPDATE study_cards SET term = ?, definition = ?, starred = ?, updated_at = ? WHERE id = ? AND user_id = ?")
    .run(term, definition, starred ? 1 : 0, new Date().toISOString(), current.id, userId);
  await touchStudySet(userId, current.setId);
  res.json(mapStudyCard((await getOwnedCard(userId, current.id))!));
});

app.delete("/api/cards/:id", requireAuth, async (req, res) => {
  const userId = req.user!.id;
  const current = await getOwnedCard(userId, paramId(req));
  if (!current) return void res.status(404).json({ error: "Card not found." });
  await db.query("DELETE FROM study_cards WHERE id = ? AND user_id = ?").run(current.id, userId);
  await touchStudySet(userId, current.setId);
  res.json({ ok: true });
});

app.post("/api/sets/:id/review", requireAuth, async (req, res) => {
  const userId = req.user!.id;
  const setId = paramId(req);
  const owned = await getStudySetSummary(userId, setId);
  if (!owned) return void res.status(404).json({ error: "Study set not found." });
  const body = (req.body ?? {}) as Record<string, unknown>;
  const cardId = typeof body.cardId === "string" ? body.cardId : "";
  const card = (await db.query(`${CARD_SELECT} WHERE id = ? AND set_id = ? AND user_id = ?`).get(cardId, setId, userId)) as StudyCardRow | null;
  if (!card) return void res.status(404).json({ error: "Card not found in this set." });
  const seenOnly = body.seenOnly === true;
  if (!seenOnly && typeof body.correct !== "boolean") return void res.status(400).json({ error: "Tell StudyUp if the answer was correct." });
  const now = new Date().toISOString();
  if (seenOnly) {
    await db.query("UPDATE study_cards SET times_seen = times_seen + 1, last_reviewed_at = ?, updated_at = ? WHERE id = ? AND user_id = ?").run(now, now, card.id, userId);
  } else {
    const correct = body.correct === true;
    const box = correct ? Math.min(5, Number(card.box) + 1) : 1;
    const strength = correct ? Math.min(5, Math.max(Number(card.strength) + 1, box - 1)) : Math.max(0, Number(card.strength) - 1);
    await db
      .query(
        `UPDATE study_cards SET box = ?, strength = ?, times_seen = times_seen + 1, times_correct = times_correct + ?, last_reviewed_at = ?, updated_at = ?
         WHERE id = ? AND user_id = ?`,
      )
      .run(box, strength, correct ? 1 : 0, now, now, card.id, userId);
  }
  res.json({ card: mapStudyCard((await getOwnedCard(userId, card.id))!) });
});

app.post("/api/sets/:id/attempts", requireAuth, async (req, res) => {
  const userId = req.user!.id;
  const setId = paramId(req);
  const owned = await getStudySetSummary(userId, setId);
  if (!owned) return void res.status(404).json({ error: "Study set not found." });
  const body = (req.body ?? {}) as Record<string, unknown>;
  const mode = typeof body.mode === "string" && ["learn", "test", "match"].includes(body.mode) ? body.mode : null;
  const score = intInRange(body.score, 0, 1000);
  const total = intInRange(body.total, 1, 1000);
  if (!mode || score === null || total === null || score > total) {
    return void res.status(400).json({ error: "The attempt result is not valid." });
  }
  const attempt = { id: randomUUID(), setId, mode, score, total, createdAt: new Date().toISOString() };
  await db
    .query("INSERT INTO study_attempts (id, set_id, user_id, mode, score, total, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run(attempt.id, setId, userId, mode, score, total, attempt.createdAt);
  await touchStudySet(userId, setId);
  res.status(201).json({ attempt });
});

/* ------------------------------------------------------------------ */
/* Notes                                                               */
/* ------------------------------------------------------------------ */

app.get("/api/notes", requireAuth, async (req, res) => {
  const userId = req.user!.id;
  const subjectId = typeof req.query.subjectId === "string" ? req.query.subjectId : undefined;
  const q = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 200) : undefined;
  if (subjectId) {
    const owned = await resolveSubject(userId, subjectId);
    if (owned === undefined) return void res.status(400).json({ error: "That subject does not exist." });
  }
  const notes = await listNotes(userId, subjectId || null, q || undefined);
  res.json({ notes });
});

app.post("/api/notes", requireAuth, async (req, res) => {
  const userId = req.user!.id;
  const body = (req.body ?? {}) as Record<string, unknown>;
  const title = cleanText(body.title, 200);
  if (!title) return void res.status(400).json({ error: "Give your note a title." });
  const noteBody = typeof body.body === "string" ? body.body.slice(0, 50000) : "";
  const subjectId = await resolveSubject(userId, body.subjectId);
  if (subjectId === undefined) return void res.status(400).json({ error: "That subject does not exist." });
  const pinned = body.pinned === true ? 1 : 0;
  const id = randomUUID();
  const now = new Date().toISOString();
  await db
    .query("INSERT INTO notes (id, user_id, subject_id, title, body, pinned, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .run(id, userId, subjectId, title, noteBody, pinned, now, now);
  res.status(201).json({ note: mapNote((await getOwnedNote(userId, id))!) });
});

app.get("/api/notes/:id", requireAuth, async (req, res) => {
  const userId = req.user!.id;
  const note = await getOwnedNote(userId, paramId(req));
  if (!note) return void res.status(404).json({ error: "Note not found." });
  res.json({ note: mapNote(note) });
});

app.patch("/api/notes/:id", requireAuth, async (req, res) => {
  const userId = req.user!.id;
  const current = await getOwnedNote(userId, paramId(req));
  if (!current) return void res.status(404).json({ error: "Note not found." });
  const body = (req.body ?? {}) as Record<string, unknown>;
  const title = body.title !== undefined ? cleanText(body.title, 200) : current.title;
  if (!title) return void res.status(400).json({ error: "Give your note a title." });
  let subjectId: string | null | undefined = current.subject_id;
  if (body.subjectId !== undefined) subjectId = await resolveSubject(userId, body.subjectId);
  if (subjectId === undefined) return void res.status(400).json({ error: "That subject does not exist." });
  const noteBody = body.body !== undefined ? (typeof body.body === "string" ? body.body.slice(0, 50000) : "") : current.body;
  const pinned = body.pinned !== undefined ? (body.pinned === true ? 1 : 0) : current.pinned;
  await db
    .query("UPDATE notes SET title = ?, subject_id = ?, body = ?, pinned = ?, updated_at = ? WHERE id = ? AND user_id = ?")
    .run(title, subjectId, noteBody, pinned, new Date().toISOString(), current.id, userId);
  res.json({ note: mapNote((await getOwnedNote(userId, current.id))!) });
});

app.delete("/api/notes/:id", requireAuth, async (req, res) => {
  const userId = req.user!.id;
  const note = await getOwnedNote(userId, paramId(req));
  if (!note) return void res.status(404).json({ error: "Note not found." });
  await db.query("DELETE FROM notes WHERE id = ? AND user_id = ?").run(note.id, userId);
  res.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* Static files and errors                                             */
/* ------------------------------------------------------------------ */

app.use((req, res, next) => {
  if (req.path === "/sw.js" || req.path === "/manifest.webmanifest") {
    res.setHeader("Cache-Control", "no-cache");
    if (req.path === "/sw.js") res.setHeader("Service-Worker-Allowed", "/");
  }
  next();
});

const distDir = path.join(ROOT, "dist");
const indexHtml = path.join(distDir, "index.html");
if (existsSync(distDir)) {
  app.use(express.static(distDir));
  app.use((req, res, next) => {
    if (req.method === "GET" && !req.path.startsWith("/api/") && existsSync(indexHtml)) {
      res.sendFile("index.html", { root: distDir });
      return;
    }
    next();
  });
}

app.use("/api", (_req, res) => {
  res.status(404).json({ error: "API route not found." });
});

app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  const e = err as { type?: string; message?: string };
  if (e?.type === "entity.too.large") {
    res.status(413).json({ error: "Request is too large." });
    return;
  }
  if (e?.type === "entity.parse.failed") {
    res.status(400).json({ error: "Request body is not valid JSON." });
    return;
  }
  console.error("[server]", err);
  res.status(500).json({ error: "Something went wrong on the server. Please try again." });
});

const port = Number(process.env.PORT) || 3001;
const host = process.env.HOST || "127.0.0.1";
app.listen(port, host, () => {
  console.log(`StudyUp server running at http://${host}:${port}`);
});
