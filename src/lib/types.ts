export type TaskType = "assignment" | "homework" | "revision";
export type TaskPriority = "low" | "medium" | "high";
export type EventType = "exam" | "study" | "deadline" | "other";
export type SessionMode = "stopwatch" | "pomodoro" | "scheduled";

export interface User {
  id: string;
  name: string;
  email: string;
  dailyGoalMinutes: number;
  weeklyGoalMinutes: number;
  monthlyGoalMinutes: number;
  createdAt: string;
}

export interface Subject {
  id: string;
  name: string;
  color: string;
  weeklyGoalMinutes: number;
  createdAt: string;
}

export interface Task {
  id: string;
  title: string;
  type: TaskType;
  subjectId: string | null;
  dueDate: string | null;
  priority: TaskPriority;
  completed: boolean;
  completedAt: string | null;
  createdAt: string;
}

export interface StudySession {
  id: string;
  subjectId: string | null;
  calendarEventId: string | null;
  startedAt: string;
  endedAt: string;
  durationSeconds: number;
  mode: SessionMode;
}

export interface CalendarEvent {
  id: string;
  title: string;
  type: EventType;
  subjectId: string | null;
  date: string;
  startTime: string | null;
  endTime: string | null;
  durationMinutes: number | null;
  notes: string;
  completed: boolean;
  createdAt: string;
}

export interface AIStatus {
  configured: boolean;
  model: string;
}

export interface BootstrapData {
  user: User;
  subjects: Subject[];
  tasks: Task[];
  sessions: StudySession[];
  events: CalendarEvent[];
  ai: AIStatus;
}

export interface SubjectInput {
  name: string;
  color: string;
  weeklyGoalMinutes: number;
}

export interface TaskInput {
  title: string;
  type: TaskType;
  subjectId: string | null;
  dueDate: string | null;
  priority: TaskPriority;
}

export interface SessionInput {
  subjectId: string;
  startedAt: string;
  endedAt: string;
  durationSeconds: number;
  mode: "stopwatch" | "pomodoro";
}

export interface EventInput {
  title: string;
  type: EventType;
  subjectId: string | null;
  date: string;
  startTime: string | null;
  endTime: string | null;
  durationMinutes: number | null;
  notes: string;
}

export interface EventWithLink {
  event: CalendarEvent;
  linkedSession: StudySession | null;
}

export interface AssistantMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
}

export interface ChatResponse {
  userMessage: AssistantMessage;
  assistantMessage: AssistantMessage;
  mode: "ai" | "coach";
  notice?: string;
  ai: AIStatus;
}

export type StudyPracticeMode = "flashcards" | "learn" | "test" | "match";
export type StudyAttemptMode = "learn" | "test" | "match";

export interface StudySetSummary {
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
}

export interface StudyCard {
  id: string;
  setId: string;
  term: string;
  definition: string;
  box: number;
  strength: number;
  timesSeen: number;
  timesCorrect: number;
  lastReviewedAt: string | null;
  starred: boolean;
  createdAt: string;
}

export interface StudyAttempt {
  id: string;
  setId: string;
  mode: StudyAttemptMode;
  score: number;
  total: number;
  createdAt: string;
}

export interface StudySetDetail {
  set: StudySetSummary;
  cards: StudyCard[];
  attempts: StudyAttempt[];
}

export interface StudySetCardInput {
  term: string;
  definition: string;
}

export interface StudySetCreateInput {
  title: string;
  subjectId: string | null;
  description?: string;
  cards?: StudySetCardInput[];
}

export interface StudySetGenerateInput {
  topic: string;
  notes: string;
  count: number;
  subjectId: string | null;
  title?: string;
}
