import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  Bot,
  CalendarClock,
  CheckSquare,
  Clock,
  Info,
  Lightbulb,
  MessageSquare,
  Send,
  Sparkles,
  Target,
  Trash2,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import { api } from "../lib/api";
import { ConfirmDialog, InlineError, PageHeader, SimpleMarkdown, Spinner } from "../components/UI";
import { Studily, StudilyAvatar } from "../components/Studily";
import { usePageMotion, useReducedMotion } from "../lib/motion";
import { cn, greeting } from "../lib/utils";
import type { AIStatus, AssistantMessage } from "../lib/types";

const SUGGESTIONS = [
  { title: "Plan my week", prompt: "Help me plan my study week. What should I focus on first?", icon: CalendarClock },
  { title: "Check my progress", prompt: "How am I doing with my study goals and habits?", icon: Target },
  { title: "What should I study today?", prompt: "What should I study today based on my tasks and goals?", icon: Lightbulb },
  { title: "I feel stuck", prompt: "I feel stuck and cannot start studying. Help me get moving with one small step.", icon: Sparkles },
];

const PROMPT_SUGGESTIONS = [
  "Plan my next three study sessions.",
  "Which subject needs the most attention this week?",
  "Make a realistic plan for my overdue tasks.",
  "How can I protect my study streak?",
];

export default function AssistantPage() {
  const { user, ai, sendAssistantMessage, clearAssistantHistory, toast } = useApp();
  const scope = usePageMotion<HTMLDivElement>();
  const reduced = useReducedMotion();
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [status, setStatus] = useState<AIStatus | null>(null);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [modes, setModes] = useState<Record<string, "ai" | "coach">>({});
  const [clearOpen, setClearOpen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const effectiveStatus = status ?? ai;

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await api<{ messages: AssistantMessage[]; ai: AIStatus }>("/api/assistant/messages");
      setMessages(res.messages);
      setStatus(res.ai);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load your chat history.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    if (loading) return;
    endRef.current?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "end" });
  }, [messages, sending, loading, reduced]);

  const autoGrow = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  };

  const sendText = async (raw: string) => {
    const clean = raw.trim();
    if (!clean || sending) return;
    if (clean.length > 2000) {
      setError("Messages can be up to 2,000 characters.");
      return;
    }
    const tempId = `temp-${Date.now()}`;
    const assistantTempId = `assistant-temp-${Date.now()}`;
    const optimistic: AssistantMessage = { id: tempId, role: "user", content: clean, createdAt: new Date().toISOString() };
    const placeholder: AssistantMessage = { id: assistantTempId, role: "assistant", content: "", createdAt: new Date().toISOString() };
    setInput("");
    setError(null);
    setNotice(null);
    setMessages((prev) => [...prev, optimistic, placeholder]);
    setSending(true);
    requestAnimationFrame(() => {
      if (textareaRef.current) textareaRef.current.style.height = "auto";
    });
    try {
      const res = await sendAssistantMessage(clean, {
        onToken: (text) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantTempId ? { ...m, content: m.content + text } : m)),
          );
        },
      });
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== tempId && m.id !== assistantTempId),
        res.userMessage,
        res.assistantMessage,
      ]);
      setStatus(res.ai);
      setModes((prev) => ({ ...prev, [res.assistantMessage.id]: res.mode }));
      if (res.notice) setNotice(res.notice);
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId && m.id !== assistantTempId));
      setInput(clean);
      setError(err instanceof Error ? err.message : "Studily could not answer. Please try again.");
      requestAnimationFrame(autoGrow);
    } finally {
      setSending(false);
      textareaRef.current?.focus();
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void sendText(input);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void sendText(input);
    }
  };

  const handleClear = async () => {
    try {
      await clearAssistantHistory();
      setMessages([]);
      setNotice(null);
      setModes({});
      setError(null);
    } catch {
      // Context already showed the error. Keep the dialog open by throwing so ConfirmDialog stays visible.
      throw new Error("clear failed");
    }
  };

  const todaySummary = useMemo(() => {
    const text = greeting();
    return `${text}, ${user?.name.split(" ")[0] ?? "there"}.`;
  }, [user]);

  return (
    <div ref={scope} className="space-y-5">
      <PageHeader
        leading={<StudilyAvatar size={56} className="shrink-0" />}
        title="Studily"
        eyebrow="Your study buddy"
        subtitle="Ask Studily for a study plan, a progress check, or help getting unstuck. Studily uses your real StudyUp data, never made-up numbers."
        actions={
          messages.length > 0 ? (
            <button type="button" className="btn-secondary" onClick={() => setClearOpen(true)} disabled={sending}>
              <Trash2 size={15} />
              Clear chat
            </button>
          ) : undefined
        }
      />

      <div className="grid gap-5 xl:grid-cols-3">
        {/* Chat panel */}
        <section className="card flex min-w-0 flex-col overflow-hidden xl:col-span-2" data-motion="item">
          <div className="flex flex-col gap-2 border-b border-line/70 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <StudilyAvatar size={40} className="shrink-0" />
              <div>
                <h2 className="text-sm font-semibold text-ink">Studily</h2>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                  <span className={cn("h-1.5 w-1.5 rounded-full", effectiveStatus.configured ? "bg-good" : "bg-warn")} />
                  {effectiveStatus.configured ? `AI ready · ${effectiveStatus.model}` : "Built-in study guide"}
                </p>
              </div>
            </div>
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-line bg-raised/60 px-2.5 py-1 text-[11px] font-medium text-muted">
              <Bot size={12} />
              Uses your saved data
            </span>
          </div>

          {!effectiveStatus.configured && (
            <div className="flex items-start gap-2.5 border-b border-line/60 bg-accent/[0.06] px-5 py-3 text-xs leading-relaxed text-muted">
              <Info size={15} className="mt-0.5 shrink-0 text-accentSoft" />
              <p>
                No AI key is set on the server, so Studily answers from the built-in study guide using your real stats and tasks. Add{" "}
                <code className="rounded bg-raised px-1 py-0.5 font-mono text-[11px] text-ink">AI_API_KEY</code> to the server environment to turn on full AI answers.
              </p>
            </div>
          )}

          <div className="flex h-[min(68vh,680px)] min-h-[430px] flex-col">
            <div className="flex-1 space-y-5 overflow-y-auto px-4 py-5 sm:px-5" aria-live="polite" aria-busy={sending} aria-label="Chat messages">
              {loading ? (
                <div className="space-y-5">
                  <div className="flex gap-3">
                    <div className="skeleton h-9 w-9 shrink-0 rounded-xl" />
                    <div className="max-w-[70%] flex-1 space-y-2">
                      <div className="skeleton h-4 w-2/3" />
                      <div className="skeleton h-4 w-1/2" />
                    </div>
                  </div>
                  <div className="ml-auto flex max-w-[75%] flex-col items-end gap-2">
                    <div className="skeleton h-12 w-56" />
                  </div>
                  <div className="flex gap-3">
                    <div className="skeleton h-9 w-9 shrink-0 rounded-xl" />
                    <div className="max-w-[70%] flex-1 space-y-2">
                      <div className="skeleton h-4 w-3/4" />
                      <div className="skeleton h-4 w-1/2" />
                    </div>
                  </div>
                </div>
              ) : loadError ? (
                <InlineError message={loadError} onRetry={() => void loadHistory()} />
              ) : messages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center px-2 text-center">
                  <div className="relative mb-1 grid h-24 w-24 place-items-center rounded-[2rem] border border-[#FFC233]/60 bg-gradient-to-br from-[#fff7dd] via-[#FFD87A] to-[#FFC233] shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_18px_30px_-18px_rgba(255,194,51,0.6)]">
                    <Studily size={92} title="Studily, your study buddy" />
                  </div>
                  <p className="mt-4 text-sm font-medium text-accentSoft">{todaySummary}</p>
                  <h3 className="mt-1 text-xl font-bold tracking-tight text-ink">What should we study first?</h3>
                  <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">
                    I&apos;m Studily, your study buddy. I can turn your tasks, deadlines, goals, and study history into a clear next step. Pick a question to start, or write your own.
                  </p>
                  <div className="mt-6 grid w-full max-w-xl gap-2.5 sm:grid-cols-2">
                    {SUGGESTIONS.map((suggestion) => (
                      <button
                        key={suggestion.title}
                        type="button"
                        onClick={() => void sendText(suggestion.prompt)}
                        disabled={sending}
                        className="group flex items-start gap-3 rounded-2xl border border-line bg-raised/40 p-3.5 text-left transition duration-200 hover:-translate-y-0.5 hover:border-accent/40 hover:bg-raised/70 active:scale-[0.99] disabled:opacity-60"
                      >
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
                          <suggestion.icon size={15} />
                        </span>
                        <span>
                          <span className="block text-sm font-semibold text-ink">{suggestion.title}</span>
                          <span className="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-muted">{suggestion.prompt}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  {messages.map((message) =>
                    message.role === "user" ? (
                      <div key={message.id} className="flex justify-end">
                        <div className="max-w-[88%] rounded-2xl rounded-br-md bg-gradient-to-r from-[#FFE066] via-[#FFC233] to-[#FF9F1C] px-4 py-3 text-sm leading-relaxed text-[#1a1300] shadow-[0_10px_28px_-16px_rgba(255,194,51,0.9)] sm:max-w-[80%]">
                          <p className="whitespace-pre-wrap break-words">{message.content}</p>
                        </div>
                      </div>
                    ) : (
                      <div key={message.id} className="flex items-start gap-3">
                        <StudilyAvatar size={36} className="mt-0.5" />
                        <div className="min-w-0 max-w-[92%] flex-1">
                          <div className="rounded-2xl rounded-tl-md border border-line/80 bg-raised/45 px-4 py-3.5">
                            {message.content ? (
                              <SimpleMarkdown content={message.content} />
                            ) : (
                              <span className="flex items-center gap-2 text-muted">
                                <span className="flex gap-1" aria-hidden="true">
                                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-accent [animation-delay:-0.3s]" />
                                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-accent [animation-delay:-0.15s]" />
                                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-accent" />
                                </span>
                                Studily is writing…
                              </span>
                            )}
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-2 px-1 text-[11px] text-muted">
                            <span>Studily</span>
                            {modes[message.id] === "ai" && (
                              <span className="rounded-full bg-good/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-good">AI</span>
                            )}
                            {modes[message.id] === "coach" && (
                              <span className="rounded-full bg-raised px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted">Built-in guide</span>
                            )}
                            {message.content.length > 0 && <span className="text-muted/60">·</span>}
                            <span>Check important details before you rely on them.</span>
                          </div>
                        </div>
                      </div>
                    ),
                  )}


                  <div ref={endRef} />
                </>
              )}
              {!loading && !loadError && messages.length === 0 && <div ref={endRef} />}
            </div>

            {notice && !loading && !loadError && (
              <div className="mx-4 mb-2 flex items-start gap-2.5 rounded-xl border border-line/70 bg-raised/50 px-3.5 py-2.5 text-xs leading-relaxed text-muted sm:mx-5">
                <Info size={14} className="mt-0.5 shrink-0 text-accentSoft" />
                <p>{notice}</p>
              </div>
            )}
            {error && (
              <div role="alert" className="mx-4 mb-2 rounded-xl border border-bad/25 bg-bad/10 px-3.5 py-2.5 text-xs leading-relaxed text-bad sm:mx-5">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="border-t border-line/70 bg-panel/80 p-3.5 sm:p-4">
              <div className="flex items-end gap-2 rounded-2xl border border-line bg-raised/60 p-2 transition focus-within:border-accent/60 focus-within:ring-2 focus-within:ring-accent/15">
                <label htmlFor="coach-message" className="sr-only">
                  Message Studily
                </label>
                <textarea
                  id="coach-message"
                  ref={textareaRef}
                  rows={1}
                  className="max-h-[140px] min-h-[40px] flex-1 resize-none bg-transparent px-2 py-2.5 text-sm leading-relaxed text-ink outline-none placeholder:text-muted/55 disabled:opacity-60"
                  placeholder={sending ? "Studily is writing…" : "Ask Studily about your plan, progress, or next study block…"}
                  value={input}
                  onChange={(event) => {
                    setInput(event.target.value);
                    autoGrow();
                  }}
                  onKeyDown={handleKeyDown}
                  maxLength={2000}
                  disabled={sending || loading || Boolean(loadError)}
                  aria-describedby="coach-input-hint"
                />
                <button
                  type="submit"
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-r from-[#FFE066] via-[#FFC233] to-[#FF9F1C] text-[#1a1300] shadow-[0_8px_20px_-10px_rgba(255,194,51,0.9)] transition duration-200 hover:brightness-105 active:scale-95 disabled:cursor-not-allowed disabled:opacity-45 disabled:active:scale-100"
                  disabled={sending || !input.trim() || loading || Boolean(loadError)}
                  aria-label="Send message"
                >
                  {sending ? <Spinner size={16} /> : <Send size={17} />}
                </button>
              </div>
              <div id="coach-input-hint" className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-1 text-[11px] text-muted">
                <span>Enter to send · Shift + Enter for a new line</span>
                <span className={cn(input.length > 1800 && "font-medium text-warn")}>{input.length} / 2000</span>
              </div>
            </form>
          </div>
        </section>

        {/* Side info */}
        <aside className="space-y-5">
          <article className="card p-5" data-motion="item">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent/10 text-accent">
                <Info size={17} />
              </span>
              <h2 className="section-title">What Studily can see</h2>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-muted">Only your own StudyUp data is shared with Studily. Studily never sees other students or your password.</p>
            <ul className="mt-4 space-y-3 text-sm">
              {[
                { icon: Clock, label: "Study time today, this week, and this month" },
                { icon: Target, label: "Your daily, weekly, and monthly goals and streaks" },
                { icon: MessageSquare, label: "Subject totals and weekly subject progress" },
                { icon: CheckSquare, label: "Open, overdue, and upcoming tasks" },
                { icon: CalendarClock, label: "Upcoming calendar events and deadlines" },
              ].map((item) => (
                <li key={item.label} className="flex items-start gap-2.5 text-muted">
                  <item.icon size={15} className="mt-0.5 shrink-0 text-accentSoft" />
                  <span className="leading-relaxed">{item.label}</span>
                </li>
              ))}
            </ul>
          </article>

          <article className="card p-5" data-motion="item">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-sky/10 text-sky">
                <Lightbulb size={17} />
              </span>
              <h2 className="section-title">Try asking Studily</h2>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {PROMPT_SUGGESTIONS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  className="rounded-xl border border-line bg-raised/50 px-3 py-2 text-left text-xs leading-relaxed text-muted transition duration-200 hover:border-accent/35 hover:text-ink active:scale-[0.98]"
                  onClick={() => {
                    setInput(prompt);
                    requestAnimationFrame(() => {
                      textareaRef.current?.focus();
                      autoGrow();
                    });
                  }}
                  disabled={sending}
                >
                  {prompt}
                </button>
              ))}
            </div>
            <p className="mt-4 text-xs leading-relaxed text-muted">
              For the best plan, mention how much time you have and which subject is on your mind.
            </p>
          </article>
        </aside>
      </div>

      <ConfirmDialog
        open={clearOpen}
        onClose={() => setClearOpen(false)}
        onConfirm={handleClear}
        title="Clear chat history?"
        message="All messages with Studily will be removed from your account. Your study data, tasks, and calendar stay exactly as they are."
        confirmLabel="Clear chat"
        busyLabel="Clearing…"
      />
    </div>
  );
}
