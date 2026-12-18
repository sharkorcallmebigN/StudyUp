import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Eye, EyeOff, Megaphone, Moon, ShieldCheck, Sparkles, Sun, Timer, TrendingUp } from "lucide-react";
import { useApp } from "../context/AppContext";
import { Logo, Spinner } from "../components/UI";
import BookDecor from "../components/BookDecor";
import InstallApp from "../components/InstallApp";
import Studily from "../components/Studily";
import { StudyUpMark } from "../components/StudyUpLogo";
import { VERSION_LABEL } from "../data/patchNotes";
import { cn } from "../lib/utils";

const FEATURES = [
  { icon: Timer, title: "Focus that counts", text: "A stopwatch and Pomodoro timer that save every session to the right subject." },
  { icon: TrendingUp, title: "Progress you can see", text: "Study streaks, goal progress, and clear charts built from your real sessions." },
  { icon: Sparkles, title: "Studily, your study buddy", text: "Ask Studily what to study next, or ask for a plan for the week." },
];

function AuthPreview() {
  return (
    <div className="relative mx-auto mt-10 w-full max-w-sm" aria-hidden="true">
      <div className="absolute -inset-4 rounded-[2rem] bg-accent/20 blur-3xl" />
      <div className="relative rounded-3xl border border-white/15 bg-white/[0.07] p-5 shadow-2xl backdrop-blur-xl">
        <div className="flex items-center justify-between">
          <div>
            <div className="h-2.5 w-20 rounded-full bg-white/35" />
            <div className="mt-2 h-2 w-28 rounded-full bg-white/15" />
          </div>
          <div className="grid h-10 w-10 place-items-center rounded-2xl bg-white/10">
            <StudyUpMark className="h-5 w-5 text-[#c2b8ff]" />
          </div>
        </div>
        <div className="mt-5 grid grid-cols-3 gap-2.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="rounded-2xl border border-white/10 bg-white/[0.06] p-3">
              <div className="h-1.5 w-8 rounded-full bg-white/25" />
              <div className={cn("mt-2.5 h-4 rounded-md", i === 0 ? "w-12 bg-[#a99dfb]" : i === 1 ? "w-10 bg-[#7fc0ff]" : "w-9 bg-[#6fe3b0]")} />
            </div>
          ))}
        </div>
        <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.05] p-4">
          <div className="flex items-end justify-between gap-2.5">
            {[38, 62, 44, 82, 58, 92, 70].map((height, index) => (
              <div key={index} className="flex-1 overflow-hidden rounded-full bg-white/[0.06]" style={{ height: 92 }}>
                <div
                  className="mt-auto w-full rounded-full bg-gradient-to-t from-[#6f8ff8] to-[#b3a5ff]"
                  style={{ height: `${height}%`, marginTop: `${100 - height}%` }}
                />
              </div>
            ))}
          </div>
        </div>
        <div className="mt-4 flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.06] p-3.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-white/10">
            <Studily size={24} />
          </span>
          <div className="flex-1 space-y-2">
            <div className="h-2 w-full rounded-full bg-white/20" />
            <div className="h-2 w-2/3 rounded-full bg-white/10" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AuthPage() {
  const { login, register, theme, setTheme } = useApp();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const switchMode = (next: "login" | "register") => {
    setMode(next);
    setError(null);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const cleanEmail = email.trim().toLowerCase();
    if (mode === "register" && name.trim().length < 2) {
      setError("Please enter your name.");
      return;
    }
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    if (mode === "register" && password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (!password) {
      setError("Please enter your password.");
      return;
    }
    setBusy(true);
    try {
      if (mode === "login") await login(cleanEmail, password);
      else await register(name.trim(), cleanEmail, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign you in. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-canvas">
      <div className="app-ambient" aria-hidden="true" />
      <BookDecor />
      <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-6xl flex-col px-4 py-5 sm:px-6 lg:px-8">
        <header className="flex items-center justify-between">
          <Logo />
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

        <div className="grid flex-1 items-center gap-8 py-8 lg:grid-cols-[1.08fr_0.92fr] lg:gap-14 lg:py-12">
          <section className="hidden lg:block">
            <p className="eyebrow mb-4 text-accentSoft">Study with intent</p>
            <h1 className="max-w-xl text-4xl font-bold leading-[1.08] tracking-tight text-ink xl:text-5xl">
              Study smart.
              <br />
              <span className="bg-gradient-to-r from-[#b4a8ff] via-[#9a8cff] to-[#74b5ff] bg-clip-text text-transparent">Stay consistent.</span>
            </h1>
            <p className="mt-5 max-w-md text-base leading-relaxed text-muted">
              StudyUp brings your subjects, deadlines, focus sessions, and goals into one calm workspace.
            </p>

            <div className="mt-8 space-y-4">
              {FEATURES.map((feature) => (
                <div key={feature.title} className="flex items-start gap-3.5">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl border border-line bg-panel/70 text-accent shadow-card">
                    <feature.icon size={18} />
                  </span>
                  <div>
                    <h2 className="text-sm font-semibold text-ink">{feature.title}</h2>
                    <p className="mt-0.5 max-w-sm text-sm leading-relaxed text-muted">{feature.text}</p>
                  </div>
                </div>
              ))}
            </div>
            <AuthPreview />
          </section>

          <section className="mx-auto w-full max-w-md">
            <div className="card p-6 sm:p-7">
              <div className="mb-6">
                <h2 className="text-xl font-bold tracking-tight text-ink">{mode === "login" ? "Welcome back" : "Create your account"}</h2>
                <p className="mt-1 text-sm leading-relaxed text-muted">
                  {mode === "login" ? "Sign in to continue your study routine." : "Start with a free account. Your data stays private to you."}
                </p>
              </div>

              <div className="mb-5 grid grid-cols-2 rounded-xl border border-line bg-raised/70 p-1" role="tablist" aria-label="Account action">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "login"}
                  onClick={() => switchMode("login")}
                  className={cn(
                    "rounded-lg px-3 py-2 text-sm font-semibold transition duration-200",
                    mode === "login" ? "bg-panel text-ink shadow-sm" : "text-muted hover:text-ink",
                  )}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "register"}
                  onClick={() => switchMode("register")}
                  className={cn(
                    "rounded-lg px-3 py-2 text-sm font-semibold transition duration-200",
                    mode === "register" ? "bg-panel text-ink shadow-sm" : "text-muted hover:text-ink",
                  )}
                >
                  Create account
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                {mode === "register" && (
                  <div>
                    <label htmlFor="auth-name" className="label">
                      Full name
                    </label>
                    <input
                      id="auth-name"
                      name="name"
                      type="text"
                      autoComplete="name"
                      className="input"
                      placeholder="Alex Morgan"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      maxLength={60}
                      required
                    />
                  </div>
                )}
                <div>
                  <label htmlFor="auth-email" className="label">
                    Email address
                  </label>
                  <input
                    id="auth-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    className="input"
                    placeholder="you@university.edu"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    maxLength={254}
                    required
                  />
                </div>
                <div>
                  <label htmlFor="auth-password" className="label">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="auth-password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete={mode === "login" ? "current-password" : "new-password"}
                      className="input pr-11"
                      placeholder={mode === "register" ? "At least 8 characters" : "Enter your password"}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      maxLength={128}
                      required
                    />
                    <button
                      type="button"
                      className="icon-btn absolute right-1 top-1/2 h-8 w-8 -translate-y-1/2"
                      onClick={() => setShowPassword((value) => !value)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      aria-pressed={showPassword}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                {error && (
                  <div role="alert" className="rounded-xl border border-bad/25 bg-bad/10 px-3.5 py-2.5 text-sm leading-relaxed text-bad">
                    {error}
                  </div>
                )}

                <button type="submit" className="btn-primary w-full" disabled={busy}>
                  {busy ? <Spinner size={16} /> : null}
                  {busy ? (mode === "login" ? "Signing in…" : "Creating account…") : mode === "login" ? "Sign in" : "Create my account"}
                  {!busy && <ArrowRight size={16} />}
                </button>
              </form>

              <div className="mt-5 flex items-start gap-2.5 rounded-xl bg-raised/50 px-3.5 py-3 text-xs leading-relaxed text-muted">
                <ShieldCheck size={15} className="mt-0.5 shrink-0 text-good" />
                <p>Your password is hashed. Study data is saved to your account only and never shown to other students.</p>
              </div>
            </div>

            <p className="mt-4 text-center text-xs text-muted lg:hidden">
              {mode === "login" ? "New to StudyUp?" : "Already have an account?"}{" "}
              <button type="button" className="font-semibold text-accentSoft underline-offset-2 hover:underline" onClick={() => switchMode(mode === "login" ? "register" : "login")}>
                {mode === "login" ? "Create an account" : "Sign in"}
              </button>
            </p>
          </section>
        </div>

        <footer className="flex flex-col items-center justify-between gap-2 border-t border-line/60 pt-4 text-xs text-muted sm:flex-row">
          <span>StudyUp · {VERSION_LABEL}</span>
          <Link to="/whats-new" className="inline-flex items-center gap-1.5 font-medium text-muted transition hover:text-ink">
            <Megaphone size={13} className="text-accentSoft" aria-hidden="true" />
            What&apos;s new
          </Link>
        </footer>
      </div>
    </div>
  );
}
