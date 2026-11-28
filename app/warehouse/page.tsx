"use client";

import dynamic from "next/dynamic";
import { fakeMoves, fakeTree } from "../../components/wall/fakeTree";

const CubeWall = dynamic(() => import("../../components/wall/CubeWall"), { ssr: false });

export default function WarehousePage() {
  return (
    <main style={{ width: "100vw", height: "100vh" }}>
      <CubeWall tree={fakeTree} moves={fakeMoves} />
    </main>
  );
}