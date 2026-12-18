import { ArrowLeft, CheckCircle2, Megaphone, Moon, Sun } from "lucide-react";
import { Link } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { Logo, PageHeader } from "../components/UI";
import InstallApp from "../components/InstallApp";
import BookDecor from "../components/BookDecor";
import { CURRENT_VERSION, PATCH_NOTES, VERSION_LABEL } from "../data/patchNotes";
import { cn } from "../lib/utils";

function formatPatchDate(date: string) {
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
}

export default function PatchNotesPage({ publicView = false }: { publicView?: boolean }) {
  const { theme, setTheme } = useApp();

  const content = (
    <div className="mx-auto w-full max-w-3xl">
      <PageHeader
        eyebrow="Patch notes"
        title="What's new"
        subtitle="New features and improvements in StudyUp. The newest version is at the top."
        actions={<span className="chip border-accent/30 bg-accent/10 text-accent">{VERSION_LABEL} · Current</span>}
      />

      <ol className="relative ml-2 space-y-5 border-l border-line/80 pl-6 sm:ml-3 sm:pl-8">
        {PATCH_NOTES.map((note) => {
          const current = note.version === CURRENT_VERSION;
          return (
            <li key={note.version} className="relative">
              <span
                className={cn(
                  "absolute -left-[35px] top-5 h-3.5 w-3.5 rounded-full border-2 border-canvas sm:-left-[43px]",
                  current ? "bg-accent shadow-[0_0_0_4px_rgba(122,92,245,0.18)]" : "bg-muted/50",
                )}
                aria-hidden="true"
              />
              <article
                className={cn(
                  "card p-5 sm:p-6",
                  current && "border-accent/35 bg-gradient-to-br from-accent/[0.08] via-panel to-panel",
                )}
              >
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-lg font-bold tracking-tight text-ink">{note.version}</h2>
                  {current && <span className="chip border-accent/30 bg-accent/10 text-accent">Current</span>}
                  <span className="ml-auto text-xs font-medium text-muted">{formatPatchDate(note.date)}</span>
                </div>
                <ul className="mt-4 space-y-3">
                  {note.changes.map((change) => (
                    <li key={change} className="flex items-start gap-3 text-sm leading-relaxed text-muted">
                      {current ? (
                        <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
                      ) : (
                        <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-muted/50" aria-hidden="true" />
                      )}
                      <span>{change}</span>
                    </li>
                  ))}
                </ul>
                {note.sub && note.sub.length > 0 && (
                  <div className="mt-5 space-y-3 border-t border-line/60 pt-4">
                    {note.sub.map((sub) => (
                      <div key={sub.version} className="rounded-xl border border-line/60 bg-canvas/40 p-4">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <h3 className="text-sm font-bold tracking-tight text-ink">{sub.version}</h3>
                          <span className="ml-auto text-xs font-medium text-muted">{formatPatchDate(sub.date)}</span>
                        </div>
                        <ul className="mt-3 space-y-2">
                          {sub.changes.map((change) => (
                            <li key={change} className="flex items-start gap-3 text-sm leading-relaxed text-muted">
                              <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-muted/50" aria-hidden="true" />
                              <span>{change}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            </li>
          );
        })}
      </ol>

      <footer className="mt-8 flex flex-col items-center justify-between gap-2 border-t border-line/60 pt-4 text-xs text-muted sm:flex-row">
        <span className="inline-flex items-center gap-2">
          <Megaphone size={14} className="text-accentSoft" aria-hidden="true" />
          StudyUp · {VERSION_LABEL}
        </span>
        {publicView ? (
          <Link to="/" className="inline-flex items-center gap-1.5 font-medium text-muted transition hover:text-ink">
            <ArrowLeft size={14} />
            Back to sign in
          </Link>
        ) : (
          <Link to="/" className="inline-flex items-center gap-1.5 font-medium text-muted transition hover:text-ink">
            Back to dashboard
          </Link>
        )}
      </footer>
    </div>
  );

  if (!publicView) return content;

  return (
    <div className="relative min-h-screen bg-canvas">
      <div className="app-ambient" aria-hidden="true" />
      <BookDecor />
      <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-4xl flex-col px-4 py-5 sm:px-6">
        <header className="mb-8 flex items-center justify-between gap-3">
          <Link to="/" className="rounded-xl focus-ring" aria-label="StudyUp sign in">
            <Logo />
          </Link>
          <div className="flex items-center gap-2">
            <InstallApp variant="header" />
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            >
              {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
              <span className="hidden sm:inline">{theme === "dark" ? "Light mode" : "Dark mode"}</span>
            </button>
          </div>
        </header>
        <main className="flex-1 pb-10">{content}</main>
      </div>
    </div>
  );
}
