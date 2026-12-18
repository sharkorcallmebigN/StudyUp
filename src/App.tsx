import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { useApp } from "./context/AppContext";
import Layout from "./components/Layout";
import { FullScreenLoader, Logo, Spinner } from "./components/UI";
import AuthPage from "./pages/AuthPage";
import Dashboard from "./pages/Dashboard";
import TimerPage from "./pages/TimerPage";
import SubjectsPage from "./pages/SubjectsPage";
import TasksPage from "./pages/TasksPage";
import AnalyticsPage from "./pages/AnalyticsPage";
import GoalsPage from "./pages/GoalsPage";
import CalendarPage from "./pages/CalendarPage";
import AssistantPage from "./pages/AssistantPage";
import SetsPage from "./pages/SetsPage";
import SetDetailPage from "./pages/SetDetailPage";
import NotesPage from "./pages/NotesPage";
import NoteEditorPage from "./pages/NoteEditorPage";
import PatchNotesPage from "./pages/PatchNotesPage";

export default function App() {
  const { user, authLoading, bootError, reload, dataLoading } = useApp();

  if (authLoading) return <FullScreenLoader />;

  if (!user && bootError) {
    return (
      <div className="grid min-h-screen place-items-center bg-canvas px-4">
        <div className="card w-full max-w-md p-6 text-center">
          <div className="mb-4 flex justify-center">
            <Logo />
          </div>
          <div className="mx-auto grid h-11 w-11 place-items-center rounded-2xl bg-bad/10 text-bad">
            <AlertTriangle size={20} />
          </div>
          <h1 className="mt-4 text-lg font-semibold text-ink">Cannot reach StudyUp</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">{bootError}</p>
          <button type="button" className="btn-primary mt-5 w-full" onClick={() => void reload()} disabled={dataLoading}>
            {dataLoading ? <Spinner size={16} /> : <RefreshCw size={16} />}
            Try again
          </button>
        </div>
      </div>
    );
  }

  return (
    <BrowserRouter>
      {!user ? (
        <Routes>
          <Route path="/whats-new" element={<PatchNotesPage publicView />} />
          <Route path="*" element={<AuthPage />} />
        </Routes>
      ) : (
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/timer" element={<TimerPage />} />
            <Route path="/subjects" element={<SubjectsPage />} />
            <Route path="/tasks" element={<TasksPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/goals" element={<GoalsPage />} />
            <Route path="/calendar" element={<CalendarPage />} />
            <Route path="/sets" element={<SetsPage />} />
            <Route path="/sets/:id" element={<SetDetailPage />} />
            <Route path="/notes" element={<NotesPage />} />
            <Route path="/notes/:id" element={<NoteEditorPage />} />
            <Route path="/assistant" element={<AssistantPage />} />
            <Route path="/whats-new" element={<PatchNotesPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      )}
    </BrowserRouter>
  );
}
