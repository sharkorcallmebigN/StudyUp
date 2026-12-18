# StudyUp

StudyUp is a student study and productivity app. It helps students plan study sessions, track focus time, manage assignments and exams, and reach their study goals.

## Features

- **Accounts:** sign up, sign in, and sign out. Each student has private data.
- **Dashboard:** today and weekly study time, streak, daily goal, tasks, deadlines, and a weekly chart.
- **Study timer:** stopwatch and Pomodoro modes, custom lengths, pause, resume, end, and session history.
- **Subjects:** add, edit, and delete subjects with custom colors and weekly goals.
- **Tasks:** assignments, homework, and revision tasks with due dates, priorities, and subjects.
- **Analytics:** daily, weekly, and monthly stats, subject breakdown, and a streak heatmap.
- **Goals:** daily, weekly, and monthly targets, milestones, and personal records.
- **Calendar:** study sessions, exams, and deadlines in a month view.
- **AI study coach:** a chat window where students ask questions and get answers based on their saved StudyUp data.
- **Installable app:** add StudyUp to a phone or computer Home Screen. It opens in its own window and has an offline page.

## Setup

```bash
bun install
bun run dev     # API on http://127.0.0.1:3001 and web app on http://127.0.0.1:5173
bun run build   # type check and production build
bun start       # serve the built app on http://127.0.0.1:3001
```

Copy `.env.example` to `.env` to change the port, connect a database, or connect an AI provider.

## AI study coach

The chat box works without a key. In that mode, the built-in coach answers from your real stats and tasks. For full AI answers, set these values in `.env`:

```env
AI_API_KEY=your_key
AI_BASE_URL=https://api.openai.com/v1
AI_MODEL=gpt-4o-mini
```

Any OpenAI-compatible chat completions provider works. Restart the server after you change `.env`.

## Motion

UI motion uses GSAP. Page changes use the browser View Transitions API when it is supported and a short GSAP fade and slide otherwise. Animations respect the `prefers-reduced-motion` setting.

## Web app (PWA)

- Manifest: `public/manifest.webmanifest` (name StudyUp, standalone display, icons 192 and 512, maskable icons)
- Service worker: `public/sw.js` (caches the app shell and static files, falls back to `public/offline.html`)
- Icons: `public/icons/*` and `public/favicon.svg`. Regenerate with `bun run icons`.
- Install button: shown in the sidebar and mobile header when the browser offers install, or in Safari on iPhone/iPad where it shows "Share > Add to Home Screen" steps.

## Deploy on Render (free web service)

StudyUp includes `render.yaml` for a free Render web service named `studyup-app`. The name `studyup` is already used by another Render service, so the address is `https://studyup-app.onrender.com`. Render supports Bun in its Node runtime, so it runs `bun install` and `bun server/index.ts`.

Render settings:

- Type: Web Service, Plan: Free
- Runtime: Node (Bun is available)
- Build command: `bun install --frozen-lockfile && bun run build`
- Start command: `bun server/index.ts`
- Health check path: `/api/health`
- Environment variables: `HOST=0.0.0.0`, `TURSO_DATABASE_URL` (secret), `TURSO_AUTH_TOKEN` (secret)
- Optional AI variables: `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`

The free service sleeps after about 15 minutes with no visitors, so the first load can take about a minute. The free local disk is not permanent, which is why data lives in Turso (hosted SQLite) in production.

## Hosted database (Turso)

The server uses local SQLite at `data/lockd.db` when `TURSO_DATABASE_URL` is empty. When `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` are set, it uses the hosted Turso database instead. All SQL is the same.

1. Create a free Turso account and a database (for example with the Turso dashboard, or `turso db create studyup`).
2. Copy the database URL (`libsql://...`) and create a token (`turso db tokens create studyup`).
3. Put both values in `.env`:
   ```env
   TURSO_DATABASE_URL=libsql://...
   TURSO_AUTH_TOKEN=...
   ```
4. Copy your existing local data once:
   ```bash
   bun run db:migrate
   ```
5. Add the same two values in Render's Environment settings for the `studyup-app` service.

## Data

Locally, StudyUp saves data in `data/lockd.db`. The file name stays `lockd.db` so that existing data is kept after the rename to StudyUp. In production on Render, StudyUp saves data in the hosted Turso database.
