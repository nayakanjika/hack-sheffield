export type Role = "header" | "status" | "data" | "checksum";

export interface TreeNode {
  id: number;
  kind: "folder" | "file";
  name: string;
  parentId: number;
  ownCubes: number;
  totalCubes: number;
  cubes: { position: number; role: Role }[];
  record?: { deadline: string | null; warnings: number };
  children: TreeNode[];
}