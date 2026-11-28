import type { Role, TreeNode } from "./types";

const FOLDERS: [string, [string, number, string | null, number][]][] = [
  ["Housing", [["Landlord renewal", 18, "2026-12-10", 1], ["Rent increase notice", 12, "2026-12-08", 1], ["Deposit scheme", 7, null, 0]]],
  ["Money", [["Council tax", 14, "2026-12-05", 0], ["Energy bill", 9, "2026-12-20", 0], ["Bank statement", 6, null, 0]]],
  ["Legal", [["Parking fine", 11, "2026-12-02", 1], ["Jury summons", 10, "2027-01-15", 0]]],
  ["Health", [["NHS appointment", 8, "2026-12-01", 0], ["Prescription", 5, null, 0]]],
];

let nextPosition = 1;

function makeCubes(count: number, kind: "folder" | "file") {
  const start = nextPosition;
  nextPosition += count;
  return Array.from({ length: count }, (_, i) => {
    let role: Role = "data";
    if (i === 0) role = "header";
    else if (i === count - 1) role = "checksum";
    else if (kind === "file" && i === 1) role = "status";
    return { position: start + i, role };
  });
}

function addTotals(node: TreeNode): number {
  node.totalCubes = node.ownCubes + node.children.reduce((sum, child) => sum + addTotals(child), 0);
  return node.totalCubes;
}

export const fakeTree: TreeNode = (() => {
  const root: TreeNode = {
    id: 0, kind: "folder", name: "Box", parentId: 0, ownCubes: 1, totalCubes: 0,
    cubes: [{ position: 0, role: "header" }], children: [],
  };
  for (const [folderName, files] of FOLDERS) {
    const folderCubes = makeCubes(3, "folder");
    const folder: TreeNode = {
      id: folderCubes[0].position, kind: "folder", name: folderName, parentId: 0,
      ownCubes: folderCubes.length, totalCubes: 0, cubes: folderCubes, children: [],
    };
    for (const [fileName, count, deadline, warnings] of files) {
      const fileCubes = makeCubes(count, "file");
      folder.children.push({
        id: fileCubes[0].position, kind: "file", name: fileName, parentId: folder.id,
        ownCubes: count, totalCubes: count, cubes: fileCubes, record: { deadline, warnings }, children: [],
      });
    }
    root.children.push(folder);
  }
  addTotals(root);
  return root;
})();

export function fakeCubeMoves(position: number, count = 20): string {
  let seed = (position + 1) * 9301 + 49297;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const faces = ["U", "D", "L", "R", "F", "B"];
  const turns = ["", "'", "2"];
  const moves: string[] = [];
  let last = "";
  while (moves.length < count) {
    const face = faces[Math.floor(random() * 6)];
    if (face === last) continue;
    last = face;
    moves.push(face + turns[Math.floor(random() * 3)]);
  }
  return moves.join(" ");
}

export const fakeMoves: Record<number, string> = {};
function collectMoves(node: TreeNode) {
  for (const cube of node.cubes) fakeMoves[cube.position] = fakeCubeMoves(cube.position);
  node.children.forEach(collectMoves);
}
collectMoves(fakeTree);