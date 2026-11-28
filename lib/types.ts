// Shared contract for Cubicle. Everyone imports from here.
// Change it only with the team's agreement: Person 1 (screens), Person 3 (cube codec)
// and Person 4 (CubeWall) all depend on these shapes.

/** The 5 drawer keys. Labels differ per APP_MODE; see lib/modes.ts. */
export type DrawerKey = "money" | "housing" | "health" | "legal" | "other";

export type AppMode = "letters" | "feedback";

/** BCP-47-ish language code, e.g. "en", "pl", "ur", "ar". */
export type Language = string;

export type ReadingLevel = "simple" | "standard";

/** ISO date "YYYY-MM-DD". */
export type IsoDate = string;

/** Something the reader has to do. */
export interface Todo {
  text: string;
  due: IsoDate | null;
  /** Exact line from the letter this is based on. */
  quote?: string;
  /** Set by the Checker when the claim isn't clearly supported. */
  uncertain?: boolean;
}

/** A form to fill in or sign. */
export interface FormItem {
  name: string;
  action: "fill" | "sign" | "fill-and-sign" | "return";
  due: IsoDate | null;
  quote?: string;
  uncertain?: boolean;
}

/** Something worth pointing out. "warning" = possible consequence (fine, eviction, missed deadline). */
export interface Flag {
  kind: "warning" | "info";
  text: string;
  /** Exact line from the letter. Shown in quote style. */
  quote: string;
  uncertain?: boolean;
}

/** What the AI pipeline proposes. The user approves it (and may edit drawer/deadline). */
export interface Proposal {
  sender: string;
  letterType: string;
  /** Max 80 words, second person, in `language` at `readingLevel`. */
  summary: string;
  todos: Todo[]; // max 5
  forms: FormItem[]; // max 5
  flags: Flag[]; // max 5
  drawer: DrawerKey;
  deadline: IsoDate | null;
  language: Language;
  readingLevel: ReadingLevel;
}

/** An approved, filed letter. This is what gets encoded into cubes. */
export interface LetterRecord extends Proposal {
  /** 8 random bytes as 16 hex chars. */
  id: string;
  /** ISO timestamp. */
  createdAt: string;
}

// ---------- API contracts ----------

/** POST /api/scan, multipart/form-data: image (File), language, readingLevel. */
export interface ScanResponse {
  runId: string;
  proposal: Proposal;
}

export interface ApproveRequest {
  runId: string;
  approved: boolean;
  edits?: { drawer?: DrawerKey; deadline?: IsoDate | null };
}
export type ApproveResponse = { record: LetterRecord } | { cancelled: true };

/** POST /api/speak -> audio/mpeg body. */
export interface SpeakRequest {
  text: string;
  language: Language;
}

/** POST /api/transcribe, multipart/form-data: audio (Blob). */
export interface TranscribeResponse {
  text: string;
}

/** Minimal letter info sent to /api/ask, so the server never needs the full library. */
export interface AskLetter {
  id: string;
  sender: string;
  letterType: string;
  summary: string;
  deadline: IsoDate | null;
}
export interface AskRequest {
  question: string;
  letters: AskLetter[];
  language: Language;
}
export interface AskResponse {
  letterId: string | null;
  /** One sentence, read aloud. */
  answer: string;
}

/** POST /api/sync (owned by Person 3). */
export interface SyncRequest {
  boxId: string; // 16 hex
  letterId: string; // 16 hex
  /** 54-char facelet strings, in order: header, data..., checksum. */
  facelets: string[];
}
export interface SyncResponse {
  signature: string | null;
  complete: boolean;
}

/** GET /api/restore?boxId=... (owned by Person 3). */
export interface RestoredLetter {
  letterId: string;
  total: number;
  written: number;
  facelets: string[];
}
export interface RestoreResponse {
  letters: RestoredLetter[];
}

export interface ApiError {
  error: string;
}
