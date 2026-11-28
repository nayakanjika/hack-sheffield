// Shared contract between all screens, the API and storage. Keep in sync with the spec.

export type Drawer = "money" | "housing" | "health" | "legal" | "other";

export interface Todo {
  text: string;
  due: string | null; // YYYY-MM-DD
}

export interface Flag {
  severity: "info" | "warning";
  text: string; // plain-language explanation
  quote: string; // exact line copied from the letter
  uncertain: boolean; // set by the Checker agent
}

export interface LetterRecord {
  id: string; // 16 hex chars (8 random bytes), created on approval
  createdAt: string; // ISO timestamp
  sender: string;
  letterType: string; // short slug, e.g. "council_tax_bill"
  drawer: Drawer;
  deadline: string | null; // YYYY-MM-DD
  language: string; // e.g. "en", "pl", "ar"
  summary: string; // max ~80 words
  todos: Todo[]; // max 5
  forms: string[]; // max 5
  flags: Flag[]; // max 5
}

export type Proposal = Omit<LetterRecord, "id" | "createdAt">;

export interface StoredLetter {
  id: string;
  cubes: string[]; // 54-char facelet strings: header cube, data cubes, checksum cube
  createdAt: string;
  syncedAt: string | null; // null = not yet on Solana
}
