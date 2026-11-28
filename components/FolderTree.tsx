"use client";

import { useEffect, useState } from "react";
import { applyChange, createFolder, loadTree, onEntries, type TreeNode } from "@/lib/letters";

// Node names are untrusted (letter senders, user folder names): plain text only.

const cubesInWords = (n: number) => (n === 1 ? "1 cube" : `${n} cubes`);

interface Props {
  /** Called with the letter's record id when a letter row is clicked. */
  onPick: (letterId: string) => void;
}

export default function FolderTree({ onPick }: Props) {
  const [root, setRoot] = useState<TreeNode | null>(null);
  const [selected, setSelected] = useState<TreeNode | null>(null);
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set());
  const [editing, setEditing] = useState<"new" | "rename" | null>(null);
  const [name, setName] = useState("");
  const [dropTarget, setDropTarget] = useState<number | null>(null);

  useEffect(() => {
    const refresh = () => void loadTree().then(setRoot);
    refresh();
    return onEntries(refresh);
  }, []);

  function toggle(id: number) {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const value = name.trim();
    if (!value) return;
    if (editing === "new") {
      const parentId = selected?.kind === "folder" ? selected.id : (root?.id ?? 0);
      await createFolder(value, parentId);
    } else if (editing === "rename" && selected) {
      await applyChange(selected.id, { type: "rename", name: value });
    }
    setEditing(null);
    setName("");
  }

  function renderChildren(node: TreeNode) {
    const children = [...node.children].sort((a, b) => b.totalCubes - a.totalCubes);
    const largest = Math.max(1, ...children.map((c) => c.totalCubes));
    return (
      <ul className="tree">
        {children.map((child) => {
          const isFolder = child.kind === "folder";
          const open = isFolder && !collapsed.has(child.id);
          return (
            <li key={child.id}>
              <button
                type="button"
                className={[
                  "tree-row",
                  selected?.id === child.id ? "tree-row-selected" : "",
                  dropTarget === child.id ? "tree-row-drop" : "",
                ].join(" ")}
                aria-expanded={isFolder ? open : undefined}
                aria-current={selected?.id === child.id ? "true" : undefined}
                draggable={!isFolder}
                onClick={() => {
                  setSelected(child);
                  if (isFolder) toggle(child.id);
                  else if (child.record) onPick(child.record.id);
                }}
                onDragStart={(event) => event.dataTransfer.setData("text/plain", String(child.id))}
                onDragOver={(event) => {
                  if (!isFolder) return;
                  event.preventDefault();
                  setDropTarget(child.id);
                }}
                onDragLeave={() => setDropTarget(null)}
                onDrop={(event) => {
                  event.preventDefault();
                  setDropTarget(null);
                  const id = Number(event.dataTransfer.getData("text/plain"));
                  if (isFolder && !Number.isNaN(id)) void applyChange(id, { type: "move", parentId: child.id });
                }}
              >
                <span className="tree-name">
                  <span aria-hidden="true">{isFolder ? (open ? "▾ " : "▸ ") : "✉ "}</span>
                  {child.name}
                </span>
                <span className="tree-size">{cubesInWords(child.totalCubes)}</span>
                <span className="tree-bar" aria-hidden="true">
                  <span style={{ width: `${(child.totalCubes / largest) * 100}%` }} />
                </span>
              </button>
              {open && child.children.length > 0 && renderChildren(child)}
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <>
      <h2>Folders</h2>
      <div className="tree-actions">
        <button type="button" className="secondary" onClick={() => setEditing("new")}>
          New folder
        </button>
        <button
          type="button"
          className="secondary"
          disabled={!selected}
          onClick={() => {
            setEditing("rename");
            setName(selected?.name ?? "");
          }}
        >
          Rename
        </button>
      </div>
      {editing && (
        <form className="tree-form" onSubmit={save}>
          <label htmlFor="tree-name">{editing === "new" ? "New folder name" : "New name"}</label>
          <input id="tree-name" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          <div className="tree-actions">
            <button type="submit">Save</button>
            <button type="button" className="secondary" onClick={() => setEditing(null)}>
              Cancel
            </button>
          </div>
        </form>
      )}
      {root ? renderChildren(root) : <p className="muted">Loading folders…</p>}
    </>
  );
}
