import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  CheckSquare,
  FileText,
  Layers,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  Sun,
  Target,
  Timer,
  X,
  type LucideIcon,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import { cn, initials } from "../lib/utils";
import { Logo, ToastIcon } from "./UI";
import InstallApp from "./InstallApp";
import BookDecor from "./BookDecor";
import PageTransition from "./PageTransition";
import Studily from "./Studily";
import { VERSION_LABEL } from "../data/patchNotes";

const NAV_ITEMS: { to: string; label: string; icon: LucideIcon; end?: boolean; studily?: boolean }[] = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/timer", label: "Study Timer", icon: Timer },
  { to: "/subjects", label: "Subjects", icon: BookOpen },
  { to: "/tasks", label: "Tasks", icon: CheckSquare },
  { to: "/analytics", label: "Analytics", icon: BarChart3 },
  { to: "/goals", label: "Goals", icon: Target },
  { to: "/calendar", label: "Calendar", icon: CalendarDays },
  { to: "/sets", label: "Study Sets", icon: Layers },
  { to: "/notes", label: "Notes", icon: FileText },
  { to: "/assistant", label: "Studily", icon: Megaphone, studily: true },
  { to: "/whats-new", label: "What's new", icon: Megaphone },
];

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { user, logout, theme, setTheme, ai } = useApp();
  const navigate = useNavigate();
  if (!user) return null;

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center px-5">
        <button
          type="button"
          className="rounded-xl focus-ring"
          onClick={() => {
            navigate("/");
            onNavigate?.();
          }}
          aria-label="StudyUp dashboard"
        >
          <Logo />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-3" aria-label="Main navigation">
        <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted/70">Workspace</p>
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition duration-200",
                isActive ? "bg-accent/12 text-ink" : "text-muted hover:bg-raised/80 hover:text-ink",
              )
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={cn(
                    "absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-accent transition-all duration-200",
                    isActive ? "opacity-100 scale-y-100" : "opacity-0 scale-y-0",
                  )}
                />
                {item.studily ? (
                  <Studily size={20} className="shrink-0" />
                ) : (
                  <item.icon size={18} className={cn("shrink-0 transition-colors", isActive ? "text-accent" : "text-muted group-hover:text-ink")} />
                )}
                <span className="flex-1">{item.label}</span>
                {item.to === "/assistant" && (
                  <span
                    className={cn("h-1.5 w-1.5 rounded-full", ai.configured ? "bg-good" : "bg-muted/50")}
                    title={ai.configured ? "Studily AI is connected" : "Studily built-in guide"}
                  />
                )}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="space-y-3 border-t border-line/70 p-3">
        <InstallApp />

        <button
          type="button"
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted transition hover:bg-raised/80 hover:text-ink"
          aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
        >
          {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
          <span>{theme === "dark" ? "Light mode" : "Dark mode"}</span>
        </button>

        <div className="flex items-center gap-3 rounded-2xl border border-line/70 bg-raised/50 p-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-accent to-sky text-sm font-bold text-white">
            {initials(user.name)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-ink">{user.name}</p>
            <p className="truncate text-xs text-muted">{user.email}</p>
          </div>
          <button type="button" onClick={() => void logout()} className="icon-btn h-8 w-8" aria-label="Sign out" title="Sign out">
            <LogOut size={16} />
          </button>
        </div>

        <p className="text-center text-[10px] font-semibold uppercase tracking-[0.16em] text-muted/60">StudyUp · {VERSION_LABEL}</p>
      </div>
    </div>
  );
}

export default function Layout() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { pathname } = useLocation();
  const { theme, setTheme, toasts, dismissToast } = useApp();

  useEffect(() => {
    setDrawerOpen(false);
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [pathname]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrawerOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [drawerOpen]);

  return (
    <div className="relative min-h-screen bg-canvas">
      <div className="app-ambient" aria-hidden="true" />
      <BookDecor />

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-line/70 bg-panel/75 backdrop-blur-xl lg:block">
        <SidebarContent />
      </aside>

      {/* Mobile header */}
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-line/70 bg-canvas/80 px-4 backdrop-blur-xl lg:hidden">
        <button type="button" className="icon-btn -ml-2" onClick={() => setDrawerOpen(true)} aria-label="Open navigation menu" aria-expanded={drawerOpen}>
          <Menu size={20} />
        </button>
        <Logo />
        <div className="flex items-center gap-1">
          <InstallApp variant="compact" />
          <button
            type="button"
            className="icon-btn -mr-2"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
          >
            {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>
      </header>

      {/* Mobile drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <button type="button" className="absolute inset-0 bg-black/60 backdrop-blur-sm animate-fade-in" onClick={() => setDrawerOpen(false)} aria-label="Close navigation menu" />
          <aside className="relative h-full w-[17.5rem] max-w-[85vw] border-r border-line bg-panel shadow-2xl animate-slide-in">
            <button type="button" className="icon-btn absolute right-3 top-3.5 z-10" onClick={() => setDrawerOpen(false)} aria-label="Close navigation menu">
              <X size={18} />
            </button>
            <SidebarContent onNavigate={() => setDrawerOpen(false)} />
          </aside>
        </div>
      )}

      {/* Main */}
      <div className="relative z-10 lg:pl-64">
        <main className="mx-auto w-full max-w-[1440px] px-4 pb-16 pt-5 sm:px-6 lg:px-8 lg:pt-8">
          <PageTransition pathname={pathname}>
            <Outlet />
          </PageTransition>
        </main>
      </div>

      {/* Toasts */}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[70] flex flex-col items-center gap-2 px-4 sm:inset-x-auto sm:bottom-5 sm:right-5 sm:items-end sm:px-0" aria-live="polite" aria-atomic="false">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role={toast.type === "error" ? "alert" : "status"}
            className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl border border-line bg-panel/95 px-4 py-3 text-sm text-ink shadow-2xl backdrop-blur-xl animate-toast-in"
          >
            <span className="mt-0.5 shrink-0">
              <ToastIcon type={toast.type} />
            </span>
            <p className="flex-1 leading-snug">{toast.message}</p>
            <button type="button" className="icon-btn -mr-1.5 -mt-1 h-7 w-7" onClick={() => dismissToast(toast.id)} aria-label="Dismiss notification">
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
