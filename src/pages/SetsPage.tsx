import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, BookOpen, Brain, ClipboardCheck, Gamepad2, Layers, Plus, Sparkles } from "lucide-react";
import { useApp } from "../context/AppContext";
import StudySetModal from "../components/StudySetModal";
import { Studily } from "../components/Studily";
import { InlineError, PageHeader, ProgressBar } from "../components/UI";
import { ApiError } from "../lib/api";
import { listStudySets } from "../lib/studyApi";
import { usePageMotion } from "../lib/motion";
import type { StudyPracticeMode, StudySetDetail, StudySetSummary } from "../lib/types";
import { subjectFor } from "../lib/utils";

const QUICK_MODES: { id: StudyPracticeMode; label: string; icon: typeof BookOpen }[] = [
  { id: "flashcards", label: "Flashcards", icon: BookOpen },
  { id: "learn", label: "Learn", icon: Brain },
  { id: "test", label: "Test", icon: ClipboardCheck },
  { id: "match", label: "Match", icon: Gamepad2 },
];

export default function SetsPage() {
  const { subjects, toast, reload } = useApp();
  const navigate = useNavigate();
  const scope = usePageMotion<HTMLDivElement>();
  const [sets, setSets] = useState<StudySetSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState<"generate" | "manual">("generate");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listStudySets();
      setSets(res.sets);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        void reload();
        return;
      }
      setError(err instanceof Error ? err.message : "Could not load your study sets.");
    } finally {
      setLoading(false);
    }
  }, [reload]);

  useEffect(() => {
    void load();
  }, [load]);

  const openModal = (tab: "generate" | "manual") => {
    setModalTab(tab);
    setModalOpen(true);
  };

  const handleCreated = (detail: StudySetDetail) => {
    setModalOpen(false);
    toast("success", `"${detail.set.title}" is ready with ${detail.cards.length} card${detail.cards.length === 1 ? "" : "s"}.`);
    navigate(`/sets/${detail.set.id}`);
  };

  const totalCards = sets.reduce((sum, set) => sum + set.cardCount, 0);

  return (
    <div ref={scope} className="space-y-5">
      <PageHeader
        title="Study Sets"
        eyebrow="Learn by doing"
        subtitle="Turn your notes or a topic into flashcards and questions with Studily. Practice, get instant feedback, and watch your mastery grow."
        actions={
          <button type="button" className="btn-primary px-5 py-3 text-base" onClick={() => openModal("generate")}>
            <Plus size={18} />
            New study set
          </button>
        }
      />

      {loading ? (
        <div className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3" aria-label="Loading study sets" role="status">
          {[0, 1, 2].map((item) => (
            <div key={item} className="card space-y-4 p-5">
              <div className="flex items-center gap-3">
                <div className="skeleton h-11 w-11" />
                <div className="flex-1 space-y-2">
                  <div className="skeleton h-4 w-2/3" />
                  <div className="skeleton h-3 w-1/3" />
                </div>
              </div>
              <div className="skeleton h-16 w-full" />
              <div className="skeleton h-10 w-full" />
            </div>
          ))}
        </div>
      ) : error ? (
        <InlineError message={error} onRetry={() => void load()} />
      ) : sets.length === 0 ? (
        <section className="card relative overflow-hidden p-6 sm:p-10" data-motion="item">
          <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-accent/20 blur-3xl" aria-hidden="true" />
          <div className="pointer-events-none absolute -bottom-24 left-10 h-56 w-56 rounded-full bg-sky/10 blur-3xl" aria-hidden="true" />
          <div className="relative mx-auto flex max-w-xl flex-col items-center text-center">
            <div className="relative grid h-28 w-28 place-items-center rounded-[2rem] border border-[#efc86f]/60 bg-gradient-to-br from-[#fff7dd] via-[#ffecb0] to-[#ffd8b2] shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_18px_30px_-18px_rgba(180,120,20,0.6)]">
              <Studily size={108} title="Studily, your study buddy" />
            </div>
            <p className="eyebrow mt-5 text-accentSoft">Your first study set</p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-ink sm:text-3xl">Give Studily a topic. Get cards and questions.</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Paste your notes or type a topic. Studily makes flashcards and quiz questions. Then practice with flashcards, learn mode, test mode, and match.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2.5">
              <button type="button" className="btn-primary" onClick={() => openModal("generate")}>
                <Sparkles size={16} />
                Generate with Studily
              </button>
              <button type="button" className="btn-secondary" onClick={() => openModal("manual")}>
                <Plus size={16} />
                Create manually
              </button>
            </div>
          </div>
        </section>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted" data-motion="item">
            <span>
              <strong className="font-semibold text-ink">{sets.length}</strong> study set{sets.length === 1 ? "" : "s"}
            </span>
            <span className="hidden h-1 w-1 rounded-full bg-line sm:inline-block" />
            <span>
              <strong className="font-semibold text-ink">{totalCards}</strong> card{totalCards === 1 ? "" : "s"} ready to practice
            </span>
          </div>

          <div className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
            {sets.map((set) => {
              const subject = subjectFor(set.subjectId, subjects);
              return (
                <article key={set.id} className="card card-hover flex min-w-0 flex-col p-5" data-motion="item">
                  <div className="flex items-start gap-3">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-accent/10 text-accent">
                      <Layers size={20} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <Link to={`/sets/${set.id}`} className="rounded-lg font-semibold tracking-tight text-ink outline-none hover:text-accentSoft focus-visible:ring-2 focus-visible:ring-accent/60">
                        <h2 className="truncate text-base font-semibold tracking-tight text-inherit">{set.title}</h2>
                      </Link>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                        <span>
                          {set.cardCount} card{set.cardCount === 1 ? "" : "s"}
                        </span>
                        {subject ? (
                          <span
                            className="chip border px-2 py-0.5 text-[11px]"
                            style={{ backgroundColor: `${subject.color}1f`, borderColor: `${subject.color}40`, color: subject.color }}
                          >
                            {subject.name}
                          </span>
                        ) : (
                          <span className="chip border-line bg-raised/50 px-2 py-0.5 text-[11px] text-muted">General</span>
                        )}
                      </div>
                    </div>
                    <Link to={`/sets/${set.id}`} className="icon-btn -mr-1 -mt-1" aria-label={`Open ${set.title}`} title="Open set">
                      <ArrowRight size={16} />
                    </Link>
                  </div>

                  {set.description.trim() && <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-muted">{set.description}</p>}

                  <div className="mt-4 rounded-2xl border border-line/70 bg-raised/40 p-3.5">
                    <div className="mb-2 flex items-center justify-between gap-3 text-xs">
                      <span className="font-medium text-muted">Mastery</span>
                      <span className="font-semibold text-ink">{set.mastery}%</span>
                    </div>
                    <ProgressBar value={set.mastery} label={`${set.title} mastery`} />
                    <p className="mt-2 text-[11px] text-muted">
                      {set.knownCount} of {set.cardCount} known · {set.seenCount} seen
                    </p>
                  </div>

                  <div className="mt-4">
                    <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">Practice</p>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {QUICK_MODES.map((mode) => (
                        <Link
                          key={mode.id}
                          to={`/sets/${set.id}?mode=${mode.id}`}
                          className="btn-secondary justify-center gap-1.5 px-2 py-2 text-xs"
                          aria-label={`${mode.label} for ${set.title}`}
                        >
                          <mode.icon size={14} className="text-accent" />
                          {mode.label}
                        </Link>
                      ))}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      {sets.length === 0 && !loading && !error && (
        <div className="flex flex-wrap justify-center gap-2 text-xs text-muted" data-motion="item">
          <span>Tip: you can also create cards manually if you already have a list.</span>
        </div>
      )}

      <StudySetModal open={modalOpen} onClose={() => setModalOpen(false)} initialTab={modalTab} onCreated={handleCreated} />
    </div>
  );
}
