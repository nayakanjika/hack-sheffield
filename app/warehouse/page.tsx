"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import {
  applyChange, fileLetter, flushSync, getLog, loadTree,
  type Change, type Entry, type TreeNode,
} from "../../components/wall/data";
import type { View } from "../../components/wall/types";
import { theme } from "../../components/wall/theme";
import type { LetterRecord } from "../../lib/types";

const CubeWall = dynamic(() => import("../../components/wall/CubeWall"), { ssr: false });

// Made-up letters for the demo. All senders and details are invented.
const DEMO_LETTERS: Omit<LetterRecord, "id" | "createdAt">[] = [
  {
    sender: "Riverside City Council Parking Services",
    letterType: "Parking fine",
    summary:
      "You got a £70 parking fine on 21 November. If you pay within 14 days, it drops to £35. You can challenge it if you think it is wrong.",
    todos: [
      { text: "Pay £35 by 5 December", due: "2026-12-05", quote: "The charge will be reduced to £35 if paid within 14 days." },
      { text: "Challenge the fine if it is wrong", due: "2026-12-19", quote: "You may make a formal representation within 28 days." },
    ],
    forms: [],
    flags: [
      {
        kind: "warning",
        text: "After 5 December the fine goes back up to £70.",
        quote: "If not paid within 14 days the full charge of £70 will apply.",
      },
    ],
    drawer: "legal",
    deadline: "2026-12-05",
    language: "en",
    readingLevel: "simple",
  },
  {
    sender: "Ashfield Medical Practice",
    letterType: "Appointment letter",
    summary:
      "You have a check-up with Nurse Patel on Tuesday 8 December at 10:20am. Call the surgery if you cannot make it.",
    todos: [
      { text: "Go to your check-up", due: "2026-12-08", quote: "Your appointment is on Tuesday 8 December at 10:20am." },
    ],
    forms: [],
    flags: [],
    drawer: "health",
    deadline: "2026-12-08",
    language: "en",
    readingLevel: "simple",
  },
  {
    sender: "Severn Valley Water",
    letterType: "Water bill",
    summary:
      "Your water bill for December to March is £98.60. It will be taken by Direct Debit on 15 December. You do not need to do anything.",
    todos: [],
    forms: [],
    flags: [],
    drawer: "money",
    deadline: null,
    language: "en",
    readingLevel: "simple",
  },
];

const MESSAGE: CSSProperties = { padding: 40, fontFamily: theme.font, fontSize: 16, color: theme.textMuted };
const SHADOW = "0 2px 8px rgba(0, 0, 0, 0.15)";
const PANEL: CSSProperties = {
  background: theme.card, border: `1px solid ${theme.cardBorder}`, borderRadius: 8, padding: 12,
  display: "flex", flexDirection: "column", gap: 6, fontSize: 13, color: theme.text, width: 240, boxShadow: SHADOW,
};
const BUTTON: CSSProperties = {
  padding: "7px 10px", borderRadius: 6, border: `1px solid ${theme.cardBorder}`, background: theme.card,
  fontFamily: theme.font, fontSize: 13, color: theme.text, cursor: "pointer", textAlign: "left",
};
const ADD_BUTTON: CSSProperties = { ...BUTTON, background: theme.bar.bg, color: theme.bar.text, border: "none", fontWeight: 600 };
const DEMO_TOGGLE: CSSProperties = {
  ...BUTTON, background: theme.bar.bg, color: theme.bar.text, border: "none", fontWeight: 600, boxShadow: SHADOW,
};
const PLAY_BAR: CSSProperties = {
  position: "absolute", bottom: 16, left: "50%", transform: "translateX(-50%)", maxWidth: "60vw",
  background: theme.playBar.bg, color: theme.playBar.text, border: `1px solid ${theme.playBar.border}`,
  borderRadius: 8, padding: "10px 14px", display: "flex", gap: 12, alignItems: "center", fontSize: 14,
  boxShadow: SHADOW,
};
const PLAY_BUTTON: CSSProperties = {
  background: theme.playBar.button, color: "#FFFFFF", border: "none", borderRadius: 6,
  padding: "6px 14px", fontFamily: theme.font, fontSize: 14, fontWeight: 600, cursor: "pointer",
};

function groupMoves(entries: Entry[]): Record<number, string> {
  const moves: Record<number, string> = {};
  for (const e of [...entries].sort((a, b) => a.seq - b.seq)) {
    if (!e.moves) continue;
    moves[e.position] = moves[e.position] ? `${moves[e.position]} ${e.moves}` : e.moves;
  }
  return moves;
}

function unsyncedPositions(entries: Entry[]): Record<number, boolean> {
  const out: Record<number, boolean> = {};
  for (const e of entries) if (!e.synced) out[e.position] = true;
  return out;
}

function filesIn(node: TreeNode): TreeNode[] {
  return node.kind === "file" ? [node] : node.children.flatMap(filesIn);
}

// The top-level drawer whose name matches the letter's drawer, or the first drawer.
function folderFor(root: TreeNode, drawer: string): TreeNode | undefined {
  const folders = root.children.filter((c) => c.kind === "folder");
  return folders.find((f) => f.name.toLowerCase().includes(drawer)) ?? folders[0];
}

function newId() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

type Pick = (root: TreeNode) => { nodeId: number; change: Change } | null;

export default function WarehousePage() {
  const [tree, setTree] = useState<TreeNode | null>(null);
  const [moves, setMoves] = useState<Record<number, string>>({});
  const [unsynced, setUnsynced] = useState<Record<number, boolean>>({});
  const [extra, setExtra] = useState<Record<number, string>>({});
  const [pending, setPending] = useState<string[]>([]);
  const [playToken, setPlayToken] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [view, setView] = useState<View>("user");
  const [demoOpen, setDemoOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const demoIndex = useRef(0);

  const reload = useCallback(async () => {
    const [loadedTree, log] = await Promise.all([loadTree(), getLog()]);
    setTree(loadedTree);
    setMoves(groupMoves(log));
    setUnsynced(unsyncedPositions(log));
  }, []);

  useEffect(() => {
    reload().catch((e: unknown) => setError(messageOf(e)));
  }, [reload]);

  async function makeChange(label: string, pick: Pick) {
    if (playing) return;
    const picked = pick(await loadTree());
    if (!picked) return;
    const { entries } = await applyChange(picked.nodeId, picked.change);
    setExtra((prev) => {
      const next = { ...prev };
      for (const e of entries) {
        if (e.moves) next[e.position] = next[e.position] ? `${next[e.position]} ${e.moves}` : e.moves;
      }
      return next;
    });
    setPending((prev) => [...prev, label]);
    setUnsynced(unsyncedPositions(await getLog()));
  }

  async function addLetter() {
    if (playing || pending.length) return;
    const template = DEMO_LETTERS[demoIndex.current % DEMO_LETTERS.length];
    demoIndex.current += 1;
    try {
      const root = await loadTree();
      const folder = folderFor(root, template.drawer);
      await fileLetter({ ...template, id: newId(), createdAt: new Date().toISOString() }, folder?.id ?? root.id);
      setNotice(`Filed: ${template.letterType} from ${template.sender}`);
      await reload();
    } catch (e: unknown) {
      setNotice(`Couldn't add the letter: ${messageOf(e)}`);
    }
  }

  async function syncNow() {
    const time = new Date().toLocaleTimeString("en-GB");
    setNotice(`Syncing to Solana… (${time})`);
    try {
      const { signature } = await flushSync();
      setNotice(signature ? `Synced to Solana: ${signature.slice(0, 12)}… (${time})` : `Nothing new to send (${time})`);
    } catch (e: unknown) {
      console.error("sync failed", e);
      setNotice(`Sync failed (${time}): ${messageOf(e)}`);
    }
    setUnsynced(unsyncedPositions(await getLog()));
  }

  const tickTodo = () =>
    makeChange("to-do ticked", (root) => {
      for (const f of filesIn(root)) {
        const index = f.status?.todosDone.findIndex((done) => !done) ?? -1;
        if (index >= 0) return { nodeId: f.id, change: { type: "todo", index, done: true } };
      }
      return null;
    });

  const moveLetter = () =>
    makeChange("letter moved", (root) => {
      const folders = root.children.filter((c) => c.kind === "folder");
      const from = folders.find((f) => f.children.some((c) => c.kind === "file"));
      if (!from) return null;
      const to = folders[(folders.indexOf(from) + 1) % folders.length];
      const letter = from.children.find((c) => c.kind === "file");
      return letter && to !== from ? { nodeId: letter.id, change: { type: "move", parentId: to.id } } : null;
    });

  const deleteLetter = () =>
    makeChange("letter deleted", (root) => {
      const all = filesIn(root);
      const last = all[all.length - 1];
      return last ? { nodeId: last.id, change: { type: "delete" } } : null;
    });

  const play = () => {
    setPlaying(true);
    setPlayToken((n) => n + 1);
  };

  const onChangeDone = useCallback(() => {
    reload().then(() => {
      setExtra({});
      setPending([]);
      setPlaying(false);
    });
  }, [reload]);

  if (error) return <main style={MESSAGE}>Couldn&apos;t load the cubes: {error}</main>;
  if (!tree) return <main style={MESSAGE}>Loading cubes…</main>;

  const waiting = Object.keys(unsynced).length;
  const addBlocked = playing || pending.length > 0;

  return (
    <main style={{ position: "relative", width: "100vw", height: "100vh", fontFamily: theme.font }}>
      <CubeWall
        tree={tree}
        moves={moves}
        extra={extra}
        unsynced={unsynced}
        view={view}
        onViewChange={setView}
        changeToken={playToken}
        onChangeDone={onChangeDone}
      />

      <div
        style={{
          position: "absolute", left: 16, bottom: 16, display: "flex",
          flexDirection: "column", alignItems: "flex-start", gap: 8,
        }}
      >
        {demoOpen && (
          <div id="demo-controls" style={PANEL}>
            <div style={{ fontWeight: 600, marginBottom: 2 }}>Try a change</div>
            <button
              type="button"
              className="cw-focus"
              style={{ ...ADD_BUTTON, opacity: addBlocked ? 0.5 : 1 }}
              onClick={addLetter}
              disabled={addBlocked}
              title={addBlocked ? "Press Play on the pending changes first" : undefined}
            >
              Add a letter
            </button>
            <button type="button" className="cw-focus" style={BUTTON} onClick={tickTodo}>Tick a to-do</button>
            <button type="button" className="cw-focus" style={BUTTON} onClick={moveLetter}>Move a letter</button>
            <button type="button" className="cw-focus" style={BUTTON} onClick={deleteLetter}>Delete a letter</button>
            <button
              type="button"
              className="cw-focus"
              style={{ ...BUTTON, opacity: waiting ? 1 : 0.6 }}
              onClick={syncNow}
              disabled={!waiting}
            >
              {waiting ? `Sync to Solana (${waiting} waiting)` : "All synced to Solana"}
            </button>
            {notice && (
              <div role="status" style={{ color: theme.textMuted, fontSize: 12, marginTop: 2 }}>
                {notice}
              </div>
            )}
          </div>
        )}
        <button
          type="button"
          className="cw-focus"
          style={DEMO_TOGGLE}
          aria-expanded={demoOpen}
          aria-controls="demo-controls"
          onClick={() => setDemoOpen((open) => !open)}
        >
          {demoOpen ? "Hide demo controls" : "Demo controls"}
        </button>
      </div>

      {pending.length > 0 && (
        <div role="status" style={PLAY_BAR}>
          <span>
            {playing
              ? "Playing changes…"
              : `${pending.length} change${pending.length > 1 ? "s" : ""} ready: ${pending.join(", ")}`}
          </span>
          {!playing && (
            <button type="button" className="cw-focus" style={PLAY_BUTTON} onClick={play}>
              Play
            </button>
          )}
        </div>
      )}
    </main>
  );
}