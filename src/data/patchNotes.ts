/**
 * StudyUp patch notes.
 *
 * To add a release:
 * 1. Put the new version at the top of PATCH_NOTES (newest first).
 * 2. Change CURRENT_VERSION to the same name. For example: "Alpha 1.1".
 * 3. Keep each line short and plain.
 */
export const CURRENT_VERSION = "Alpha 1.1";
export const VERSION_LABEL = "Alpha 1.1 · 1.1.2";

export interface PatchNote {
  version: string;
  date: string;
  changes: string[];
  sub?: PatchNote[];
}

export const PATCH_NOTES: PatchNote[] = [
  {
    version: "Alpha 1.1",
    date: "2026-12-18",
    changes: [
      "StudyUp now has its own permanent link studyup-app.onrender.com.",
      "Install app button that opens StudyUp in its own window.",
      "Data moved to a hosted database so it is not lost.",
      "Colors a little more vibrant.",
      "Subtle book decoration.",
      "Smoother page switching.",
      "New sharp StudyUp logo.",
      "Studily the pencil is here as the mascot and study buddy, replacing the AI coach name.",
      "Studily now answers study questions with real AI.",
      "If one model is busy, it switches to another automatically.",
      "What's new patch notes page.",
    ],
    sub: [
      {
        version: "1.1.2",
        date: "2026-12-18",
        changes: [
          "Study sets are here. Turn your notes or a topic into flashcards and questions with Studily. Practice with flashcards, learn mode, test mode and match. Your progress on each card is saved.",
        ],
      },
    ],
  },
  {
    version: "Release 1.0",
    date: "2026-12-18",
    changes: [
      "First StudyUp release.",
      "Accounts, dashboard, focus timer, subjects, tasks, goals, calendar, and analytics.",
      "Study chatbox included.",
    ],
  },
];