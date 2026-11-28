// The warehouse uses Chris's shared types, so both sides always match.
export type { Role, TreeNode } from "../../lib/cube/types";

// The three ways to look at the warehouse.
export type View = "user" | "backend" | "outsider";