/**
 * StudyUp patch notes.
 *
 * To add a release:
 * 1. Put the new version at the top of PATCH_NOTES (newest first).
 * 2. Change CURRENT_VERSION to the same version.
 * 3. Keep each line short and plain.
 */
export const CURRENT_VERSION = "1.2";
export const VERSION_LABEL = `Ver ${CURRENT_VERSION}`;

export interface PatchNote {
  version: string;
  date: string;
  changes: string[];
}

export const PATCH_NOTES: PatchNote[] = [
  {
    version: "1.2",
    date: "2026-12-18",
    changes: [
      "Studily the pencil is here: your new study buddy and coach.",
      "Studily now answers your study questions.",
      "If one model is busy, Studily switches to another one automatically.",
      "Patch notes page added.",
    ],
  },
  {
    version: "1.1",
    date: "2026-12-18",
    changes: [
      "StudyUp has its own permanent link: studyup-app.onrender.com.",
      "Install app button that opens StudyUp in its own window.",
      "Data moved to a hosted database so it is not lost.",
      "Colors are a little more vibrant.",
      "Subtle book decoration added.",
      "Smoother page switching.",
    ],
  },
];
